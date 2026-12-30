import { legacySchema } from "./test_support.js";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { before, beforeEach, describe, it } from "node:test";
import vm from "node:vm";
import { consolePage } from "./console_page.js";
import worker, { voterHash } from "./src/server/worker.ts";
import { readZip } from "./src/server/services/report-analysis.ts";
import { zip as makeZip } from "./zip_support.js";

const ORIGIN = "https://relay.example.invalid";
const TEAM = "team";
const AUD = "audience-tag";
const EMAIL = "someone@example.invalid";
const VOTER = "0123456789abcdef0123456789abcdef";

/** The D1 interface over SQLite, as in worker.test.js. */
function d1(db) {
  return {
    batch: async (statements) => { const done = []; for (const one of statements) done.push(await one.run()); return done; },
    prepare(sql) {
      const statement = db.prepare(sql);
      const all = (args) => ({ results: statement.all(...args).map((row) => ({ ...row })) });
      return {
        bind: (...args) => ({ run: async () => (statement.run(...args), { success: true }), all: async () => all(args) }),
        all: async () => all([]),
        run: async () => (statement.run(), { success: true }),
      };
    },
  };
}

const b64url = (input) => Buffer.from(input).toString("base64url");
let keys;
let otherKeys;

async function makeKeys(kid) {
  const pair = await crypto.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"]);
  const jwk = { ...(await crypto.subtle.exportKey("jwk", pair.publicKey)), kid, alg: "RS256", use: "sig" };
  return { pair, jwk, kid };
}

/** A token as Cloudflare Access makes it, signed with the given key. */
async function token(signer, claims = {}, headerExtra = {}) {
  const now = Math.floor(Date.now() / 1000);
  const header = { alg: "RS256", kid: signer.kid, ...headerExtra };
  const payload = { aud: [AUD], iss: `https://${TEAM}.cloudflareaccess.com`, email: EMAIL, exp: now + 600, nbf: now - 10, ...claims };
  const signed = `${b64url(JSON.stringify(header))}.${b64url(JSON.stringify(payload))}`;
  const signature = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", signer.pair.privateKey, new TextEncoder().encode(signed));
  return `${signed}.${b64url(new Uint8Array(signature))}`;
}

before(async () => {
  keys = await makeKeys("k1");
  otherKeys = await makeKeys("k1");
});

let db;
let env;
const rows = (table = "votes") => db.prepare(`SELECT * FROM ${table} ORDER BY app_id, voter`).all().map((row) => ({ ...row }));

beforeEach(() => {
  db = new DatabaseSync(":memory:");
  db.exec(readFileSync(new URL("./schema.sql", import.meta.url), "utf8"));
  env = { DB: d1(db), VOTER_SALT: "salt", ACCESS_TEAM: TEAM, ACCESS_AUD: AUD, ADMIN_EMAIL: EMAIL, ACCESS_JWKS: JSON.stringify({ keys: [keys.jwk] }) };
});

const ask = async (path, { method = "GET", body, jwt, headers = {}, page = true, signer = keys } = {}) => {
  const all = { ...headers };
  const given = jwt === undefined ? await token(signer) : jwt;
  if (given) all["cf-access-jwt-assertion"] = given;
  if (method === "POST" && page) Object.assign(all, { "content-type": "application/json", "x-gameport-console": "1", origin: ORIGIN });
  return worker.fetch(new Request(`${ORIGIN}${path}`, { method, headers: all, body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body) }), env);
};

const vote = (appId, voter, extra = {}) => db.prepare("INSERT INTO vote_history (app_id, voter, verdict, app, game, device, offline, updated, issues, model, codename) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
  .run(appId, voter, extra.verdict ?? "fails", extra.app ?? "0.7.2", null, extra.device ?? "quest", extra.offline ? 1 : 0, "2026-10-08", extra.issues ?? null, extra.model ?? null, extra.codename ?? null);
const summary = async (path = "/summary") => (await (await worker.fetch(new Request(`${ORIGIN}${path}`), env)).json()).games;

describe("who may come in", () => {
  it("opens for a token made by Access for this application and this address", async () => {
    assert.equal((await ask("/console")).status, 200);
  });

  it("tells the price of an app on Steam for the Steam button, asks again when Steam does not answer, and refuses what is not a number", async () => {
    const realFetch = globalThis.fetch;
    let answer = { 7: { success: true, data: { is_free: false, price_overview: { final_formatted: "9,99€", initial_formatted: "19,99€", discount_percent: 50 } } } };
    globalThis.fetch = async (url) => (String(url).startsWith("https://store.steampowered.com/") ? new Response(JSON.stringify(answer)) : new Response(null, { status: 204 }));
    try {
      assert.deepEqual(await (await ask("/console/api/price?id=7")).json(), { id: 7, free: false, price: "9,99€", before: "19,99€", discount: 50 });
      answer = { 8: { success: true, data: { is_free: true } } };
      assert.deepEqual(await (await ask("/console/api/price?id=8")).json(), { id: 8, free: true, price: null, before: null, discount: 0 });
      globalThis.fetch = async () => { throw new Error("down"); };
      assert.equal((await (await ask("/console/api/price?id=9")).json()).price, null);
      assert.equal((await ask("/console/api/price?id=x")).status, 400);
      assert.equal((await ask("/console/api/price?id=7", { method: "POST" })).status, 405);
    } finally {
      globalThis.fetch = realFetch;
    }
  });

  it("links a Steam account by a QR code, keeps only its token, reads every game it owns, and forgets it", async () => {
    const realFetch = globalThis.fetch;
    const account = "76561190000000001";
    const refresh = `x.${Buffer.from(JSON.stringify({ sub: account })).toString("base64url")}.y`;
    let scanned = false;
    const seen = [];
    globalThis.fetch = async (url, options) => {
      const address = String(url);
      seen.push([address, options?.headers?.cookie, options?.body?.toString()]);
      if (address.endsWith("BeginAuthSessionViaQR/v1/")) return Response.json({ response: { client_id: "42", request_id: "req", challenge_url: "https://s.team/q/1/42" } });
      if (address.endsWith("PollAuthSessionStatus/v1/")) return Response.json({ response: scanned ? { refresh_token: refresh } : { new_challenge_url: "https://s.team/q/1/43" } });
      if (address === "https://login.steampowered.com/jwt/finalizelogin") return Response.json({ steamID: account, transfer_info: [{ url: "https://store.steampowered.com/login/settoken", params: { nonce: "n", auth: "a" } }] });
      if (address === "https://store.steampowered.com/login/settoken") return new Response("{}", { headers: { "set-cookie": `steamLoginSecure=${account}%7C%7Caccess; Path=/; Secure` } });
      if (address.startsWith("https://store.steampowered.com/dynamicstore/userdata/")) return Response.json({ rgOwnedApps: [220, 730, 220.5, -1], rgOwnedPackages: [7] });
      if (address.startsWith("https://api.steampowered.com/IPlayerService/GetOwnedGames/v1/")) return Response.json({ response: { games: [{ appid: 730 }, { appid: 5245340 }] } });
      if (address.startsWith("https://api.steampowered.com/IFamilyGroupsService/GetFamilyGroupForUser/")) return Response.json({ response: { family_groupid: "9" } });
      if (address.startsWith("https://api.steampowered.com/IFamilyGroupsService/GetSharedLibraryApps/") && address.includes("family_groupid=9")) return Response.json({ response: { apps: [{ appid: 10 }, { appid: 730 }] } });
      if (address.startsWith("https://api.steampowered.com/IStoreBrowseService/GetItems/")) return Response.json({ response: { store_items: [{ id: 7, included_appids: [4000001] }] } });
      return new Response(null, { status: 404 });
    };
    const post = (path, body = {}) => ask(path, { method: "POST", body: { env: "prod", ...body } });
    try {
      assert.deepEqual(await (await ask("/console/api/steam-link")).json(), { linked: false });
      assert.equal((await post("/console/api/steam-owned")).status, 409);
      const started = await (await post("/console/api/steam-link-start")).json();
      assert.deepEqual(started, { challengeUrl: "https://s.team/q/1/42", clientId: "42", requestId: "req" });
      assert.deepEqual(await (await post("/console/api/steam-link-poll", started)).json(), { linked: false, challengeUrl: "https://s.team/q/1/43" });
      assert.equal((await post("/console/api/steam-link-poll", { clientId: "<x>", requestId: "r" })).status, 400);
      scanned = true;
      assert.deepEqual(await (await post("/console/api/steam-link-poll", started)).json(), { linked: true });
      assert.deepEqual(db.prepare("SELECT refresh_token FROM steam_link").all().map((r) => r.refresh_token), [refresh]);
      assert.deepEqual(await (await ask("/console/api/steam-link")).json(), { linked: true });
      assert.deepEqual(await (await post("/console/api/steam-owned")).json(), { ids: [10, 220, 730, 4000001, 5245340] });
      assert.ok(seen.some(([address, cookie]) => address.startsWith("https://store.steampowered.com/") && cookie === `steamLoginSecure=${account}%7C%7Caccess`));
      assert.ok(seen.some(([address]) => address.includes("access_token=access") && address.includes(`steamid=${account}`)));
      assert.equal((await ask("/console/api/steam-owned", { method: "POST", body: { env: "prod" }, page: false })).status, 403);
      await post("/console/api/steam-link-remove");
      assert.deepEqual(await (await ask("/console/api/steam-link")).json(), { linked: false });
    } finally {
      globalThis.fetch = realFetch;
    }
  });

  it("counts the players whose last answer is a working game with a problem of controls, for the game and its device, and no one whose later answer says it works", async () => {
    vote(77, "aaaaaaaaaaaa", { verdict: "works", issues: "no_controls" });
    vote(77, "bbbbbbbbbbbb", { verdict: "works", issues: "no_controls" });
    vote(77, "cccccccccccc", { verdict: "works" });
    vote(77, "bbbbbbbbbbbb", { verdict: "works" });
    const game = (await summary()).find((g) => g.appId === 77);
    assert.equal(game.worksControls, 1);
    assert.equal(game.devices.quest.worksControls, 1);
    assert.equal(game.works, 3);
  });

  it("tells the badge of the console how many reports wait, and for which games, without reading a single report line", async () => {
    db.prepare("INSERT INTO reports (app_id, voter, app, device, size, data, updated) VALUES (6, 'bbbbbbbbbbbb', '0.9.1', 'quest', 1, 'x', '2026-10-09'), (5, 'cccccccccccc', '0.9.4', 'quest', 1, 'x', '2026-10-09')").run();
    const light = await (await ask("/console/api/reports?env=prod&light=1")).json();
    assert.deepEqual(light, { unhandled: 2, waiting: { 5: 1, 6: 1 } });
    const full = await (await ask("/console/api/reports?env=prod")).json();
    assert.equal(full.unhandled, light.unhandled);
    assert.deepEqual(full.waiting, light.waiting);
  });

  it("serves the page at an address that names the set and what is open, so a refresh comes back to the same place", async () => {
    for (const path of ["/console/test", "/console/prod", "/console/prod/", "/console/test/1125240", "/console/prod/reports", "/console/test/reasons", "/console/prod/incompatible"]) {
      const response = await ask(path);
      assert.equal(response.status, 200, path);
      assert.match(response.headers.get("content-type"), /text\/html/, path);
    }
    for (const path of ["/console/other", "/console/prod/other", "/console/prod/1/2", "/console/prod/12345678901", "/console/reports"]) {
      assert.equal((await ask(path)).status, 404, path);
    }
    assert.equal((await ask("/console/prod/1125240", { jwt: null })).status, 404);
  });

  it("does not exist without the three secrets, whatever the token says", async () => {
    for (const missing of ["ACCESS_TEAM", "ACCESS_AUD", "ADMIN_EMAIL"]) {
      const without = { ...env };
      delete without[missing];
      const response = await worker.fetch(new Request(`${ORIGIN}/console`, { headers: { "cf-access-jwt-assertion": await token(keys) } }), without);
      assert.equal(response.status, 404, missing);
    }
  });

  it("refuses no token, a broken token, a token of another key, another application, another issuer, another address, an old one and a weak algorithm", async () => {
    const good = await token(keys);
    const [h, p] = good.split(".");
    const bad = [
      "",
      "a.b",
      "a.b.c",
      good.slice(0, -4) + "AAAA",
      await token(otherKeys),
      await token(keys, { aud: ["another"] }),
      await token(keys, { iss: "https://evil.cloudflareaccess.com" }),
      await token(keys, { email: "other@example.invalid" }),
      await token(keys, { email: undefined }),
      await token(keys, { exp: Math.floor(Date.now() / 1000) - 5 }),
      await token(keys, { nbf: Math.floor(Date.now() / 1000) + 3600 }),
      await token(keys, {}, { alg: "HS256" }),
      await token(keys, {}, { alg: "none" }),
      `${h}.${p}.`,
      `${b64url(JSON.stringify({ alg: "none" }))}.${p}.x`,
      await token({ ...keys, kid: "unknown" }),
    ];
    for (const jwt of bad) {
      const response = await ask("/console", { jwt });
      assert.equal(response.status, 404, `should refuse ${jwt.slice(0, 30)}`);
    }
    const noHeader = await ask("/console", { jwt: null });
    assert.equal(noHeader.status, 404);
  });

  it("takes the address in any letter case, and an audience among several", async () => {
    assert.equal((await ask("/console", { jwt: await token(keys, { email: EMAIL.toUpperCase(), aud: ["x", AUD] }) })).status, 200);
  });

  it("answers 404 on every route of the console, not only the page, when the token is missing", async () => {
    for (const path of ["/console", "/console/", "/console/api/votes?env=test&appId=1", "/console/api/add", "/console/api/change", "/console/api/remove", "/console/whatever"]) {
      const response = await ask(path, { jwt: null, method: path.includes("/api/") && !path.includes("votes") ? "POST" : "GET" });
      assert.equal(response.status, 404, path);
    }
    assert.deepEqual(rows(), []);
  });

  it("keeps the routes of the relay as they were", async () => {
    assert.equal((await worker.fetch(new Request(`${ORIGIN}/summary`), env)).status, 200);
    assert.equal((await worker.fetch(new Request(`${ORIGIN}/console2`), env)).status, 404);
  });
});

describe("the page", () => {
  it("is served with a policy that lets only its own script and style run, and is never kept", async () => {
    const response = await ask("/console");
    const policy = response.headers.get("content-security-policy");
    const nonce = /script-src 'nonce-([^']+)'/.exec(policy)[1];
    const html = await response.text();
    assert.ok(html.includes(`<script nonce="${nonce}">`));
    assert.ok(html.includes(`<style nonce="${nonce}">`));
    assert.match(policy, /default-src 'none'/);
    assert.match(policy, /frame-ancestors 'none'/);
    assert.ok(!/unsafe-inline|unsafe-eval/.test(policy));
    assert.equal(response.headers.get("cache-control"), "no-store");
    const again = /script-src 'nonce-([^']+)'/.exec((await ask("/console")).headers.get("content-security-policy"))[1];
    assert.notEqual(again, nonce);
  });

  it("shows the environment in a banner, test first", async () => {
    const html = await (await ask("/console")).text();
    assert.ok(html.includes('<body class="test">'));
    assert.ok(html.includes("PRODUCTION"));
    assert.ok(html.includes("TEST"));
  });

  it("has a filter on the device, on all devices to start with", async () => {
    const html = await (await ask("/console")).text();
    assert.ok(html.includes('<select id="device"'));
    assert.ok(html.includes('<option value="all">All devices</option>'));
  });
});

describe("reading the votes", () => {
  it("gives each vote the figures its player sent with it, and none to a player who sent none", async () => {
    vote(5, "aaaaaaaaaaaa");
    vote(5, "bbbbbbbbbbbb");
    db.prepare("INSERT INTO run_figures (app_id, voter, voted_at, verdict, app, device, soc, size_mode, size_percent, drawn_w, drawn_h, fps_median, fps_target) VALUES (5, 'aaaaaaaaaaaa', '2026-12-03T00:00:00Z', 'works', '0.9.6', 'pico', 'SM8550', 'custom', 140, 3024, 3024, 72, 72)").run();
    const { votes } = await (await ask("/console/api/votes?env=prod&appId=5")).json();
    const of = (voter) => votes.find((v) => v.voter === voter);
    assert.deepEqual(of("aaaaaaaaaaaa").run, { soc: "SM8550", sizeMode: "custom", sizePercent: 140, drawnW: 3024, drawnH: 3024, fpsMedian: 72, fpsTarget: 72 });
    assert.equal("run" in of("bbbbbbbbbbbb"), false);
  });

  it("serves a page whose script is valid, with the performance badge in it", async () => {
    const html = await (await ask("/console")).text();
    assert.ok(html.includes("perf-badge"));
    const script = html.match(/<script[^>]*>([\s\S]*?)<\/script>/g).map((tag) => tag.replace(/<\/?script[^>]*>/g, "")).join("\n");
    assert.doesNotThrow(() => new Function(script));
  });

  it("opens every page the server serves from its own address, so a reload does not fall back to the home of the test set", async () => {
    const html = await (await ask("/console")).text();
    const route = html.match(/var route = location\.pathname\.match\((.*)\);/)[1];
    for (const section of ["reports", "reasons", "incompatible", "notices", "defaults", "players", "performance"]) {
      assert.ok(route.includes("|" + section + "|") || route.includes("(\\d+|" + section + "|"), section + " is missing from the address the page reads");
    }
  });

  it("tells apart what the device, the optimizer, the player and the game each did to the image of a run", async () => {
    const html = await (await ask("/console")).text();
    const script = html.match(/<script[^>]*>([\s\S]*?)<\/script>/g).map((tag) => tag.replace(/<\/?script[^>]*>/g, "")).join("\n");
    const grab = (name) => {
      const start = script.indexOf(`function ${name}(`);
      let depth = 0;
      let end = script.indexOf("{", start);
      for (; end < script.length; end++) {
        if (script[end] === "{") depth++;
        else if (script[end] === "}" && --depth === 0) break;
      }
      return script.slice(start, end + 1);
    };
    const el = (tag, attrs, kids) => ({ attrs: attrs || {}, kids: (kids || []).filter(Boolean) });
    const text = (node) => (node.attrs.text !== undefined ? node.attrs.text : node.kids.map(text).join(" ")).replace(/\s+/g, " ").trim();
    const refs = { "Meta Quest 3": { w: 1680, h: 1760 }, "Meta Quest 3S": { w: 1680, h: 1760 } };
    const context = { LANG: "en", el, iconSvg: () => el("svg"), ICON_SIZE: [], ICON_SHARP: [], perfRefs: refs, perfFile: {} };
    vm.createContext(context);
    vm.runInContext(["L", "sizeOf", "readSize", "readDrawn", "screenShare", "pixelsText", "signedPercent", "imageStep", "chosenStep", "strong", "muted", "sharpeningText", "perfImageRow"].map(grab).join("\n"), context);
    const row = (run, device) => text(context.perfImageRow(run, { deviceName: device }));
    // The game agrees to what it is given, and the system lowered it: not the player, and not the game.
    assert.match(row({ sizeMode: "default", drawnW: 1512, drawnH: 1584, recommendedW: 1512, recommendedH: 1584 }, "Meta Quest 3S"), /System - 10 %.*Player unchanged.*Game nothing added/);
    // The game draws more than it was given: its own doing.
    assert.match(row({ sizeMode: "default", drawnW: 2016, drawnH: 2112, recommendedW: 1680, recommendedH: 1760 }, "Meta Quest 3"), /Player unchanged.*Game \+ 20 %/);
    // The player chose a size: it is theirs, and the game added nothing to it.
    const chosen = row({ sizeMode: "custom", sizePercent: 140, drawnW: 2352, drawnH: 2464, givenW: 2352, givenH: 2464, recommendedW: 1680, recommendedH: 1760 }, "Meta Quest 3");
    assert.match(chosen, /Player chosen: 140 % of the screen 140 % of the advised size Game nothing added.*changed by the player/);
    // The figure is the player's own, a share of the screen: the share of the size advised is told apart, under it.
    const square = (percent, given, advised, more) => ({ sizeMode: "custom", sizePercent: percent, drawnW: given, drawnH: given, givenW: given, givenH: given, recommendedW: advised, recommendedH: advised, ...more });
    refs["Pico 4"] = { w: 1504, h: 1504 };
    refs["Pico 4 Ultra"] = { w: 1920, h: 1920 };
    assert.match(row(square(100, 2160, 1504), "Pico 4"), /Device 1504 × 1504 Player chosen: 100 % of the screen 144 % of the advised size Game nothing added.*changed by the player/);
    assert.match(row(square(100, 2160, 1920), "Pico 4 Ultra"), /Player chosen: 100 % of the screen 113 % of the advised size/);
    assert.match(row(square(80, 1728, 1920), "Pico 4 Ultra"), /Player chosen: 80 % of the screen 90 % of the advised size/);
    context.LANG = "fr";
    assert.match(row(square(100, 2160, 1504), "Pico 4"), /Joueur choisi : 100 % de l'écran 144 % de la taille conseillée/);
    context.LANG = "en";
    // A choice that gives the size advised is still told, and changed nothing.
    const same = row(square(70, 1512, 1504), "Pico 4");
    assert.ok(/chosen: 70 % of the screen 101 % of the advised size/.test(same) && !same.includes("changed by"), same);
    // What the run does not carry is not made up: no size given, no share of the advised one and nothing said of the game; no figure of the player, no share of the screen.
    const ungiven = row(square(100, 2160, 1504, { givenW: undefined, givenH: undefined }), "Pico 4");
    assert.ok(/chosen: 100 % of the screen size given not known Resolution chosen by the player/.test(ungiven) && !/advised|Game/.test(ungiven), ungiven);
    const unsaid = row(square(undefined, 2160, 1504), "Pico 4");
    assert.ok(/chosen: 2160 × 2160 144 % of the advised size/.test(unsaid) && !unsaid.includes("screen"), unsaid);
    // A size given is a choice of the player even when the answer says "default" (they went back to it after the run), and never green: its colour says the image is another size.
    refs["Meta Quest 2"] = { w: 1440, h: 1584 };
    const reset = { sizeMode: "default", drawnW: 3664, drawnH: 3840, givenW: 3664, givenH: 3840, recommendedW: 1440, recommendedH: 1584 };
    const tone = (run, device) => { const found = []; const walk = (node) => { if (/chosen/.test(node.attrs.text || "") && "class" in node.attrs) found.push(node.attrs.class); node.kids.forEach(walk); }; walk(context.perfImageRow(run, { deviceName: device })); return found[0]; };
    assert.match(row(reset, "Meta Quest 2"), /Player chosen: 3664 × 3840 254 % of the advised size Game nothing added.*changed by the player/);
    context.perfFile = JSON.parse(readFileSync(new URL("./device_resolutions.json", import.meta.url), "utf8"));
    assert.match(row(reset, "Meta Quest 2"), /Player chosen: 200 % of the screen 254 % of the advised size Game nothing added.*changed by the player/);
    assert.equal(tone(reset, "Meta Quest 2"), "st-up");
    // The multiplier of the game is told against what it was given, and the image as a share of the screen; an image that is not that of one eye says nothing of the game.
    assert.match(row({ ...reset, drawnW: 3480, drawnH: 3648 }, "Meta Quest 2"), /3480 × 3648 shown by the game, 190 % of the screen .*chosen: 200 % of the screen .*Game - 5 % × 0\.95 the size given/);
    assert.match(row({ sizeMode: "default", drawnW: 1368, drawnH: 1506, recommendedW: 1440, recommendedH: 1584 }, "Meta Quest 2"), /shown by the game, 77 % of the screen .*Player unchanged Game - 5 % × 0\.95 the advised size/);
    assert.ok(!/% of the screen .*Player/.test(row(reset, "Meta Quest 2")), "drawn as given: the share is told once");
    const both = row({ ...reset, drawnW: 7328 }, "Meta Quest 2");
    assert.ok(!/Game|7328/.test(both) && /^Image size shown not known /.test(both), both);
    // Nothing to compare it with (no size given, no known screen): it may be the image of both eyes, so it is not told.
    assert.ok(!/3664/.test(row({ sizeMode: "custom", sizePercent: 100, drawnW: 3664, drawnH: 1920, recommendedW: 1440, recommendedH: 1584 }, "XR-1234")));
    assert.ok(!/3664/.test(row({ sizeMode: "default", drawnW: 3664, drawnH: 1920 }, "XR-1234")));
    assert.equal(tone(square(70, 1512, 1504), "Pico 4"), "st-ok");
    assert.equal(tone(square(100, 2160, 1504, { givenW: undefined }), "Pico 4"), "", "nothing is said of a size that is not known");
    context.perfFile = {};
    assert.match(row({ sizeMode: "custom", drawnW: 2160, drawnH: 2160, recommendedW: 1504, recommendedH: 1504 }, "Pico 4"), /chosen: size not known/);
    assert.match(row({ sizeMode: "custom", sizePercent: 100, drawnW: 2160, drawnH: 2160 }, "Pico 4"), /Player chosen: 100 % of the screen/);
    // An optimizer that raised the recommendation is named; one that left it as it was is only said to be there.
    assert.match(row({ sizeMode: "optimizer", drawnW: 2184, drawnH: 2288, recommendedW: 2184, recommendedH: 2288 }, "Meta Quest 3S"), /Optimizer \(QGO\) \+ 30 %.*changed by the optimizer/);
    const idle = row({ sizeMode: "optimizer", drawnW: 1680, drawnH: 1760, recommendedW: 1680, recommendedH: 1760 }, "Meta Quest 3S");
    assert.ok(idle.includes("Optimizer (QGO) active") && !idle.includes("changed by"));
  });

  it("says what is gone of a game the catalog marks as gone, and only that it is gone when the catalog gives no reason", async () => {
    const html = await (await ask("/console")).text();
    const script = html.match(/<script[^>]*>([\s\S]*?)<\/script>/g).map((tag) => tag.replace(/<\/?script[^>]*>/g, "")).join("\n");
    const grab = (name) => script.slice(script.indexOf(`function ${name}(`), script.indexOf("\n}", script.indexOf(`function ${name}(`)) + 2);
    const texts = { L: (en) => en };
    vm.createContext(texts);
    vm.runInContext(["goneShort", "goneLong"].map(grab).join("\n"), texts);
    const shown = (delistedReason, android = "ready") => [texts.goneShort, texts.goneLong].map((say) => say({ delisted: "2026-12-20", delistedReason, android }));
    assert.deepEqual(shown("store"), [" · store page removed", " · store page removed, Android version still on Steam"]);
    // One that never had an Android version is not said to have it still.
    assert.deepEqual(shown("store", "unreleased"), [" · store page removed", " · store page removed"]);
    assert.deepEqual(shown("android"), [" · Android removed", " · Android version removed, store page still there"]);
    assert.deepEqual(shown("both"), [" · removed", " · removed from Steam"]);
    assert.deepEqual(shown(undefined), [" · removed", " · no longer fully available"]);
  });

  it("draws the reports by device model as bars, the most still to handle first, with the figures written", async () => {
    const html = await (await ask("/console")).text();
    const script = html.match(/<script[^>]*>([\s\S]*?)<\/script>/g).map((tag) => tag.replace(/<\/?script[^>]*>/g, "")).join("\n");
    const start = script.indexOf("function reportsByModel(");
    let depth = 0;
    let end = script.indexOf("{", start);
    for (; end < script.length; end++) {
      if (script[end] === "{") depth++;
      else if (script[end] === "}" && --depth === 0) break;
    }
    const node = (tag, attrs, kids) => ({ tag, attrs: attrs || {}, kids: (kids || []).filter(Boolean), appendChild(kid) { this.kids.push(kid); }, style: {} });
    const context = { el: node, L: (en) => en, document: { createTextNode: (value) => ({ attrs: { text: value }, kids: [] }) } };
    vm.createContext(context);
    vm.runInContext(script.slice(start, end + 1), context);
    const rows = [
      ...Array.from({ length: 5 }, () => ({ model: "Pico 4", handled: "2026-12-01" })),
      ...Array.from({ length: 2 }, () => ({ model: "Quest 3", handled: "" })),
      { model: "Quest 3", handled: "2026-12-01" }, {},
    ];
    const box = vm.runInContext("reportsByModel", context)(rows, (r) => r.model);
    const text = (n) => (n.attrs && n.attrs.text !== undefined ? n.attrs.text : (n.kids || []).map(text).join("|"));
    const chart = box.kids.find((k) => k.attrs.class === "rep-chart");
    const columns = chart.kids.map((c) => text(c));
    // Each model: what is still to handle, of all its reports.
    assert.deepEqual(columns, ["2| of 3||Quest 3", "1| of 1||Unknown", "0| of 5||Pico 4"]);
    assert.equal(vm.runInContext("reportsByModel", context)([], () => "").kids.length, 0);
  });

  it("draws the performance page by game or by headset, with the kinds and models of the filter, and names who changed the resolution", async () => {
    const html = await (await ask("/console")).text();
    const script = html.match(/<script[^>]*>([\s\S]*?)<\/script>/g).map((tag) => tag.replace(/<\/?script[^>]*>/g, "")).join("\n");
    const grab = (name) => {
      const start = script.indexOf(`function ${name}(`);
      let depth = 0;
      let end = script.indexOf("{", start);
      for (; end < script.length; end++) {
        if (script[end] === "{") depth++;
        else if (script[end] === "}" && --depth === 0) break;
      }
      return script.slice(start, end + 1);
    };
    const node = (tag, attrs, kids) => ({ tag, attrs: attrs || {}, kids: (kids || []).filter(Boolean), appendChild(kid) { this.kids.push(kid); }, addEventListener() {}, setAttribute() {}, style: {} });
    const drawn = [];
    const context = {
      LANG: "fr", el: node, iconSvg: () => node("svg"), ICON_SIZE: [], ICON_SHARP: [], ICON_GAUGE: [],
      document: { createTextNode: (value) => ({ attrs: { text: value }, kids: [] }), getElementById: () => ({ textContent: "", appendChild: (kid) => drawn.push(kid) }) },
      state: { performance: null, env: "prod", extra: {}, perfOrder: "", perfDevice: "", perfGroup: "device" },
      select: (choices, value, labels) => node("select", { choices, labels }), listTools: () => ({ ready() {} }),
      allGames: () => [], resolveName() {}, gameCover: () => node("cover"), gameLink: (id) => node("a", { text: "game " + id }),
    };
    vm.createContext(context);
    const names = ["L", "shownFps", "perfMatches", "perfKindName", "sizeOf", "readSize", "readDrawn", "screenShare", "pixelsText", "perfMark", "perfMarks", "perfDrawn", "perfSizeMark", "perfReferences", "median", "lineRatio", "perfLevel", "perfBar", "perfMid", "lowText", "perfWhere", "perfRates", "perfResolution", "perfSetting", "sharpeningText", "perfLine", "perfPill", "perfChangedChip", "perfGames", "perfGameRow", "perfAggregate", "perfGroupRow", "drawPerformance", "strong", "muted", "signedPercent", "perfReferenceCard", "driverName", "driverOf"];
    vm.runInContext(`var perfRefs = {}; var perfFile = {};\n${script.match(/var KIND_ALL = [^;]+;/)[0]}\n${script.match(/var PERF_KIND_FR = [^;]+;/)[0]}\n${script.match(/var DRIVERS = [^\n]+/)[0]}\n${names.map(grab).join("\n")}\nfunction perfTip() { return null; }`, context);
    const line = (appId, deviceName, device, target, median, low, updated, mode = "default", extra = {}) => ({ appId, deviceName, device, perfTarget: target, perfSeconds: 600, perfHeld: 500, updated, run: { fpsMedian: median, fpsLow: low, fpsTarget: target, sizeMode: mode, recommendedW: 1680, recommendedH: 1760, ...extra } });
    // A game with space warp hands over half of the frames: 36 of 72 is the full rate, not half of it.
    assert.equal(vm.runInContext("lineRatio", context)(line(9, "Pico 4 Ultra", "pico", 90, 45, 40, "2026-12-04", "default", { spaceWarp: 1 })), 100);
    assert.equal(vm.runInContext("lineRatio", context)(line(9, "Pico 4 Ultra", "pico", 90, 45, 40, "2026-12-04")), 50);
    context.state.performance = [
      line(1, "Meta Quest 3", "quest", 72, 72, 70, "2026-12-03"), line(1, "Meta Quest 3S", "quest", 72, 60, 50, "2026-12-02"),
      line(2, "Pico 4 Ultra", "pico", 90, 80, 70, "2026-12-04"), line(3, "Meta Quest 3", "quest", 72, 70, 66, "2026-12-05", "custom", { sizePercent: 85 }),
    ];
    const text = (node) => (node.attrs && node.attrs.text !== undefined ? node.attrs.text : (node.kids || []).map(text).join(" | ")).replace(/\s+/g, " ");
    const summaries = (nodes) => {
      const found = [];
      const walk = (node) => { if (node.tag === "summary") found.push(text(node)); (node.kids || []).forEach(walk); };
      nodes.forEach(walk);
      return found;
    };
    vm.runInContext("drawPerformance()", context);
    const byDevice = summaries(drawn);
    assert.ok(byDevice[0].startsWith("Tous les Quest") && byDevice.some((row) => row.startsWith("Meta Quest 3S")) && byDevice.some((row) => row.startsWith("Tous les Pico")));
    // The badge tells the image drawn only when the mark and the tooltip do: neither an image of both eyes nor one nothing is compared with, and no gap in its words then.
    const badge = (run) => { const b = context.perfPill({ deviceName: "Meta Quest 2", perfTarget: 72, perfSeconds: 600, perfHeld: 500, run: { fpsMedian: 72, fpsTarget: 72, recommendedW: 1440, recommendedH: 1584, ...run } }); return [b.kids.map(text).join("|"), b.attrs["aria-label"]]; };
    assert.deepEqual(badge({ drawnW: 1368, drawnH: 1506 }), ["|72 fps|1368×1506", "72 fps, 1368 x 1506, 100 % de la cible"]);
    for (const run of [{ drawnW: 7328, drawnH: 3840, givenW: 3664, givenH: 3840 }, { drawnW: 3664, drawnH: 1920, recommendedW: undefined }, {}]) assert.deepEqual(badge(run), ["|72 fps", "72 fps, 100 % de la cible"]);
    assert.equal(context.perfPill({ deviceName: "XR", run: { drawnW: 3664, drawnH: 1920 } }).attrs.text, "", "nothing left to tell: no badge");
    // The driver is told on the badge, from the run or else from what was said with the vote.
    assert.deepEqual(badge({ driver: "turnip-26.3.0-r9" }), ["|72 fps|Turnip 26.3.0 R9", "72 fps, Turnip 26.3.0 R9, 100 % de la cible"]);
    assert.equal(context.driverOf({ run: {}, context: { driver: "device" } }), "device");
    // The kind is read over its players: 100 % and 83 % make 92 %.
    assert.match(byDevice[0], /92 %/);
    assert.ok(byDevice.some((row) => row.includes("85 % de l'écran")));
    drawn.length = 0;
    context.state.perfGroup = "game";
    vm.runInContext("drawPerformance()", context);
    assert.ok(!summaries(drawn).some((row) => row.startsWith("Tous les")));
  });

  it("compares a size chosen only with the runs given the same one, and with the default ones when it is the size advised", async () => {
    const html = await (await ask("/console")).text();
    const script = html.match(/<script[^>]*>([\s\S]*?)<\/script>/g).map((tag) => tag.replace(/<\/?script[^>]*>/g, "")).join("\n");
    const from = script.indexOf("function perfGames(");
    const context = { LANG: "en" };
    vm.createContext(context);
    // The page is one script: the whole block of the performance page is taken, up to the first function that draws.
    vm.runInContext(script.slice(from, script.indexOf("function loadPerfRefs(")) + script.slice(script.indexOf("function screenShare("), script.indexOf("function memoryText(")) + script.match(/function L\([^\n]+/)[0] + script.slice(script.indexOf("function perfMatches("), script.indexOf("var PERF_KIND_FR")) + script.slice(script.indexOf("function pixelsText("), script.indexOf("/**", script.indexOf("function pixelsText("))), context);
    const run = (deviceName, mode, percent, given, advised) => ({ appId: 1, deviceName, device: "pico", perfTarget: 72, perfSeconds: 600, perfHeld: 600, updated: "2026-12-20", run: { fpsMedian: 72, fpsTarget: 72, sizeMode: mode, sizePercent: percent, givenW: given, givenH: given, recommendedW: advised, recommendedH: advised } });
    const groups = (lines, file) => { context.perfFile = file || {}; return JSON.parse(JSON.stringify(context.perfGames(lines)[0].combos.map((c) => [c.device, context.perfSetting(c), c.players]))); };
    const plain = run("Pico 4", "default", undefined, undefined, 1504);
    assert.deepEqual(groups([plain, run("Pico 4", "custom", 70, 1512, 1504), run("Pico 4", "custom", 100, 2160, 1504), run("Pico 4", "custom", 80, 1728, 1504), run("Pico 4 Ultra", "custom", 100, 2160, 1920)]), [
      ["Pico 4", "Resolution unchanged", 2],
      ["Pico 4", "Resolution at 100 % of the screen (player), larger than the default", 1], ["Pico 4", "Resolution at 80 % of the screen (player), larger than the default", 1], ["Pico 4 Ultra", "Resolution at 100 % of the screen (player), larger than the default", 1],
    ]);
    // An answer that says "default" for a run given another size is not in the group of the default ones, and is that of the players who chose it.
    const screens = { "Pico 4": { width: 1504, height: 1504, screen: { width: 2160, height: 2160 } } };
    assert.deepEqual(groups([plain, run("Pico 4", "default", undefined, 2160, 1504), run("Pico 4", "custom", 100, 2160, 1504)], screens).map((g) => g.slice(1)), [["Resolution unchanged", 1], ["Resolution at 100 % of the screen (player), larger than the default", 2]]);
    // What the game drew stands beside the choice when it is another size, never changes the groups, and is never made up.
    const quest = { "Meta Quest 2": { width: 1440, height: 1584, screen: { width: 1832, height: 1920 } } };
    const drew = (w, h, given) => ({ ...run("Meta Quest 2", given ? "custom" : "default"), run: { fpsMedian: 72, fpsTarget: 72, sizeMode: given ? "custom" : "default", sizePercent: given ? 200 : undefined, ...(given ? { givenW: 3664, givenH: 3840 } : {}), recommendedW: 1440, recommendedH: 1584, drawnW: w, drawnH: h } });
    const said = (...lines) => groups(lines, quest).map((g) => g[1]);
    const chose = "Resolution at 200 % of the screen (player), larger than the default";
    assert.deepEqual(said(drew(3664, 3840, true)), [chose], "drawn as given: one figure");
    assert.deepEqual(said(drew(3640, 3816, true)), [chose], "within 3 %");
    assert.deepEqual(said(drew(3480, 3648, true)), [chose + ", shown by the game at 190 % of the screen"]);
    assert.deepEqual(said(drew(undefined, undefined, true)), [chose]);
    assert.deepEqual(said(drew(1368, 1506)), ["Resolution unchanged, shown by the game at 77 % of the screen"]);
    assert.deepEqual(said(drew(undefined, undefined)), ["Resolution unchanged"]);
    for (const [w, h] of [[7328, 3840], [512, 512]]) assert.deepEqual(said(drew(w, h, true)), [chose], "two eyes in one image, or a loading picture, are not the image of an eye");
    assert.deepEqual(groups([drew(3664, 3840, true), drew(3480, 3648, true), drew(undefined, undefined, true)], quest), [["Meta Quest 2", chose + ", shown by the game at 190–200 % of the screen (measured on 2 of 3 runs)", 3]]);
    assert.deepEqual(groups([drew(1368, 1506)]).map((g) => g[1]), ["Resolution unchanged"], "no share without the screen of the device");
    // On a screen that is not known, the choice and the size given tell the share drawn; without the choice the label says nothing more, and an image nothing is compared with is not told.
    const unknown = (w, h, given, percent = 200) => ({ ...drew(w, h, true), deviceName: "XR", run: { ...drew(w, h, true).run, sizePercent: percent, ...(given ? {} : { givenW: undefined, givenH: undefined }) } });
    assert.deepEqual(groups([unknown(3480, 3648, true)]).map((g) => g[1]), [chose + ", shown by the game at 190 % of the screen"]);
    assert.deepEqual(groups([unknown(3664, 3840, true)]).map((g) => g[1]), [chose]);
    assert.ok(!/shown/.test(groups([unknown(3664, 1920, false)])[0][1]));
    context.LANG = "fr";
    assert.deepEqual(said(drew(1368, 1506)), ["Résolution inchangée, affichée par le jeu à 77 % de l'écran"]);
    context.LANG = "en";
    // One name, two advised sizes: the same size given is the same setting, another one is not, and neither are two sizes each advised to its own device when the name has no reference.
    assert.deepEqual(groups([run("XR", "custom", 100, 2160, 1504), run("XR", "custom", 100, 2160, 1920)]).map((g) => g[2]), [2]);
    assert.deepEqual(groups([run("XR", "custom", 100, 2160, 1504), run("XR", "custom", 100, 2560, 1920)]).map((g) => g[2]), [1, 1]);
    assert.deepEqual(groups([run("XR", "custom", 70, 1504, 1504), run("XR", "custom", 70, 1920, 1920)]).map((g) => g[2]), [1, 1]);
    assert.deepEqual(groups([run("XR", "custom", undefined, 2160, 1504)]), [["XR", "Resolution at 2160 × 2160 (player), larger than the default", 1]]);
  });

  it("lists the votes of a game in the real set or the test set, and nothing from another game", async () => {
    vote(5, "aaaaaaaaaaaa");
    vote(6, "bbbbbbbbbbbb");
    db.prepare("INSERT INTO vote_history_test (app_id, voter, verdict, app, game, device, offline, updated) VALUES (5, 'cccccccccccc', 'works', '0.7.2', NULL, 'pico', 1, '2026-10-09')").run();
    const real = await (await ask("/console/api/votes?env=prod&appId=5")).json();
    assert.deepEqual(real.votes.map((v) => v.voter), ["aaaaaaaaaaaa"]);
    const test = await (await ask("/console/api/votes?env=test&appId=5")).json();
    assert.deepEqual(test.votes.map((v) => [v.voter, v.offline, v.fixed]), [["cccccccccccc", true, null]]);
  });

  it("refuses an environment or a game that is not one", async () => {
    for (const query of ["env=votes&appId=5", "env=&appId=5", "appId=5", "env=prod", "env=prod&appId=0", "env=prod&appId=x", "env=prod&appId=3000000000", "env=votes_test%3B%20DROP%20TABLE%20votes&appId=5"]) {
      assert.equal((await ask(`/console/api/votes?${query}`)).status, 400, query);
    }
    assert.equal((await ask("/console/api/votes?env=prod&appId=5", { method: "POST" })).status, 405);
  });
});

describe("the arguments the answers were given with", () => {
  const give = (voter, extra = {}) => worker.fetch(new Request(`${ORIGIN}/vote`, { method: "POST", body: JSON.stringify({ v: 1, appId: 5, verdict: "works", app: "0.9.6", device: "quest", voter, ...extra }) }), env);
  const votes = async () => (await ask("/console/api/votes?env=prod&appId=5")).json();
  const sorted = (lines) => lines.map((line) => JSON.stringify(line)).sort();
  const counted = (data) => sorted(data.launches.map((l) => [l.args, l.verdict]));
  const A = VOTER;
  const B = "b".repeat(32);

  it("gives each vote its arguments, and counts each player once for each set they answered with", async () => {
    await give(A, { verdict: "fails", launch: { args: "", source: "none" } });
    await give(A, { launch: { args: "-vrmode oculus", source: "list" } });
    await give(A, { launch: { args: "-vrmode oculus", source: "list" } });
    await give(B, { verdict: "offline_only" });
    const data = await votes();
    assert.deepEqual(data.votes.map((v) => v.launch).filter(Boolean), [{ args: "-vrmode oculus", source: "list" }]);
    assert.deepEqual(counted(data), sorted([["", "fails"], ["-vrmode oculus", "works"], [null, "offline_only"]]));
    assert.equal(data.launches.some((l) => "voter" in l), false);
    // The same arguments are given on the page of the player, of the version and of the device.
    const hash = data.votes.find((v) => v.launch).voter;
    for (const path of [`/console/api/player?env=prod&voter=${hash}`, "/console/api/version?env=prod&app=0.9.6", "/console/api/device?env=prod&name=kind%3Aquest"]) {
      const listed = (await (await ask(path)).json()).votes.filter((v) => v.voter === hash);
      assert.deepEqual(listed.map((v) => v.launch), [{ args: "-vrmode oculus", source: "list" }], path);
    }
  });

  it("gives each vote the context it was cast with, on the page of the game, of the player, of the version and of the device", async () => {
    await give(A, { ctx: { os: "10", sdk: 29, osb: "5.13.8", pat: 15012, cur: true, free: 43200, ram: 7936, run: 312 } });
    await give(B);
    const data = await votes();
    const mine = data.votes.find((v) => v.context);
    assert.deepEqual(mine.context, { os: "10", sdk: 29, osBuild: "5.13.8", patch: 15012, upToDate: true, freeMb: 43200, ramMb: 7936, runSeconds: 312 });
    assert.equal(data.votes.filter((v) => v.context).length, 1);
    for (const path of [`/console/api/player?env=prod&voter=${mine.voter}`, "/console/api/version?env=prod&app=0.9.6", "/console/api/device?env=prod&name=kind%3Aquest"]) {
      const listed = (await (await ask(path)).json()).votes.filter((v) => v.voter === mine.voter);
      assert.deepEqual(listed.map((v) => v.context?.os), ["10"], path);
    }
  });

  it("does not tell the arguments of an earlier answer as those of the one that counts", async () => {
    await give(A, { verdict: "fails", launch: { args: "-vr", source: "steam" } });
    await give(A, { app: "0.9.5" });
    const data = await votes();
    assert.equal("launch" in data.votes[0], false);
    assert.deepEqual(counted(data), sorted([["-vr", "fails"], [null, "works"]]));
    // Not even from the same version of GamePort on the same day.
    await give(B, { launch: { args: "-xr", source: "player" } });
    await give(B, { verdict: "fails" });
    const again = await votes();
    assert.equal(again.votes.some((v) => "launch" in v), false);
    assert.deepEqual(counted(again), sorted([["-vr", "fails"], [null, "works"], ["-xr", "works"], [null, "fails"]]));
    const listed = (await (await ask("/console/api/version?env=prod&app=0.9.6")).json()).votes;
    assert.equal(listed.some((v) => "launch" in v), false);
    // Nor those of a line older than the day of the answer.
    db.exec("DELETE FROM vote_launch WHERE source = 'unknown'; UPDATE vote_launch SET voted_at = '2000-01-01T00:00:00Z'");
    assert.equal((await votes()).votes.some((v) => "launch" in v), false);
  });

  it("counts an answer marked as fixed as works, with its arguments", async () => {
    await give(A, { verdict: "fails", launch: { args: "-vr", source: "steam" } });
    const [stored] = (await votes()).votes;
    assert.equal((await ask("/console/api/change", { method: "POST", body: { env: "prod", appId: 5, voter: stored.voter, fixed: true } })).status, 200);
    assert.deepEqual(counted(await votes()), sorted([["-vr", "works"]]));
  });

  it("removes the arguments of a player with their answer, for that game only, and removes an answer without the table too", async () => {
    await give(A, { launch: { args: "-vr", source: "steam" } });
    await give(A, { appId: 6, launch: { args: "-vr", source: "steam" } });
    await give(B, { launch: { args: "-xr", source: "player" } });
    const hash = (args) => db.prepare("SELECT voter FROM vote_launch WHERE args = ?").get(args).voter;
    const remove = (appId, voter) => ask("/console/api/remove", { method: "POST", body: { env: "prod", appId, voter } });
    const a = hash("-vr");
    assert.equal((await remove(5, a)).status, 200);
    assert.deepEqual(db.prepare("SELECT app_id, args FROM vote_launch ORDER BY id").all().map((row) => [row.app_id, row.args]), [[6, "-vr"], [5, "-xr"]]);
    db.exec("DROP TABLE vote_launch");
    assert.equal((await remove(6, a)).status, 200);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM votes WHERE app_id = 6").get().n, 0);
  });

  it("counts nothing when no answer said its arguments, or on a database without the table", async () => {
    await give(A);
    assert.deepEqual((await votes()).launches, []);
    db.exec("DROP TABLE vote_launch");
    const data = await votes();
    assert.deepEqual(data.launches, []);
    assert.equal(data.votes.length, 1);
    assert.equal((await ask("/console/api/version?env=prod&app=0.9.6")).status, 200);
  });

  it("says nothing of them on the public routes", async () => {
    await give(A, { launch: { args: "-vrmode oculus", source: "list" } });
    for (const path of ["/summary", "/reports/5"]) assert.equal((await (await worker.fetch(new Request(`${ORIGIN}${path}`), env)).text()).includes("vrmode"), false, path);
  });
});

describe("adding a vote", () => {
  it("stores a vote of its own, counted like a player's, in the set that was asked", async () => {
    const response = await ask("/console/api/add", { method: "POST", body: { env: "test", appId: 7, device: "pico", verdict: "works", offline: true } });
    assert.equal(response.status, 200);
    const { voter } = await response.json();
    assert.match(voter, /^[0-9a-f]{12}$/);
    assert.deepEqual(rows(), []);
    const [stored] = rows("votes_test");
    assert.deepEqual({ ...stored, voter: undefined }, { app_id: 7, voter: undefined, verdict: "works", app: "admin", game: null, device: "pico", offline: 1, updated: new Date().toISOString().slice(0, 10), fixed: null, fixed_in: null, voted_at: `${new Date().toISOString().slice(0, 13)}:00:00Z`, issues: null, model: null, codename: null, report_state: null, perf_seconds: null, perf_held: null, perf_target: null });
    assert.deepEqual(await summary("/test/summary"), [{ appId: 7, works: 1, offlineOnly: 0, fails: 0, worksOffline: 1, devices: { pico: { works: 1, offlineOnly: 0, fails: 0, worksOffline: 1 } } }]);
    assert.deepEqual(await summary(), []);
  });

  it("lets the developer give the version of GamePort of a vote he adds, and takes the newest release when he gives none", async () => {
    const add = (extra) => ask("/console/api/add", { method: "POST", body: { env: "prod", appId: 7, device: "pico", verdict: "works", ...extra } });
    // With no release among the answers yet there is nothing to take: "admin" is the last resort.
    assert.equal((await add({})).status, 200);
    assert.equal((await add({ app: "0.8.1" })).status, 200);
    assert.equal((await add({})).status, 200);
    assert.deepEqual(rows().map((r) => r.app).sort(), ["0.8.1", "0.8.1", "admin"]);
    for (const app of ["<script>", "x".repeat(33), 7, ""].slice(0, 3)) assert.equal((await add({ app })).status, 400, String(app));
  });

  it("lets the developer tick what went wrong on a vote he adds, from the fixed list, and only for an answer that says something did", async () => {
    const add = (extra) => ask("/console/api/add", { method: "POST", body: { env: "prod", appId: 7, device: "pico", verdict: "fails", ...extra } });
    assert.equal((await add({ issues: ["no_sound", "closes", "no_sound"] })).status, 200);
    assert.equal((await add({ verdict: "works", issues: ["no_sound"] })).status, 200);
    const stored = rows().map((r) => [r.verdict, r.issues]).sort();
    assert.deepEqual(stored, [["fails", "no_sound,closes"], ["works", null]]);
    for (const bad of ["no_sound", ["not_a_code"], [3]]) assert.equal((await add({ issues: bad })).status, 400, JSON.stringify(bad));
  });

  it("tells the private channel of a vote added in production, as admin, and not one added in the test set", async () => {
    const realFetch = globalThis.fetch;
    const sent = [];
    const waiting = [];
    globalThis.fetch = async (url, options) => {
      if (String(url).startsWith("https://store.steampowered.com/")) return new Response("{}", { status: 500 });
      sent.push(JSON.parse(options.body));
      return new Response(null, { status: 204 });
    };
    try {
      env.DISCORD_ADMIN_WEBHOOK = "https://discord.com/api/webhooks/123456789/token-abc_DEF";
      const send = async (environment) => {
        const jwt = await token(keys);
        const request = new Request(`${ORIGIN}/console/api/add`, { method: "POST", headers: { "cf-access-jwt-assertion": jwt, "content-type": "application/json", "x-gameport-console": "1", origin: ORIGIN }, body: JSON.stringify({ env: environment, appId: 7, device: "pico", verdict: "works" }) });
        const response = await worker.fetch(request, env, { waitUntil: (p) => waiting.push(p) });
        await Promise.all(waiting);
        return response;
      };
      // The test set has no channel of its own here: nothing is told.
      assert.equal((await send("test")).status, 200);
      assert.equal(sent.length, 0);
      // With one, the vote added in the test set goes there, and only there.
      env.DISCORD_TEST_WEBHOOK = "https://discord.com/api/webhooks/987654321/test-token_XYZ";
      const hooks = [];
      const inner = globalThis.fetch;
      globalThis.fetch = async (url, options) => { hooks.push(String(url)); return inner(url, options); };
      assert.equal((await send("test")).status, 200);
      globalThis.fetch = inner;
      assert.deepEqual(hooks.filter((u) => u.startsWith("https://discord.com/")), ["https://discord.com/api/webhooks/987654321/test-token_XYZ"]);
      sent.length = 0;
      assert.equal((await send("prod")).status, 200);
      assert.equal(sent.length, 1);
      assert.deepEqual(sent[0].embeds[0].fields.map((f) => f.value).slice(0, 3), ["Works", "Pico", "admin"]);
    } finally {
      globalThis.fetch = realFetch;
    }
  });

  it("adds in production only when production is asked, and each added vote counts once more", async () => {
    for (let i = 0; i < 3; i++) await ask("/console/api/add", { method: "POST", body: { env: "prod", appId: 7, device: "quest", verdict: "fails" } });
    assert.equal(rows().length, 3);
    assert.equal((await summary())[0].fails, 3);
  });

  it("takes \"tried offline\" only from a vote that says it works", async () => {
    await ask("/console/api/add", { method: "POST", body: { env: "prod", appId: 7, device: "quest", verdict: "fails", offline: true } });
    assert.equal(rows()[0].offline, 0);
  });

  it("refuses what is not exactly known, and stores nothing", async () => {
    const good = { env: "prod", appId: 7, device: "quest", verdict: "works" };
    const bad = [
      { ...good, env: "votes" }, { ...good, env: undefined }, { ...good, appId: 0 }, { ...good, appId: "7" }, { ...good, appId: 1.5 }, { ...good, appId: 3_000_000_000 },
      { ...good, device: "toaster" }, { ...good, device: undefined }, { ...good, verdict: "maybe" }, { ...good, verdict: undefined }, { ...good, offline: "yes" },
    ];
    for (const body of bad) assert.equal((await ask("/console/api/add", { method: "POST", body })).status, 400, JSON.stringify(body));
    assert.deepEqual([rows(), rows("votes_test")], [[], []]);
  });
});

describe("changing any vote", () => {
  it("changes the device, the answer and the offline mark of a vote a player sent", async () => {
    vote(5, "aaaaaaaaaaaa", { verdict: "fails", device: "quest" });
    const response = await ask("/console/api/change", { method: "POST", body: { env: "prod", appId: 5, voter: "aaaaaaaaaaaa", verdict: "works", device: "pico", offline: true } });
    assert.equal(response.status, 200);
    const [row] = rows();
    assert.deepEqual([row.verdict, row.device, row.offline, row.app], ["works", "pico", 1, "0.7.2"]);
  });

  it("keeps what is not named, and drops the offline mark when the answer stops saying it works", async () => {
    vote(5, "aaaaaaaaaaaa", { verdict: "works", device: "quest", offline: true });
    await ask("/console/api/change", { method: "POST", body: { env: "prod", appId: 5, voter: "aaaaaaaaaaaa", device: "phone" } });
    assert.deepEqual([rows()[0].verdict, rows()[0].device, rows()[0].offline], ["works", "phone", 1]);
    await ask("/console/api/change", { method: "POST", body: { env: "prod", appId: 5, voter: "aaaaaaaaaaaa", verdict: "fails" } });
    assert.deepEqual([rows()[0].verdict, rows()[0].offline], ["fails", 0]);
  });

  it("takes the problems the player ticked away when the answer becomes works, and keeps them for any other answer", async () => {
    vote(5, "aaaaaaaaaaaa", { verdict: "fails", issues: "flat_window,black_screen" });
    await ask("/console/api/change", { method: "POST", body: { env: "prod", appId: 5, voter: "aaaaaaaaaaaa", device: "pico" } });
    assert.equal(rows()[0].issues, "flat_window,black_screen");
    await ask("/console/api/change", { method: "POST", body: { env: "prod", appId: 5, voter: "aaaaaaaaaaaa", verdict: "works" } });
    assert.equal(rows()[0].issues, null);
  });

  it("names a precise device, takes its codename away, and refuses a model the console does not know", async () => {
    vote(5, "aaaaaaaaaaaa", { verdict: "fails", model: "A8110", codename: "PICOA8110", device: "pico" });
    const choice = (await (await ask("/console/api/votes?env=prod&appId=5")).json()).deviceChoices;
    assert.ok(choice.some((c) => c.model === "Quest 2" && c.label === "Meta Quest 2"));
    assert.equal((await ask("/console/api/change", { method: "POST", body: { env: "prod", appId: 5, voter: "aaaaaaaaaaaa", model: "Quest 2", device: "quest" } })).status, 200);
    assert.deepEqual([rows()[0].model, rows()[0].codename, rows()[0].device], ["Quest 2", null, "quest"]);
    assert.equal((await ask("/console/api/change", { method: "POST", body: { env: "prod", appId: 5, voter: "aaaaaaaaaaaa", model: "Nokia 3310" } })).status, 400);
    assert.equal((await ask("/console/api/change", { method: "POST", body: { env: "prod", appId: 5, voter: "aaaaaaaaaaaa", model: null } })).status, 200);
    assert.equal(rows()[0].model, null);
  });

  it("lists the headsets by kind, searches the other devices, and accepts a model of the list for a phone", async () => {
    vote(5, "aaaaaaaaaaaa", { verdict: "fails", device: "phone" });
    const choices = (await (await ask("/console/api/votes?env=prod&appId=5")).json()).deviceChoices;
    assert.deepEqual(choices.filter((c) => c.kind === "pico").map((c) => c.label), ["Pico 4", "Pico 4 Pro", "Pico 4 Ultra", "Pico 4 Enterprise", "Pico Neo 3", "Pico Space Pro", "Pico Neo 3 Link", "Pico Neo 2", "Pico G2", "Pico G2 4K"]);
    assert.ok(choices.filter((c) => c.kind === "quest").every((c) => c.label.startsWith("Meta Quest")));
    const found = (await (await ask("/console/api/models?q=dell%20streak")).json()).models;
    assert.deepEqual(found[0], { model: "001DL", label: "Dell Streak" });
    assert.ok(found.every((m) => m.label === "Dell Streak"));
    assert.deepEqual((await (await ask("/console/api/models?q=x")).json()).models, []);
    assert.equal((await ask("/console/api/change", { method: "POST", body: { env: "prod", appId: 5, voter: "aaaaaaaaaaaa", model: "001DL" } })).status, 200);
    assert.equal(rows()[0].model, "001DL");
  });

  it("names a Quest by its codename when it gives the model of the first one, and lists the headsets nobody has named", async () => {
    const { deviceLabel, unlistedHeadsets } = await import("./src/server/services/device_names.ts");
    assert.equal(deviceLabel("Quest", "monterey"), "Meta Quest 1");
    assert.equal(deviceLabel("Quest", "eureka"), "Meta Quest 3");
    assert.equal(deviceLabel("Quest", "panther"), "Meta Quest 3S");
    const line = (voter, device, model, codename) => ({ voter, device, model, codename });
    assert.deepEqual(unlistedHeadsets([line("a", "pico", "A8250", "PICOA8110"), line("a", "pico", "A8250", "PICOA8110"), line("b", "pico", "A8110", "PICOA8110"), line("c", "quest", "Quest", "monterey"), line("d", "phone", "XYZ", null), line("e", "quest", null, null)]), [
      { device: "pico", model: "A8250", codename: "PICOA8110", shown: "Pico 4", declared: null, answers: 2, players: 1 },
    ]);
  });

  it("keeps what a Pico says it is beside the name in use, without renaming anything", async () => {
    const names = await import("./src/server/services/device_names.ts");
    const { validate } = await import("./src/server/api/input.ts");
    const message = { v: 1, appId: 5, verdict: "works", app: "0.11.1", device: "pico", voter: "0".repeat(32), model: "A9999", codename: "sparrow", product: "PICO 4 Ultra Enterprise" };
    assert.equal(validate(message).vote.product, "Pico 4 Ultra Enterprise");
    assert.equal(validate({ ...message, verdict: "fails" }).vote.product, "Pico 4 Ultra Enterprise");
    assert.equal(validate({ ...message, device: "quest" }).vote.product, undefined);
    assert.equal(validate({ ...message, product: "sparrow" }).vote.product, undefined);
    assert.equal(names.deviceLabel("A9999", "sparrow"), "Pico 4 Ultra");
    const env = { DB: { prepare: () => ({ bind: () => ({ run: async () => ({}) }) }) } };
    await names.keepDeclaredName(env, "A9999", "Pico 4 Ultra Enterprise");
    assert.equal(names.deviceLabel("A9999", "sparrow"), "Pico 4 Ultra");
    assert.deepEqual(names.unlistedHeadsets([{ device: "pico", model: "A9999", codename: "sparrow", voter: "a" }]), [{ device: "pico", model: "A9999", codename: "sparrow", shown: "Pico 4 Ultra", declared: "Pico 4 Ultra Enterprise", answers: 1, players: 1 }]);
  });

  it("counts a Quest that calls itself the first one with its own model, read from its codename", async () => {
    vote(5, "aaaaaaaaaaaa", { model: "Quest", codename: "monterey", issues: "closes" });
    vote(5, "bbbbbbbbbbbb", { model: "Quest", codename: "eureka", issues: "slow" });
    vote(5, "cccccccccccc", { model: "Quest", codename: "panther", verdict: "works" });
    vote(5, "dddddddddddd", { model: "Quest 3", codename: "eureka", verdict: "works" });
    const [game] = await summary();
    assert.deepEqual(game.devices.quest.models, {
      Quest: { works: 0, offlineOnly: 0, fails: 1, name: "Meta Quest 1", issues: { closes: 1 } },
      "Quest 3": { works: 1, offlineOnly: 0, fails: 1, name: "Meta Quest 3", issues: { slow: 1 } },
      "Quest 3S": { works: 1, offlineOnly: 0, fails: 0, name: "Meta Quest 3S" },
    });
    const details = await (await worker.fetch(new Request(`${ORIGIN}/reports/5`), env)).json();
    assert.deepEqual(details.reports.map((line) => [line.model, line.verdict, line.n]).sort(), [["Quest 3", "fails", 1], ["Quest 3", "works", 1], ["Quest 3S", "works", 1], ["Quest", "fails", 1]]);
  });

  it("marks a vote as fixed: it counts as works, and nothing else is touched", async () => {
    vote(5, "aaaaaaaaaaaa", { verdict: "fails" });
    vote(5, "bbbbbbbbbbbb", { verdict: "works" });
    assert.equal((await summary())[0].fails, 1);
    const response = await ask("/console/api/change", { method: "POST", body: { env: "prod", appId: 5, voter: "aaaaaaaaaaaa", fixed: true, fixedIn: "0.9.0" } });
    assert.equal(response.status, 200);
    const today = new Date().toISOString().slice(0, 10);
    assert.deepEqual(rows().map((r) => [r.voter, r.fixed, r.fixed_in]), [["aaaaaaaaaaaa", today, "0.9.0"], ["bbbbbbbbbbbb", null, null]]);
    const [game] = await summary();
    assert.deepEqual([game.works, game.fails], [2, 0]);
    assert.equal(rows()[0].verdict, "fails");
    // The site is told the day, and the version, without a word about the player.
    assert.deepEqual(game.fixes, [{ device: "quest", day: today, version: "0.9.0" }]);
    assert.ok(!JSON.stringify(game).includes("aaaaaaaaaaaa"));
  });

  it("keeps the first day it was marked, even when it is marked again", async () => {
    vote(5, "aaaaaaaaaaaa");
    db.prepare("UPDATE vote_history SET fixed = '2026-01-02' WHERE voter = 'aaaaaaaaaaaa'").run();
    await ask("/console/api/change", { method: "POST", body: { env: "prod", appId: 5, voter: "aaaaaaaaaaaa", fixed: true } });
    assert.equal(rows()[0].fixed, "2026-01-02");
  });

  it("counts a vote as it was again, and forgets where it was fixed", async () => {
    vote(5, "aaaaaaaaaaaa", { verdict: "fails" });
    await ask("/console/api/change", { method: "POST", body: { env: "prod", appId: 5, voter: "aaaaaaaaaaaa", fixed: true, fixedIn: "0.9.0" } });
    assert.deepEqual([(await summary())[0].works, (await summary())[0].fails], [1, 0]);
    await ask("/console/api/change", { method: "POST", body: { env: "prod", appId: 5, voter: "aaaaaaaaaaaa", fixed: false } });
    assert.deepEqual([rows()[0].fixed, rows()[0].fixed_in], [null, null]);
    assert.equal((await summary())[0].fails, 1);
  });

  it("lets a player who votes again count again: a vote marked fixed is a vote like another when it is renewed", async () => {
    await worker.fetch(new Request(`${ORIGIN}/vote`, { method: "POST", body: JSON.stringify({ v: 1, appId: 5, verdict: "fails", app: "0.7.2", device: "quest", voter: VOTER }) }), env);
    const voter = rows()[0].voter;
    await ask("/console/api/change", { method: "POST", body: { env: "prod", appId: 5, voter, fixed: true, fixedIn: "0.9.0" } });
    assert.deepEqual([(await summary())[0].works, (await summary())[0].fails], [1, 0]);
    await worker.fetch(new Request(`${ORIGIN}/vote`, { method: "POST", body: JSON.stringify({ v: 1, appId: 5, verdict: "fails", app: "0.9.1", device: "quest", voter: VOTER }) }), env);
    assert.deepEqual([rows()[0].fixed, rows()[0].fixed_in], [null, null]);
    assert.equal((await summary())[0].fails, 1);
  });

  it("refuses a vote that does not exist, and values that are not exactly known", async () => {
    vote(5, "aaaaaaaaaaaa");
    const base = { env: "prod", appId: 5, voter: "aaaaaaaaaaaa" };
    assert.equal((await ask("/console/api/change", { method: "POST", body: { ...base, voter: "ffffffffffff", verdict: "works" } })).status, 404);
    assert.equal((await ask("/console/api/change", { method: "POST", body: { ...base, appId: 6, verdict: "works" } })).status, 404);
    const bad = [
      { ...base, voter: "short" }, { ...base, voter: "AAAAAAAAAAAA" }, { ...base, voter: "aaaaaaaaaaaa'; DROP TABLE votes; --" },
      { ...base, verdict: "maybe" }, { ...base, device: "toaster" }, { ...base, offline: 1 },
      { ...base, fixed: "yes" }, { ...base, fixed: true, fixedIn: "<script>" }, { ...base, fixed: true, fixedIn: "x".repeat(33) }, { ...base, fixed: true, fixedIn: 7 },
      { ...base, env: "votes" }, { ...base, appId: -1 },
    ];
    for (const body of bad) assert.equal((await ask("/console/api/change", { method: "POST", body })).status, 400, JSON.stringify(body));
    assert.deepEqual([rows()[0].verdict, rows()[0].fixed], ["fails", null]);
  });

  it("changes only the set that was asked", async () => {
    vote(5, "aaaaaaaaaaaa", { verdict: "fails" });
    db.prepare("INSERT INTO vote_history_test (app_id, voter, verdict, app, game, device, offline, updated) VALUES (5, 'aaaaaaaaaaaa', 'fails', '0.7.2', NULL, 'quest', 0, '2026-10-08')").run();
    await ask("/console/api/change", { method: "POST", body: { env: "test", appId: 5, voter: "aaaaaaaaaaaa", verdict: "works" } });
    assert.equal(rows("votes_test")[0].verdict, "works");
    assert.equal(rows()[0].verdict, "fails");
  });
});

describe("removing a vote", () => {
  it("removes that vote and no other", async () => {
    vote(5, "aaaaaaaaaaaa");
    vote(5, "bbbbbbbbbbbb");
    vote(6, "aaaaaaaaaaaa");
    const response = await ask("/console/api/remove", { method: "POST", body: { env: "prod", appId: 5, voter: "aaaaaaaaaaaa" } });
    assert.equal(response.status, 200);
    assert.deepEqual(rows().map((r) => [r.app_id, r.voter]), [[5, "bbbbbbbbbbbb"], [6, "aaaaaaaaaaaa"]]);
  });

  it("refuses a vote that is not there and values that are not exactly known", async () => {
    vote(5, "aaaaaaaaaaaa");
    assert.equal((await ask("/console/api/remove", { method: "POST", body: { env: "prod", appId: 5, voter: "ffffffffffff" } })).status, 404);
    for (const body of [{ env: "prod", appId: 5, voter: "x" }, { env: "prod", appId: 0, voter: "aaaaaaaaaaaa" }, { env: "other", appId: 5, voter: "aaaaaaaaaaaa" }, { appId: 5, voter: "aaaaaaaaaaaa" }]) {
      assert.equal((await ask("/console/api/remove", { method: "POST", body })).status, 400, JSON.stringify(body));
    }
    assert.equal(rows().length, 1);
  });
});

describe("a request that writes must come from the page", () => {
  const body = { env: "prod", appId: 7, device: "quest", verdict: "works" };

  it("refuses another origin, no origin, no header and a body that is not JSON, even with a good token", async () => {
    const refused = [
      { headers: { origin: "https://evil.example" }, page: false, ct: true, mark: true },
      { headers: {}, page: false, ct: true, mark: true },
      { headers: { origin: ORIGIN }, page: false, ct: true, mark: false },
      { headers: { origin: ORIGIN }, page: false, ct: false, mark: true },
    ];
    for (const { headers, ct, mark } of refused) {
      const all = { ...headers };
      if (ct) all["content-type"] = "application/json";
      if (mark) all["x-gameport-console"] = "1";
      const response = await ask("/console/api/add", { method: "POST", body, headers: all, page: false });
      assert.equal(response.status, 403, JSON.stringify(headers));
    }
    assert.deepEqual(rows(), []);
  });

  it("refuses a body that is too large or not an object", async () => {
    assert.equal((await ask("/console/api/add", { method: "POST", body: "x".repeat(5000) })).status, 413);
    assert.equal((await ask("/console/api/add", { method: "POST", body: "not json" })).status, 400);
    assert.equal((await ask("/console/api/add", { method: "POST", body: "[1]" })).status, 400);
    assert.equal((await ask("/console/api/add", { method: "POST", body: "null" })).status, 400);
    assert.equal((await ask("/console/api/add", { method: "GET" })).status, 405);
    assert.deepEqual(rows(), []);
  });
});

describe("the reports", () => {
  const ZIP = Buffer.from([0x50, 0x4b, 0x03, 0x04, 1, 2, 3, 250, 255]);
  const report = (table, appId, voter, day, device = "quest") =>
    db.prepare(`INSERT INTO ${table} (app_id, voter, app, device, size, data, updated) VALUES (?, ?, '0.7.4', ?, ?, ?, ?)`).run(appId, voter, device, ZIP.length, ZIP.toString("base64"), day);

  it("tells the device behind a report from the vote of the same player, with its name, or its kind and its code when the name is not known", async () => {
    vote(5, "aaaaaaaaaaaa");
    vote(5, "bbbbbbbbbbbb");
    db.prepare("UPDATE vote_history SET model = 'Quest 3', codename = 'eureka' WHERE voter = 'aaaaaaaaaaaa'").run();
    db.prepare("UPDATE vote_history SET model = 'ZZ-NOT-A-DEVICE' WHERE voter = 'bbbbbbbbbbbb'").run();
    report("reports", 5, "aaaaaaaaaaaa", "2026-10-08");
    report("reports", 5, "bbbbbbbbbbbb", "2026-10-09");
    report("reports", 5, "cccccccccccc", "2026-10-10");
    const { reports } = await (await ask("/console/api/reports?env=prod&appId=5")).json();
    const byDay = Object.fromEntries(reports.map((r) => [r.updated, [r.model, r.deviceName]]));
    assert.deepEqual(byDay["2026-10-08"], ["Quest 3", "Meta Quest 3"]);
    assert.deepEqual(byDay["2026-10-09"], ["ZZ-NOT-A-DEVICE", "Quest ZZ-NOT-A-DEVICE"]);
    assert.deepEqual(byDay["2026-10-10"], [null, null]);
  });

  it("names a player by what the developer wrote, else by the Discord name they typed, on every answer and report of theirs", async () => {
    vote(5, "aaaaaaaaaaaa");
    vote(5, "bbbbbbbbbbbb");
    vote(6, "aaaaaaaaaaaa");
    report("reports", 5, "aaaaaaaaaaaa", "2026-10-08");
    report("reports", 5, "bbbbbbbbbbbb", "2026-10-09");
    // The name is kept once per player: it shows on every game they answered, not on the one it was given with.
    db.prepare("INSERT INTO player_contacts (voter, discord, updated) VALUES ('aaaaaaaaaaaa', 'typed.by.player', '2026-10-08'), ('bbbbbbbbbbbb', 'typed.too', '2026-10-09')").run();
    db.prepare("INSERT INTO player_labels (voter, label, updated) VALUES ('bbbbbbbbbbbb', 'Mine', '2026-10-09')").run();
    // In the list of reports.
    const { reports } = await (await ask("/console/api/reports?env=prod&appId=5")).json();
    assert.deepEqual(Object.fromEntries(reports.map((r) => [r.voter, r.label])), { aaaaaaaaaaaa: "typed.by.player", bbbbbbbbbbbb: "Mine" });
    // In the votes of each game: the same names, the developer's first.
    const five = (await (await ask("/console/api/votes?env=prod&appId=5")).json()).votes;
    assert.deepEqual(Object.fromEntries(five.map((v) => [v.voter, v.label])), { aaaaaaaaaaaa: "typed.by.player", bbbbbbbbbbbb: "Mine" });
    const six = (await (await ask("/console/api/votes?env=prod&appId=6")).json()).votes;
    assert.deepEqual(six.map((v) => v.label), ["typed.by.player"]);
    // On the page of the player.
    assert.equal((await (await ask("/console/api/player?env=prod&voter=aaaaaaaaaaaa")).json()).label, "typed.by.player");
    assert.equal((await (await ask("/console/api/player?env=prod&voter=bbbbbbbbbbbb")).json()).label, "Mine");
  });

  it("lists the reports of a game, or the latest of every game, without the zips, newest first", async () => {
    report("reports", 5, "aaaaaaaaaaaa", "2026-10-08");
    report("reports", 5, "bbbbbbbbbbbb", "2026-10-10", "pico");
    report("reports", 6, "cccccccccccc", "2026-10-09");
    report("reports_test", 5, "dddddddddddd", "2026-10-11");
    const game = await (await ask("/console/api/reports?env=prod&appId=5")).json();
    assert.deepEqual(game.reports.map((r) => [r.appId, r.device, r.updated]), [[5, "pico", "2026-10-10"], [5, "quest", "2026-10-08"]]);
    assert.ok(game.reports.every((r) => r.size === ZIP.length && !("data" in r)));
    const all = await (await ask("/console/api/reports?env=prod")).json();
    assert.deepEqual(all.reports.map((r) => r.appId), [5, 6, 5]);
    assert.equal((await (await ask("/console/api/reports?env=test")).json()).reports.length, 1);
  });

  it("gives a large report back whole, put together from its parts", async () => {
    const size = 1_700_000;
    const zip = Buffer.alloc(size);
    for (let i = 0; i < size; i++) zip[i] = (i * 17 + (i >> 9)) & 255;
    zip.set([0x50, 0x4b, 0x03, 0x04]);
    const send = (path) => worker.fetch(new Request(`${ORIGIN}${path}?appId=5&app=0.9.1&device=pico&voter=${VOTER}`, { method: "POST", body: zip }), env);
    assert.equal((await send("/report")).status, 204);
    const id = db.prepare("SELECT id FROM reports").get().id;
    const answer = await ask(`/console/api/report?env=prod&id=${id}`);
    assert.equal(answer.status, 200);
    assert.deepEqual(Buffer.from(await answer.arrayBuffer()), zip);
    assert.equal((await ask(`/console/api/report?env=test&id=${id}`)).status, 404);
    // A large report is listed without its zip, like the others.
    const { reports } = await (await ask("/console/api/reports?env=prod")).json();
    assert.deepEqual([reports[0].size, "data" in reports[0]], [size, false]);
  });

  it("gives a report back as the zip file it is, byte for byte, named for its game", async () => {
    report("reports", 5, "aaaaaaaaaaaa", "2026-10-08");
    const [{ id }] = (await (await ask("/console/api/reports?env=prod&appId=5")).json()).reports;
    const response = await ask(`/console/api/report?env=prod&id=${id}`);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("content-type"), "application/zip");
    assert.equal(response.headers.get("content-disposition"), `attachment; filename="gameport-report-5-${id}.zip"`);
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), ZIP);
  });

  it("handles a report when its zip is taken, once, and keeps the first day", async () => {
    report("reports", 5, "aaaaaaaaaaaa", "2026-10-08");
    const row = () => db.prepare("SELECT id, handled FROM reports").get();
    const { id } = row();
    assert.equal(row().handled, null);
    assert.equal((await ask(`/console/api/report?env=prod&id=${id}`)).status, 200);
    assert.match(row().handled, /^\d{4}-\d{2}-\d{2}$/);
    db.prepare("UPDATE reports SET handled = '2026-10-09' WHERE id = ?").run(id);
    assert.equal((await ask(`/console/api/report?env=prod&id=${id}`)).status, 200);
    assert.equal(row().handled, "2026-10-09");
    // A report that is not there is not handled by asking for it.
    assert.equal((await ask("/console/api/report?env=prod&id=999")).status, 404);
  });

  it("reads the set that was asked, and refuses what is not exactly known", async () => {
    report("reports", 5, "aaaaaaaaaaaa", "2026-10-08");
    assert.equal((await ask("/console/api/report?env=test&id=1")).status, 404);
    for (const query of ["env=reports&id=1", "id=1", "env=prod", "env=prod&id=0", "env=prod&id=x", "env=prod&id=1.5"]) {
      assert.equal((await ask(`/console/api/report?${query}`)).status, 400, query);
    }
    for (const query of ["env=reports", "env=prod&appId=0", "env=prod&appId=x"]) {
      assert.equal((await ask(`/console/api/reports?${query}`)).status, 400, query);
    }
    assert.equal((await ask("/console/api/report?env=prod&id=1", { method: "POST" })).status, 405);
  });

  it("needs the token like the rest of the console", async () => {
    report("reports", 5, "aaaaaaaaaaaa", "2026-10-08");
    assert.equal((await ask("/console/api/reports?env=prod", { jwt: null })).status, 404);
    assert.equal((await ask("/console/api/report?env=prod&id=1", { jwt: null })).status, 404);
  });
});

describe("the reports and the libraries in the console", () => {
  const ZIP = Buffer.from([0x50, 0x4b, 0x03, 0x04, 1, 2, 3, 250, 255]);
  const daysAgo = (days) => new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
  const zip = (table, appId, voter, day) =>
    db.prepare(`INSERT INTO ${table} (app_id, voter, app, device, size, data, updated) VALUES (?, ?, '0.9.5', 'pico', ?, ?, ?)`).run(appId, voter, ZIP.length, ZIP.toString("base64"), day);
  const list = async (query = "env=prod") => (await ask(`/console/api/reports?${query}`)).json();
  const post = (path, body) => ask(`/console/api/${path}`, { method: "POST", body });

  it("lists the libraries with the reports, each line saying its kind, with the Discord name of the player", async () => {
    zip("reports", 5, "aaaaaaaaaaaa", daysAgo(3));
    zip("libraries", 5, "aaaaaaaaaaaa", daysAgo(1));
    db.prepare("INSERT INTO player_contacts (voter, discord, updated) VALUES ('aaaaaaaaaaaa', 'some.player', '2026-11-01')").run();
    const { reports, unhandled, waiting, total } = await list();
    assert.deepEqual(reports.map((r) => [r.kind, r.label]), [["libraries", "some.player"], ["report", "some.player"]]);
    assert.deepEqual([unhandled, waiting, total], [2, { 5: 2 }, 2]);
    assert.equal((await list("env=test")).reports.length, 0);
  });

  it("gives the list a page at a time, and says whether more follow", async () => {
    for (let i = 0; i < 7; i++) zip("reports", 100 + i, `${String(i).repeat(12)}`, daysAgo(i));
    const first = await list("env=prod&limit=3");
    assert.deepEqual([first.reports.map((r) => r.appId), first.total, first.hasMore], [[100, 101, 102], 7, true]);
    const last = await list("env=prod&limit=3&offset=6");
    assert.deepEqual([last.reports.map((r) => r.appId), last.hasMore], [[106], false]);
    // Every report, however many: the page is 50 by default and 200 at most.
    assert.equal((await list("env=prod&limit=100000")).reports.length, 7);
  });

  it("gives the libraries back as a zip file named for them, and marks them as handled on their own table", async () => {
    zip("reports", 5, "aaaaaaaaaaaa", daysAgo(1));
    zip("libraries", 5, "bbbbbbbbbbbb", daysAgo(1));
    const lib = (await list()).reports.find((r) => r.kind === "libraries");
    const answer = await ask(`/console/api/report?env=prod&kind=libraries&id=${lib.id}`);
    assert.equal(answer.headers.get("content-disposition"), `attachment; filename="gameport-libraries-5-${lib.id}.zip"`);
    assert.deepEqual(Buffer.from(await answer.arrayBuffer()), ZIP);
    assert.equal((await post("report-handled", { env: "prod", kind: "libraries", id: lib.id, handled: true })).status, 200);
    const after = await list();
    assert.deepEqual(after.reports.map((r) => [r.kind, r.handled !== null]).sort(), [["libraries", true], ["report", false]]);
    assert.equal(after.unhandled, 1);
    assert.equal((await ask("/console/api/report?env=prod&kind=other&id=1")).status, 400);
  });

  it("removes one report, or one set of libraries, with the parts of its zip, and nothing else", async () => {
    zip("reports", 5, "aaaaaaaaaaaa", daysAgo(1));
    zip("reports", 6, "bbbbbbbbbbbb", daysAgo(1));
    zip("libraries", 5, "aaaaaaaaaaaa", daysAgo(1));
    db.prepare("INSERT INTO report_parts (report_id, seq, data) VALUES (1, 0, 'UEsDBA==')").run();
    db.prepare("INSERT INTO library_parts (report_id, seq, data) VALUES (1, 0, 'UEsDBA==')").run();
    assert.equal((await post("report-remove", { env: "prod", id: 1 })).status, 200);
    assert.deepEqual(db.prepare("SELECT id FROM reports").all().map((r) => r.id), [2]);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM report_parts").get().n, 0);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM libraries").get().n, 1);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM library_parts").get().n, 1);
    assert.equal((await post("report-remove", { env: "prod", kind: "libraries", id: 1 })).status, 200);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM libraries").get().n, 0);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM library_parts").get().n, 0);
    assert.equal((await post("report-remove", { env: "prod", id: 1 })).status, 404);
    assert.equal((await post("report-remove", { env: "prod", kind: "x", id: 2 })).status, 400);
    assert.equal((await post("report-remove", { env: "prod", id: 0 })).status, 400);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM reports").get().n, 1);
  });

  it("needs a request from the console page to remove anything, like every other change", async () => {
    zip("reports", 5, "aaaaaaaaaaaa", daysAgo(1));
    assert.equal((await ask("/console/api/report-remove", { method: "POST", body: { env: "prod", id: 1 }, page: false })).status, 403);
    assert.equal((await ask("/console/api/report-remove", { method: "POST", body: { env: "prod", id: 1 }, jwt: null })).status, 404);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM reports").get().n, 1);
  });

  it("counts what a clearing would remove before it removes it, then removes the reports and libraries older than the age, with their parts, in that set only", async () => {
    zip("reports", 1, "aaaaaaaaaaaa", daysAgo(10));
    zip("reports", 2, "bbbbbbbbbbbb", daysAgo(5));
    zip("libraries", 3, "cccccccccccc", daysAgo(8));
    zip("libraries", 4, "dddddddddddd", daysAgo(2));
    zip("reports_test", 1, "aaaaaaaaaaaa", daysAgo(40));
    db.prepare("INSERT INTO report_parts (report_id, seq, data) VALUES (1, 0, 'UEsDBA==')").run();
    db.prepare("INSERT INTO library_parts (report_id, seq, data) VALUES (1, 0, 'UEsDBA==')").run();
    db.prepare("INSERT INTO library_parts (report_id, seq, data) VALUES (2, 0, 'UEsDBA==')").run();
    const counted = await (await post("reports-purge", { env: "prod", days: 7 })).json();
    assert.deepEqual([counted.count, counted.removed], [2, false]);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM reports").get().n, 2);
    const done = await (await post("reports-purge", { env: "prod", days: 7, confirm: true })).json();
    assert.deepEqual([done.count, done.removed], [2, true]);
    assert.deepEqual(db.prepare("SELECT app_id FROM reports").all().map((r) => r.app_id), [2]);
    assert.deepEqual(db.prepare("SELECT app_id FROM libraries").all().map((r) => r.app_id), [4]);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM report_parts").get().n, 0);
    assert.deepEqual(db.prepare("SELECT report_id FROM library_parts").all().map((r) => r.report_id), [2]);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM reports_test").get().n, 1);
    assert.equal((await (await post("reports-purge", { env: "prod", days: 14, confirm: true })).json()).count, 0);
    assert.equal((await (await post("reports-purge", { env: "test", days: 30, confirm: true })).json()).count, 1);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM reports_test").get().n, 0);
  });

  it("clears only the ages it offers, and a report of that very day stays", async () => {
    zip("reports", 1, "aaaaaaaaaaaa", daysAgo(7));
    for (const days of [0, 1, 3, 15, "7", null]) assert.equal((await post("reports-purge", { env: "prod", days, confirm: true })).status, 400, String(days));
    assert.equal((await (await post("reports-purge", { env: "prod", days: 7, confirm: true })).json()).count, 0);
    assert.equal((await post("reports-purge", { env: "other", days: 7 })).status, 400);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM reports").get().n, 1);
  });

  it("still lists the reports, counts and clears them on a database that has not had the migration of the libraries", async () => {
    db.exec("DROP TABLE libraries; DROP TABLE libraries_test; DROP TABLE library_parts; DROP TABLE library_parts_test;");
    zip("reports", 1, "aaaaaaaaaaaa", daysAgo(20));
    zip("reports", 2, "bbbbbbbbbbbb", daysAgo(1));
    const answer = await list();
    assert.deepEqual([answer.reports.map((r) => r.kind), answer.total, answer.unhandled], [["report", "report"], 2, 2]);
    assert.equal((await (await post("reports-purge", { env: "prod", days: 14, confirm: true })).json()).count, 1);
    assert.deepEqual(db.prepare("SELECT app_id FROM reports").all().map((r) => r.app_id), [2]);
  });
});

describe("the state of the report in the console", () => {
  it("gives the state of the report with each vote, and on the page of the player", async () => {
    vote(5, "aaaaaaaaaaaa");
    db.prepare("UPDATE vote_history SET report_state = 'waiting' WHERE voter = 'aaaaaaaaaaaa'").run();
    vote(5, "bbbbbbbbbbbb");
    const votes = (await (await ask("/console/api/votes?env=prod&appId=5")).json()).votes;
    assert.deepEqual(Object.fromEntries(votes.map((v) => [v.voter, v.reportState])), { aaaaaaaaaaaa: "waiting", bbbbbbbbbbbb: null });
    const player = await (await ask("/console/api/player?env=prod&voter=aaaaaaaaaaaa")).json();
    assert.equal(player.votes[0].reportState, "waiting");
  });
});

describe("the copy of the production data into the test set", () => {
  const copy = (environment = "test") => ask("/console/api/copy-to-test", { method: "POST", body: { env: environment } });
  const count = (table) => db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n;

  it("adds what production holds, keeps what the test set had, and adds nothing the second time", async () => {
    const vote = (table, voter, verdict) => db.prepare(`INSERT INTO ${table} (app_id, voter, verdict, app, device, updated) VALUES (5, ?, ?, '0.9.6', 'quest', '2026-12-07')`).run(voter, verdict);
    vote("vote_history", "aaaaaaaaaaaa", "works");
    vote("vote_history", "aaaaaaaaaaaa", "fails");
    vote("vote_history_test", "bbbbbbbbbbbb", "works");
    db.prepare("INSERT INTO game_defaults (app_id, setting, value, updated) VALUES (5, 'controls', 'frame', '2026-12-07')").run();
    db.prepare("INSERT INTO game_defaults_test (app_id, setting, value, updated) VALUES (5, 'controls', 'touch', '2026-12-01')").run();
    db.prepare("INSERT INTO reports (id, app_id, voter, app, device, size, data, updated) VALUES (40, 5, 'aaaaaaaaaaaa', '0.9.6', 'quest', 3, 'eA==', '2026-12-07')").run();
    db.prepare("INSERT INTO report_parts (report_id, seq, data) VALUES (40, 1, 'eQ==')").run();
    const first = await (await copy()).json();
    assert.deepEqual(first.skipped, []);
    assert.equal(count("vote_history_test"), 3);
    // An answer renewed in production since, and a player the test set already answers for, add nothing.
    db.prepare("UPDATE vote_history SET updated = '2026-12-08' WHERE voter = 'aaaaaaaaaaaa'").run();
    vote("vote_history", "bbbbbbbbbbbb", "fails");
    await copy();
    assert.equal(count("vote_history_test"), 3);
    assert.equal(db.prepare("SELECT verdict FROM votes_test WHERE voter = 'bbbbbbbbbbbb'").get().verdict, "works");
    assert.equal(db.prepare("SELECT value FROM game_defaults_test").get().value, "touch");
    assert.equal(count("reports_test"), 0);
    await copy();
    assert.equal(count("vote_history_test"), 3);
    assert.equal(count("report_parts_test"), 0);
    assert.equal(count("vote_history"), 3);
  });

  it("writes into the test set only", async () => {
    assert.equal((await copy("prod")).status, 400);
  });
});

describe("the measured runs of the console", () => {
  it("gives every measured answer with its headset and the latest run of its player, and no player", async () => {
    const answer = (voter, held) => db.prepare("INSERT INTO vote_history (app_id, voter, verdict, app, game, device, updated, perf_seconds, perf_held, perf_target) VALUES (5, ?, 'works', '0.9.7', '1', 'quest', '2026-12-07', 600, ?, 90)").run(voter, held);
    answer("aaaaaaaaaaaa", 540);
    answer("bbbbbbbbbbbb", 300);
    const run = (percent) => db.prepare("INSERT INTO run_figures (app_id, voter, voted_at, verdict, app, device, size_mode, size_percent) VALUES (5, 'aaaaaaaaaaaa', '2026-12-07T10:00:00Z', 'works', '0.9.7', 'quest', 'custom', ?)").run(percent);
    run(70);
    run(80);
    const response = await ask("/console/api/performance?env=prod");
    const text = await response.text();
    assert.ok(!text.includes("aaaaaaaaaaaa"));
    const { lines } = JSON.parse(text);
    assert.deepEqual(lines.map((l) => [l.perfHeld, l.run?.sizePercent ?? null]).sort(), [[300, null], [540, 80]]);
    assert.equal((await ask("/console/api/performance?env=nope")).status, 400);
    assert.equal((await ask("/console/prod/performance")).status, 200);
    // The device_resolutions.json file goes with them, for the page to read.
    assert.equal(typeof JSON.parse(text).resolutions, "object");
  });

  it("reads the image of a run against the size its device recommends with nothing touching it, not against its own recommendation", async () => {
    const html = await (await ask("/console")).text();
    const script = html.match(/<script[^>]*>([\s\S]*?)<\/script>/g).map((tag) => tag.replace(/<\/?script[^>]*>/g, "")).join("\n");
    const grab = (name) => {
      const start = script.indexOf(`function ${name}(`);
      let depth = 0;
      let end = script.indexOf("{", start);
      for (; end < script.length; end++) {
        if (script[end] === "{") depth++;
        else if (script[end] === "}" && --depth === 0) break;
      }
      return script.slice(start, end + 1);
    };
    const context = { LANG: "en", perfFile: {} };
    vm.createContext(context);
    vm.runInContext(["perfReferences", "sizeOf", "readSize", "readDrawn", "screenShare"].map(grab).join("\n") + "\nvar perfRefs = {};", context);
    const line = (deviceName, mode, w, h, recW, recH) => ({ deviceName, run: { sizeMode: mode, drawnW: w, drawnH: h, recommendedW: recW, recommendedH: recH } });
    const lines = [line("Quest 3", "default", 1680, 1760, 1680, 1760), line("Quest 3", "default", 1680, 1760, 1680, 1760), line("Quest 3", "default", 1200, 1300, 1680, 1760), line("Quest 3S", "default", 1680, 1760, 1680, 1760)];
    context.perfRefs = context.perfReferences(lines, {});
    assert.deepEqual(JSON.parse(JSON.stringify(context.perfRefs["Quest 3"])), { w: 1680, h: 1760, runs: 3, of: 3, source: "runs" });
    const size = (device, mode, recW, recH) => JSON.parse(JSON.stringify(context.sizeOf({ sizeMode: mode, recommendedW: recW, recommendedH: recH }, device)));
    // The optimizer raised what the system recommends: the image is not the original, by how much it says.
    assert.equal(size("Quest 3S", "optimizer", 2184, 2288).mode, "optimizer");
    assert.equal(size("Quest 3S", "optimizer", 2184, 2288).percent, 130);
    // An optimizer that is there and left the recommendation as it was: unchanged, with the optimizer told apart.
    assert.deepEqual([size("Quest 3", "optimizer", 1680, 1760).mode, size("Quest 3", "optimizer", 1680, 1760).optimizerActive], ["default", true]);
    // Nothing declared, but the system recommends another size.
    assert.equal(size("Quest 3", "default", 1440, 1584).mode, "modified");
    // No reference for the device: an optimizer cannot be judged, and a size chosen stays as chosen.
    assert.equal(size("Pico 4", "optimizer", 2160, 2160).mode, "unverified");
    assert.equal(context.sizeOf({ sizeMode: "custom", sizePercent: 140 }, "Pico 4").percent, 140);
    // A size chosen is the original only when the size given is the one advised, whatever the figure of the player.
    const chosen = (percent, given, advised, device = "Pico 4") => { const s = context.sizeOf({ sizeMode: "custom", sizePercent: percent, givenW: given, givenH: given, recommendedW: advised, recommendedH: advised }, device); return [s.mode, s.percent]; };
    assert.deepEqual(chosen(100, 2160, 1504), ["custom", 100]);
    assert.deepEqual(chosen(100, 2160, 1920), ["custom", 100]);
    assert.deepEqual(chosen(80, 1728, 1920), ["custom", 80]);
    assert.deepEqual(chosen(70, 1512, 1504), ["default", 0]);
    assert.deepEqual(chosen(100, undefined, 1504), ["custom", 100], "a run that does not say the size given is not taken for the original");
    // The size advised by a system that left the default of the device reads the same whether the answer declares a choice or not.
    assert.deepEqual(chosen(70, 1400, 1400, "Quest 3"), ["modified", 85]);
    assert.deepEqual([context.sizeOf({ sizeMode: "default", givenW: 1400, givenH: 1400, recommendedW: 1400, recommendedH: 1400 }, "Quest 3")].map((s) => [s.mode, s.percent]), [["modified", 85]]);
    // The size given decides, whatever the answer declares: on a known screen its share is read from it, and one that is no step of the app has none.
    context.perfFile = JSON.parse(readFileSync(new URL("./device_resolutions.json", import.meta.url), "utf8"));
    const used = (device, run) => { const s = context.sizeOf(run, device); return [s.mode, s.percent, s.way, s.optimizerActive]; };
    const quest2 = { givenW: 3664, givenH: 3840, recommendedW: 1440, recommendedH: 1584 };
    for (const mode of ["default", "custom", undefined]) assert.deepEqual(used("Meta Quest 2", { ...quest2, sizeMode: mode, sizePercent: 100 }), ["custom", 200, 1, false]);
    assert.deepEqual(used("Meta Quest 2", { ...quest2, sizeMode: "optimizer" }), ["custom", 200, 1, true]);
    assert.deepEqual(used("Meta Quest 2", { ...quest2, givenW: 3000, givenH: 3100, sizeMode: "default" }), ["custom", 0, 1, false]);
    assert.deepEqual(used("Unnamed", { ...quest2, sizeMode: "default" }), ["custom", 0, 1, false]);
    assert.deepEqual(used("Meta Quest 3S", { sizeMode: "custom", sizePercent: 50, givenW: 916, givenH: 960, recommendedW: 1680, recommendedH: 1760 }), ["custom", 50, -1, false]);
    assert.deepEqual(used("Meta Quest 2", { sizeMode: "default", recommendedW: 1440, recommendedH: 1584 }), ["default", 0, null, false]);
    context.perfFile = {};
    // The file wins over the runs.
    const refs = JSON.parse(JSON.stringify(context.perfReferences(lines, { "Quest 3": { width: 1800, height: 1900 }, "Pico 4": { width: 2160, height: 2160 } })));
    assert.deepEqual([refs["Quest 3"].w, refs["Quest 3"].source, refs["Pico 4"].h], [1800, "file", 2160]);
  });
});

describe("what the developer tells the app about a game", () => {
  it("describes a workaround, switches it on by family and publishes both, keeping what was there", async () => {
    const post = (path, body) => ask(`/console/api/${path}`, { method: "POST", body: { env: "prod", ...body } });
    const words = { id: "presence", name_en: "Hands", name_fr: "Mains", text_en: "For a game.", text_fr: "Pour un jeu." };
    assert.equal((await post("game-workaround-set", { appId: 10, id: "presence", family: "meta", on: true })).status, 400);
    assert.equal((await post("workaround-save", { ...words, id: "Not An Id" })).status, 400);
    assert.equal((await post("workaround-save", { ...words, text_fr: "" })).status, 400);
    assert.equal((await post("workaround-save", words)).status, 200);
    assert.equal((await post("game-workaround-set", { appId: 10, id: "presence", family: "tv", on: true })).status, 400);
    assert.equal((await post("game-workaround-set", { appId: 10, id: "presence", family: "meta", on: true })).status, 200);
    await post("game-default-set", { appId: 10, setting: "passthrough", value: "on" });
    const published = await (await worker.fetch(new Request(`${ORIGIN}/game-defaults`), env)).json();
    assert.deepEqual(published, { v: 1, workarounds: { presence: { name_en: "Hands", name_fr: "Mains", text_en: "For a game.", text_fr: "Pour un jeu." } }, games: { 10: { passthrough: "on", workarounds_meta: "presence" } } });
    assert.equal((await (await worker.fetch(new Request(`${ORIGIN}/test/game-defaults`), env)).json()).workarounds, undefined);
    assert.equal((await post("workaround-remove", { id: "presence" })).status, 200);
    assert.deepEqual(await (await worker.fetch(new Request(`${ORIGIN}/game-defaults`), env)).json(), { v: 1, games: { 10: { passthrough: "on" } } });
  });

  const setDefault = (body) => ask("/console/api/game-default-set", { method: "POST", body: { env: "prod", appId: 804530, setting: "passthrough", value: "on", ...body } });
  const publicList = async (path = "/game-defaults") => (await worker.fetch(new Request(`${ORIGIN}${path}`), env));

  it("gives a game a setting, which the public route then publishes for everyone, with ids and words only", async () => {
    assert.equal((await setDefault({})).status, 200);
    assert.deepEqual(db.prepare("SELECT app_id, setting, value FROM game_defaults").all().map((r) => ({ ...r })), [{ app_id: 804530, setting: "passthrough", value: "on" }]);
    const answer = await publicList();
    assert.equal(answer.status, 200);
    assert.equal(answer.headers.get("cache-control"), "public, max-age=300");
    assert.deepEqual(await answer.json(), { v: 1, games: { 804530: { passthrough: "on" } } });
  });

  it("changes nothing when the same setting is given twice, lists every game, and takes a setting away with a null value", async () => {
    await setDefault({});
    await setDefault({});
    await setDefault({ appId: 3748900 });
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM game_defaults").get().n, 2);
    const listed = await (await ask("/console/api/game-defaults?env=prod")).json();
    assert.deepEqual(listed.games.map((g) => [g.appId, g.setting, g.value]), [[804530, "passthrough", "on"], [3748900, "passthrough", "on"]]);
    assert.deepEqual(listed.settings, { passthrough: ["on"], launch_args: "text", controls: ["frame", "touch"], wanted_files: "text", gpu_driver: "text", mapping_quest: "text", mapping_pico: "text", official_client: ["off"] });
    assert.equal((await setDefault({ value: null })).status, 200);
    assert.deepEqual(Object.keys((await (await publicList()).json()).games), ["3748900"]);
  });

  it("pauses the official Steam client for one game or for every game, and can only turn it off", async () => {
    const pause = (appId, value) => setDefault({ appId, setting: "official_client", value });
    for (const value of ["on", "", "force", true]) for (const appId of [0, 804530]) assert.equal((await pause(appId, value)).status, 400);
    assert.deepEqual(await (await publicList()).json(), { v: 1, games: {} });
    assert.equal((await pause(804530, "off")).status, 200);
    assert.deepEqual(await (await publicList()).json(), { v: 1, games: { 804530: { official_client: "off" } } });
    assert.equal((await pause(0, "off")).status, 200);
    // For every game, it stands beside the games: an app from before it finds no game it does not know.
    assert.deepEqual(await (await publicList()).json(), { v: 1, official_client: "off", games: { 804530: { official_client: "off" } } });
    assert.equal((await (await publicList("/test/game-defaults")).json()).official_client, undefined);
    assert.equal((await pause(0, null)).status, 200);
    assert.equal((await pause(804530, null)).status, 200);
    assert.deepEqual(await (await publicList()).json(), { v: 1, games: {} });
    // No other setting can be given to every game.
    assert.equal((await setDefault({ appId: 0 })).status, 400);
    assert.equal((await setDefault({ appId: 0, setting: "launch_args", value: "-a" })).status, 400);
  });

  it("shows the failures of the official Steam client to the developer only", async () => {
    const answer = await ask("/console/api/official-client?env=prod");
    assert.deepEqual([answer.status, await answer.json()], [200, { days: 7, failures: [] }]);
    assert.equal((await ask("/console/api/official-client?env=prod", { method: "POST", body: {} })).status, 405);
    assert.notEqual((await worker.fetch(new Request(`${ORIGIN}/console/api/official-client?env=prod`), env)).status, 200);
  });

  it("asks the players for files by their names, and refuses anything that is not a list of names", async () => {
    assert.equal((await setDefault({ setting: "wanted_files", value: "libUnreal.so,classes.dex" })).status, 200);
    assert.deepEqual((await (await publicList()).json()).games, { 804530: { wanted_files: "libUnreal.so,classes.dex" } });
    for (const value of ["", ",", "a,,b", "../x", "lib/a.so", "a b", "x".repeat(401)]) assert.equal((await setDefault({ setting: "wanted_files", value })).status, 400, value);
  });

  it("takes the graphics driver rules of a game, and refuses anything else", async () => {
    const value = "A9210=turnip-26.3.0-r9;meta=device;Quest 3=turnip-26.3.0-r9";
    assert.equal((await setDefault({ setting: "gpu_driver", value })).status, 200);
    assert.deepEqual((await (await publicList()).json()).games, { 804530: { gpu_driver: value } });
    for (const bad of ["", "turnip", "pico=", "=device", "pico=Turnip", "pico=device;", "pico=a/b", "a".repeat(401)]) assert.equal((await setDefault({ setting: "gpu_driver", value: bad })).status, 400, bad);
  });

  it("names the controls of a game, refusing a word it does not know", async () => {
    assert.equal((await setDefault({ setting: "controls", value: "frame" })).status, 200);
    assert.equal((await setDefault({ setting: "controls", value: "banana" })).status, 400);
    assert.deepEqual((await (await publicList()).json()).games, { 804530: { controls: "frame" } });
    assert.equal((await setDefault({ setting: "controls", value: null })).status, 200);
    assert.deepEqual((await (await publicList()).json()).games, {});
  });

  it("names the default mapping of a family: a preset or links, nothing else", async () => {
    const set = (value) => setDefault({ setting: "mapping_pico", value });
    assert.equal((await set("faces")).status, 200);
    assert.equal((await set("right:a>right:b;left:view>none")).status, 200);
    for (const bad of ["auto", "banana", "right:a=right:b", 3]) assert.equal((await set(bad)).status, 400, JSON.stringify(bad));
    assert.deepEqual((await (await publicList()).json()).games, { 804530: { mapping_pico: "right:a>right:b;left:view>none" } });
  });

  it("gives a game the arguments to start it with, tidied, an empty text for none at all, beside its other settings", async () => {
    const args = (value, extra = {}) => setDefault({ setting: "launch_args", value, ...extra });
    await setDefault({});
    assert.equal((await args("  -vrmode   oculus ")).status, 200);
    assert.equal((await args("", { appId: 5 })).status, 200);
    assert.deepEqual((await (await publicList()).json()).games, { 5: { launch_args: "" }, 804530: { launch_args: "-vrmode oculus", passthrough: "on" } });
    assert.equal((await args(null)).status, 200);
    assert.deepEqual((await (await publicList()).json()).games, { 5: { launch_args: "" }, 804530: { passthrough: "on" } });
    for (const bad of ["custom", " custom ", "-vr\n-dx11", "-vr\n", "-cp \"x\"", "a;b", "x".repeat(121), 1, true, [], {}]) {
      assert.equal((await args(bad)).status, 400, JSON.stringify(bad));
    }
    assert.deepEqual((await (await publicList()).json()).games, { 5: { launch_args: "" }, 804530: { passthrough: "on" } });
  });

  it("refuses in the developer's arguments a path and the flags that load code or data, which an answer may still report", async () => {
    const refused = ["/", "-logFile /x", "-a=b/c", "-xrsdk-pre-init-library", "-xrsdk-pre-init-library x", "-vr -dataFolder x", "-DATAFOLDER=x", "--dataFolder", "-overrideMonoSearchPath=x", "-monoprofiler:log", "-MonoProfiler x -vr"];
    for (const value of refused) assert.equal((await setDefault({ setting: "launch_args", value })).status, 400, value);
    for (const [i, value] of refused.entries()) db.prepare("INSERT INTO game_defaults (app_id, setting, value, updated) VALUES (?, 'launch_args', ?, '2026-12-05')").run(100 + i, value);
    assert.deepEqual((await (await publicList()).json()).games, {});
    assert.equal((await setDefault({ setting: "launch_args", value: "-dataFolderX -my-monoProfiler dataFolder" })).status, 200);
    const voted = await worker.fetch(new Request(`${ORIGIN}/vote`, { method: "POST", body: JSON.stringify({ v: 1, appId: 5, verdict: "works", app: "0.9.6", device: "quest", voter: VOTER, launch: { args: "-dataFolder a/b", source: "steam" } }) }), env);
    assert.equal(voted.status, 204);
    assert.equal(db.prepare("SELECT args FROM vote_launch").get().args, "-dataFolder a/b");
  });

  it("never publishes arguments that are not in the strict form", async () => {
    db.prepare("INSERT INTO game_defaults (app_id, setting, value, updated) VALUES (1, 'launch_args', ' -vr', '2026-12-05'), (2, 'launch_args', 'a;b', '2026-12-05'), (3, 'launch_args', 'custom', '2026-12-05'), (4, 'launch_args', '-vr=oculus', '2026-12-05')").run();
    assert.deepEqual((await (await publicList()).json()).games, { 4: { launch_args: "-vr=oculus" } });
  });

  it("keeps the real set and the test set apart, each on its own public route", async () => {
    await setDefault({ env: "test", appId: 5 });
    assert.deepEqual((await (await publicList()).json()).games, {});
    assert.deepEqual((await (await publicList("/test/game-defaults")).json()).games, { 5: { passthrough: "on" } });
    assert.deepEqual((await (await ask("/console/api/game-defaults?env=test")).json()).games.map((g) => g.appId), [5]);
    assert.deepEqual((await (await ask("/console/api/game-defaults?env=prod")).json()).games, []);
  });

  it("refuses a setting, a value or a game that is not one, and a set that is not one", async () => {
    for (const bad of [{ setting: "recenter" }, { setting: "__proto__" }, { setting: "constructor" }, { value: "off" }, { value: 1 }, { value: "" }, { appId: 0 }, { appId: "804530" }, { appId: 3000000000 }]) {
      assert.equal((await setDefault(bad)).status, 400, JSON.stringify(bad));
    }
    assert.equal((await setDefault({ env: "votes" })).status, 400);
    assert.equal((await ask("/console/api/game-defaults?env=votes")).status, 400);
    assert.deepEqual(db.prepare("SELECT * FROM game_defaults").all(), []);
  });

  it("publishes only what this version knows, so a value written by a later one is never given to the app", async () => {
    db.prepare("INSERT INTO game_defaults (app_id, setting, value, updated) VALUES (1, 'passthrough', 'maybe', '2026-10-28'), (2, 'future_setting', 'on', '2026-10-28'), (3, 'passthrough', 'on', '2026-10-28')").run();
    assert.deepEqual((await (await publicList()).json()).games, { 3: { passthrough: "on" } });
  });

  it("answers GET only on the public route, needs the page for a write, and serves the page of the list", async () => {
    assert.equal((await worker.fetch(new Request(`${ORIGIN}/game-defaults`, { method: "POST", body: "{}" }), env)).status, 405);
    assert.equal((await ask("/console/api/game-default-set", { method: "POST", body: { env: "prod", appId: 1, setting: "passthrough", value: "on" }, page: false })).status, 403);
    assert.equal((await ask("/console/prod/defaults")).status, 200);
    assert.equal((await ask("/console/test/defaults")).status, 200);
  });

  it("is added by its migration to a database that lacks the tables, and the migration runs twice without harm", () => {
    const old = new DatabaseSync(":memory:");
    old.exec(readFileSync(new URL("./schema.sql", import.meta.url), "utf8").replace(/CREATE TABLE IF NOT EXISTS game_defaults(_test)?[^;]*;/g, ""));
    assert.equal(old.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE name LIKE 'game_defaults%'").get().n, 0);
    for (let i = 0; i < 2; i++) old.exec(readFileSync(new URL("./migrations/0018_game_defaults.sql", import.meta.url), "utf8"));
    assert.equal(old.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE name LIKE 'game_defaults%'").get().n, 2);
  });
});

describe("the players", () => {
  const ZIP = Buffer.from([0x50, 0x4b, 0x03, 0x04, 1, 2, 3, 250, 255]);
  const report = (table, appId, voter, day) =>
    db.prepare(`INSERT INTO ${table} (app_id, voter, app, device, size, data, updated) VALUES (?, ?, '0.9.1', 'pico', ?, ?, ?)`).run(appId, voter, ZIP.length, ZIP.toString("base64"), day);
  const label = (voter, text, env = "prod") => ask("/console/api/player-label", { method: "POST", body: { env, voter, label: text } });

  it("gives everything one player sent: their answers on every game, their reports and the device behind each", async () => {
    vote(5, "aaaaaaaaaaaa", { device: "pico" });
    vote(6, "aaaaaaaaaaaa", { verdict: "works", device: "pico" });
    vote(5, "bbbbbbbbbbbb");
    db.prepare("UPDATE vote_history SET model = 'A92Y0', codename = 'sparrow' WHERE voter = 'aaaaaaaaaaaa'").run();
    report("reports", 5, "aaaaaaaaaaaa", "2026-10-09");
    report("reports", 5, "bbbbbbbbbbbb", "2026-10-09");
    const answer = await (await ask("/console/api/player?env=prod&voter=aaaaaaaaaaaa")).json();
    assert.equal(answer.voter, "aaaaaaaaaaaa");
    assert.equal(answer.label, null);
    assert.deepEqual(answer.votes.map((v) => [v.appId, v.verdict, v.deviceName]).sort(), [[5, "fails", "Pico 4 Ultra"], [6, "works", "Pico 4 Ultra"]]);
    assert.deepEqual(answer.reports.map((r) => [r.appId, r.voter, r.deviceName]), [[5, "aaaaaaaaaaaa", "Pico 4 Ultra"]]);
    assert.ok(answer.reports.every((r) => !("data" in r)));
  });

  it("lists the players that have a name, by name, with their devices, the games they answered, how those split and their reports", async () => {
    vote(5, "aaaaaaaaaaaa", { verdict: "works", device: "pico" });
    vote(6, "aaaaaaaaaaaa", { verdict: "fails", device: "pico" });
    vote(5, "bbbbbbbbbbbb", { verdict: "works", device: "pico" });
    vote(5, "cccccccccccc", { verdict: "works", device: "pico" });
    db.prepare("UPDATE vote_history SET model = 'A92Y0', codename = 'sparrow' WHERE voter = 'aaaaaaaaaaaa'").run();
    report("reports", 5, "aaaaaaaaaaaa", "2026-10-09");
    // Two have a name (the Discord name typed, and the developer's own); the third has none and is not listed.
    db.prepare("INSERT INTO player_contacts (voter, discord, updated) VALUES ('aaaaaaaaaaaa', 'zed.typed', '2026-10-08')").run();
    db.prepare("INSERT INTO player_labels (voter, label, updated) VALUES ('bbbbbbbbbbbb', 'Alice', '2026-10-09')").run();
    const { players } = await (await ask("/console/api/players?env=prod")).json();
    assert.deepEqual(players.map((p) => p.label), ["Alice", "zed.typed"]);
    const zed = players[1];
    assert.equal(zed.voter, "aaaaaaaaaaaa");
    assert.deepEqual([zed.games, zed.works, zed.fails, zed.offline_only, zed.reports], [2, 1, 1, 0, 1]);
    assert.deepEqual(zed.devices, ["Pico 4 Ultra"]);
    assert.equal(players[0].reports, 0);
    // The test set has none of them.
    assert.deepEqual((await (await ask("/console/api/players?env=test")).json()).players, []);
    assert.equal((await ask("/console/api/players?env=other")).status, 400);
  });

  it("gives, for each game where the player answered more than once, the answers one after the other (the transition)", async () => {
    vote(5, "aaaaaaaaaaaa", { verdict: "fails", device: "pico", app: "0.9.1" });
    vote(5, "aaaaaaaaaaaa", { verdict: "works", device: "pico", app: "0.9.4-alpha.13" });
    vote(6, "aaaaaaaaaaaa", { verdict: "works", device: "pico" });
    const answer = await (await ask("/console/api/player?env=prod&voter=aaaaaaaaaaaa")).json();
    const five = answer.votes.find((v) => v.appId === 5);
    assert.deepEqual(five.trail.map((t) => [t.verdict, t.app]), [["fails", "0.9.1"], ["works", "0.9.4-alpha.13"]]);
    // A game answered once has no transition.
    assert.equal(answer.votes.find((v) => v.appId === 6).trail, undefined);
  });

  it("keeps the real set and the test set apart, and refuses a player that is not a hash or a set that is not one", async () => {
    vote(5, "aaaaaaaaaaaa");
    const test = await (await ask("/console/api/player?env=test&voter=aaaaaaaaaaaa")).json();
    assert.deepEqual([test.votes, test.reports], [[], []]);
    for (const query of ["env=prod&voter=nothex000000", "env=prod&voter=aaaaaaaaaaa", "env=prod", "voter=aaaaaaaaaaaa", "env=votes&voter=aaaaaaaaaaaa"]) {
      assert.equal((await ask(`/console/api/player?${query}`)).status, 400, query);
    }
    assert.equal((await ask("/console/api/player?env=prod&voter=aaaaaaaaaaaa", { method: "POST" })).status, 405);
  });

  it("names a player, and the name follows them in the votes, the reports and their page, but only in the set it was given in", async () => {
    vote(5, "aaaaaaaaaaaa");
    report("reports", 5, "aaaaaaaaaaaa", "2026-10-09");
    assert.equal((await label("aaaaaaaaaaaa", "  Some Tester [Team]  ")).status, 200);
    const votes = (await (await ask("/console/api/votes?env=prod&appId=5")).json()).votes;
    assert.equal(votes[0].label, "Some Tester [Team]");
    const reports = (await (await ask("/console/api/reports?env=prod")).json()).reports;
    assert.deepEqual([reports[0].voter, reports[0].label], ["aaaaaaaaaaaa", "Some Tester [Team]"]);
    assert.equal((await (await ask("/console/api/player?env=prod&voter=aaaaaaaaaaaa")).json()).label, "Some Tester [Team]");
    assert.equal((await (await ask("/console/api/player?env=test&voter=aaaaaaaaaaaa")).json()).label, null);
    assert.deepEqual(db.prepare("SELECT voter, label FROM player_labels_test").all(), []);
  });

  it("changes a name, and removes it when it is sent empty or null", async () => {
    await label("aaaaaaaaaaaa", "First");
    await label("aaaaaaaaaaaa", "Second");
    assert.deepEqual(db.prepare("SELECT label FROM player_labels").all().map((r) => r.label), ["Second"]);
    assert.equal((await label("aaaaaaaaaaaa", "   ")).status, 200);
    assert.deepEqual(db.prepare("SELECT label FROM player_labels").all(), []);
    await label("aaaaaaaaaaaa", "Third");
    assert.equal((await label("aaaaaaaaaaaa", null)).status, 200);
    assert.deepEqual(db.prepare("SELECT label FROM player_labels").all(), []);
  });

  it("refuses a name that is too long, has markup or a line break, a player that is not a hash, and a name sent from another site", async () => {
    for (const bad of ["x".repeat(41), "<b>bold</b>", "two\nlines", 12, ["a"]]) {
      assert.equal((await label("aaaaaaaaaaaa", bad)).status, 400, JSON.stringify(bad));
    }
    assert.equal((await label("not-a-hash", "Name")).status, 400);
    assert.equal((await ask("/console/api/player-label", { method: "POST", body: { env: "prod", voter: "aaaaaaaaaaaa", label: "Name" }, page: false, headers: { origin: "https://evil.example", "content-type": "application/json", "x-gameport-console": "1" } })).status, 403);
    assert.deepEqual(db.prepare("SELECT * FROM player_labels").all(), []);
  });

  it("keeps the name out of the journal", async () => {
    const lines = [];
    const original = console.log;
    console.log = (line) => lines.push(String(line));
    try {
      await label("aaaaaaaaaaaa", "Secret Name");
    } finally {
      console.log = original;
    }
    assert.ok(lines.some((line) => line.includes("player-label-set") && line.includes("aaaaaaaaaaaa")));
    assert.ok(lines.every((line) => !line.includes("Secret Name")));
  });

  it("is added by its migration to a database that lacks the tables, and the migration runs twice without harm", () => {
    const old = new DatabaseSync(":memory:");
    old.exec(readFileSync(new URL("./schema.sql", import.meta.url), "utf8").replace(/CREATE TABLE IF NOT EXISTS player_labels(_test)?[^;]*;/g, ""));
    assert.equal(old.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE name LIKE 'player_labels%'").get().n, 0);
    for (let i = 0; i < 2; i++) old.exec(readFileSync(new URL("./migrations/0015_player_labels.sql", import.meta.url), "utf8"));
    assert.equal(old.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE name LIKE 'player_labels%'").get().n, 2);
    old.prepare("INSERT INTO player_labels (voter, label, updated) VALUES ('aaaaaaaaaaaa', 'x', '2026-10-27')").run();
    old.exec(readFileSync(new URL("./migrations/0015_player_labels.sql", import.meta.url), "utf8"));
    assert.equal(old.prepare("SELECT label FROM player_labels").get().label, "x");
  });

  it("serves the page at the address of a player, and only for a hash", async () => {
    assert.equal((await ask("/console/prod/player/aaaaaaaaaaaa")).status, 200);
    assert.equal((await ask("/console/test/player/0123456789ab")).status, 200);
    assert.equal((await ask("/console/prod/player/AAAAAAAAAAAA")).status, 404);
    assert.equal((await ask("/console/prod/player/aaaaaaaaaaa")).status, 404);
    assert.equal((await ask("/console/prod/player/")).status, 404);
  });

  it("serves the page at the address of a version and of a device, and only for a plausible one", async () => {
    assert.equal((await ask("/console/prod/version/0.9.4")).status, 200);
    assert.equal((await ask("/console/test/version/0.9.4-alpha.12")).status, 200);
    assert.equal((await ask("/console/prod/version/latest")).status, 404);
    assert.equal((await ask("/console/prod/device/Meta%20Quest%203")).status, 200);
    assert.equal((await ask("/console/prod/device/Pico%20Space%20Pro")).status, 200);
    assert.equal((await ask("/console/prod/device/")).status, 404);
    assert.equal((await ask("/console/prod/device/a/b")).status, 404);
  });

  it("tells the newest release seen, never an alpha, for the version of a vote added by hand", async () => {
    assert.deepEqual(await (await ask("/console/api/newest-release?env=prod")).json(), { version: null });
    vote(5, "aaaaaaaaaaaa", { app: "0.9.3" });
    vote(5, "bbbbbbbbbbbb", { app: "0.9.4" });
    vote(5, "cccccccccccc", { app: "0.9.5-alpha.2" });
    assert.deepEqual(await (await ask("/console/api/newest-release?env=prod")).json(), { version: "0.9.4" });
    assert.equal((await ask("/console/api/newest-release?env=nope")).status, 400);
  });

  it("keeps on the page of a version the answers given on it, whatever was answered later", async () => {
    vote(7, "aaaaaaaaaaaa", { app: "0.9.5", verdict: "fails", game: "1.1.152" });
    vote(7, "aaaaaaaaaaaa", { app: "0.11.0", verdict: "works", game: "1.1.152" });
    vote(7, "aaaaaaaaaaaa", { app: "0.11.0", verdict: "fails", game: "1.1.154" });
    const on = async (app) => (await ask(`/console/api/version?env=prod&app=${app}`)).json();
    // On the new version: the last answer is the one counted, the one before it is listed as replaced, and nothing of the older version is there.
    const newer = await on("0.11.0");
    assert.deepEqual(newer.votes.map((v) => [v.verdict, v.app]), [["fails", "0.11.0"]]);
    assert.deepEqual(newer.replaced.map((v) => [v.verdict, v.app, v.replaced]), [["works", "0.11.0", true]]);
    // On the older one, the answer given on it is still there though the player has answered since on another version.
    const older = await on("0.9.5");
    assert.deepEqual(older.votes.map((v) => [v.verdict, v.app]), [["fails", "0.9.5"]]);
    assert.deepEqual(older.replaced, []);
  });

  it("lists every answer and report of one version of GamePort, with the name of each player", async () => {
    vote(5, "aaaaaaaaaaaa", { app: "0.9.1", verdict: "works" });
    vote(6, "bbbbbbbbbbbb", { app: "0.9.1", verdict: "fails" });
    vote(5, "cccccccccccc", { app: "0.9.4" });
    db.prepare("INSERT INTO player_labels (voter, label, updated) VALUES ('bbbbbbbbbbbb', 'Mine', '2026-10-09')").run();
    db.prepare("INSERT INTO reports (app_id, voter, app, device, size, data, updated) VALUES (6, 'bbbbbbbbbbbb', '0.9.1', 'quest', 1, 'x', '2026-10-09'), (5, 'cccccccccccc', '0.9.4', 'quest', 1, 'x', '2026-10-09')").run();
    const data = await (await ask("/console/api/version?env=prod&app=0.9.1")).json();
    assert.equal(data.app, "0.9.1");
    assert.deepEqual(data.votes.map((v) => [v.voter, v.label, v.verdict]).sort(), [["aaaaaaaaaaaa", null, "works"], ["bbbbbbbbbbbb", "Mine", "fails"]]);
    assert.deepEqual(data.reports.map((r) => r.voter), ["bbbbbbbbbbbb"]);
    assert.deepEqual((await (await ask("/console/api/version?env=prod&app=0.8.0")).json()).votes, []);
    assert.deepEqual(data.changes, []);
    assert.equal((await ask("/console/api/version?env=prod&app=x")).status, 400);
    assert.equal((await ask("/console/api/version?env=other&app=0.9.1")).status, 400);
  });

  it("lists every answer and report of one device, by the name the console gives it", async () => {
    vote(5, "aaaaaaaaaaaa", { model: "Quest 3", codename: "eureka" });
    vote(6, "bbbbbbbbbbbb", { model: null, codename: "eureka" });
    vote(5, "cccccccccccc", { model: "Quest 2", codename: "hollywood" });
    vote(5, "dddddddddddd", { device: "pico", model: "B3110", codename: "swan" });
    vote(5, "eeeeeeeeeeee", { device: "phone", model: "ZZ-UNKNOWN", codename: "nope" });
    vote(5, "ffffffffffff", { device: "pico" });
    db.prepare("INSERT INTO reports (app_id, voter, app, device, size, data, updated) VALUES (5, 'aaaaaaaaaaaa', '0.9.4', 'quest', 1, 'x', '2026-10-09'), (5, 'cccccccccccc', '0.9.4', 'quest', 1, 'x', '2026-10-09')").run();
    const voters = async (name) => (await (await ask(`/console/api/device?env=prod&name=${encodeURIComponent(name)}`)).json());
    // Two spellings of one device (model and codename, or the codename alone) are one page.
    assert.deepEqual((await voters("Meta Quest 3")).votes.map((v) => v.voter).sort(), ["aaaaaaaaaaaa", "bbbbbbbbbbbb"]);
    assert.deepEqual((await voters("Meta Quest 3")).reports.map((r) => r.voter), ["aaaaaaaaaaaa"]);
    assert.deepEqual((await voters("Pico Space Pro")).votes.map((v) => v.voter), ["dddddddddddd"]);
    // A device the list does not know is its raw model, and one with no model is its kind.
    assert.deepEqual((await voters("ZZ-UNKNOWN")).votes.map((v) => v.voter), ["eeeeeeeeeeee"]);
    assert.deepEqual((await voters("pico")).votes.map((v) => v.voter), ["ffffffffffff"]);
    assert.deepEqual((await voters("Meta Quest Pro")).votes, []);
    assert.equal((await ask("/console/api/device?env=prod&name=%3Cscript%3E")).status, 400);
    // A whole kind of device, and the list to switch from one device to another.
    const kind = await (await ask("/console/api/device?env=prod&name=kind%3Aquest")).json();
    assert.deepEqual(kind.votes.map((v) => v.voter).sort(), ["aaaaaaaaaaaa", "bbbbbbbbbbbb", "cccccccccccc"]);
    assert.ok(kind.votes.every((v) => v.device === "quest"));
    assert.deepEqual(kind.choices.kinds.sort(), ["phone", "pico", "quest"]);
    assert.ok(kind.choices.devices.some((d) => d.name === "Meta Quest 3" && d.kind === "quest"));
    assert.equal((await ask("/console/api/device?env=prod&name=kind%3Anothing")).status, 400);
    assert.equal((await ask("/console/prod/device/kind%3Aquest")).status, 200);
  });

  it("gives the numbers of the home: days, evolution, best players, devices, versions and the changes of the week", async () => {
    const today = new Date().toISOString().slice(0, 10);
    const line = (appId, voter, verdict, app, model = "Quest 3", codename = "eureka") => db.prepare("INSERT INTO vote_history (app_id, voter, verdict, app, device, offline, updated, model, codename) VALUES (?, ?, ?, ?, 'quest', 0, ?, ?, ?)").run(appId, voter, verdict, app, today, model, codename);
    line(5, "aaaaaaaaaaaa", "works", "0.9.0");
    line(5, "aaaaaaaaaaaa", "fails", "0.9.4");
    line(6, "aaaaaaaaaaaa", "works", "0.9.4");
    line(6, "bbbbbbbbbbbb", "fails", "0.9.4", "B3110", "swan");
    db.prepare("INSERT INTO player_labels (voter, label, updated) VALUES ('aaaaaaaaaaaa', 'Mine', '2026-10-09')").run();
    const data = await (await ask("/console/api/home?env=prod")).json();
    assert.equal(data.today, today);
    assert.equal(data.daily.length, 62);
    assert.deepEqual(data.daily.at(-1), { day: today, answers: 4, newPlayers: 2, reports: 0 });
    assert.equal(data.evolution.length, 31);
    assert.equal(data.evolution.at(-1).works + data.evolution.at(-1).offline_only + data.evolution.at(-1).fails, 2);
    assert.deepEqual(data.topPlayers[0], { voter: "aaaaaaaaaaaa", games: 2, works: 1, works_controls: 0, offline_only: 0, fails: 1, devices: ["Meta Quest 3"], answers: 3, reports: 0, label: "Mine" });
    assert.deepEqual(Object.keys(data.evolutionByDevice).sort(), ["Meta Quest 3", "Pico Space Pro", "kind:quest"]);
    assert.equal(data.evolutionByDevice["Pico Space Pro"].length, 31);
    assert.deepEqual(data.adoption[14].map((v) => v.app), ["0.9.4", "0.9.0"]);
    assert.deepEqual(Object.keys(data.adoption), ["7", "14", "31"]);
    assert.deepEqual(data.devices.map((d) => d.name), ["Meta Quest 3", "Pico Space Pro"]);
    // The kind of each device is the one its answers came with (this test sends every answer as "quest").
    assert.deepEqual(data.devices.map((d) => d.kind), ["quest", "quest"]);
    assert.deepEqual(data.versions, [{ app: "0.9.4", players: 2 }]);
    // The same count for the buttons of the card: the last 7, 14 and 31 days (every line of this test is from today).
    assert.deepEqual(Object.keys(data.versionsByWindow), ["7", "14", "31"]);
    for (const window of ["7", "14", "31"]) assert.deepEqual(data.versionsByWindow[window], [{ app: "0.9.4", players: 2 }]);
    assert.deepEqual(data.changes.map((c) => [c.appId, c.kind]), [[5, "regression"]]);
    assert.equal(data.waiting, 0);
    assert.equal((await ask("/console/api/home?env=other")).status, 400);
  });

  it("suggests an option on the home and on the page of the game, and no more once it is set", async () => {
    const say = (voter, options, extra = {}) => {
      vote(5, voter, { verdict: "works", model: "Quest 3", codename: "eureka", ...extra });
      db.prepare("INSERT INTO vote_context (app_id, voter, os, options, updated) VALUES (5, ?, '14', ?, '2026-10-08T10:00:00Z')").run(voter, options);
    };
    const home = async () => (await (await ask("/console/api/home?env=prod")).json()).advice;
    const page = async () => (await (await ask("/console/api/votes?env=prod&appId=5")).json()).advice;
    assert.deepEqual([await home(), await page()], [[], []]);
    say("aaaaaaaaaaaa", "steam_frame_identity:on");
    // One player: on the page of the game only.
    assert.deepEqual([(await home()).length, (await page()).length], [0, 1]);
    say("bbbbbbbbbbbb", "steam_frame_identity:on,recenter:auto");
    say("cccccccccccc", "", { verdict: "fails" });
    const [one] = await home();
    assert.deepEqual(one, { appId: 5, family: "meta", option: "steam_frame_identity", action: "on", relay: "workaround", settle: { id: "steam_frame_identity", on: true }, players: 2, chosen: 2, unknown: 0, fails: 1, devices: ["Meta Quest 3"], solid: false, home: true });
    assert.deepEqual((await page()).map((a) => a.option), ["steam_frame_identity"]);
    assert.equal((await (await ask("/console/api/votes?env=prod&appId=5")).json()).votes.find((v) => v.voter === "cccccccccccc").context.options, "");
    db.prepare("INSERT INTO game_workarounds (app_id, id, family, updated) VALUES (5, 'steam_frame_identity', 'meta', '2026-10-08')").run();
    assert.deepEqual([await home(), await page()], [[], []]);
    // Without the migration, both pages still answer, and the rest of the context is there.
    db.exec("ALTER TABLE vote_context DROP COLUMN options");
    assert.deepEqual([await home(), await page()], [[], []]);
    assert.equal((await (await ask("/console/api/votes?env=prod&appId=5")).json()).votes[0].context.os, "14");
  });

  it("lists the games seen using Steam's online functions on the home, and says it on the page of the game", async () => {
    const say = (appId, voter, codes) => {
      vote(appId, voter, { verdict: "works" });
      db.prepare("UPDATE vote_history SET steam_online = ? WHERE app_id = ? AND voter = ?").run(codes, appId, voter);
    };
    say(5, "aaaaaaaaaaaa", "lobby,sockets");
    say(5, "bbbbbbbbbbbb", "lobby");
    say(6, "aaaaaaaaaaaa", null);
    const of = async (path) => (await (await ask(path)).json()).steamOnline;
    assert.deepEqual(await of("/console/api/home?env=prod"), [{ appId: 5, lobby: 2, sockets: 1, p2p: 0 }]);
    assert.deepEqual(await of("/console/api/votes?env=prod&appId=5"), [{ appId: 5, lobby: 2, sockets: 1, p2p: 0 }]);
    assert.deepEqual(await of("/console/api/votes?env=prod&appId=6"), []);
    assert.deepEqual(await of("/console/api/home?env=test"), []);
    // The list of games has them with the engines, each set its own.
    assert.deepEqual(await of("/console/api/engines?env=prod"), [{ appId: 5, lobby: 2, sockets: 1, p2p: 0 }]);
    assert.deepEqual(await of("/console/api/engines?env=test"), []);
    // The builds of the game each function was seen in: the newest first, the days of several answers put together, the answers that name no build last.
    db.exec("UPDATE vote_history SET game = '1.9', first_day = '2026-12-01', updated = '2026-12-03' WHERE app_id = 5 AND voter = 'aaaaaaaaaaaa'");
    db.exec("UPDATE vote_history SET game = '1.9', first_day = '2026-12-02', updated = '2026-12-05' WHERE app_id = 5 AND voter = 'bbbbbbbbbbbb'");
    say(5, "cccccccccccc", "lobby");
    say(5, "dddddddddddd", "lobby");
    db.exec("UPDATE vote_history SET game = '1.10', first_day = NULL, updated = '2026-12-04' WHERE app_id = 5 AND voter = 'cccccccccccc'");
    db.exec("UPDATE vote_history SET game = NULL, first_day = NULL, updated = '2026-12-06' WHERE app_id = 5 AND voter = 'dddddddddddd'");
    const old = { build: "1.9", source: "vote", firstSeen: "2026-12-01", lastSeen: "2026-12-05" };
    assert.deepEqual((await (await ask("/console/api/votes?env=prod&appId=5")).json()).steamOnlineBuilds, {
      lobby: [{ build: "1.10", source: "vote", firstSeen: "2026-12-04", lastSeen: "2026-12-04" }, old, { build: "", source: "vote", firstSeen: "2026-12-06", lastSeen: "2026-12-06" }], sockets: [{ ...old, lastSeen: "2026-12-03" }],
    });
    // The chip: the function when there is one, a word for all when there are several, nothing when none was seen. The panel has one line for each.
    const script = await (await ask("/console/prod")).text();
    const source = script.slice(script.indexOf("/** The days of a line of a panel"), script.indexOf("/** A chip and its panel.")) + script.slice(script.indexOf("function steamOnlineSeen"), script.indexOf("/** The card of the home: the games with at least one yes"));
    const make = (tag, attrs, kids = []) => {
      const node = { kids: kids.filter(Boolean), appendChild: (kid) => node.kids.push(kid), setAttribute: () => {}, addEventListener: () => {} };
      return Object.defineProperties(node, { textContent: { set: () => { node.kids = []; } }, words: { get: () => [attrs.text, ...node.kids.map((kid) => kid.words)].filter(Boolean).join("|") } });
    };
    const page = { steamOnly: true, steamGames: null };
    const [chip, filterOn, mark] = new Function("L", "el", "document", "formatDay", "steamLogo", "factChip", "state", `${source}; return [steamOnlineChip, steamFilterOn, steamOnlineMark];`)(
      (en, fr) => fr, make, { createTextNode: (words) => ({ words }) }, (day) => day.slice(8), () => null, (fact) => fact, page);
    assert.deepEqual([chip(undefined), chip({ appId: 5, lobby: 0, sockets: 0, p2p: 0 })], [null, null]);
    assert.deepEqual([[1, 0, 0], [0, 1, 0], [0, 0, 2], [3, 1, 0]].map(([lobby, sockets, p2p]) => chip({ lobby, sockets, p2p }).text), ["Salons Steam", "Réseau Steam", "Ancien réseau Steam", "Steam en ligne"]);
    assert.deepEqual(chip({ lobby: 3, sockets: 1, p2p: 0, builds: { lobby: [{ ...old, source: "report" }, { ...old, build: "", firstSeen: "2026-12-05" }] } }).rows().map((row) => row.words), [
      "Salons|3 joueurs|Les joueurs se retrouvent dans un salon Steam.|01 → 05 · réponses et rapports|1.9|Inconnue", "Réseau|1 joueur|Le jeu passe par Steam pour relier les joueurs.",
    ]);
    // The filter hides nothing until the games are known, and the mark is only on those seen.
    assert.equal(filterOn(), false);
    page.steamGames = { 5: { lobby: 2, sockets: 0, p2p: 0 } };
    assert.deepEqual([filterOn(), mark(5) === null, mark(6)], [true, false, null]);
  });

  it("shows the engine of a game by version, and filters the list by engine and major version", async () => {
    const script = await (await ask("/console/prod")).text();
    const source = script.slice(script.indexOf("var factPanel = null"), script.indexOf("window.addEventListener(\"resize\", factPlace)")) + script.slice(script.indexOf("var ENGINE_NAMES"), script.indexOf("// End of the engines"));
    // A small page: what an element holds, what it listens to, and where the panel is.
    const make = (tag, attrs = {}, kids = []) => {
      const node = { tag, attrs: { ...attrs }, kids: kids.filter(Boolean), on: {}, style: {}, isConnected: true };
      Object.defineProperty(node, "textContent", { set: (text) => { node.kids = []; node.attrs.text = text; } });
      node.words = () => [node.attrs.text, ...node.kids.map((kid) => kid.words())].filter(Boolean).join(" | ");
      return Object.assign(node, {
        setAttribute: (name, value) => { node.attrs[name] = value; }, getAttribute: (name) => node.attrs[name], querySelectorAll: () => node.all("button"), all: (kind) => node.kids.flatMap((kid) => [...(kid.tag === kind ? [kid] : []), ...kid.all(kind)]), addEventListener: (name, act) => { node.on[name] = act; },
        appendChild: (kid) => { node.kids.push(kid); kid.parent = node; }, remove: () => node.parent.kids.splice(node.parent.kids.indexOf(node), 1),
        contains: (other) => other === node || node.kids.some((kid) => kid.contains(other)), focus: () => { doc.activeElement = node; },
        getBoundingClientRect: () => (tag === "button" ? { left: 300, top: 90, bottom: 114, width: 110, height: 24 } : { left: 0, top: 0, width: 384, height: 500 }),
      });
    };
    const menu = make("select");
    const steamOnly = make("button");
    const doc = { on: {}, body: make("body"), activeElement: null, addEventListener: (name, act) => { doc.on[name] = act; }, getElementById: (id) => (id === "engine" ? menu : steamOnly) };
    const page = { env: "prod", engine: "all", gameEngines: null };
    let answer;
    let drawn = 0;
    const [closeAll, chipOf, history, choices, matches, text, load, filterOn] = new Function("L", "el", "iconSvg", "formatDay", "document", "window", "clearTimeout", "setTimeout", "state", "call", "drawGames", `${source}; return [factClose, engineChip, engineHistory, engineChoices, engineMatches, engineText, loadEngines, engineFilterOn];`)(
      (en, fr) => fr, make, () => make("svg"), (day) => day.slice(8) + "/" + day.slice(5, 7) + " " + day.slice(0, 4), doc, { innerWidth: 400, innerHeight: 400 }, () => {}, (act) => act(), page, () => answer(), () => { drawn++; });
    const seen = (build, version, day = "2026-12-01", more = {}) => ({ name: "unreal", build, version, source: "report", confirmed: true, current: false, firstSeen: day, lastSeen: "2026-12-05", ...more });
    // Nothing when the engine is not known; else the current version alone, whatever else is known.
    assert.deepEqual([chipOf([]), chipOf(undefined)], [null, null]);
    assert.equal(chipOf([seen("", "", undefined, { current: true })]).words(), "Unreal");
    const lines = [seen("9", "99.9", "2026-12-05", { source: "vote", confirmed: false }), seen("1.2", "5.8.4", "2026-12-05", { source: "vote,report", current: true }), seen("1.1", "5.8.4"), seen("1.0", "5.1.1"), seen("", "5.0.0")];
    const chip = chipOf(lines);
    assert.equal(chip.words(), "Unreal 5.8.4");
    // The points of the timeline: what each one says, then the versions of the game under it.
    const points = (own) => history(own).map((point) => [point.attrs.class.replace("eng-point", "").trim(), point.kids[0].words(), point.kids[1].kids.filter((kid) => !kid.hidden).map((kid) => kid.attrs.text).join(" ")].filter(Boolean).join(" # "));
    assert.deepEqual(points(lines), ["is-unsure # Unreal 99.9 | Non confirmé | 05/12 2026 # 9", "is-now # Unreal 5.8.4 | Changé | 01/12 → 05/12 2026 # 1.2 1.1", "Unreal 5.1.1 | 01/12 → 05/12 2026 # 1.0", "Unreal 5.0.0 | 01/12 → 05/12 2026 # Inconnue"]);
    // One engine only: one point, nothing marked.
    const run = (first, count, version, day, more) => Array.from({ length: count }, (_, i) => seen(`1.${first - i}`, version, day, more));
    assert.deepEqual(points([seen("1.2", "5.8.4", "2026-12-04", { current: true }), seen("1.1", "5.8.4")]), ["is-now # Unreal 5.8.4 | 01/12 → 05/12 2026 # 1.2 1.1"]);
    // 30 versions and a return: four versions a point, then how many more. An earlier change is marked only for another major version.
    const heavy = [seen("1.40", "5.9.0", "2026-12-05", { source: "vote", confirmed: false }), ...run(39, 7, "5.8.4"), ...run(32, 1, "5.8.5"), ...run(31, 7, "5.8.4"), ...run(24, 14, "4.27.2")];
    heavy[1].current = true;
    assert.equal(heavy.length, 30);
    const days = "01/12 → 05/12 2026";
    assert.deepEqual(points(heavy), [
      "is-unsure # Unreal 5.9.0 | Non confirmé | 05/12 2026 # 1.40", `is-now # Unreal 5.8.4 | De retour | ${days} # 1.39 1.38 1.37 1.36 +3`, `Unreal 5.8.5 | ${days} # 1.32`, `Unreal 5.8.4 | Changé | ${days} # 1.31 1.30 1.29 1.28 +3`, `Unreal 4.27.2 | ${days} # 1.24 1.23 1.22 1.21 +10`,
    ]);
    // What is not confirmed never cuts a run in two, joins the one that says the same, and makes neither a change nor a return.
    const unsure = { source: "vote", confirmed: false };
    assert.deepEqual(points([seen("1.4", "5.8.4"), seen("1.3", "5.9.0", undefined, unsure), seen("1.2", "5.8.4", "2026-11-01", unsure), seen("1.1", "5.8.4")]), [`is-unsure # Unreal 5.9.0 | Non confirmé | ${days} # 1.3`, `Unreal 5.8.4 | ${days} # 1.4 1.2 1.1`]);
    assert.deepEqual(points([seen("1.3", "5.8.4", undefined, unsure), seen("1.2", "5.8.4"), seen("1.1", "5.7.0", undefined, unsure), seen("1.0", "5.6.0")]), [`Unreal 5.8.4 | Changé | ${days} # 1.3 1.2`, `is-unsure # Unreal 5.7.0 | Non confirmé | ${days} # 1.1`, `Unreal 5.6.0 | ${days} # 1.0`]);
    // A version of the game that is not known goes with the same engine, the nearest in time, else where its days put it, and says nothing of the order.
    const at = (build, version, first, last, more) => seen(build, version, first, { lastSeen: last, ...more });
    const three = [at("3", "5.8.4", "2026-10-01", "2026-12-05"), at("2", "5.8.5", "2026-06-01", "2026-06-09"), at("1", "5.8.4", "2026-01-01", "2026-01-09")];
    assert.deepEqual(points([...three, at("", "5.8.4", "2026-01-12", "2026-01-12"), at("", "5.0.0", "2026-08-01", "2026-08-01")]).map((text) => text.replace(/\d\d\/.* #/, "#")), ["Unreal 5.8.4 | De retour | # 3", "Unreal 5.0.0 | # Inconnue", "Unreal 5.8.5 | # 2", "Unreal 5.8.4 | # 1 Inconnue"]);
    // "+3" unfolds the others in place and folds them back. A version under the pointer, focused or tapped says its own days and where it is known from.
    const [, top] = history(heavy);
    const buttons = top.kids[1].kids;
    const more = buttons.at(-1);
    const when = top.kids[0].kids[1];
    more.on.click();
    assert.deepEqual([buttons.filter((button) => !button.hidden).length, more.attrs.text, more.attrs["aria-expanded"]], [8, "Réduire", "true"]);
    more.on.click();
    assert.deepEqual([buttons.filter((button) => !button.hidden).length, more.attrs.text, more.attrs["aria-label"]], [5, "+3", "Afficher 3 autres versions du jeu"]);
    buttons[1].on.pointerenter({ pointerType: "mouse" });
    assert.deepEqual([when.words(), buttons[1].attrs.class], ["1.38 |  · 01/12 → 05/12 · rapports", "fact-version is-shown"]);
    buttons[1].on.pointerleave({ pointerType: "mouse" });
    assert.equal(when.words(), days);
    buttons[0].on.click();
    buttons[1].on.pointerenter({ pointerType: "mouse" });
    buttons[1].on.pointerleave({ pointerType: "mouse" });
    assert.match(when.words(), /^1\.39 /);
    buttons[0].on.blur();
    assert.equal(when.words(), days);
    const [alone] = history(heavy);
    alone.kids[1].kids[0].on.focus();
    assert.match(when.words() + alone.kids[0].words(), /une seule réponse$/);
    // The panel is a child of the body, inside a window of 400 by 400 with what does not fit left to scroll.
    const mouse = { pointerType: "mouse" };
    const open = () => doc.body.kids.length === 1;
    chip.on.pointerenter({ pointerType: "touch" });
    assert.equal(open(), false);
    chip.on.pointerenter(mouse);
    assert.deepEqual([open(), chip.attrs["aria-expanded"], doc.body.kids[0].style], [true, "true", { maxHeight: "270px", left: "8px", top: "122px" }]);
    // It goes with the pointer, unless a click asked for it; then a click elsewhere, another on the chip or Escape closes it.
    chip.on.pointerleave(mouse);
    assert.deepEqual([open(), chip.attrs["aria-expanded"]], [false, "false"]);
    chip.on.pointerenter(mouse);
    chip.on.click({ detail: 1 });
    chip.on.pointerleave(mouse);
    assert.equal(open(), true);
    doc.on.pointerdown({ target: doc.body.kids[0].kids[0] });
    assert.equal(open(), true);
    doc.on.pointerdown({ target: make("p") });
    assert.equal(open(), false);
    chip.on.click({ detail: 1 });
    chip.on.click({ detail: 1 });
    assert.equal(open(), false);
    // From the keyboard the focus goes into the list, through its buttons with Tab, and comes back to the chip with Escape or past an end.
    const press = (key, shiftKey = false) => doc.on.keydown({ key, shiftKey, preventDefault: () => {} });
    for (const way of [() => press("Escape"), () => press("Tab", true), () => { doc.body.all("button").at(-1).focus(); press("Tab"); }]) {
      chip.on.click({ detail: 0 });
      assert.equal(doc.activeElement, doc.body.kids[0].kids[0]);
      press("Tab");
      assert.equal(open(), true);
      way();
      assert.deepEqual([open(), doc.activeElement === chip], [false, true]);
    }
    // Another game drawn: the panel of the one before does not stay.
    chip.on.click({ detail: 1 });
    closeAll();
    assert.equal(open(), false);
    // A choice kept from before hides nothing until the engines are here, and is never lost: not by another set, not by a request that fails.
    page.engine = "unreal 5.8";
    answer = async () => ({ games: { 1: { name: "unreal", version: "5.8.4" } } });
    const loading = load();
    assert.deepEqual([filterOn(), menu.hidden], [false, true]);
    await loading;
    assert.deepEqual([filterOn(), menu.hidden, menu.kids.map((option) => option.attrs.value)], [true, false, ["all", "unreal", "unreal 5.8"]]);
    for (const [next, on, values] of [[async () => { throw new Error("no network"); }, false, null], [async () => ({ games: {} }), false, null], [async () => ({ games: { 2: { name: "unity", version: "6000.2.1f1" } } }), true, ["all", "unity", "unity 6000.2", "unreal 5.8"]]]) {
      answer = next;
      await load();
      assert.deepEqual([page.engine, filterOn(), menu.hidden], ["unreal 5.8", on, !on]);
      if (values) assert.deepEqual(menu.kids.map((option) => option.attrs.value), values);
    }
    assert.equal(drawn, 4);
    const games = { 1: { name: "unreal", version: "5.8.4" }, 2: { name: "unreal", version: "5.10.0" }, 3: { name: "unity", version: "6000.2.13f1" }, 4: { name: "unity", version: "" } };
    assert.deepEqual(choices(games), ["unity", "unity 6000.2", "unreal", "unreal 5.10", "unreal 5.8"]);
    assert.deepEqual([matches(games[1], "unreal"), matches(games[1], "unreal 5.8"), matches(games[2], "unreal 5.1"), matches(games[4], "unity 6000.2"), matches(undefined, "unity")], [true, true, false, false, false]);
    assert.equal(text("unity 6000.2"), "Unity 6000.2");
    assert.equal((await ask("/console/api/engines?env=prod")).status, 200);
    assert.deepEqual((await (await ask("/console/api/votes?env=prod&appId=5")).json()).engines, []);
  });

  it("tells a vote added without a version to come from the newest release, never from admin", async () => {
    // Releases and test builds among the answers kept: the newest release is 0.9.4, whatever the order they came in.
    vote(5, "aaaaaaaaaaaa", { app: "0.9.4" });
    vote(5, "bbbbbbbbbbbb", { app: "0.9.10" });
    vote(5, "cccccccccccc", { app: "0.9.11-alpha.2" });
    vote(5, "dddddddddddd", { app: "admin" });
    const add = (extra = {}) => ask("/console/api/add", { method: "POST", body: { env: "prod", appId: 9, verdict: "works", device: "quest", ...extra } });
    assert.equal((await add()).status, 200);
    assert.equal((await add({ app: "0.9.0" })).status, 200);
    const apps = db.prepare("SELECT app FROM vote_history WHERE app_id = 9 ORDER BY id").all().map((row) => row.app);
    assert.deepEqual(apps, ["0.9.10", "0.9.0"]);
  });

  it("counts the same games as the list on the left: the chart by kind of device ends on what the list's filters give", async () => {
    const today = new Date().toISOString().slice(0, 10);
    const line = (appId, voter, verdict, device, extra = {}) => db.prepare("INSERT INTO vote_history (app_id, voter, verdict, app, device, offline, updated, fixed, model, codename, issues) VALUES (?, ?, ?, '0.9.4', ?, ?, ?, ?, ?, ?, ?)").run(appId, voter, verdict, device, extra.offline ? 1 : 0, today, extra.fixed ?? null, extra.model ?? null, extra.codename ?? null, extra.issues ?? null);
    line(1, "aaaaaaaaaaaa", "works", "quest", { model: "Quest 3", codename: "eureka" });
    line(1, "bbbbbbbbbbbb", "works", "quest", { offline: true });
    line(2, "aaaaaaaaaaaa", "fails", "quest", { model: "Quest 3", codename: "eureka" });
    line(2, "bbbbbbbbbbbb", "works", "quest", { issues: "no_controls" }); // it works, but not the controls
    line(2, "dddddddddddd", "works", "quest");
    line(3, "aaaaaaaaaaaa", "fails", "quest", { fixed: today });
    line(4, "bbbbbbbbbbbb", "works", "quest", { issues: "no_controls", fixed: today }); // marked as fixed: no longer a controls problem
    line(4, "aaaaaaaaaaaa", "offline_only", "quest");
    line(5, "aaaaaaaaaaaa", "fails", "pico");
    line(6, "cccccccccccc", "works", "pico");
    // What the list on the left does: the counts of the public summary for the kind of device, then the answer most of them give (a tie goes to the more careful one). Its filter
    // "Controls" picks the games where at least one answer is "it works, but not the controls": the chart's works_controls, among the games that work.
    const games = await summary("/summary");
    const left = (kind) => {
      const tally = { works: 0, offline_only: 0, fails: 0, works_controls: 0 };
      for (const game of games) {
        const c = game.devices?.[kind];
        if (!c || c.works + c.offlineOnly + c.fails === 0) continue;
        const majority = c.fails >= c.works && c.fails >= c.offlineOnly ? "fails" : c.offlineOnly >= c.works ? "offline_only" : "works";
        tally[majority === "works" && (c.worksControls ?? 0) * 2 >= c.works ? "works_controls" : majority]++;
      }
      return tally;
    };
    const data = await (await ask("/console/api/home?env=prod")).json();
    for (const kind of ["quest", "pico"]) {
      const { day, ...chart } = data.evolutionByDevice[`kind:${kind}`].at(-1);
      assert.deepEqual(chart, left(kind), kind);
    }
    // All devices: the list's own counts for each game.
    const everything = { works: 0, offline_only: 0, fails: 0, works_controls: 0 };
    for (const game of games) {
      const kind = game.fails >= game.works && game.fails >= game.offlineOnly ? "fails" : game.offlineOnly >= game.works ? "offline_only" : "works";
      everything[kind === "works" && (game.worksControls ?? 0) * 2 >= game.works ? "works_controls" : kind]++;
    }
    assert.equal(everything.works_controls, 1);
    const { day: lastDay, ...all } = data.evolution.at(-1);
    assert.deepEqual(all, everything, "all devices");
  });

  it("tells the moves of the players between versions, on the page of a version and of a device", async () => {
    const line = (appId, voter, verdict, app, game, model = "Quest 3", codename = "eureka") => db.prepare("INSERT INTO vote_history (app_id, voter, verdict, app, game, device, offline, updated, model, codename) VALUES (?, ?, ?, ?, ?, 'quest', 0, '2026-10-08', ?, ?)").run(appId, voter, verdict, app, game, model, codename);
    line(5, "aaaaaaaaaaaa", "works", "0.9.0", "1.0");
    line(5, "aaaaaaaaaaaa", "fails", "0.9.1", "1.0");
    line(6, "bbbbbbbbbbbb", "fails", "0.9.1", null);
    line(6, "bbbbbbbbbbbb", "works", "0.9.4", "2.0");
    line(7, "cccccccccccc", "works", "0.9.0", null, "A92Y0", "sparrow");
    line(7, "cccccccccccc", "fails", "0.9.4", null, "A92Y0", "sparrow");
    const on = async (path) => (await (await ask(path)).json()).changes.map((c) => [c.appId, c.from, c.to, c.kind, c.game]).sort();
    // The version 0.9.1: one move arrived on it, one left it.
    assert.deepEqual(await on("/console/api/version?env=prod&app=0.9.1"), [[5, "0.9.0", "0.9.1", "regression", "same"], [6, "0.9.1", "0.9.4", "improvement", "unknown"]]);
    // The Quest 3 holds two moves, the Pico Space Pro's is not in it.
    assert.deepEqual(await on("/console/api/device?env=prod&name=Meta%20Quest%203"), [[5, "0.9.0", "0.9.1", "regression", "same"], [6, "0.9.1", "0.9.4", "improvement", "unknown"]]);
    assert.deepEqual(await on("/console/api/device?env=prod&name=Pico%204%20Ultra"), [[7, "0.9.0", "0.9.4", "regression", "unknown"]]);
  });
});

describe("the name of an app that is not in the catalog", () => {
  const real = globalThis.fetch;
  let asked;
  const steam = (id, data) => {
    asked = [];
    globalThis.fetch = async (url) => {
      asked.push(String(url));
      return new Response(JSON.stringify({ [id]: data }), { status: 200 });
    };
  };
  const restore = () => { globalThis.fetch = real; };

  it("asks Steam for the name of that one number, and keeps the answer", async () => {
    steam(4527850, { success: true, data: { type: "demo", name: "A Demo", header_image: "https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/4527850/header.jpg" } });
    try {
      const first = await (await ask("/console/api/app?id=4527850")).json();
      assert.deepEqual(first, { id: 4527850, name: "A Demo", type: "demo", image: "https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/4527850/header.jpg" });
      assert.deepEqual(asked, ["https://store.steampowered.com/api/appdetails?appids=4527850&filters=basic&cc=us&l=english"]);
      await ask("/console/api/app?id=4527850");
      assert.equal(asked.length, 1, "the second time it is kept");
    } finally { restore(); }
  });

  it("gives no name when Steam does not know the app, and no image that is not Steam's", async () => {
    steam(4527851, { success: false });
    try {
      assert.deepEqual(await (await ask("/console/api/app?id=4527851")).json(), { id: 4527851, name: null, type: null, image: null, why: "steam does not know this app" });
      steam(4527852, { success: true, data: { type: "game", name: "X", header_image: "https://evil.example/x.jpg" } });
      assert.equal((await (await ask("/console/api/app?id=4527852")).json()).image, null);
    } finally { restore(); }
  });

  it("does not fail when Steam does not answer", async () => {
    globalThis.fetch = async () => { throw new Error("down"); };
    try {
      assert.deepEqual(await (await ask("/console/api/app?id=4527853")).json(), { id: 4527853, name: null, type: null, image: null, why: "steam did not answer" });
    } finally { restore(); }
  });

  it("does not keep a failure: the next look asks Steam again, and says why it failed", async () => {
    globalThis.fetch = async () => new Response("blocked", { status: 403 });
    try {
      assert.equal((await (await ask("/console/api/app?id=4527854")).json()).why, "steam answered 403");
      steam(4527854, { success: true, data: { type: "demo", name: "Now known", header_image: null } });
      assert.equal((await (await ask("/console/api/app?id=4527854")).json()).name, "Now known");
      assert.equal(asked.length, 1);
    } finally { restore(); }
  });

  it("only takes a number, and only with the token", async () => {
    steam(1, { success: false });
    try {
      for (const query of ["", "id=", "id=0", "id=x", "id=1.5", "id=3000000000", "id=1%2F..%2Fsecret", "id=1&appids=2"].slice(0, 7)) {
        assert.equal((await ask(`/console/api/app?${query}`)).status, 400, query);
      }
      assert.equal((await ask("/console/api/app?id=5", { jwt: null })).status, 404);
      assert.equal((await ask("/console/api/app?id=5", { method: "POST" })).status, 405);
      assert.deepEqual(asked, []);
    } finally { restore(); }
  });
});

describe("the reports that wait, and the answer each goes with", () => {
  const ZIP = Buffer.from([0x50, 0x4b, 0x03, 0x04, 1, 2, 3]);
  const report = (table, appId, voter, day, handled = null) =>
    db.prepare(`INSERT INTO ${table} (app_id, voter, app, device, size, data, updated, handled) VALUES (?, ?, '0.8.1', 'quest', ?, ?, ?, ?)`).run(appId, voter, ZIP.length, ZIP.toString("base64"), day, handled);
  // The answers are written to the history of the set (what the console reads as "votes" is the view of its last lines).
  const vote = (table, appId, voter, verdict, offline = 0) =>
    db.prepare(`INSERT INTO ${{ votes: "vote_history", votes_test: "vote_history_test" }[table]} (app_id, voter, verdict, app, game, device, offline, updated) VALUES (?, ?, ?, '0.8.1', NULL, 'quest', ?, '2026-10-12')`).run(appId, voter, verdict, offline);
  const list = async (query = "env=prod") => (await ask(`/console/api/reports?${query}`)).json();

  it("tells for each report what the same player answered for that game, and null when there is no vote", async () => {
    report("reports", 5, "aaaaaaaaaaaa", "2026-10-12");
    report("reports", 5, "bbbbbbbbbbbb", "2026-10-11");
    report("reports", 6, "cccccccccccc", "2026-10-10");
    vote("votes", 5, "aaaaaaaaaaaa", "fails");
    vote("votes", 5, "bbbbbbbbbbbb", "works", 1);
    vote("votes", 6, "dddddddddddd", "fails");
    const { reports } = await list();
    assert.deepEqual(reports.map((r) => [r.appId, r.verdict, r.offline]), [[5, "fails", false], [5, "works", true], [6, null, null]]);
  });

  it("matches the vote of the same set only: a test report does not read a real vote", async () => {
    report("reports_test", 5, "aaaaaaaaaaaa", "2026-10-12");
    vote("votes", 5, "aaaaaaaaaaaa", "fails");
    vote("votes_test", 5, "aaaaaaaaaaaa", "works");
    assert.equal((await list("env=test")).reports[0].verdict, "works");
  });

  it("puts the reports that wait first, counts them all, and shows the day of the others", async () => {
    report("reports", 5, "aaaaaaaaaaaa", "2026-10-12", "2026-10-12");
    report("reports", 6, "bbbbbbbbbbbb", "2026-10-09");
    report("reports", 7, "cccccccccccc", "2026-10-11");
    const answer = await list();
    assert.equal(answer.unhandled, 2);
    assert.deepEqual(answer.reports.map((r) => [r.appId, r.handled]), [[7, null], [6, null], [5, "2026-10-12"]]);
    assert.equal((await list("env=prod&appId=5")).unhandled, 2, "the count is of the set, not of the game");
    assert.equal((await list("env=test")).unhandled, 0);
  });

  it("marks a report as handled, keeps the first day, and puts it back to waiting", async () => {
    report("reports", 5, "aaaaaaaaaaaa", "2026-10-12");
    const today = new Date().toISOString().slice(0, 10);
    const id = (await list()).reports[0].id;
    const handle = (handled) => ask("/console/api/report-handled", { method: "POST", body: { env: "prod", id, handled } });
    assert.equal((await handle(true)).status, 200);
    assert.equal((await list()).reports[0].handled, today);
    db.prepare("UPDATE reports SET handled = '2026-01-02'").run();
    await handle(true);
    assert.equal((await list()).reports[0].handled, "2026-01-02");
    await handle(false);
    const after = await list();
    assert.equal(after.reports[0].handled, null);
    assert.equal(after.unhandled, 1);
  });

  it("marks a report of the set that was asked, and refuses what is not exactly known", async () => {
    report("reports", 5, "aaaaaaaaaaaa", "2026-10-12");
    report("reports_test", 5, "aaaaaaaaaaaa", "2026-10-12");
    assert.equal((await ask("/console/api/report-handled", { method: "POST", body: { env: "test", id: 1, handled: true } })).status, 200);
    assert.deepEqual([rows("reports")[0].handled, rows("reports_test")[0].handled === null], [null, false]);
    const bad = [{ env: "prod", id: 0, handled: true }, { env: "prod", id: "1", handled: true }, { env: "prod", id: 1.5, handled: true }, { env: "prod", id: 1, handled: "yes" }, { env: "prod", id: 1 }, { env: "reports", id: 1, handled: true }, { id: 1, handled: true }];
    for (const body of bad) assert.equal((await ask("/console/api/report-handled", { method: "POST", body })).status, 400, JSON.stringify(body));
    assert.equal((await ask("/console/api/report-handled", { method: "POST", body: { env: "prod", id: 99, handled: true } })).status, 404);
    assert.equal(rows("reports")[0].handled, null);
  });

  it("needs the token and the page, like every write", async () => {
    report("reports", 5, "aaaaaaaaaaaa", "2026-10-12");
    const body = { env: "prod", id: 1, handled: true };
    assert.equal((await ask("/console/api/report-handled", { method: "POST", body, jwt: null })).status, 404);
    assert.equal((await ask("/console/api/report-handled", { method: "POST", body, page: false })).status, 403);
    assert.equal(rows("reports")[0].handled, null);
  });

  it("starts a player's new report again as waiting", async () => {
    const send = () => worker.fetch(new Request(`${ORIGIN}/report?appId=5&app=0.8.1&device=quest&voter=${VOTER}`, { method: "POST", body: ZIP }), env);
    await send();
    const { reports } = await list();
    await ask("/console/api/report-handled", { method: "POST", body: { env: "prod", id: reports[0].id, handled: true } });
    assert.notEqual((await list()).reports[0].handled, null);
    await send();
    assert.equal((await list()).reports[0].handled, null);
  });

  it("adds the column to a database made before it, and keeps its reports", () => {
    const old = new DatabaseSync(":memory:");
    old.exec(readFileSync(new URL("./schema.sql", import.meta.url), "utf8").replaceAll(/^\s*handled +TEXT.*\n/gm, ""));
    old.prepare("INSERT INTO reports (app_id, voter, app, device, size, data, updated) VALUES (1, 'aaaaaaaaaaaa', '0.7.4', 'quest', 4, 'UEsD', '2026-10-08')").run();
    old.exec(readFileSync(new URL("./migrations/0005_reports_handled.sql", import.meta.url), "utf8"));
    assert.deepEqual({ ...old.prepare("SELECT app_id, voter, handled FROM reports").get() }, { app_id: 1, voter: "aaaaaaaaaaaa", handled: null });
  });
});

describe("the list of incompatible games", () => {
  const reason = { id: "anti-tamper", title: { en: "Protected against modification", fr: "Protégé contre la modification" }, text: { en: "the game closes itself after a few seconds.", fr: "le jeu se ferme de lui-même au bout de quelques secondes." } };
  const post = (path, body) => ask(`/console/api/${path}`, { method: "POST", body });
  const setReason = (extra = {}, environment = "prod") => post("reason-set", { env: environment, ...reason, ...extra });
  const setGame = (extra = {}, environment = "prod") => post("incompatible-set", { env: environment, appId: 438100, name: "Some game", reason: "anti-tamper", ...extra });
  // The answer an app that asks with ?v=2 gets: every line, with the kind of each reason and the devices of each game.
  const publicList = async (path = "/incompatible?v=2") => (await worker.fetch(new Request(`${ORIGIN}${path}`), env)).json();

  it("is empty until the developer adds a reason and a game, and the list is public", async () => {
    assert.deepEqual(await publicList(), { v: 1, reasons: {}, games: [] });
    assert.equal((await setReason()).status, 200);
    assert.equal((await setGame()).status, 200);
    assert.deepEqual(await publicList(), {
      v: 1,
      reasons: { "anti-tamper": { kind: "blocks", title: reason.title, text: reason.text } },
      games: [{ appId: 438100, name: "Some game", reason: "anti-tamper", devices: [], codes: [] }],
    });
  });

  it("gives, for a game limited to a named device, the model codes and codenames of that device, so the app keeps no list of names", async () => {
    assert.equal((await setReason()).status, 200);
    assert.equal((await setGame({ devices: ["Pico 4"] })).status, 200);
    const [game] = (await publicList()).games;
    assert.deepEqual(game.devices, ["Pico 4"]);
    for (const code of ["A8110", "A8170", "PICOA8110"]) assert.ok(game.codes.includes(code), code);
    assert.ok(!game.codes.includes("A92Y0"));
  });

  it("tells a reason that warns from one that blocks, and a reason blocks unless it says it warns", async () => {
    assert.equal((await setReason({ id: "sometimes-closes", kind: "warns" })).status, 200);
    assert.equal((await setReason()).status, 200);
    const list = await publicList();
    assert.equal(list.reasons["sometimes-closes"].kind, "warns");
    assert.equal(list.reasons["anti-tamper"].kind, "blocks");
    assert.equal((await setReason({ id: "sometimes-closes", kind: "nonsense" })).status, 400);
    assert.equal((await publicList()).reasons["sometimes-closes"].kind, "warns");
  });

  it("gives an older app, which asks without ?v=2, only the games that block on every device, with nothing it does not know", async () => {
    await setReason({ id: "everywhere" });
    await setReason({ id: "sometimes-closes", kind: "warns" });
    await setGame({ appId: 1, name: "Everywhere", reason: "everywhere" });
    await setGame({ appId: 2, name: "Only Quest", reason: "everywhere", devices: ["quest"] });
    await setGame({ appId: 3, name: "Warned", reason: "sometimes-closes" });
    await setGame({ appId: 4, name: "Warned on Quest 3", reason: "sometimes-closes", devices: ["Meta Quest 3"] });
    const older = await publicList("/incompatible");
    assert.deepEqual(older.games, [{ appId: 1, name: "Everywhere", reason: "everywhere" }]);
    assert.deepEqual(Object.keys(older.reasons), ["everywhere"]);
    assert.equal(older.v, 1);
    assert.equal("kind" in older.reasons.everywhere, false);
    // The test builds are told the same way.
    assert.deepEqual((await publicList("/test/incompatible")).games, []);
    // An app that asks with ?v=2 gets every line.
    const newer = await publicList("/incompatible?v=2");
    assert.deepEqual(newer.games.map((g) => g.appId), [1, 2, 3, 4]);
    assert.equal(newer.reasons["sometimes-closes"].kind, "warns");
  });

  it("limits a game to the devices named, and a game with none is incompatible everywhere", async () => {
    await setReason();
    assert.equal((await setGame({ devices: ["Quest", " Meta Quest 3 ", "quest", ""] })).status, 200);
    assert.equal((await setGame({ appId: 5, name: "Other" })).status, 200);
    const games = (await publicList()).games;
    assert.deepEqual(games.find((g) => g.appId === 438100).devices, ["Quest", "Meta Quest 3"]);
    assert.deepEqual(games.find((g) => g.appId === 5).devices, []);
    // The console sees the same names, and setting the game again without any makes it incompatible everywhere.
    assert.deepEqual((await (await ask("/console/api/incompatible?env=prod")).json()).games.find((g) => g.appId === 438100).devices, ["Quest", "Meta Quest 3"]);
    assert.equal((await setGame({})).status, 200);
    assert.deepEqual((await publicList()).games.find((g) => g.appId === 438100).devices, []);
  });

  it("lets a game have one line for each reason, each with its own devices", async () => {
    await setReason();
    await setReason({ id: "crash", title: { en: "Crashes", fr: "Plante" } });
    await setGame({ devices: ["quest"] });
    await setGame({ reason: "crash", devices: ["pico"] });
    const games = (await publicList()).games;
    assert.deepEqual(games.map((g) => [g.reason, g.devices]), [["anti-tamper", ["quest"]], ["crash", ["pico"]]]);
    // Taking one reason off leaves the other; without a reason the whole game goes.
    assert.equal((await post("incompatible-remove", { env: "prod", appId: 438100, reason: "crash" })).status, 200);
    assert.deepEqual((await publicList()).games.map((g) => g.reason), ["anti-tamper"]);
    assert.equal((await post("incompatible-remove", { env: "prod", appId: 438100, reason: "crash" })).status, 404);
    await setGame({ reason: "crash" });
    assert.equal((await post("incompatible-remove", { env: "prod", appId: 438100 })).status, 200);
    assert.deepEqual((await publicList()).games, []);
  });

  it("refuses devices that are not plain names", async () => {
    await setReason();
    assert.equal((await setGame({ devices: "quest" })).status, 400);
    assert.equal((await setGame({ devices: ["<b>"] })).status, 400);
    assert.equal((await setGame({ devices: ["a".repeat(41)] })).status, 400);
    assert.equal((await setGame({ devices: [1] })).status, 400);
    assert.equal((await setGame({ devices: ["a", "b", "c", "d", "e", "f", "g", "h", "i"] })).status, 400);
    assert.deepEqual((await publicList()).games, []);
  });

  it("refuses a game whose reason does not exist, and never takes a text for a game", async () => {
    assert.equal((await setGame({ reason: "nope" })).status, 400);
    await setReason();
    assert.equal((await setGame({ reason: "Bad Id" })).status, 400);
    assert.equal((await setGame({ reason: undefined })).status, 400);
    assert.deepEqual((await publicList()).games, []);
  });

  it("keeps the real list and the test list apart", async () => {
    await setReason({}, "test");
    await setGame({}, "test");
    assert.deepEqual((await publicList()).games, []);
    assert.equal((await publicList("/test/incompatible?v=2")).games.length, 1);
  });

  it("changing the texts of a reason reaches every game that names it", async () => {
    await setReason();
    await setGame();
    await setGame({ appId: 5, name: "Other" });
    await setReason({ title: { en: "Crashes", fr: "Plante" } });
    const list = await publicList();
    assert.equal(list.reasons["anti-tamper"].title.fr, "Plante");
    assert.equal(list.games.length, 2);
  });

  it("a game changes reason, and is taken off when it works", async () => {
    await setReason();
    await setReason({ id: "crash", title: { en: "Crashes", fr: "Plante" } });
    await setGame();
    await setGame({ reason: "crash", was: "anti-tamper" });
    assert.deepEqual((await publicList()).games.map((g) => g.reason), ["crash"]);
    assert.equal((await post("incompatible-remove", { env: "prod", appId: 438100 })).status, 200);
    assert.deepEqual((await publicList()).games, []);
    assert.equal((await post("incompatible-remove", { env: "prod", appId: 438100 })).status, 404);
  });

  it("a reason that a game still names cannot be deleted; an unused one can", async () => {
    await setReason();
    await setGame();
    assert.equal((await post("reason-remove", { env: "prod", id: "anti-tamper" })).status, 409);
    await post("incompatible-remove", { env: "prod", appId: 438100 });
    assert.equal((await post("reason-remove", { env: "prod", id: "anti-tamper" })).status, 200);
    assert.deepEqual((await publicList()).reasons, {});
  });

  it("refuses a reason with a missing language, a semicolon, markup or a bad identifier", async () => {
    for (const bad of [{ title: { en: "x" } }, { text: { en: "a; b", fr: "c" } }, { text: { en: "<b>", fr: "c" } }, { id: "A b" }, { id: "" }, { title: "x" }]) {
      assert.equal((await setReason(bad)).status, 400, JSON.stringify(bad));
    }
    assert.deepEqual((await publicList()).reasons, {});
  });

  it("is written only from the console's own page and only by the signed-in developer", async () => {
    const body = { env: "prod", ...reason };
    assert.equal((await ask("/console/api/reason-set", { method: "POST", body, page: false })).status, 403);
    assert.equal((await ask("/console/api/reason-set", { method: "POST", body, jwt: "" })).status, 404);
    assert.deepEqual((await publicList()).reasons, {});
  });

  it("is read by the console, with how many games name each reason", async () => {
    await setReason();
    await setGame();
    const answer = await (await ask("/console/api/incompatible?env=prod")).json();
    assert.equal(answer.reasons[0].uses, 1);
    assert.equal(answer.games[0].reason, "anti-tamper");
    assert.equal((await ask("/console/api/incompatible?env=nope")).status, 400);
  });
});

describe("the time of a vote", () => {
  const hour = (offset = 0) => `${new Date(Date.now() + offset * 3600_000).toISOString().slice(0, 13)}:00:00Z`;

  it("is stamped by the relay's clock when a player votes, rounded down to the hour, whatever the app sends", async () => {
    const message = { v: 1, appId: 5, voter: "0123456789abcdef0123456789abcdef", verdict: "works", app: "0.9.0", device: "quest", at: "1999-01-01T00:00:00Z" };
    const response = await worker.fetch(new Request(`${ORIGIN}/vote`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(message) }), env);
    assert.equal(response.status, 204);
    assert.equal(rows()[0].voted_at, hour());
    assert.match(rows()[0].voted_at, /^\d{4}-\d\d-\d\dT\d\d:00:00Z$/);
  });


  it("adds the column and the table to a database made before them, and keeps its votes", () => {
    const old = new DatabaseSync(":memory:");
    old.exec(legacySchema.replaceAll(/^\s*voted_at +TEXT.*\n/gm, "").replace(/CREATE TABLE IF NOT EXISTS console_seen[\s\S]*?\);/, ""));
    old.prepare("INSERT INTO votes (app_id, voter, verdict, app, game, device, offline, updated) VALUES (1, 'aaaaaaaaaaaa', 'works', '0.7.2', NULL, 'quest', 0, '2026-10-08')").run();
    old.exec(readFileSync(new URL("./migrations/0009_voted_at.sql", import.meta.url), "utf8"));
    assert.deepEqual({ ...old.prepare("SELECT app_id, voter, voted_at FROM votes").get() }, { app_id: 1, voter: "aaaaaaaaaaaa", voted_at: null });
    assert.equal(old.prepare("SELECT COUNT(*) AS n FROM console_seen").get().n, 0);
  });
});

describe("the console and the history of the answers", () => {
  it("changes the last answer of the player and leaves the ones before it as they were", async () => {
    vote(5, "aaaaaaaaaaaa", { verdict: "fails", app: "0.8.2" });
    vote(5, "aaaaaaaaaaaa", { verdict: "works", app: "0.9.0" });
    await ask("/console/api/change", { method: "POST", body: { env: "prod", appId: 5, voter: "aaaaaaaaaaaa", verdict: "fails", device: "pico" } });
    assert.deepEqual(db.prepare("SELECT verdict, device, app FROM vote_history ORDER BY id").all().map((row) => ({ ...row })), [
      { verdict: "fails", device: "quest", app: "0.8.2" },
      { verdict: "fails", device: "pico", app: "0.9.0" },
    ]);
  });

  it("removes every answer of the player for the game, and no other", async () => {
    vote(5, "aaaaaaaaaaaa", { verdict: "fails", app: "0.8.2" });
    vote(5, "aaaaaaaaaaaa", { verdict: "works", app: "0.9.0" });
    vote(5, "bbbbbbbbbbbb", { verdict: "works" });
    vote(6, "aaaaaaaaaaaa", { verdict: "works" });
    const response = await ask("/console/api/remove", { method: "POST", body: { env: "prod", appId: 5, voter: "aaaaaaaaaaaa" } });
    assert.equal(response.status, 200);
    assert.deepEqual(db.prepare("SELECT app_id, voter FROM vote_history ORDER BY id").all().map((row) => [row.app_id, row.voter]), [[5, "bbbbbbbbbbbb"], [6, "aaaaaaaaaaaa"]]);
  });

  it("adds a vote as a line of the history", async () => {
    const response = await ask("/console/api/add", { method: "POST", body: { env: "test", appId: 5, verdict: "works", device: "quest" } });
    assert.equal(response.status, 200);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM vote_history_test").get().n, 1);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM vote_history").get().n, 0);
  });
});

describe("the trail of a player in the console", () => {
  it("gives every answer of a player who answered more than once, oldest first, and the turn of the game", async () => {
    vote(5, "aaaaaaaaaaaa", { verdict: "fails", app: "0.8.2" });
    vote(5, "aaaaaaaaaaaa", { verdict: "works", app: "0.9.0" });
    vote(5, "aaaaaaaaaaaa", { verdict: "works", app: "0.9.3" });
    vote(5, "bbbbbbbbbbbb", { verdict: "works", app: "0.9.1" });
    const data = await (await ask("/console/api/votes?env=prod&appId=5")).json();
    const first = data.votes.find((v) => v.voter === "aaaaaaaaaaaa");
    assert.deepEqual(first.trail.map((line) => [line.verdict, line.app]), [["fails", "0.8.2"], ["works", "0.9.0"], ["works", "0.9.3"]]);
    // A player who answered once has no trail, and nothing about another player leaks into it.
    assert.equal("trail" in data.votes.find((v) => v.voter === "bbbbbbbbbbbb"), false);
    assert.equal(JSON.stringify(first.trail).includes("bbbbbbbbbbbb"), false);
    assert.equal(data.synth.moved, 1);
    assert.deepEqual(data.synth.turns.quest, { fixedIn: "0.9.0", failedIn: "0.8.2", stillIn: "0.9.3" });
  });
});

describe("the hour of an answer in the console", () => {
  it("gives the hour an answer arrived (UTC, rounded down), for the answer and for each line of its trail", async () => {
    await ask("/console/api/add", { method: "POST", body: { env: "prod", appId: 5, verdict: "works", device: "quest" } });
    const voter = db.prepare("SELECT voter FROM vote_history").get().voter;
    db.prepare("INSERT INTO vote_history (app_id, voter, verdict, app, game, device, offline, updated, voted_at) VALUES (5, ?, 'fails', '0.9.3', NULL, 'quest', 0, '2026-11-03', '2026-11-03T21:00:00Z')").run(voter);
    const [row] = (await (await ask("/console/api/votes?env=prod&appId=5")).json()).votes;
    assert.equal(row.votedAt, "2026-11-03T21:00:00Z");
    assert.match(row.trail[0].votedAt, /^\d{4}-\d{2}-\d{2}T\d{2}:00:00Z$/);
    assert.equal(row.trail[1].votedAt, "2026-11-03T21:00:00Z");
  });
});

describe("the feedback on the controllers in the console", () => {
  const MAPPING = "left:dpad_down>left:x;right:a>right:a";
  const OTHER = "left:dpad_down>left:y;right:a>right:a";
  const feedback = (appId, voter, answer, extra = {}) => db.prepare(`INSERT INTO ${extra.table ?? "controller_feedback"} (app_id, voter, device, mapping, preset, answer, app, updated) VALUES (?, ?, ?, ?, ?, ?, '0.9.4', '2026-11-26T10:00:00Z')`)
    .run(appId, voter, extra.device ?? "quest", extra.mapping ?? MAPPING, extra.preset ?? null, answer);
  const controllers = async (query = "env=prod&appId=5") => (await ask(`/console/api/controllers?${query}`)).json();

  it("counts, for each family of device, the players whose last answer is works, partly or not, and the mappings most confirmed", async () => {
    feedback(5, "aaaaaaaaaaaa", "works", { preset: "faces" });
    feedback(5, "bbbbbbbbbbbb", "works", { preset: "faces" });
    feedback(5, "cccccccccccc", "partial", { preset: "faces" });
    feedback(5, "dddddddddddd", "works", { mapping: OTHER });
    feedback(5, "eeeeeeeeeeee", "fails", { mapping: "left:a>none" });
    feedback(5, "aaaaaaaaaaaa", "fails", { device: "pico" });
    feedback(6, "aaaaaaaaaaaa", "works");
    const { devices } = await controllers();
    assert.deepEqual(devices.quest, {
      works: 3, partial: 1, fails: 1, auto: { works: 0, partial: 0, fails: 0 }, chosen: { works: 3, partial: 1, fails: 1 }, noControls: 0,
      // The console sees every mapping answered, the one nobody found working included.
      mappings: [{ mapping: MAPPING, preset: "faces", works: 2, partial: 1, fails: 0, apps: ["0.9.4"] }, { mapping: OTHER, preset: null, works: 1, partial: 0, fails: 0, apps: ["0.9.4"] }, { mapping: "left:a>none", preset: null, works: 0, partial: 0, fails: 1, apps: ["0.9.4"] }],
    });
    assert.deepEqual(devices.pico, { works: 0, partial: 0, fails: 1, auto: { works: 0, partial: 0, fails: 0 }, chosen: { works: 0, partial: 0, fails: 1 }, noControls: 0, mappings: [{ mapping: MAPPING, preset: null, works: 0, partial: 0, fails: 1, apps: ["0.9.4"] }] });
    assert.equal("phone" in devices, false);
  });

  it("tells which versions of GamePort gave each mapping, since the automatic split changes from one version to the next", async () => {
    const view = "left:view>left:menu";
    const noView = "left:view>none";
    db.prepare("INSERT INTO controller_feedback (app_id, voter, device, mapping, preset, answer, app, updated) VALUES (5, 'aaaaaaaaaaaa', 'pico', ?, 'auto', 'partial', '0.9.6', '2026-11-26T10:00:00Z')").run(view);
    db.prepare("INSERT INTO controller_feedback (app_id, voter, device, mapping, preset, answer, app, updated) VALUES (5, 'bbbbbbbbbbbb', 'pico', ?, 'auto', 'partial', '0.11.0', '2026-11-26T10:00:00Z')").run(noView);
    const { devices } = await controllers();
    const apps = Object.fromEntries(devices.pico.mappings.map((m) => [m.mapping, m.apps]));
    assert.deepEqual(apps, { [view]: ["0.9.6"], [noView]: ["0.11.0"] });
  });

  it("counts apart the answers on the automatic mapping and the ones on a mapping the players chose, and gives the home both numbers of players", async () => {
    feedback(5, "aaaaaaaaaaaa", "works", { preset: "auto", mapping: OTHER });
    feedback(5, "bbbbbbbbbbbb", "fails", { preset: "auto", mapping: OTHER });
    feedback(5, "cccccccccccc", "partial", { preset: "auto", mapping: OTHER });
    feedback(5, "dddddddddddd", "works", { preset: "faces" });
    feedback(5, "eeeeeeeeeeee", "works");
    feedback(5, "aaaaaaaaaaaa", "works", { device: "pico" });
    feedback(7, "ffffffffffff", "works", { table: "controller_feedback_test", preset: "auto" });
    const { devices } = await controllers();
    assert.deepEqual(devices.quest.auto, { works: 1, partial: 1, fails: 1 });
    assert.deepEqual(devices.quest.chosen, { works: 2, partial: 0, fails: 0 });
    assert.deepEqual({ works: devices.quest.works, partial: devices.quest.partial, fails: devices.quest.fails }, { works: 3, partial: 1, fails: 1 });
    assert.deepEqual(devices.pico.chosen, { works: 1, partial: 0, fails: 0 });
    // aaaa answered on the automatic mapping (Quest) and on a chosen one (Pico): counted in both.
    assert.deepEqual((await (await ask("/console/api/home?env=prod")).json()).controllers, { games: 1, players: 5, auto: 3, chosen: 3 });
    assert.deepEqual((await (await ask("/console/api/home?env=test")).json()).controllers, { games: 1, players: 1, auto: 1, chosen: 0 });
  });

  it("counts apart the votes that say the game works but not the controls, which stay works for the game", async () => {
    vote(5, "aaaaaaaaaaaa", { verdict: "works", issues: "no_controls" });
    vote(5, "bbbbbbbbbbbb", { verdict: "works" });
    vote(5, "cccccccccccc", { verdict: "works", issues: "no_controls", device: "pico" });
    // An old "does not work" that ticked only the controls stays "does not work" and is not counted here.
    vote(5, "dddddddddddd", { verdict: "fails", issues: "no_controls" });
    const { devices } = await controllers();
    assert.equal(devices.quest.noControls, 1);
    assert.equal(devices.pico.noControls, 1);
    const [game] = await summary();
    assert.deepEqual({ works: game.works, fails: game.fails }, { works: 3, fails: 1 });
    // A vote marked as fixed counts as "works" with no problem.
    db.prepare("UPDATE vote_history SET fixed = '2026-11-01' WHERE voter = 'aaaaaaaaaaaa'").run();
    assert.equal((await controllers()).devices.quest, undefined);
  });

  it("reads the real set and the test set apart, and refuses a set or a game it does not know", async () => {
    feedback(5, "aaaaaaaaaaaa", "works");
    feedback(5, "bbbbbbbbbbbb", "fails", { table: "controller_feedback_test" });
    assert.equal((await controllers()).devices.quest.works, 1);
    assert.deepEqual((await controllers("env=test&appId=5")).devices.quest, { works: 0, partial: 0, fails: 1, auto: { works: 0, partial: 0, fails: 0 }, chosen: { works: 0, partial: 0, fails: 1 }, noControls: 0, mappings: [{ mapping: MAPPING, preset: null, works: 0, partial: 0, fails: 1, apps: ["0.9.4"] }] });
    assert.equal((await ask("/console/api/controllers?env=other&appId=5")).status, 400);
    assert.equal((await ask("/console/api/controllers?env=prod&appId=0")).status, 400);
    assert.equal((await ask("/console/api/controllers?env=prod&appId=5", { jwt: "" })).status, 404);
  });

  it("gives no feedback on a database that has not had the migration, and no player in what it gives", async () => {
    feedback(5, "aaaaaaaaaaaa", "works");
    const text = JSON.stringify(await controllers());
    assert.ok(!text.includes("aaaaaaaaaaaa"));
    db.exec("DROP TABLE controller_feedback");
    assert.deepEqual(await controllers(), { devices: {} });
    assert.deepEqual((await (await ask("/console/api/home?env=prod")).json()).controllers, { games: 0, players: 0, auto: 0, chosen: 0 });
  });

  it("gives the home the games that have feedback and the players who answered", async () => {
    feedback(5, "aaaaaaaaaaaa", "works");
    feedback(5, "bbbbbbbbbbbb", "fails");
    feedback(6, "aaaaaaaaaaaa", "works");
    feedback(6, "aaaaaaaaaaaa", "works", { device: "pico" });
    feedback(7, "cccccccccccc", "works", { table: "controller_feedback_test" });
    assert.deepEqual((await (await ask("/console/api/home?env=prod")).json()).controllers, { games: 2, players: 2, auto: 0, chosen: 2 });
    assert.deepEqual((await (await ask("/console/api/home?env=test")).json()).controllers, { games: 1, players: 1, auto: 0, chosen: 1 });
  });

  it("keeps no_controls on an answer that works when the developer changes or adds it, and drops the other codes", async () => {
    vote(5, "aaaaaaaaaaaa", { verdict: "fails", issues: "no_controls,slow" });
    await ask("/console/api/change", { method: "POST", body: { env: "prod", appId: 5, voter: "aaaaaaaaaaaa", verdict: "works" } });
    assert.equal(db.prepare("SELECT issues FROM vote_history").get().issues, "no_controls");
    vote(6, "bbbbbbbbbbbb", { verdict: "fails", issues: "slow" });
    await ask("/console/api/change", { method: "POST", body: { env: "prod", appId: 6, voter: "bbbbbbbbbbbb", verdict: "works" } });
    assert.equal(db.prepare("SELECT issues FROM vote_history WHERE app_id = 6").get().issues, null);
    await ask("/console/api/add", { method: "POST", body: { env: "test", appId: 7, verdict: "works", device: "quest", issues: ["no_controls", "slow"] } });
    assert.equal(db.prepare("SELECT issues FROM vote_history_test").get().issues, "no_controls");
  });

  it("shows the page its card of controllers", async () => {
    const html = await (await ask("/console")).text();
    assert.ok(html.includes("/console/api/controllers?env="));
  });
});

describe("the messages shown on the page of a game", () => {
  const post = (path, body) => ask(`/console/api/${path}`, { method: "POST", body });
  const message = { id: "post-processing", tone: "warning", title: { en: "Turn off post-processing", fr: "Désactiver le post-traitement" }, text: { en: "the game works, but its post-processing causes visual artifacts.", fr: "le jeu fonctionne, mais son post-traitement provoque des artefacts." } };
  const setNotice = (extra = {}, environment = "prod") => post("notice-set", { env: environment, appId: 1215950, name: "Getaway Storm", ...message, ...extra });
  const publicList = async (path = "/notices") => (await worker.fetch(new Request(`${ORIGIN}${path}`), env)).json();

  it("is empty until the developer adds a message, and the list is public", async () => {
    assert.deepEqual(await publicList(), { v: 1, notices: [] });
    assert.equal((await setNotice()).status, 200);
    assert.deepEqual(await publicList(), {
      v: 1,
      notices: [{ appId: 1215950, id: "post-processing", name: "Getaway Storm", tone: "warning", devices: [], codes: [], title: message.title, text: message.text }],
    });
  });

  it("never marks the game as incompatible", async () => {
    assert.equal((await setNotice()).status, 200);
    assert.deepEqual((await publicList("/incompatible?v=2")).games, []);
    assert.deepEqual((await (await ask("/console/api/incompatible?env=prod")).json()).games, []);
  });

  it("keeps the real set and the test set apart", async () => {
    assert.equal((await setNotice({}, "test")).status, 200);
    assert.deepEqual((await publicList("/notices")).notices, []);
    assert.equal((await publicList("/test/notices")).notices.length, 1);
  });

  it("gives, for a message limited to a named device, the model codes of that device", async () => {
    assert.equal((await setNotice({ devices: ["Pico 4"] })).status, 200);
    const [notice] = (await publicList()).notices;
    assert.deepEqual(notice.devices, ["Pico 4"]);
    assert.ok(notice.codes.includes("A8110"));
  });

  it("changes the words of a message in place, and an identifier that changes replaces the old line", async () => {
    await setNotice();
    await setNotice({ text: { en: "changed.", fr: "changé." } });
    let list = (await publicList()).notices;
    assert.equal(list.length, 1);
    assert.equal(list[0].text.en, "changed.");
    await setNotice({ id: "turn-it-off", was: "post-processing" });
    list = (await publicList()).notices;
    assert.deepEqual(list.map((n) => n.id), ["turn-it-off"]);
  });

  it("takes a message off, and refuses what is not a message", async () => {
    await setNotice();
    assert.equal((await post("notice-remove", { env: "prod", appId: 1215950, id: "post-processing" })).status, 200);
    assert.deepEqual((await publicList()).notices, []);
    assert.equal((await post("notice-remove", { env: "prod", appId: 1215950, id: "post-processing" })).status, 404);
    assert.equal((await setNotice({ id: "Bad Id" })).status, 400);
    assert.equal((await setNotice({ tone: "loud" })).status, 400);
    assert.equal((await setNotice({ title: { en: "only english" } })).status, 400);
    assert.equal((await setNotice({ text: { en: "a; b", fr: "c" } })).status, 400);
    assert.equal((await setNotice({ appId: -1 })).status, 400);
  });

  it("lists the messages in the console, and the page opens", async () => {
    await setNotice();
    const answer = await (await ask("/console/api/notices?env=prod")).json();
    assert.equal(answer.notices[0].id, "post-processing");
    assert.equal((await ask("/console/api/notices?env=nope")).status, 400);
    assert.equal((await ask("/console/prod/notices")).status, 200);
  });
});

describe("the findings of the reports in the console", () => {
  const RUN = "hook of GamePort ran in the game: yes\nOpenXR session reached focus: yes\nframe rate: median 71 of 72, lowest tenth 20, over 41 s\n";
  const crashZip = () => makeZip({
    "diagnosis.txt": { text: `${RUN}native crash seen in the log of the game: signal 11 (SIGSEGV), fault address 0x1c, thread Thread-4\n`, deflate: true },
    "crash-forensics.txt": { text: "call stack printed in game: signal 11 (SIGSEGV), code 1, fault address 0x1c, thread Thread-4\n  #00 pc 0x16da00 libunity.so (sym+12) BuildId: abcdef0123456789\n" },
  });
  const insert = (table, appId, voter, data, extra = {}) => {
    db.prepare(`INSERT INTO ${table} (app_id, voter, app, device, size, data, updated) VALUES (?, ?, '0.9.5', 'pico', ?, ?, '2026-12-01')`).run(appId, voter, data.length, Buffer.from(data).toString("base64"));
    if (table === "reports") db.prepare("UPDATE reports SET finding = ?, fingerprint = ? WHERE app_id = ? AND voter = ?").run(extra.finding ?? null, extra.fingerprint ?? null, appId, voter);
  };

  it("lists the finding and the fingerprint of each report, and none for the libraries", async () => {
    insert("reports", 5, "aaaaaaaaaaaa", crashZip(), { finding: "NATIVE_CRASH_LOCATED", fingerprint: "crash:libunity.so+16da00:abcdef01" });
    insert("reports", 6, "bbbbbbbbbbbb", crashZip(), { finding: "PICO_VULKAN_DRIVER_CRASH", fingerprint: "crash:vulkan.so+10" });
    insert("libraries", 5, "aaaaaaaaaaaa", crashZip());
    const { reports } = await (await ask("/console/api/reports?env=prod")).json();
    const by = (kind, appId) => reports.find((r) => r.kind === kind && r.appId === appId);
    assert.deepEqual([by("report", 5).finding, by("report", 5).fingerprint], ["NATIVE_CRASH_LOCATED", "crash:libunity.so+16da00:abcdef01"]);
    assert.deepEqual([by("report", 5).known, by("report", 6).known], [null, "not ours"]);
    assert.deepEqual([by("libraries", 5).finding, by("libraries", 5).known], [null, null]);
  });

  it("still lists the reports of a database that has not had migration 0041", async () => {
    insert("reports", 5, "aaaaaaaaaaaa", crashZip());
    db.exec("ALTER TABLE reports DROP COLUMN finding; ALTER TABLE reports DROP COLUMN fingerprint;");
    const { reports } = await (await ask("/console/api/reports?env=prod")).json();
    assert.deepEqual(reports.map((r) => [r.appId, r.finding, r.fingerprint]), [[5, null, null]]);
  });

  it("gives the zip with the analysis inside, computed now, and never stores the changed zip", async () => {
    const original = crashZip();
    insert("reports", 5, "aaaaaaaaaaaa", original);
    const answer = await ask("/console/api/report?env=prod&id=1");
    assert.equal(answer.headers.get("content-type"), "application/zip");
    const bytes = new Uint8Array(await answer.arrayBuffer());
    const { files, warnings } = await readZip(bytes, ["diagnosis.txt", "crash-forensics.txt", "analyse.txt"]);
    assert.deepEqual(warnings, []);
    assert.match(files["diagnosis.txt"], /native crash seen/);
    assert.match(files["analyse.txt"], /\[high\] NATIVE_CRASH_LOCATED/);
    assert.match(files["analyse.txt"], /to do: /);
    assert.equal(db.prepare("SELECT data FROM reports WHERE id = 1").get().data, Buffer.from(original).toString("base64"));
  });

  it("gives the libraries zip untouched", async () => {
    const original = crashZip();
    insert("libraries", 5, "aaaaaaaaaaaa", original);
    const answer = await ask("/console/api/report?env=prod&kind=libraries&id=1");
    assert.deepEqual(Buffer.from(await answer.arrayBuffer()), Buffer.from(original));
  });
});

describe("the messages to a player in the console", () => {
  const HASH = "aaaaaaaaaaaa";
  const post = (path, body, options = {}) => ask(`/console/api/${path}`, { method: "POST", body, ...options });
  const create = (extra = {}) => post("request-create", { env: "prod", voter: HASH, appId: 2981220, text: "Please test version alpha 25", days: 7, ...extra });
  const lines = (table = "player_requests") => db.prepare(`SELECT * FROM ${table} ORDER BY id`).all().map((r) => ({ ...r }));

  it("writes a message, lists it with its state, and takes it back", async () => {
    assert.equal((await create()).status, 200);
    const [row] = lines();
    assert.deepEqual([row.voter, row.app_id, row.text, row.state], [HASH, 2981220, "Please test version alpha 25", "pending"]);
    assert.equal(Date.parse(row.expires) - Date.parse(row.created), 7 * 86_400_000);
    assert.match(row.created, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/);
    const shown = await (await ask(`/console/api/requests?env=prod&voter=${HASH}`)).json();
    assert.deepEqual(shown.requests.map((r) => [r.id, r.appId, r.text, r.state]), [[row.id, 2981220, "Please test version alpha 25", "pending"]]);
    assert.equal((await post("request-cancel", { env: "prod", id: row.id })).status, 200);
    assert.deepEqual((await (await ask(`/console/api/requests?env=prod&voter=${HASH}`)).json()).requests.map((r) => r.state), ["expired"]);
    assert.equal((await post("request-cancel", { env: "prod", id: row.id })).status, 404);
  });

  it("keeps the real set and the test set apart", async () => {
    await create({ env: "test" });
    assert.equal(lines().length, 0);
    assert.equal(lines("player_requests_test").length, 1);
    assert.deepEqual((await (await ask(`/console/api/requests?env=prod&voter=${HASH}`)).json()).requests, []);
  });

  it("shows a message whose time ran out as expired", async () => {
    await create();
    db.prepare("UPDATE player_requests SET expires = '2020-01-01T00:00:00Z'").run();
    assert.deepEqual((await (await ask(`/console/api/requests?env=prod&voter=${HASH}`)).json()).requests.map((r) => r.state), ["expired"]);
  });

  it("checks every field, and cleans the text without interpreting it", async () => {
    for (const bad of [{ voter: "short" }, { voter: "AAAAAAAAAAAA" }, { voter: "aaaaaaaaaaaa'; --" }, { appId: 0 }, { appId: "5" }, { appId: 3_000_000_000 }, { days: 5 }, { days: "7" }, { days: undefined },
      { text: "" }, { text: "   " }, { text: "\u0000\n\t" }, { text: "x".repeat(201) }, { text: 5 }, { text: null }, { env: "staging" }]) {
      assert.equal((await create(bad)).status, 400, JSON.stringify(bad));
    }
    assert.equal(lines().length, 0);
    assert.equal((await create({ text: "  a\u0000b\nc\u007fd  <b>x</b> [y](z) " })).status, 200);
    assert.equal(lines()[0].text, "a b c d <b>x</b> [y](z)");
    assert.equal((await create({ text: "x".repeat(200) })).status, 200);
  });

  it("refuses a fourth message waiting for the same player and game", async () => {
    for (let i = 0; i < 3; i++) assert.equal((await create({ text: `m${i}` })).status, 200);
    assert.equal((await create()).status, 409);
    assert.equal((await create({ appId: 1 })).status, 200);
    assert.equal(lines().length, 4);
  });

  it("cancels only what waits, and checks the id", async () => {
    await create();
    await create();
    const [first] = lines();
    db.prepare("UPDATE player_requests SET state = 'answered' WHERE id = ?").run(first.id);
    assert.equal((await post("request-cancel", { env: "prod", id: first.id })).status, 404);
    for (const id of [0, -1, 1.5, "1", null, undefined]) assert.equal((await post("request-cancel", { env: "prod", id })).status, 400, String(id));
    assert.deepEqual(lines().map((r) => r.state), ["answered", "pending"]);
  });

  it("needs the console's token and the console's own page for every write and every read", async () => {
    for (const [path, body] of [["request-create", { env: "prod", voter: HASH, appId: 5, text: "x", days: 3 }], ["request-cancel", { env: "prod", id: 1 }]]) {
      assert.equal((await post(path, body, { jwt: null })).status, 404, path);
      assert.equal((await post(path, body, { page: false })).status, 403, path);
      assert.equal((await post(path, body, { signer: otherKeys })).status, 404, path);
      assert.equal((await ask(`/console/api/${path}`)).status, 405, path);
    }
    assert.equal((await ask(`/console/api/requests?env=prod&voter=${HASH}`, { jwt: null })).status, 404);
    assert.equal((await ask(`/console/api/requests?env=prod&voter=bad`)).status, 400);
    assert.equal((await ask(`/console/api/requests?env=nope&voter=${HASH}`)).status, 400);
    assert.equal(lines().length, 0);
  });

  it("is what the app then reads, and what its answer closes", async () => {
    const hashed = await voterHash(VOTER, "salt");
    await create({ voter: hashed });
    const app = async () => (await (await worker.fetch(new Request(`${ORIGIN}/requests?voter=${VOTER}`), env)).json()).requests;
    assert.deepEqual((await app()).map((r) => r.text), ["Please test version alpha 25"]);
    await worker.fetch(new Request(`${ORIGIN}/vote`, { method: "POST", body: JSON.stringify({ v: 1, appId: 2981220, verdict: "works", app: "0.9.5", device: "quest", voter: VOTER }) }), env);
    assert.deepEqual(await app(), []);
    assert.deepEqual((await (await ask(`/console/api/requests?env=prod&voter=${hashed}`)).json()).requests.map((r) => r.state), ["answered"]);
  });
});

describe("the filter by price", () => {
  // The list as the page draws it, on a page made of what it touches only: the names it shows, the chips, and the note about the prices that are not known.
  const start = () => {
    const page = consolePage("n");
    const between = (from, to) => page.slice(page.indexOf(from), page.indexOf(to, page.indexOf(from)));
    const fields = {};
    const field = (id) => (fields[id] ??= { value: "", kids: [], on: {}, classList: { toggle: () => {} }, style: { setProperty: () => {} }, setAttribute: (name, value) => { fields[id][name] = value; }, addEventListener: (name, act) => { fields[id].on[name] = act; }, appendChild: (kid) => fields[id].kids.push(kid), focus: () => {}, setPointerCapture: () => {}, getBoundingClientRect: () => ({ left: 0, width: 22 + 13 * 20 }) });
    const doc = { getElementById: field, querySelectorAll: () => [], createTextNode: (words) => ({ words }) };
    const make = (tag, attrs = {}, kids = []) => ({ attrs, kids, text: attrs.text, addEventListener: (name, act) => { attrs.act = act; } });
    const state = {
      games: [], extra: {}, counts: {}, prices: {}, lowest: {}, incompat: {}, waiting: {}, statuses: {}, device: "all", engine: "all", kind: "all", deal: "all", avail: "all", priceCurrency: "EUR",
    };
    const source = between("/** The totals of every game.", "/** The newest release of GamePort") + between("/**\n * The filters that are on, each as a chip", "/** The colour of a sale goes") + between("/**\n * The filter by price of the list", "function money(") +
      between("/** A count and its word", "function trText");
    const kept = {};
    const names = "state, L, el, document, iconSvg, localStorage, location, history, LANG, ICON_HANDLED, engineFilterOn, saleTag, STATUS_CHOICES, goneShort, requestAnimationFrame, setTimeout, steamFilterOn, steamOnlineMark";
    const made = new Function(...names.split(", "), `${source}; return { drawGames, startPriceFilter, setPriceStep, settlePrice, loadFilters, priceRange, priceChoice, priceMove, priceText, PRICE_STEPS, PRICE_TOP };`)(
      state, (en, fr) => fr, make, { ...doc, body: { setAttribute: () => {} } }, () => null, { setItem: (key, value) => { kept[key] = value; }, getItem: (key) => kept[key] ?? null }, {}, {}, "fr", "", () => false, () => null, [], () => "", (act) => act(), (act) => act(), () => false, () => null);
    const list = (choice) => {
      if (choice) state.price = choice;
      field("games").kids = [];
      field("active-filters").kids = [];
      made.drawGames();
      return field("games").kids.map((row) => row.kids[1].kids[0].text);
    };
    return { ...made, state, kept, field, list, plain: (text) => text.replace(/\u00a0|\u202f/g, " ") };
  };
  const game = (appid, name, more = {}) => ({ appid, name, type: "game", vr: true, installable: true, ...more });

  it("says the range in words, and never lets the handles cross", () => {
    const { state, priceText, priceRange, priceChoice, priceMove, PRICE_STEPS, PRICE_TOP: top, plain } = start();
    const words = (choice) => plain(priceText(priceRange(choice)));
    assert.deepEqual(["all", "0-10", "5-20", "20-", "0-0", "30-"].map(words), ["Tous les prix", "Gratuit à 10 €", "5 € à 20 €", "20 € et plus", "Gratuit, démos comprises", "30 € et plus"]);
    state.hideDemos = true;
    assert.equal(words("0-0"), "Gratuit");
    // A choice that is not a range of the steps hides nothing, nor does one step alone in the middle.
    for (const broken of ["", "7-9", "20-5", "5-5", "1-1", "25-25", "x", "-5", "5-999", undefined]) assert.deepEqual(priceRange(broken), [0, top], String(broken));
    for (let low = 0; low <= top; low++) for (let high = low; high <= top; high++) {
      if (low === high && low !== 0 && low !== top) continue;
      assert.deepEqual(priceRange(priceChoice(low, high)), [low, high]);
      for (const handle of [0, 1]) for (let step = 0; step <= top; step++) {
        const [a, b] = priceMove([low, high], handle, step);
        assert.ok(a < b || (a === b && (a === 0 || a === top)), `${low}-${high}, handle ${handle} to ${step}: ${a}-${b}`);
      }
    }
    assert.deepEqual(PRICE_STEPS, [...PRICE_STEPS].sort((a, b) => a - b));
  });

  it("filters on the price now, both ends included, demos and free games at 0, and nothing too dear is lost", () => {
    const { state, list } = start();
    assert.deepEqual(list("0-5"), []);
    state.games = [game(1, "a free"), game(2, "b five"), game(3, "c 5.01"), game(4, "d on sale"), game(5, "e dear"), game(6, "f demo", { type: "demo" })];
    // No price read yet: the choice waits and hides nothing.
    assert.equal(list("0-5").length, 6);
    state.prices = { 1: [0, 0], 2: [500, 500], 3: [501, 501], 4: [499, 4999, 1], 5: [19999, 19999] };
    assert.deepEqual(list("0-5"), ["a free", "b five", "d on sale", "f demo"]);
    assert.deepEqual(list("0-0"), ["a free", "f demo"]);
    assert.deepEqual(list("5-10"), ["b five", "c 5.01"]);
    assert.deepEqual(list("30-"), ["e dear"]);
    assert.equal(list("all").length, 6);
  });

  it("says how many games are left out for want of a known price, among those the other filters keep", () => {
    const { state, list, field } = start();
    state.games = [game(1, "a"), game(2, "b coming", { installable: false }), game(3, "c removed", { installable: false, delisted: true })];
    state.prices = { 1: [300, 300] };
    assert.equal(list("all").length, 3);
    assert.equal(field("price-unknown-list").hidden, true);
    assert.deepEqual(list("0-5"), ["a"]);
    assert.deepEqual([field("price-unknown").textContent, field("price-unknown-list").hidden], ["2 jeux sans prix connu, masqués", false]);
    state.avail = "soon";
    assert.deepEqual(list(), []);
    assert.equal(field("price-unknown-list").textContent, "1 jeu sans prix connu, masqué");
  });

  it("combines with the other filters, and the last touched wins where the two could only give nothing", () => {
    const { state, list, settlePrice } = start();
    state.games = [game(1, "a sale"), game(2, "b sale dear"), game(3, "c full"), game(4, "d free", { vr: false })];
    state.prices = { 1: [300, 600, 1], 2: [2000, 4000, 1], 3: [300, 300], 4: [0, 0] };
    state.lowest = { 1: true };
    state.deal = "sale";
    assert.deepEqual(list("0-5"), ["a sale"]);
    assert.deepEqual(list("10-"), ["b sale dear"]);
    state.deal = "best";
    assert.deepEqual(list("0-5"), ["a sale"]);
    state.deal = "all";
    state.kind = "flat";
    assert.deepEqual(list("0-5"), ["d free"]);
    const settled = (deal, price, slider) => { Object.assign(state, { deal, price }); settlePrice(slider); return [state.deal, state.price]; };
    assert.deepEqual(settled("sale", "0-5", true), ["sale", "0-5"]);
    assert.deepEqual(settled("free", "5-10", true), ["all", "5-10"]);
    assert.deepEqual(settled("free", "5-10", false), ["free", "all"]);
    assert.deepEqual(settled("sale", "0-0", true), ["all", "0-0"]);
    assert.deepEqual(settled("best", "0-0", false), ["best", "all"]);
    // The demos cost nothing: they go with any range that starts at 0, and with no other.
    const demos = (price, slider) => { Object.assign(state, { deal: "all", price, onlyDemos: true }); settlePrice(slider); return [state.onlyDemos, state.price]; };
    assert.deepEqual([demos("0-5", true), demos("0-0", false)], [[true, "0-5"], [true, "0-0"]]);
    assert.deepEqual([demos("5-10", true), demos("5-10", false)], [[false, "5-10"], [true, "all"]]);
  });

  it("settles what an older visit left behind before the list is drawn", () => {
    const { state, kept, loadFilters, list } = start();
    state.games = [game(1, "a free"), game(2, "b demo", { type: "demo" }), game(3, "c six")];
    state.prices = { 1: [0, 0], 3: [600, 600] };
    const load = (filters) => { Object.assign(state, { deal: "all", onlyDemos: false, price: "all" }); kept["gp-console-filters"] = JSON.stringify(filters); loadFilters(); return [state.price, ...list()]; };
    assert.deepEqual(load({ deal: "free", price: "5-10" }), ["all", "a free"]);
    assert.deepEqual(load({ onlyDemos: true, price: "5-10" }), ["all", "b demo"]);
    assert.deepEqual(load({ price: "5-10" }), ["5-10", "c six"]);
    assert.equal(load({ price: "5-5" }).length, 4);
  });

  it("moves with a drag, a sideways swipe or a tap, never with a scroll, and Free leaves at the first step", () => {
    const { state, field, list, startPriceFilter, PRICE_TOP: top } = start();
    state.games = [game(1, "a free"), game(2, "b sale")];
    state.prices = { 1: [0, 0], 2: [300, 600, 1] };
    startPriceFilter();
    const { on } = field("price-track");
    const send = (name, step, y = 0, pointerType = "touch") => on[name]({ button: 0, isPrimary: true, pointerId: 1, pointerType, clientX: 11 + step * 20, clientY: y, preventDefault: () => {} });
    list("all");
    // Scrolls: the finger goes down first, whatever it does after, or the browser takes it.
    send("pointerdown", 8); send("pointermove", 8, 9); send("pointermove", 4, 60); send("pointerup", 4, 60);
    assert.equal(state.price, "all");
    send("pointerdown", 8); send("pointermove", 8, 3); send("pointercancel", 8, 3); send("pointermove", 3, 3);
    assert.equal(state.price, "all");
    // Sideways, even when it goes down later.
    send("pointerdown", top); send("pointermove", 10); send("pointermove", 8, 50); send("pointerup", 8, 50);
    assert.equal(state.price, "0-10");
    // A tap brings the nearest handle, and only once the finger is lifted.
    send("pointerdown", 5);
    assert.equal(state.price, "0-10");
    send("pointerup", 5);
    assert.equal(state.price, "0-5");
    list("all");
    const chips = () => { const shown = field("active-filters").kids.map((chip) => chip.attrs["aria-label"].slice("Retirer le filtre ".length).replace(/\u00a0/g, " ")); field("active-filters").kids = []; return shown; };
    const drag = (...steps) => { chips(); send("pointerdown", steps[0], 0, "mouse"); const seen = steps.slice(1).map((step) => { send("pointermove", step, 0, "mouse"); return chips(); }); send("pointerup", steps.at(-1), 0, "mouse"); return [...seen, chips()]; };
    // From Free: the range alone at every step. A sale only leaves when the handle is let go on "Free".
    state.deal = "free";
    assert.deepEqual(drag(top, 8, 6), [["Gratuit à 10 €"], ["Gratuit à 6 €"], ["Gratuit à 6 €"]]);
    state.deal = "sale";
    assert.deepEqual(drag(6, 0, 3), [["Promo", "Gratuit, démos comprises"], ["Promo", "Gratuit à 3 €"], ["Promo", "Gratuit à 3 €"]]);
    assert.deepEqual(drag(3, 0).at(-1), ["Gratuit, démos comprises"]);
  });

  it("is a chip that takes it off, counts in the badge, and is kept", () => {
    const { state, list, field, plain, setPriceStep, loadFilters, PRICE_STEPS } = start();
    state.games = [game(1, "a")];
    state.prices = { 1: [300, 300] };
    list("all");
    assert.equal(field("filters-count").hidden, true);
    setPriceStep(1, PRICE_STEPS.indexOf(10));
    const [chip] = field("active-filters").kids;
    assert.deepEqual([plain(chip.attrs["aria-label"]), field("filters-count").textContent], ["Retirer le filtre Gratuit à 10 €", "1"]);
    assert.deepEqual([field("price-low")["aria-valuetext"], plain(field("price-high")["aria-valuetext"])], ["Gratuit", "10 €"]);
    state.price = "all";
    loadFilters();
    assert.equal(state.price, "0-10");
    chip.attrs.act();
    assert.deepEqual([state.price, field("filters-count").hidden], ["all", true]);
  });
});

describe("the ports in the console", () => {
  const add = (table, port, voter, verdict) => db.prepare(`INSERT INTO ${table} (port_id, voter, verdict, version, app, device, model, updated) VALUES (?, ?, ?, '1.0', '0.9.5', 'quest', 'Quest 3', '2026-12-30')`).run(port, voter, verdict);

  it("are listed and read apart, by set", async () => {
    add("port_votes", "doom3quest", "a".repeat(12), "works");
    add("port_votes", "doom3quest", "b".repeat(12), "fails");
    add("port_votes_test", "jkxr", "a".repeat(12), "works");
    const list = await (await ask("/console/api/ports?env=prod")).json();
    assert.deepEqual(list.ports, [{ id: "doom3quest", works: 1, fails: 1, last: "2026-12-30" }]);
    const one = await (await ask("/console/api/port?env=prod&id=doom3quest")).json();
    assert.equal(one.lines.length, 2);
    assert.match(one.lines[0].voter, /^[0-9a-f]{12}$/);
    assert.equal((await ask("/console/api/port?env=prod&id=No!")).status, 400);
    assert.equal((await ask("/console/api/ports?env=other")).status, 400);
  });

  it("have their own page, closed to whoever is not signed in", async () => {
    assert.equal((await ask("/console/prod/ports")).status, 200);
    assert.equal((await ask("/console/prod/port/doom3quest")).status, 200);
    assert.equal((await ask("/console/api/ports?env=prod", { jwt: "" })).status, 404);
  });

  it("lose one player's vote from the console, and nothing of the games", async () => {
    add("port_votes", "doom3quest", "a".repeat(12), "works");
    add("port_votes", "doom3quest", "b".repeat(12), "fails");
    add("port_votes_test", "doom3quest", "a".repeat(12), "works");
    const games = db.prepare("SELECT COUNT(*) AS n FROM votes").get().n;
    const remove = (body) => ask("/console/api/port-remove", { method: "POST", body });
    assert.equal((await remove({ env: "prod", id: "doom3quest", voter: "a".repeat(12) })).status, 200);
    assert.equal((await remove({ env: "prod", id: "doom3quest", voter: "a".repeat(12) })).status, 404);
    assert.equal((await remove({ env: "prod", id: "No!", voter: "a".repeat(12) })).status, 400);
    assert.equal((await remove({ env: "prod", id: "doom3quest", voter: "x" })).status, 400);
    assert.deepEqual(db.prepare("SELECT voter FROM port_votes").all().map((row) => row.voter), ["b".repeat(12)]);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM port_votes_test").get().n, 1);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM votes").get().n, games);
  });

  it("never count in the home of the games", async () => {
    const before = await (await ask("/console/api/home?env=prod")).json();
    add("port_votes", "doom3quest", "a".repeat(12), "works");
    assert.deepEqual(await (await ask("/console/api/home?env=prod")).json(), before);
  });
});

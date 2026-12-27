import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, it } from "node:test";
import worker, { voterHash } from "./src/server/worker.ts";

const ORIGIN = "https://relay.example.invalid";
const MINE = "0123456789abcdef0123456789abcdef";
const OTHER = "fedcba9876543210fedcba9876543210";
const APP = 2981220;
const stamp = (offsetMs) => `${new Date(Date.now() + offsetMs).toISOString().slice(0, 19)}Z`;
const HOUR = 3_600_000;

function d1(db, counter) {
  return {
    batch: async (statements) => { const done = []; for (const one of statements) done.push(await one.run()); return done; },
    prepare(sql) {
      if (counter) counter.n++;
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

let db;
let env;
let hashMine;
let hashOther;
const counter = { n: 0 };

const add = (voter, extra = {}, table = "player_requests") =>
  db.prepare(`INSERT INTO ${table} (voter, app_id, text, created, expires, state) VALUES (?, ?, ?, ?, ?, ?)`)
    .run(voter, extra.appId ?? APP, extra.text ?? "Please test version alpha 25", extra.created ?? stamp(-HOUR), extra.expires ?? stamp(24 * HOUR), extra.state ?? "pending").lastInsertRowid;
const states = (table = "player_requests") => db.prepare(`SELECT id, state FROM ${table} ORDER BY id`).all().map((r) => ({ ...r }));
const ask = (path, { method = "GET", ctx, e = env } = {}) => worker.fetch(new Request(`${ORIGIN}${path}`, { method }), e, ctx);
const list = async (voter = MINE, path = "/requests") => (await ask(`${path}?voter=${voter}`)).json();

beforeEach(async () => {
  db = new DatabaseSync(":memory:");
  db.exec(readFileSync(new URL("./schema.sql", import.meta.url), "utf8"));
  counter.n = 0;
  env = { DB: d1(db, counter), VOTER_SALT: "salt" };
  hashMine = await voterHash(MINE, "salt");
  hashOther = await voterHash(OTHER, "salt");
});

describe("the messages the app reads", () => {
  it("gives the pending messages of this player, in the shape the app expects", async () => {
    const id = add(hashMine, { expires: "2099-12-25T00:00:00Z" });
    const answer = await ask(`/requests?voter=${MINE}`);
    assert.equal(answer.status, 200);
    assert.equal(answer.headers.get("content-type"), "application/json");
    assert.equal(answer.headers.get("cache-control"), "no-store");
    assert.deepEqual(await answer.json(), { requests: [{ id: Number(id), appId: APP, text: "Please test version alpha 25", expiresAt: "2099-12-25T00:00:00Z" }] });
  });

  it("gives only this player's messages, never another's, and nothing to a player who has none", async () => {
    add(hashMine, { text: "mine" });
    add(hashOther, { text: "theirs" });
    assert.deepEqual((await list()).requests.map((r) => r.text), ["mine"]);
    assert.deepEqual((await list(OTHER)).requests.map((r) => r.text), ["theirs"]);
    assert.deepEqual(await list("00000000000000000000000000000000"), { requests: [] });
    // The id as the database keeps it is not an id the app can use: only the 32 characters the app keeps are hashed into it.
    assert.equal((await ask(`/requests?voter=${hashMine}`)).status, 400);
  });

  it("gives only the pending ones that have not run out, three at most", async () => {
    add(hashMine, { state: "answered" });
    add(hashMine, { state: "declined" });
    add(hashMine, { state: "expired" });
    add(hashMine, { expires: stamp(-HOUR) });
    for (let i = 0; i < 5; i++) add(hashMine, { text: `n${i}` });
    assert.deepEqual((await list()).requests.map((r) => r.text), ["n0", "n1", "n2"]);
  });

  it("returns text as it was written, as data and never interpreted", async () => {
    const nasty = `<script>alert(1)</script> ${"'"}; DROP TABLE player_requests; -- {{x}} [a](b)`;
    add(hashMine, { text: nasty });
    const answer = await ask(`/requests?voter=${MINE}`);
    assert.equal(answer.headers.get("content-type"), "application/json");
    assert.equal((await answer.json()).requests[0].text, nasty);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM player_requests").get().n, 1);
  });

  it("refuses a missing or malformed voter and any method but GET", async () => {
    for (const voter of ["", "short", MINE.toUpperCase(), `${MINE}0`, "x'; --"]) assert.equal((await ask(`/requests?voter=${encodeURIComponent(voter)}`)).status, 400, voter);
    assert.equal((await ask("/requests")).status, 400);
    assert.equal((await ask(`/requests?voter=${MINE}`, { method: "POST" })).status, 405);
  });

  it("has no way to list another player's messages: no route, no parameter", async () => {
    add(hashOther, { text: "theirs" });
    for (const path of ["/requests/all", "/requests/1", `/requests?voter=${MINE}&voter=${OTHER}`, `/requests?voter=${MINE}&all=1`, "/console/api/requests?env=prod&voter=aaaaaaaaaaaa"]) {
      const body = await (await ask(path)).text();
      assert.ok(!body.includes("theirs"), path);
    }
    assert.equal((await ask("/requests/all")).status, 404);
  });

  it("is rate limited", async () => {
    add(hashMine);
    const limited = { ...env, LIMITER: { limit: async () => ({ success: false }) } };
    assert.equal((await ask(`/requests?voter=${MINE}`, { e: limited })).status, 429);
    assert.equal((await ask(`/requests/decline?voter=${MINE}&id=1`, { method: "POST", e: limited })).status, 429);
    assert.deepEqual(states(), [{ id: 1, state: "pending" }]);
  });

  it("keeps the real set and the test set apart", async () => {
    add(hashMine, { text: "real" });
    add(hashMine, { text: "test" }, "player_requests_test");
    assert.deepEqual((await list(MINE, "/requests")).requests.map((r) => r.text), ["real"]);
    assert.deepEqual((await list(MINE, "/test/requests")).requests.map((r) => r.text), ["test"]);
  });

  it("answers an empty list from a database that has not had migration 0042", async () => {
    db.exec("DROP TABLE player_requests");
    assert.deepEqual(await list(), { requests: [] });
    assert.equal((await ask(`/requests/decline?voter=${MINE}&id=1`, { method: "POST" })).status, 204);
  });
});

describe("the cache of the pending messages", () => {
  const real = globalThis.caches;
  let kept;
  beforeEach(() => {
    kept = new Map();
    globalThis.caches = { default: { match: async (k) => kept.get(k.url)?.clone(), put: async (k, r) => { kept.set(k.url, r); }, delete: async (k) => kept.delete(k.url) } };
  });
  afterEach(() => { globalThis.caches = real; });

  it("reads the database once for every player and every call, for five minutes", async () => {
    add(hashMine, { text: "mine" });
    add(hashOther, { text: "theirs" });
    await list();
    const afterFirst = counter.n;
    assert.equal(afterFirst, 1);
    assert.deepEqual((await list()).requests.map((r) => r.text), ["mine"]);
    assert.deepEqual((await list(OTHER)).requests.map((r) => r.text), ["theirs"]);
    assert.equal(counter.n, afterFirst);
    const stored = [...kept.values()][0];
    assert.equal(stored.headers.get("cache-control"), "public, max-age=300");
  });

  it("runs the cached set through the clock again, so a message that ran out is not given", async () => {
    add(hashMine, { text: "soon", expires: stamp(1500) });
    await list();
    await new Promise((r) => setTimeout(r, 2100));
    assert.deepEqual(await list(), { requests: [] });
  });

  it("is dropped by a decline and by an answer, in this data centre", async () => {
    const id = add(hashMine);
    await list();
    assert.equal((await ask(`/requests/decline?voter=${MINE}&id=${id}`, { method: "POST" })).status, 204);
    assert.deepEqual(await list(), { requests: [] });
    add(hashMine, { text: "again" });
    kept.clear();
    assert.equal((await list()).requests.length, 1);
    await worker.fetch(new Request(`${ORIGIN}/vote`, { method: "POST", body: JSON.stringify({ v: 1, appId: APP, verdict: "works", app: "0.9.5", device: "quest", voter: MINE }) }), env);
    assert.deepEqual(await list(), { requests: [] });
  });
});

describe("declining a message", () => {
  it("closes the message of this player as declined", async () => {
    const id = add(hashMine);
    assert.equal((await ask(`/requests/decline?voter=${MINE}&id=${id}`, { method: "POST" })).status, 204);
    assert.deepEqual(states(), [{ id: Number(id), state: "declined" }]);
    assert.ok(db.prepare("SELECT answered_at FROM player_requests").get().answered_at);
    assert.deepEqual(await list(), { requests: [] });
  });

  it("cannot touch another player's message, and does not say whether there was one", async () => {
    const theirs = add(hashOther);
    assert.equal((await ask(`/requests/decline?voter=${MINE}&id=${theirs}`, { method: "POST" })).status, 204);
    assert.equal((await ask(`/requests/decline?voter=${MINE}&id=9999`, { method: "POST" })).status, 204);
    assert.deepEqual(states(), [{ id: Number(theirs), state: "pending" }]);
  });

  it("leaves a message that is no longer pending as it is", async () => {
    const id = add(hashMine, { state: "answered" });
    await ask(`/requests/decline?voter=${MINE}&id=${id}`, { method: "POST" });
    assert.deepEqual(states(), [{ id: Number(id), state: "answered" }]);
  });

  it("refuses what is not a voter and a plain number, and every method but POST", async () => {
    const id = add(hashMine);
    for (const query of [`voter=bad&id=${id}`, `id=${id}`, `voter=${MINE}`, `voter=${MINE}&id=0`, `voter=${MINE}&id=-1`, `voter=${MINE}&id=1.5`, `voter=${MINE}&id=1%20OR%201%3D1`, `voter=${MINE}&id=99999999999`, `voter=${MINE}&id=1e3`, `voter=${MINE}&id=01`]) {
      assert.equal((await ask(`/requests/decline?${query}`, { method: "POST" })).status, 400, query);
    }
    assert.equal((await ask(`/requests/decline?voter=${MINE}&id=${id}`)).status, 405);
    assert.deepEqual(states(), [{ id: Number(id), state: "pending" }]);
  });

  it("keeps the test set apart", async () => {
    const real = add(hashMine);
    const test = add(hashMine, {}, "player_requests_test");
    await ask(`/test/requests/decline?voter=${MINE}&id=${test}`, { method: "POST" });
    assert.deepEqual(states("player_requests_test"), [{ id: Number(test), state: "declined" }]);
    assert.deepEqual(states(), [{ id: Number(real), state: "pending" }]);
  });
});

describe("a message answered by the player's next vote or report", () => {
  const vote = (path = "/vote", voter = MINE, appId = APP) => worker.fetch(new Request(`${ORIGIN}${path}`, { method: "POST", body: JSON.stringify({ v: 1, appId, verdict: "fails", app: "0.9.5", device: "quest", voter }) }), env);
  const zip = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 1, 2, 3, 250, 255]);
  const report = (path = "/report", voter = MINE, appId = APP) => worker.fetch(new Request(`${ORIGIN}${path}?${new URLSearchParams({ appId: String(appId), app: "0.9.5", device: "quest", voter })}`, { method: "POST", body: zip }), env);

  it("is closed by a vote for that game, and the vote is saved as usual", async () => {
    const id = add(hashMine);
    assert.equal((await vote()).status, 204);
    assert.deepEqual(states(), [{ id: Number(id), state: "answered" }]);
    assert.ok(db.prepare("SELECT answered_at FROM player_requests").get().answered_at);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM votes").get().n, 1);
  });

  it("is closed by a report for that game", async () => {
    const id = add(hashMine);
    assert.equal((await report()).status, 204);
    assert.deepEqual(states(), [{ id: Number(id), state: "answered" }]);
  });

  it("is not closed by another player, another game, or the other set", async () => {
    const id = add(hashMine);
    const test = add(hashMine, {}, "player_requests_test");
    await vote("/vote", OTHER);
    await vote("/vote", MINE, APP + 1);
    await report("/report", OTHER);
    await vote("/test/vote");
    await report("/test/report", MINE, APP + 1);
    assert.deepEqual(states(), [{ id: Number(id), state: "pending" }]);
    assert.deepEqual(states("player_requests_test"), [{ id: Number(test), state: "answered" }]);
  });

  it("does not reopen a declined message, and never fails the upload without the table", async () => {
    const id = add(hashMine, { state: "declined" });
    await vote();
    assert.deepEqual(states(), [{ id: Number(id), state: "declined" }]);
    db.exec("DROP TABLE player_requests");
    assert.equal((await vote()).status, 204);
    assert.equal((await report()).status, 204);
  });
});

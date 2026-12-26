import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, it } from "node:test";
import { ALERT_DEVICES, OFFICIAL_CLIENT_DAYS, tidyOfficialClient } from "./src/server/api/official-client.ts";
import { listOfficialClient } from "./src/server/routes/official-client.ts";
import worker from "./src/server/worker.ts";

const HOOK = "https://discord.com/api/webhooks/123456789/token-abc_DEF";
const BASE = "https://relay.example.invalid";
const DAY = 86_400_000;

function d1(db) {
  return {
    prepare(sql) {
      const statement = db.prepare(sql);
      const all = (args) => ({ results: statement.all(...args).map((row) => ({ ...row })) });
      return { bind: (...args) => ({ run: async () => (statement.run(...args), { success: true }), all: async () => all(args) }), all: async () => all([]), run: async () => (statement.run(), { success: true }) };
    },
  };
}

const once = (n) => n.toString(16).padStart(32, "0");
const message = (extra = {}) => ({ v: 1, appId: 555160, reason: "refused", result: 5, build: "0123456789ab", app: "0.11.1-alpha.39", device: "quest", model: "Quest 3", codename: "eureka", once: once(1), ...extra });

let db;
let env;
let sent;
let realFetch;
const post = (body, prefix = "") => worker.fetch(new Request(`${BASE}${prefix}/official-client`, { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body) }), env);
const rows = (table = "official_client_failures") => db.prepare(`SELECT * FROM ${table}`).all().map((row) => ({ ...row }));
const settle = () => new Promise((resolve) => setTimeout(resolve, 20));
const list = async (set = "prod") => (await listOfficialClient(new URL(`${BASE}/x?env=${set}`), env)).json();

beforeEach(() => {
  db = new DatabaseSync(":memory:");
  db.exec(readFileSync(new URL("./schema.sql", import.meta.url), "utf8"));
  env = { DB: d1(db), VOTER_SALT: "salt", DISCORD_ADMIN_WEBHOOK: HOOK };
  sent = [];
  realFetch = globalThis.fetch;
  globalThis.fetch = async (url, options) => {
    if (String(url) === HOOK) sent.push(JSON.parse(options.body));
    return new Response(null, { status: 404 });
  };
});
afterEach(() => { globalThis.fetch = realFetch; });

describe("a run where the official Steam client did not connect", () => {
  it("is kept once for a device, a game, a build and a day, without the number the app sent", async () => {
    assert.equal((await post(message())).status, 204);
    assert.equal((await post(message())).status, 204);
    assert.equal((await post(message({ reason: "no_answer", result: 0 }))).status, 204);
    assert.equal(rows().length, 1);
    const [row] = rows();
    assert.deepEqual([row.app_id, row.reason, row.result, row.build, row.app, row.device, row.model, row.uncertain], [555160, "refused", 5, "0123456789ab", "0.11.1-alpha.39", "quest", "Quest 3", 0]);
    assert.ok(!JSON.stringify(row).includes(once(1)));
    assert.equal((await post(message({ appId: 10 }))).status, 204);
    assert.equal(rows().length, 2);
  });

  it("refuses what is not in the list of fields, and every value out of its bounds", async () => {
    for (const extra of [{ steamId: "1" }, { voter: once(2) }, { name: "x" }, { token: "x" }]) assert.equal((await post(message(extra))).status, 400, JSON.stringify(extra));
    for (const extra of [{ v: 2 }, { appId: 0 }, { appId: "10" }, { reason: "offline" }, { result: -1 }, { result: 1.5 }, { build: "xyz" }, { app: "?" }, { device: "toaster" }, { once: "1" }]) assert.equal((await post(message(extra))).status, 400, JSON.stringify(extra));
    assert.equal((await post("{")).status, 400);
    assert.equal((await post("[]")).status, 400);
    assert.equal((await post(message({ model: "x".repeat(600) }))).status, 413);
    assert.equal((await worker.fetch(new Request(`${BASE}/official-client`), env)).status, 405);
    env.LIMITER = { limit: async () => ({ success: false }) };
    assert.equal((await post(message())).status, 429);
    assert.equal(rows().length, 0);
  });

  it("answers 500 without its table, so that the app keeps it, and the console and the cleaning go on", async () => {
    for (const table of ["official_client_failures", "official_client_failures_test", "official_client_alerts"]) db.exec(`DROP TABLE ${table}`);
    assert.equal((await post(message())).status, 500);
    assert.deepEqual((await list()).failures, []);
    await tidyOfficialClient(env);
  });

  it("leaves the kept summary alone", async () => {
    db.prepare("INSERT INTO summary_cache (name, body, headers, built) VALUES ('kept', '{}', '{}', 1)").run();
    const before = db.prepare("SELECT * FROM summary_cache ORDER BY name").all().map((row) => ({ ...row }));
    assert.equal((await post(message())).status, 204);
    await settle();
    assert.deepEqual(db.prepare("SELECT * FROM summary_cache ORDER BY name").all().map((row) => ({ ...row })), before);
  });

  it("keeps the test set apart", async () => {
    assert.equal((await post(message(), "/test")).status, 204);
    assert.deepEqual([rows().length, rows("official_client_failures_test").length], [0, 1]);
    assert.deepEqual([(await list()).failures.length, (await list("test")).failures.length], [0, 1]);
  });
});

describe("the alert", () => {
  it("goes once for a build and a day, when enough different devices said it", async () => {
    for (let n = 1; n < ALERT_DEVICES; n++) await post(message({ once: once(n) }));
    // The same device on other games, and a run that may only have been closed, count for nothing here.
    for (const appId of [10, 20, 30]) await post(message({ appId }));
    for (let n = 50; n < 55; n++) await post(message({ once: once(n), reason: "ended_early", result: 0 }));
    await settle();
    assert.equal(sent.length, 0);
    for (let n = ALERT_DEVICES; n < ALERT_DEVICES + 4; n++) await post(message({ once: once(n) }));
    await settle();
    assert.equal(sent.length, 1);
    const text = JSON.stringify(sent[0]);
    assert.match(text, /no longer connects/);
    assert.match(text, /0123456789ab/);
    assert.match(text, /console\/prod\/defaults/);
    assert.ok(!text.includes(once(1)));
    for (const row of rows()) assert.ok(!text.includes(row.once));
  });

  it("does not add up two builds, and stops at three alerts a day whatever the builds", async () => {
    for (let n = 1; n <= ALERT_DEVICES; n++) await post(message({ once: once(n), build: `00000000000${n}` }));
    await settle();
    assert.equal(sent.length, 0);
    for (const build of ["a", "b", "c", "d", "e"]) for (let n = 1; n <= ALERT_DEVICES; n++) await post(message({ once: once(n), build: build.repeat(12) }));
    await settle();
    assert.equal(sent.length, 3);
  });

  it("does not lose the line when Discord is not set", async () => {
    delete env.DISCORD_ADMIN_WEBHOOK;
    for (let n = 1; n <= ALERT_DEVICES; n++) assert.equal((await post(message({ once: once(n) }))).status, 204);
    assert.equal(rows().length, ALERT_DEVICES);
  });
});

describe("the counts and the cleaning", () => {
  it("counts the devices by game and reason", async () => {
    await post(message());
    await post(message({ once: once(2), model: "Quest 3S", app: "0.11.1" }));
    await post(message({ once: once(3), reason: "ended_early", result: 0 }));
    const { days, failures } = await list();
    assert.equal(days, 7);
    assert.deepEqual(failures.map((f) => [f.appId, f.reason, f.n]), [[555160, "refused", 2], [555160, "ended_early", 1]]);
    assert.deepEqual(failures[0].apps.split(",").sort(), ["0.11.1", "0.11.1-alpha.39"]);
    assert.ok(!Object.hasOwn(failures[0], "once"));
    assert.equal((await listOfficialClient(new URL(`${BASE}/x?env=other`), env)).status, 400);
  });

  it("removes only the lines that reached their age", async () => {
    await post(message());
    await tidyOfficialClient(env, Date.now() + (OFFICIAL_CLIENT_DAYS - 1) * DAY);
    assert.equal(rows().length, 1);
    await tidyOfficialClient(env, Date.now() + (OFFICIAL_CLIENT_DAYS + 1) * DAY);
    assert.equal(rows().length, 0);
  });

  it("reads by the key, never the whole table", () => {
    const plan = (sql) => db.prepare(`EXPLAIN QUERY PLAN ${sql}`).all().map((row) => row.detail).join(" ");
    for (const sql of ["SELECT DISTINCT once FROM official_client_failures WHERE day = 'a' AND build = 'b' AND uncertain = 0 LIMIT 3", "SELECT app_id FROM official_client_failures WHERE day >= 'a'", "DELETE FROM official_client_failures WHERE day < 'a'"]) {
      assert.match(plan(sql), /SEARCH official_client_failures USING PRIMARY KEY/);
    }
  });
});

it("has the same tables in the migration as in the schema, and the migration can run twice", () => {
  const read = (name) => readFileSync(new URL(name, import.meta.url), "utf8");
  const fresh = new DatabaseSync(":memory:");
  fresh.exec(read("./migrations/0048_official_client.sql"));
  fresh.exec(read("./migrations/0048_official_client.sql"));
  const tables = (from) => from.prepare("SELECT name, sql FROM sqlite_master WHERE type = 'table' AND name LIKE 'official_client%' ORDER BY name").all().map((row) => ({ ...row }));
  assert.equal(tables(fresh).length, 3);
  assert.deepEqual(tables(fresh), tables(db ?? fresh));
});

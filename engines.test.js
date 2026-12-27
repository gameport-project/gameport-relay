import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { beforeEach, describe, it } from "node:test";
import worker from "./src/server/worker.ts";
import { MAX_REPORT_LINES, MAX_VOTE_LINES, enginesOf, saveReportEngine } from "./src/server/db/engines.ts";
import { copyToTest } from "./src/server/routes/copy-to-test.ts";
import { listEngines } from "./src/server/routes/engines.ts";
import { engineOfReport } from "./src/server/services/report-engine.ts";
import { gather, statements } from "./scripts/backfill_engines.mjs";
import { zip } from "./zip_support.js";

const ORIGIN = "https://relay.example.invalid";
const VOTER = "0123456789abcdef0123456789abcdef";
const TODAY = new Date().toISOString().slice(0, 10);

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

let db;
let env;
beforeEach(() => {
  db = new DatabaseSync(":memory:");
  db.exec(readFileSync(new URL("./schema.sql", import.meta.url), "utf8"));
  env = { DB: d1(db), VOTER_SALT: "salt" };
});
const kept = (table = "game_engines") => db.prepare(`SELECT app_id, build, engine, version FROM ${table} ORDER BY app_id, build, version`).all().map((row) => Object.values(row).join(" "));
const said = (history = "vote_history") => db.prepare(`SELECT app_id, game, engine FROM ${history} WHERE engine IS NOT NULL ORDER BY id`).all().map((row) => `${row.app_id} ${row.game ?? "?"} ${row.engine}`);
const read = async (appId = 5, table = "votes") => (await enginesOf(env, table, appId)).map((row) => [row.build || "?", row.name, row.version || "?", row.source, ...(row.confirmed ? [] : ["unsure"]), ...(row.current ? ["current"] : [])].join(" "));
const vote = (engine, extra = {}, path = "/vote") => worker.fetch(new Request(ORIGIN + path, {
  method: "POST", body: JSON.stringify({ v: 1, appId: 5, verdict: "works", app: "0.11.0", device: "quest", voter: VOTER, game: "1.0", ...(engine === undefined ? {} : { engine }), ...extra }),
}), env);
const zipped = (files) => zip(Object.fromEntries(Object.entries(files).map(([name, text]) => [name, { text, deflate: true }])));
const report = (files, path = "/report") => worker.fetch(new Request(`${ORIGIN}${path}?appId=5&app=0.10.0&device=quest&voter=${VOTER}`, { method: "POST", body: zipped(files) }), env);

const META = (extra = {}) => JSON.stringify({ created: "2026-12-23 23:40:00 +0100", "game.versionName": "0.4.4", "game.package": "com.gameport.g5", "game.installed": "true", "game.updatedAt": "2026-12-23 20:00:00", ...extra });
const APK = (library) => `== base.apk (86979728 bytes)\n  lib/arm64-v8a/libsteamclient.so  7271504 (7271504)\n  lib/arm64-v8a/${library}  297071488 (121276487)\n`;
const line = (tag, text, pid = 20841) => `12-23 23:35:26.363 ${pid} 20948 I ${tag.padEnd(8)}: ${text}\n`;
const HOOK = line("GamePortHook", "Workshop pages are handed to GamePort");
const UNITY = (version, pid) => line("Unity", `Built from '6000.2/staging' branch, Version '${version} (abdb44fca7f7)', Build type 'Release'`, pid);

describe("the engine an answer names", () => {
  it("is kept on the line of the answer, by build and version, and the test set stays apart", async () => {
    assert.equal((await vote({ name: "unreal", version: "5.8.0" })).status, 204);
    assert.equal((await vote({ name: "unreal", version: "5.8.0" })).status, 204);
    await vote({ name: "unreal", version: "5.8.4" }, { game: "1.1" });
    await vote({ name: "web" }, { appId: 6, game: undefined });
    assert.deepEqual(said(), ["5 1.0 unreal 5.8.0", "5 1.1 unreal 5.8.4", "6 ? web"]);
    assert.deepEqual([kept(), said("vote_history_test")], [[], []]);
    // The same answer again, from an app that does not say the engine: what was said stays.
    await vote(undefined, { game: "1.1" });
    assert.equal(said().length, 3);
    await vote({ name: "unity", version: "6000.2.13f1" }, {}, "/test/vote");
    assert.deepEqual([said().length, said("vote_history_test")], [3, ["5 1.0 unity 6000.2.13f1"]]);
    assert.deepEqual([await read(), await read(5, "votes_test")], [["1.1 unreal 5.8.4 vote unsure current", "1.0 unreal 5.8.0 vote unsure"], ["1.0 unity 6000.2.13f1 vote unsure current"]]);
  });

  it("is left out when it is not one known here, a bad version is left out alone, and the vote is always kept", async () => {
    for (const bad of [undefined, null, "unity", ["unity"], {}, { name: "Unity" }, { name: "cryengine", version: "5" }, { version: "5.8" }, { name: ["unity"] }]) assert.equal((await vote(bad)).status, 204);
    assert.deepEqual(said(), []);
    for (const version of ["x".repeat(25), "", 5.8, "5.8 4", "5'; DROP TABLE votes", null]) assert.equal((await vote({ name: "unreal", version })).status, 204);
    assert.deepEqual(said(), ["5 1.0 unreal"]);
    await vote({ name: "unity", version: "6".repeat(24) }, { appId: 7 });
    assert.equal(said()[1], `7 1.0 unity ${"6".repeat(24)}`);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM votes").get().n, 2);
  });

  it("never costs the vote nor the report on a database without the tables", async () => {
    db.exec("DROP TABLE game_engines; DROP TABLE game_engines_test; DROP INDEX vote_history_engine; ALTER TABLE vote_history DROP COLUMN engine");
    assert.equal((await vote({ name: "unreal", version: "5.8.4" })).status, 204);
    assert.equal((await report({ "report.json": META(), "apk-contents.txt": APK("libUnreal.so") })).status, 204);
    assert.equal(db.prepare("SELECT (SELECT COUNT(*) FROM votes) + (SELECT COUNT(*) FROM reports) AS n").get().n, 2);
    assert.deepEqual(await enginesOf(env, "votes"), []);
  });
});

describe("the engine read in a report", () => {
  const of = (files) => { const { engine, build, from, reason } = engineOfReport(files); return engine ? [engine.name, engine.version ?? null, build, from] : reason; };

  it("comes from the manifest of an Unreal game first, never from the line of the compatible version", () => {
    const log = HOOK + line("UE", "LogInit: Engine Version: 5.8.4-58902052+++UE5+Release-5.8") + line("UE", "LogInit: Compatible Engine Version: 5.8.0-55116800+++UE5+Release-5.8");
    for (const name of ["ue4", "unreal"]) assert.deepEqual(of({ "report.json": META(), "manifest.txt": `Meta-data:\n  com.epicgames.${name}.GameActivity.EngineVersion = 5.8.4\n`, "game-log-start.txt": log }), ["unreal", "5.8.4", "0.4.4", "manifest"]);
    assert.deepEqual(of({ "report.json": META(), "game-log-start.txt": log, "apk-contents.txt": APK("libUnreal.so") }), ["unreal", "5.8.4", "0.4.4", "log"]);
  });

  it("comes from GamePort's reading, then from the log, then from the library alone", () => {
    const files = { "report.json": META(), "engine-settings.txt": "engine: Unity 6000.2.13f1\nboot.config:\n", "game-log-start.txt": HOOK + UNITY("6000.2.13f1"), "apk-contents.txt": APK("libunity.so") };
    assert.deepEqual(of(files), ["unity", "6000.2.13f1", "0.4.4", "settings"]);
    for (const first of ["engine: Unity (version not found)\n", "engine: not recognised (no Unity data, no Unreal library in the APK)\n"]) assert.deepEqual(of({ ...files, "engine-settings.txt": first }), ["unity", "6000.2.13f1", "0.4.4", "log"]);
    assert.deepEqual(of({ ...files, "engine-settings.txt": "engine: Unity (version not found)\n", "game-log-start.txt": "" }), ["unity", null, "0.4.4", "settings"]);
    assert.deepEqual(of({ "report.json": META(), "apk-contents.txt": APK("libUE4.so") }), ["unreal", null, "0.4.4", "files"]);
    assert.deepEqual(of({ "report.json": META(), "game-log.txt": HOOK + line("Unity", "Unity version: 6000.0.85f2") }), ["unity", "6000.0.85f2", "0.4.4", "log"]);
  });

  it("does not use a line of the log that is not shown to be the game's", () => {
    const with_ = (log, library = "libunity.so") => of({ "report.json": META(), "game-log-start.txt": log, "apk-contents.txt": APK(library) });
    const alone = ["unity", null, "0.4.4", "files"];
    // Another process, no process known to be the game's, another tag, a text in the middle of a message.
    assert.deepEqual(with_(HOOK + UNITY("2022.3.1f1", 999)), alone);
    assert.deepEqual(with_(UNITY("6000.2.13f1")), alone);
    assert.deepEqual(with_(HOOK + line("Other", "Unity version: 6000.2.13f1")), alone);
    assert.deepEqual(with_(HOOK + line("Unity", "the plugin wants Unity version: 2021.1")), alone);
    // Two versions prove nothing, and neither does another engine than the one of the files.
    assert.deepEqual(with_(HOOK + UNITY("6000.2.13f1") + UNITY("6000.3.1f1")), alone);
    assert.deepEqual(with_(HOOK + UNITY("6000.2.13f1"), "libUnreal.so"), ["unreal", null, "0.4.4", "files"]);
    // The system names the process of the game too.
    assert.deepEqual(with_(line("ActivityThread", "onBindApplication, processName: com.gameport.g5, displayId: -1") + UNITY("6000.2.13f1")), ["unity", "6000.2.13f1", "0.4.4", "log"]);
    assert.deepEqual(with_(line("ActivityThread", "onBindApplication, processName: com.gameport.g55, displayId: -1") + UNITY("6000.2.13f1")), alone);
  });

  it("says why nothing was found, and leaves the build out when the game was installed again after the run", () => {
    assert.equal(of({ "report.json": META(), "apk-contents.txt": APK("libmain.so") }), "no known engine in the game's files");
    assert.equal(of({ "report.json": META(), "apk-contents.txt": APK("libunity.so") + APK("libUnreal.so") }), "no known engine in the game's files");
    assert.equal(of({ "report.json": META({ "game.installed": "false" }) }), "the game was not installed");
    assert.equal(of({ "report.json": "not json" }), "the report has no list of the game's files");
    const build = (meta) => engineOfReport({ "report.json": META(meta), "game-log-start.txt": HOOK, "apk-contents.txt": APK("libunity.so") }).build;
    assert.equal(build({}), "0.4.4");
    assert.equal(build({ "game.updatedAt": "2026-12-23 23:36:00" }), "");
    assert.equal(build({ created: "2027-01-02 10:00:00 +0100" }), "0.4.4");
    assert.equal(build({ created: "2027-01-02 10:00:00 +0100", "game.updatedAt": "2027-01-01 10:00:00" }), "");
    assert.equal(build({ "game.versionName": "1.0 (beta)" }), "");
  });

  it("is kept when the report arrives, on the line of the answer that says the same", async () => {
    const files = { "report.json": META({ "game.versionName": "1.0" }), "manifest.txt": "  com.epicgames.unreal.GameActivity.EngineVersion = 5.8.4\n" };
    assert.equal((await report(files)).status, 204);
    assert.deepEqual([kept(), await read()], [["5 1.0 unreal 5.8.4"], ["1.0 unreal 5.8.4 report current"]]);
    await vote({ name: "unreal", version: "5.8.4" });
    await report(files);
    assert.deepEqual([kept(), await read()], [["5 1.0 unreal 5.8.4"], ["1.0 unreal 5.8.4 vote,report current"]]);
    await report(files, "/test/report");
    assert.deepEqual([kept().length, kept("game_engines_test")], [1, ["5 1.0 unreal 5.8.4"]]);
  });

  it("never costs the report its finding, whatever the report holds, nor the other way round", async () => {
    const crash = { "diagnosis.txt": "native crash seen in the log of the game: signal 11 (SIGSEGV), fault address 0x1c, thread Thread-4\n", "crash-forensics.txt": "call stack printed in game: signal 11 (SIGSEGV), code 1, fault address 0x1c, thread Thread-4\n  #00 pc 0x16da00 libgame.so (sym+12)\n" };
    const odd = JSON.stringify({ "game.package": { toString: 1 }, "game.versionName": { toString: 1 }, created: { toString: 1 }, "game.updatedAt": [] });
    await report({ ...crash, "report.json": odd, "game-log-start.txt": HOOK, "apk-contents.txt": APK("libunity.so") });
    assert.deepEqual([db.prepare("SELECT finding FROM reports").get().finding, kept()], ["NATIVE_CRASH_LOCATED", ["5  unity "]]);
    // The part of the finding fails (no column for it): the engine is kept all the same.
    db.exec("ALTER TABLE reports DROP COLUMN finding; DELETE FROM game_engines");
    await report({ "report.json": META(), "apk-contents.txt": APK("libunity.so") });
    assert.deepEqual(kept(), ["5 0.4.4 unity "]);
  });

  it("is not slowed by a hostile log, and takes no name of the language for a library", () => {
    const start = "12-23 23:35:26.363 20841 20948 I ";
    const hostile = `${start}${" ".repeat(80_000)}x\n` + `${start}${" ".repeat(900)}x\n`.repeat(600);
    const from = performance.now();
    assert.deepEqual(of({ "report.json": META(), "game-log-start.txt": HOOK + hostile + UNITY("6000.2.13f1") }), ["unity", "6000.2.13f1", "0.4.4", "log"]);
    assert.ok(performance.now() - from < 1000);
    // A line too long is passed over, even one that would say a version.
    assert.equal(of({ "report.json": META(), "apk-contents.txt": APK("x"), "game-log-start.txt": HOOK + UNITY("6000.2.13f1").replace("\n", `${"x".repeat(1000)}\n`) }), "no known engine in the game's files");
    for (const name of ["constructor", "toString", "__proto__"]) assert.equal(of({ "report.json": META(), "apk-contents.txt": APK(name) }), "no known engine in the game's files");
    assert.deepEqual(of({ "report.json": META(), "apk-contents.txt": APK("constructor") + APK("libunity.so") }), ["unity", null, "0.4.4", "files"]);
  });
});

describe("the engines the console reads", () => {
  const add = (appId, build, engine, version, first, last = first, table = "game_engines") => db.prepare(`INSERT INTO ${table} VALUES (?, ?, ?, ?, ?, ?)`).run(appId, build, engine, version, first, last);

  it("puts the newest build first, whatever the order they came in, and leaves out a line that adds nothing", async () => {
    add(5, "1.10", "unreal", "5.8.4", "2026-12-01");
    add(5, "1.9", "unreal", "5.1.1", "2026-12-05");
    add(5, "", "unreal", "5.0.0", "2026-12-20");
    add(5, "1.8", "unreal", "", "2026-12-06");
    add(6, "2", "unity", "", "2026-12-06");
    assert.deepEqual((await enginesOf(env, "votes")).map((row) => `${row.appId} ${row.build} ${row.version}`), ["5 1.10 5.8.4", "5 1.9 5.1.1", "5  5.0.0", "6 2 "]);
    assert.equal((await enginesOf(env, "votes", 6)).length, 1);
    const listed = async (environment) => (await listEngines(new URL(`${ORIGIN}/?env=${environment}`), env));
    assert.deepEqual(await (await listed("prod")).json(), { games: { 5: { name: "unreal", version: "5.8.4" }, 6: { name: "unity", version: "" } }, steamOnline: [] });
    assert.deepEqual(await (await listed("test")).json(), { games: {}, steamOnline: [] });
    assert.equal((await listed("other")).status, 400);
  });

  const answer = (n, build, engine, appId = 5) => db.prepare("INSERT INTO vote_history (app_id, voter, verdict, app, game, device, updated, first_day, engine) VALUES (?, ?, 'works', '1', ?, 'quest', '2026-12-20', '2026-12-10', ?)").run(appId, String(n).padStart(12, "0"), build, engine);

  it("shows the newest version that a report or several players confirm, never a lone answer when there is better", async () => {
    // One made-up answer, for a build above all the others: it is told as not confirmed.
    add(5, "1.10", "unreal", "5.8.4", "2026-12-01");
    answer(1, "999", "unity 9999.9");
    assert.deepEqual(await read(), ["999 unity 9999.9 vote unsure", "1.10 unreal 5.8.4 report current"]);
    // The same player again counts once; a second one confirms.
    answer(1, "1.11", "unreal 5.9.0");
    answer(1, "1.11", "unreal 5.9.0");
    assert.equal((await read())[1], "1.11 unreal 5.9.0 vote unsure");
    answer(2, "1.11", "unreal 5.9.0");
    assert.deepEqual(await read(), ["999 unity 9999.9 vote unsure", "1.11 unreal 5.9.0 vote current", "1.10 unreal 5.8.4 report"]);
    assert.deepEqual((await (await listEngines(new URL(`${ORIGIN}/?env=prod`), env)).json()).games, { 5: { name: "unreal", version: "5.9.0" } });
    // Nothing better: the lone answer is shown. A made-up version does not hide the engine a report shows without its version.
    answer(1, "2", "unity 6000.2.1f1", 6);
    assert.deepEqual(await read(6), ["2 unity 6000.2.1f1 vote unsure current"]);
    add(7, "1", "unreal", "", "2026-12-01");
    answer(1, "9", "unreal 99.9", 7);
    assert.deepEqual(await read(7), ["9 unreal 99.9 vote unsure", "1 unreal ? report current"]);
    // Neither the lines nor the answer of the console say who.
    assert.deepEqual(Object.keys((await enginesOf(env, "votes", 7))[0]).sort(), ["appId", "build", "confirmed", "current", "firstSeen", "lastSeen", "name", "source", "version"]);
  });

  it("holds a flood of answers to a few lines, and none of the reports' is pushed out", async () => {
    add(5, "1.0", "unreal", "5.8.4", "2026-01-01");
    add(6, "1.0", "unreal", "5.8.4", "2026-01-01");
    db.exec("BEGIN");
    for (let n = 0; n < 500; n++) answer(n, `9.${n}`, `unity 9999.${n}`);
    answer(900, "1.1", "unreal 5.8.5");
    answer(901, "1.1", "unreal 5.8.5");
    db.exec("COMMIT");
    const lines = await read();
    assert.equal(lines.length, MAX_VOTE_LINES + 1);
    // What several players say comes before what one says, however many of those there are.
    assert.deepEqual(lines.slice(-2), ["1.1 unreal 5.8.5 vote current", "1.0 unreal 5.8.4 report"]);
    assert.deepEqual([kept().length, (await enginesOf(env, "votes")).length], [2, MAX_VOTE_LINES + 2]);
  });

  it("keeps so many lines from the reports of a game, the ones seen last, and leaves the other games alone", async () => {
    add(6, "1.0", "unreal", "5.8.4", "2025-01-01");
    for (let n = 0; n < MAX_REPORT_LINES; n++) add(5, `1.${n}`, "unreal", "5.8.4", `2026-0${1 + Math.floor(n / 28)}-${String(1 + (n % 28)).padStart(2, "0")}`);
    await saveReportEngine(env, "reports", 5, "2.0", { name: "unreal", version: "5.9.0" });
    assert.equal(kept().length, MAX_REPORT_LINES + 1);
    assert.deepEqual([kept().includes("5 1.0 unreal 5.8.4"), kept().includes("5 1.1 unreal 5.8.4"), kept().includes("5 2.0 unreal 5.9.0"), kept().includes("6 1.0 unreal 5.8.4")], [false, true, true, true]);
  });

  it("follow the copy of the production into the test set", async () => {
    add(5, "1.10", "unreal", "5.8.4", "2026-12-01");
    add(5, "1.10", "unreal", "5.8.4", "2026-12-09", "2026-12-09", "game_engines_test");
    add(6, "2", "unity", "6000.2.1f1", "2026-12-06");
    await copyToTest({}, env, "votes_test", "test");
    assert.deepEqual(db.prepare("SELECT app_id, first_seen FROM game_engines_test ORDER BY app_id").all().map((row) => ({ ...row })), [{ app_id: 5, first_seen: "2026-12-09" }, { app_id: 6, first_seen: "2026-12-06" }]);
  });

  it("widen the days they were seen, both ways", async () => {
    add(5, "1.0", "unreal", "5.8.4", "2026-01-05");
    await saveReportEngine(env, "reports", 5, "1.0", { name: "unreal", version: "5.8.4" });
    assert.deepEqual({ ...db.prepare("SELECT first_seen, last_seen FROM game_engines").get() }, { first_seen: "2026-01-05", last_seen: TODAY });
  });
});

describe("the reports kept before", () => {
  const files = { "report.json": META(), "manifest.txt": "  com.epicgames.unreal.GameActivity.EngineVersion = 5.8.4\n" };

  it("give one line for a build and a version, with their days, and can be added twice", async () => {
    const reports = [["2026-12-10", files], ["2026-12-02", files], ["2026-12-03", { "report.json": META({ "game.installed": "false" }) }]].map(([day, own]) => ({ appId: 5, day, bytes: zipped(own) }));
    const { lines, missing } = await gather((async function* () { yield* reports; yield { appId: 8, day: "2026-12-04", bytes: new Uint8Array(30) }; })());
    assert.deepEqual(lines.map(({ from, ...one }) => one), [{ appId: 5, build: "0.4.4", engine: "unreal", version: "5.8.4", first: "2026-12-02", last: "2026-12-10", reports: 2 }]);
    assert.deepEqual(missing, [{ appId: 5, day: "2026-12-03", reason: "the game was not installed" }, { appId: 8, day: "2026-12-04", reason: "the zip cannot be read (not a readable zip: no end of directory)" }]);
    const sql = statements("game_engines", lines);
    db.exec(sql);
    db.exec(sql);
    assert.deepEqual({ ...db.prepare("SELECT first_seen, last_seen FROM game_engines").get() }, { first_seen: "2026-12-02", last_seen: "2026-12-10" });
    assert.throws(() => statements("game_engines", [{ ...lines[0], build: "1'); --" }]));
  });
});

describe("a report that fails on the way", () => {
  it("is told, and the others are read", async () => {
    const good = { appId: 5, day: "2026-12-10", bytes: zipped({ "report.json": META(), "apk-contents.txt": APK("libunity.so") }) };
    const { lines, missing } = await gather([{ appId: 7, day: "2026-12-01", bytes: null }, good]);
    assert.deepEqual([lines.length, missing], [1, [{ appId: 7, day: "2026-12-01", reason: "the report cannot be read (TypeError)" }]]);
  });
});

describe("the migration", () => {
  it("gives an older database what the schema has, and takes nothing from it", () => {
    const migration = readFileSync(new URL("./migrations/0050_game_engines.sql", import.meta.url), "utf8");
    const made = new DatabaseSync(":memory:");
    made.exec(readFileSync(new URL("./schema.sql", import.meta.url), "utf8"));
    made.exec("DROP TABLE game_engines; DROP TABLE game_engines_test; DROP INDEX vote_history_engine; DROP INDEX vote_history_test_engine; ALTER TABLE vote_history DROP COLUMN engine; ALTER TABLE vote_history_test DROP COLUMN engine");
    made.exec("INSERT INTO vote_history (app_id, voter, verdict, app, device, updated) VALUES (5, 'a', 'works', '1', 'quest', '2026-12-01')");
    made.exec(migration);
    assert.equal(made.prepare("SELECT COUNT(*) AS n FROM votes").get().n, 1);
    for (const table of ["vote_history", "vote_history_test"]) assert.equal(made.prepare(`PRAGMA table_info(${table})`).all().find((column) => column.name === "engine").type, "TEXT");
    for (const table of ["game_engines", "game_engines_test"]) assert.deepEqual(made.prepare(`PRAGMA table_info(${table})`).all(), db.prepare(`PRAGMA table_info(${table})`).all());
  });
});

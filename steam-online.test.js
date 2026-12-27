import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { beforeEach, describe, it } from "node:test";
import worker from "./src/server/worker.ts";
import { MAX_PLAYER_BUILDS, MAX_UNNAMED_LINES, saveReportSteamOnline, steamOnlineBuilds, steamOnlineCounts, unnameSteamOnline } from "./src/server/db/steam-online.ts";
import { enginesOf } from "./src/server/db/engines.ts";
import { copyToTest } from "./src/server/routes/copy-to-test.ts";
import { purgeReports, removeReport } from "./src/server/routes/reports.ts";
import { remove } from "./src/server/routes/votes.ts";
import { steamOnlineOfReport } from "./src/server/services/report-steam-online.ts";
import { gather, statements } from "./scripts/backfill_steam_online.mjs";
import { zip } from "./zip_support.js";

const ORIGIN = "https://relay.example.invalid";
const ONE = "0123456789abcdef0123456789abcdef";
const TWO = "abcdef0123456789abcdef0123456789";
const TODAY = new Date().toISOString().slice(0, 10);

function d1(db) {
  return {
    batch: async (statements) => { const done = []; for (const one of statements) done.push(await one.run()); return done; },
    prepare(sql) {
      const statement = db.prepare(sql);
      const all = (args) => ({ results: statement.all(...args).map((row) => ({ ...row })) });
      const run = (args) => ({ success: true, meta: { changes: Number(statement.run(...args).changes) } });
      return { bind: (...args) => ({ run: async () => run(args), all: async () => all(args) }), all: async () => all([]), run: async () => run([]) };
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

/** The table as the app writes it (the stand-in keeps 63 characters of each call), for calls made in this order. */
const table = (...calls) => `Calls the game made to Steam through the stand-in of GamePort, in the order each was first made.\n\n${calls.map((call) => `     12x  +   0.8 s  + 867.6 s  ${call.slice(0, 63)}\n`).join("")}`;
const of = (...calls) => steamOnlineOfReport({ "steam-calls.txt": table(...calls) });
const META = (extra = {}) => JSON.stringify({ created: "2026-12-23 23:40:00 +0100", "game.versionName": "0.4.4", "game.package": "com.gameport.g5", "game.installed": "true", "game.updatedAt": "2026-12-23 20:00:00", ...extra });
const LOBBY = { "report.json": META(), "steam-calls.txt": table("JoinLobby %llu") };
const zipped = (files) => zip(Object.fromEntries(Object.entries(files).map(([name, text]) => [name, { text, deflate: true }])));
const report = (files, { voter = ONE, path = "/report", appId = 5 } = {}) => worker.fetch(new Request(`${ORIGIN}${path}?appId=${appId}&app=0.10.0&device=quest&voter=${voter}`, { method: "POST", body: zipped(files) }), env);
const vote = (extra = {}) => worker.fetch(new Request(`${ORIGIN}/vote`, { method: "POST", body: JSON.stringify({ v: 1, appId: 5, verdict: "works", app: "0.11.0", device: "quest", voter: ONE, game: "0.4.4", ...extra }) }), env);
const kept = (name = "steam_online_reports") => db.prepare(`SELECT app_id, build, code FROM ${name} ORDER BY app_id, build, code`).all().map((row) => Object.values(row).join(" "));
const counts = async (set = "votes") => (await steamOnlineCounts(env, set)).map(({ appId, lobby, sockets, p2p }) => [appId, lobby, sockets, p2p]);
const builds = async () => Object.fromEntries(Object.entries(await steamOnlineBuilds(env, "votes", 5)).map(([code, lines]) => [code, lines.map(({ build, source }) => `${build || "?"} ${source}`)]));

// The cases of the app's own test (SteamOnlineTest.kt): the two must say the same.
describe("the online functions read in a report", () => {
  it("are a yes for a real call of each one", () => {
    for (const call of ["RequestLobbyList", "CreateLobby type: %i max_members: %i", "JoinLobby %llu"]) assert.deepEqual(of(call), ["lobby"], call);
    for (const call of [
      "Steam_Networking_Sockets::ConnectP2P %i", "Steam_Networking_Sockets::ConnectP2PCustomSignaling (013)", "Steam_Networking_Sockets::ConnectBySteamID", "Steam_Networking_Sockets::ConnectToHostedDedicatedServer",
      "Steam_Networking_Sockets::CreateListenSocketP2P %i", "Steam_Networking_Sockets::CreateHostedDedicatedServerListenSocket old %i", "Steam_Networking_Messages::SendMessageToUser %llu", "Steam_Networking_Messages::AcceptSessionWithUser",
    ]) assert.deepEqual(of(call), ["sockets"], call);
    for (const call of ["Steam_Networking::SendP2PPacket len %u sendtype: %u channel: %u to:", "Steam_Networking::SendP2PPacket old"]) assert.deepEqual(of(call), ["p2p"], call);
    assert.deepEqual(of("Steam_Networking::SendP2PPacket old", "Steam_Networking_Sockets::ConnectP2P %i", "JoinLobby %llu"), ["lobby", "sockets", "p2p"]);
  });

  it("are not one for an interface, a preparation, a poll, a line of the stand-in, or a connection that does not say it goes through Steam", () => {
    assert.deepEqual(of(
      "Steam_Client::GetISteamMatchmaking %s", "Steam_Client::GetISteamNetworkingSockets", "Steam_Networking_Utils::InitRelayNetworkAccess", "Steam_Networking_Sockets::InitAuthentication",
      "Steam_Networking::IsP2PPacketAvailable channel: %i", "Steam_Networking::ReadP2PPacket %u %i", "Steam_Networking::AllowP2PPacketRelay %u", "Steam_Networking_Sockets::CreatePollGroup",
      "Steam_Networking_Sockets::ReceiveMessagesOnPollGroup %u %i", "Steam_Networking_Messages::ReceiveMessagesOnChannel", "Steam_Networking_Sockets::CreateSocketPair %u %p %p",
      "Steam_Networking_Sockets::CloseConnection %u", "AddRequestLobbyListStringFilter %s %s %i", "Searching for lobbies %zu", "steam_matchmaking_run_every_runcb", "LOBBY MESSAGE: JOIN",
      "Resend join lobby", "Steam_Networking: got msg from: %llu to: %llu size %zu type %u | me", "Steam_Networking_Sockets: got data len %u, num %u on connection %u",
      "Steam_Networking_Sockets::ConnectByIPAddress %X", "Steam_Networking_Sockets::ConnectByIPAddress old", "Steam_Networking_Sockets::ConnectByIPv4Address", "Steam_Networking_Sockets::CreateListenSocketIP",
      "Steam_Networking_Sockets::CreateListenSocketIP old1", "Steam_Networking_Sockets::CreateListenSocket %i %u %u", "Steam_Networking_Sockets::AcceptConnection %u", "Steam_Networking_Sockets::SendMessageToConnection %u, len %u, flags %i",
    ), []);
  });

  it("never come from the table of the run before, and no table is not a no", () => {
    const before = `== The run before this one: the table it left in its file ==\n${table("JoinLobby %llu")}`;
    assert.deepEqual([steamOnlineOfReport({}), steamOnlineOfReport({ "steam-calls.txt": "" }), steamOnlineOfReport({ "steam-calls.txt": before })], [null, null, null]);
    assert.deepEqual(steamOnlineOfReport({ "steam-calls.txt": `${table("Steam_User::GetSteamID")}\n\n${before}` }), []);
  });

  it("are read quickly in a hostile table, and a huge one is cut before it is read", async () => {
    const from = performance.now();
    for (const text of [" ".repeat(600_000), "1".repeat(600_000), `1x +${" ".repeat(599_000)}`, `1x + 1 s  + ${"1.".repeat(299_000)}`, `1x + 1 s + 1 s  ${"Steam_Networking::SendP2PPacket".repeat(19_000)}`, "1x + 1 s + 1 s  a\n".repeat(33_000)]) steamOnlineOfReport({ "steam-calls.txt": text });
    assert.ok(performance.now() - from < 2000);
    // Only the first part of the file is taken: a call that comes after it is not seen, and the report is saved.
    assert.equal((await report({ "report.json": META(), "steam-calls.txt": table("JoinLobby %llu") + "x".repeat(20_000_000) })).status, 204);
    assert.equal((await report({ "report.json": META(), "steam-calls.txt": "x".repeat(20_000_000) + table("Steam_Networking::SendP2PPacket old") })).status, 204);
    assert.deepEqual(kept(), ["5 0.4.4 lobby"]);
  });
});

describe("what a report shows of Steam's online functions", () => {
  it("is kept with its build when it arrives, in its own set, and nothing is written on an answer", async () => {
    await vote({ game: "0.4.1" });
    assert.equal((await report(LOBBY)).status, 204);
    assert.deepEqual([kept(), kept("steam_online_reports_test"), await counts(), await counts("votes_test")], [["5 0.4.4 lobby"], [], [[5, 1, 0, 0]], []]);
    assert.equal(db.prepare("SELECT steam_online AS said FROM vote_history").get().said, null);
    assert.deepEqual(await builds(), { lobby: ["0.4.4 report"] });
    await report({ ...LOBBY, "steam-calls.txt": table("Steam_Networking_Sockets::ConnectP2P %i") }, { path: "/test/report" });
    assert.deepEqual([kept().length, kept("steam_online_reports_test"), await counts("votes_test")], [1, ["5 0.4.4 sockets"], [[5, 0, 1, 0]]]);
    // Nothing seen, or no table: no line.
    await report({ "report.json": META(), "steam-calls.txt": table("Steam_User::GetSteamID") }, { appId: 6 });
    await report({ "report.json": META() }, { appId: 7 });
    assert.equal(kept().length, 1);
  });

  it("counts a player once with their answer, keeps an earlier yes, and names no build when the game was installed again after the run", async () => {
    await vote({ steamOnline: ["lobby"] });
    await report(LOBBY);
    assert.deepEqual([await counts(), await builds()], [[[5, 1, 0, 0]], { lobby: ["0.4.4 vote,report"] }]);
    await report({ ...LOBBY, "steam-calls.txt": table("Steam_Networking::SendP2PPacket old") });
    await report(LOBBY, { voter: TWO });
    assert.deepEqual(await counts(), [[5, 2, 0, 1]]);
    await report({ ...LOBBY, "report.json": META({ "game.updatedAt": "2026-12-23 23:36:00" }), "game-log-start.txt": "12-23 23:35:26.363 20841 20948 I Tag     : text\n" });
    assert.deepEqual([await counts(), await builds()], [[[5, 2, 0, 1]], { lobby: ["0.4.4 vote,report", "? report"], p2p: ["0.4.4 report"] }]);
  });

  it("never costs the report its finding nor its engine, nor the other way round", async () => {
    const files = { ...LOBBY, "apk-contents.txt": "  lib/arm64-v8a/libunity.so  1 (1)\n", "diagnosis.txt": "native crash seen in the log of the game: signal 11 (SIGSEGV), fault address 0x1c, thread Thread-4\n", "crash-forensics.txt": "call stack printed in game: signal 11 (SIGSEGV), code 1, fault address 0x1c, thread Thread-4\n  #00 pc 0x16da00 libgame.so (sym+12)\n" };
    db.exec("DROP TABLE steam_online_reports");
    assert.equal((await report(files)).status, 204);
    const others = () => [db.prepare("SELECT finding FROM reports").get()?.finding, db.prepare("SELECT engine FROM game_engines").get()?.engine];
    assert.deepEqual(others(), ["NATIVE_CRASH_LOCATED", "unity"]);
    // Before the migration, the answers are told all the same, and the vote is saved.
    await vote({ steamOnline: ["sockets"] });
    assert.deepEqual([await counts(), await builds()], [[[5, 0, 1, 0]], { sockets: ["0.4.4 vote"] }]);
    db.exec(readFileSync(new URL("./migrations/0051_steam_online_reports.sql", import.meta.url), "utf8"));
    db.exec("ALTER TABLE reports DROP COLUMN finding; DROP TABLE game_engines");
    assert.equal((await report(files)).status, 204);
    assert.deepEqual(kept(), ["5 0.4.4 lobby"]);
  });

  it("keeps so many builds of a game for a player, goes with the answers removed from the console, and follows the copy into the test set", async () => {
    for (let n = 0; n < MAX_PLAYER_BUILDS; n++) db.prepare("INSERT INTO steam_online_reports VALUES (5, 'a', ?, 'lobby', ?, ?)").run(`1.${n}`, `2026-01-${10 + n}`, `2026-01-${10 + n}`);
    db.exec("INSERT INTO steam_online_reports VALUES (5, 'b', '1.0', 'lobby', '2025-01-01', '2025-01-01')");
    await saveReportSteamOnline(env, "reports", 5, "a", "2.0", ["lobby", "p2p"]);
    assert.equal(kept().length, MAX_PLAYER_BUILDS + 2);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM steam_online_reports WHERE voter = 'a' AND build = '1.0'").get().n, 0);
    db.exec("INSERT INTO steam_online_reports VALUES (6, 'a', '1.0', 'lobby', '2026-01-05', '2026-01-05')");
    await saveReportSteamOnline(env, "reports", 6, "a", "1.0", ["lobby"]);
    assert.deepEqual({ ...db.prepare("SELECT first_seen, last_seen FROM steam_online_reports WHERE app_id = 6").get() }, { first_seen: "2026-01-05", last_seen: TODAY });
    // One that names the build not seen for the longest, or any other, is kept however many came the same day.
    for (let n = 0; n < MAX_PLAYER_BUILDS + 3; n++) {
      await saveReportSteamOnline(env, "reports", 8, "a", `z${n}`, ["lobby"]);
      assert.equal(db.prepare("SELECT COUNT(*) AS n FROM steam_online_reports WHERE app_id = 8 AND build = ?").get(`z${n}`).n, 1);
    }
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM steam_online_reports WHERE app_id = 8").get().n, MAX_PLAYER_BUILDS);
    db.exec("DELETE FROM steam_online_reports WHERE app_id = 8");
    await copyToTest({}, env, "votes_test", "test");
    assert.deepEqual(kept("steam_online_reports_test"), kept());
    await vote();
    const { voter } = db.prepare("SELECT voter FROM vote_history").get();
    await report(LOBBY);
    db.exec("DELETE FROM steam_online_reports WHERE build <> '0.4.4'");
    const before = kept().length;
    assert.equal((await remove({ appId: 5, voter }, env, "votes", "prod")).status, 200);
    assert.deepEqual([db.prepare("SELECT COUNT(*) AS n FROM steam_online_reports WHERE voter = ?").get(voter).n, before - kept().length], [0, 1]);
  });
});

describe("once a report is gone", () => {
  const voters = () => db.prepare("SELECT app_id, voter <> '' AS named, build, code, first_seen, last_seen FROM steam_online_reports ORDER BY app_id, named, build, code").all().map((row) => Object.values(row).join(" "));
  const idOf = (appId = 5) => db.prepare("SELECT MAX(id) AS id FROM reports WHERE app_id = ?").get(appId).id;

  it("removed by hand, what it showed stays with its days, without its player, and the lines of several become one", async () => {
    await report({ ...LOBBY, "report.json": META({ "game.versionName": "0.4.3" }) });
    await report(LOBBY);
    await report(LOBBY, { voter: TWO });
    await report(LOBBY, { appId: 6 });
    db.exec("UPDATE steam_online_reports SET first_seen = '2026-01-02', last_seen = '2026-01-03'");
    db.exec("UPDATE steam_online_reports SET last_seen = '2026-01-09' WHERE app_id = 5 AND voter = (SELECT voter FROM reports WHERE app_id = 5 ORDER BY id DESC LIMIT 1)");
    // The first player: nothing of theirs is left for this game, the other player and the other game are as they were.
    const { voter } = db.prepare("SELECT voter FROM reports WHERE app_id = 5 ORDER BY id LIMIT 1").get();
    assert.equal((await removeReport({ id: db.prepare("SELECT MIN(id) AS id FROM reports WHERE app_id = 5").get().id }, env, "votes", "prod")).status, 200);
    assert.deepEqual(voters(), ["5 0 0.4.3 lobby 2026-01-02 2026-01-03", "5 0 0.4.4 lobby 2026-01-02 2026-01-03", "5 1 0.4.4 lobby 2026-01-02 2026-01-09", "6 1 0.4.4 lobby 2026-01-02 2026-01-03"]);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM steam_online_reports WHERE app_id = 5 AND voter = ?").get(voter).n, 0);
    assert.deepEqual(await counts(), [[5, 1, 0, 0], [6, 1, 0, 0]]);
    // Libraries with the same number are not a report: the line of the other player keeps its hash.
    db.prepare("INSERT INTO libraries (id, app_id, voter, app, device, size, data, updated) SELECT id, app_id, voter, app, device, size, data, updated FROM reports").run();
    await removeReport({ id: idOf(), kind: "libraries" }, env, "votes", "prod");
    assert.equal(voters()[2], "5 1 0.4.4 lobby 2026-01-02 2026-01-09");
    // The other report too: one line for a build, with the days of both, and still one player at least.
    await removeReport({ id: idOf() }, env, "votes", "prod");
    assert.deepEqual([voters().slice(0, 2), await counts()], [["5 0 0.4.3 lobby 2026-01-02 2026-01-03", "5 0 0.4.4 lobby 2026-01-02 2026-01-09"], [[6, 1, 0, 0], [5, 1, 0, 0]]]);
    // The same player answers: counted once.
    await vote({ steamOnline: ["lobby"] });
    assert.deepEqual((await counts()).find(([appId]) => appId === 5), [5, 1, 0, 0]);
    // Without the table, a report is removed all the same.
    db.exec("DROP TABLE steam_online_reports");
    assert.equal((await removeReport({ id: idOf(6) }, env, "votes", "prod")).status, 200);
  });

  it("too old, its lines lose their player, become one, and never count anyone twice", async () => {
    await report(LOBBY);
    await report(LOBBY, { voter: TWO });
    db.exec("UPDATE steam_online_reports SET first_seen = '2026-01-02', last_seen = '2026-01-03'; UPDATE reports SET updated = '2026-01-03T10:00:00Z'");
    db.exec("UPDATE steam_online_reports SET first_seen = '2026-01-01' WHERE voter = (SELECT MAX(voter) FROM steam_online_reports)");
    assert.deepEqual(await counts(), [[5, 2, 0, 0]]);
    // Any report that arrives takes the old ones away.
    await report({ "report.json": META() }, { appId: 9 });
    assert.deepEqual([voters(), await counts(), await builds()], [["5 0 0.4.4 lobby 2026-01-01 2026-01-03"], [[5, 1, 0, 0]], { lobby: ["0.4.4 report"] }]);
    // The same player again, in an answer and a report: one player, not two.
    await vote({ steamOnline: ["lobby", "p2p"] });
    await report(LOBBY);
    assert.deepEqual([voters().length, await counts()], [2, [[5, 1, 0, 1]]]);
    // That report removed: its line joins the one that names nobody, with its days.
    await removeReport({ id: idOf() }, env, "votes", "prod");
    assert.deepEqual(voters(), [`5 0 0.4.4 lobby 2026-01-01 ${TODAY}`]);
  });

  it("cleaned by age from the console, its lines lose their player too, and those of the reports that stay do not", async () => {
    await report(LOBBY);
    await report(LOBBY, { appId: 6 });
    db.exec("UPDATE reports SET updated = '2026-01-03T10:00:00Z' WHERE app_id = 5");
    await purgeReports({ days: 7 }, env, "votes", "prod");
    assert.equal(voters().filter((line) => line.split(" ")[1] === "1").length, 2);
    await purgeReports({ days: 7, confirm: true }, env, "votes", "prod");
    assert.deepEqual(voters().map((line) => line.slice(0, 3)), ["5 0", "6 1"]);
    // Again: nothing changes. Without the table: nothing fails.
    const before = voters();
    await unnameSteamOnline(env, "reports");
    assert.deepEqual(voters(), before);
    db.exec("DROP TABLE steam_online_reports");
    await unnameSteamOnline(env, "reports");
  });

  it("replaced by one that could not be saved, its lines lose their player as well", async () => {
    await report(LOBBY);
    await report(LOBBY, { voter: TWO });
    // A large report needs the table of the parts: without it, it fails once the earlier one is replaced.
    db.exec("DROP TABLE report_parts");
    const large = zip({ "report.json": { text: META() }, "big.txt": { text: "x".repeat(700_000) } });
    assert.equal((await worker.fetch(new Request(`${ORIGIN}/report?appId=5&app=0.10.0&device=quest&voter=${ONE}`, { method: "POST", body: large }), env)).status, 500);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM reports").get().n, 1);
    assert.deepEqual(voters(), [`5 0 0.4.4 lobby ${TODAY} ${TODAY}`, `5 1 0.4.4 lobby ${TODAY} ${TODAY}`]);
    assert.deepEqual(await counts(), [[5, 1, 0, 0]]);
  });

  it("copied into the test set, where no report follows, its lines come without their player, and those of the test set keep theirs", async () => {
    await report(LOBBY);
    await report(LOBBY, { voter: TWO });
    await report(LOBBY, { appId: 6, path: "/test/report" });
    const both = () => ["steam_online_reports", "steam_online_reports_test"].map((name) => db.prepare(`SELECT app_id, voter <> '' AS named FROM ${name} ORDER BY app_id`).all().map((row) => Object.values(row).join(" ")));
    for (let n = 0; n < 2; n++) {
      await copyToTest({}, env, "votes_test", "test");
      assert.deepEqual(both(), [["5 1", "5 1"], ["5 0", "6 1"]]);
    }
  });

  it("keeps so many lines without a player for a game and a function", async () => {
    for (let n = 0; n < MAX_UNNAMED_LINES + 5; n++) db.prepare("INSERT INTO steam_online_reports VALUES (5, ?, ?, 'lobby', ?, ?)").run(`v${n}`, `1.${n}`, "2026-01-01", `2026-0${1 + Math.floor(n / 28)}-${String(1 + (n % 28)).padStart(2, "0")}`);
    db.exec("INSERT INTO steam_online_reports VALUES (5, 'v', '1.0', 'p2p', '2025-01-01', '2025-01-01')");
    await unnameSteamOnline(env, "reports");
    assert.deepEqual([kept().length, kept().includes("5 1.4 lobby"), kept().includes("5 1.5 lobby"), kept().includes("5 1.0 p2p")], [MAX_UNNAMED_LINES + 1, false, true, true]);
  });
});

describe("the reports kept before", () => {
  it("give their lines with the player taken in the database, and can be added twice", async () => {
    await report(LOBBY);
    await report({ ...LOBBY, "steam-calls.txt": table("JoinLobby %llu", "Steam_Networking::SendP2PPacket old") }, { voter: TWO });
    await vote({ steamOnline: ["lobby"] });
    db.exec("DELETE FROM steam_online_reports");
    const good = [[1, LOBBY], [2, { ...LOBBY, "steam-calls.txt": table("JoinLobby %llu", "Steam_Networking::SendP2PPacket old") }], [9, LOBBY], [3, { "report.json": META() }]].map(([id, files]) => ({ id, appId: 5, day: "2026-12-10", bytes: zipped(files) }));
    const { lines, count } = await gather([...good, { id: 4, appId: 5, day: "2026-12-10", bytes: new Uint8Array(30) }, { id: 5, appId: 5, day: "2026-12-10", bytes: null }]);
    assert.deepEqual(count, { read: 6, table: 3, none: 1, failed: 2 });
    assert.deepEqual(lines.map(({ id, build, codes }) => [id, build, codes.join()]), [[1, "0.4.4", "lobby"], [2, "0.4.4", "lobby,p2p"], [9, "0.4.4", "lobby"]]);
    const sql = statements("reports", lines);
    db.exec(sql);
    db.exec(sql);
    // The report 9 is not there any more: it adds nothing. The first player answered too, and counts once.
    assert.deepEqual([kept(), await counts()], [["5 0.4.4 lobby", "5 0.4.4 lobby", "5 0.4.4 p2p"], [[5, 2, 0, 1]]]);
    assert.throws(() => statements("reports", [{ ...lines[0], build: "1'; --" }]));
  });
});

describe("the migration", () => {
  const migration = readFileSync(new URL("./migrations/0051_steam_online_reports.sql", import.meta.url), "utf8");
  it("gives an older database what the schema has, and can be run again", () => {
    const made = new DatabaseSync(":memory:");
    made.exec(readFileSync(new URL("./schema.sql", import.meta.url), "utf8"));
    made.exec("DROP TABLE steam_online_reports; DROP TABLE steam_online_reports_test; DROP INDEX vote_history_engine; DROP INDEX vote_history_test_engine");
    made.exec(migration);
    made.exec(migration);
    const things = (one) => one.prepare("SELECT name, tbl_name FROM sqlite_master ORDER BY name").all();
    assert.deepEqual(things(made), things(db));
    for (const name of ["steam_online_reports", "steam_online_reports_test"]) assert.deepEqual(made.prepare(`PRAGMA table_info(${name})`).all(), db.prepare(`PRAGMA table_info(${name})`).all());
  });

  it("lets the console read the answers that name an engine without the whole history", async () => {
    const asked = [];
    await enginesOf({ DB: { prepare: (sql) => (asked.push(sql), env.DB.prepare(sql)) } }, "votes");
    assert.match(db.prepare(`EXPLAIN QUERY PLAN ${asked[1]}`).all().map((row) => row.detail).join(" "), /USING INDEX vote_history_engine/);
  });
});

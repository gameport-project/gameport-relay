import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, it } from "node:test";
import { FILE_PART_BYTES, MAX_FILES_BYTES, MAX_PLAYER_BYTES, MAX_STORED_BYTES } from "./src/server/api/game-files.ts";
import { tidyFiles } from "./src/server/db/game-files.ts";
import { downloadReport, handleReport, listReports, purgeReports, removeReport } from "./src/server/routes/reports.ts";
import worker from "./src/server/worker.ts";

const VOTER = "0123456789abcdef0123456789abcdef";
const HOOK = "https://discord.com/api/webhooks/123456789/token-abc_DEF";
const BASE = "https://relay.example.invalid";

function d1(db) {
  return {
    async batch(statements) {
      db.exec("BEGIN");
      try {
        for (const statement of statements) await statement.run();
        db.exec("COMMIT");
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    },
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

/** A bucket in memory that holds to the rules of R2: parts of one size but the last, and an upload that is gone once completed or aborted. */
function bucket() {
  const objects = new Map();
  const uploads = new Map();
  let next = 1;
  const handle = (key, uploadId) => ({
    uploadId,
    async uploadPart(n, bytes) {
      if (!uploads.has(uploadId)) throw new Error("no such upload");
      const etag = `etag-${next++}`;
      uploads.get(uploadId).set(n, { etag, bytes: Buffer.from(bytes) });
      return { partNumber: n, etag };
    },
    async complete(parts) {
      const kept = uploads.get(uploadId);
      if (!kept) throw new Error("no such upload");
      const pieces = parts.map((p) => {
        if (kept.get(p.partNumber)?.etag !== p.etag) throw new Error("bad part");
        return kept.get(p.partNumber).bytes;
      });
      uploads.delete(uploadId);
      objects.set(key, Buffer.concat(pieces));
    },
    async abort() {
      if (!uploads.delete(uploadId)) throw new Error("no such upload");
    },
  });
  return {
    objects,
    uploads,
    async createMultipartUpload(key) {
      const id = `upload-${next++}`;
      uploads.set(id, new Map());
      return handle(key, id);
    },
    resumeMultipartUpload: handle,
    async head(key) { return objects.has(key) ? {} : null; },
    async get(key) { return objects.has(key) ? { body: new Blob([objects.get(key)]).stream() } : null; },
    async delete(keys) { for (const key of [keys].flat()) objects.delete(key); },
  };
}

const zipOf = (size) => {
  const bytes = Buffer.alloc(size);
  for (let i = 0; i < size; i += 997) bytes[i] = i & 255;
  bytes.set([0x50, 0x4b, 0x03, 0x04]);
  return bytes;
};

let db;
let env;
let sent;
let realFetch;
const FILES = [{ name: "lib/arm64-v8a/libUnreal.so", size: 158_000_000 }];
const query = (extra = {}) => new URLSearchParams({ appId: "3504270", app: "0.11.1-alpha.39", device: "quest", voter: VOTER, discord: "some.player", ...extra });
const start = (extra = {}, body = JSON.stringify({ files: FILES }), prefix = "") => worker.fetch(new Request(`${BASE}${prefix}/files/start?${query(extra)}`, { method: "POST", body }), env);
const part = (up, seq, bytes, prefix = "", token = up.token) => worker.fetch(new Request(`${BASE}${prefix}/files/part?id=${up.id}&seq=${seq}`, { method: "POST", body: bytes, headers: { "x-gameport-upload": token } }), env);
const finish = (up, parts, prefix = "", token = up.token) => worker.fetch(new Request(`${BASE}${prefix}/files/finish?id=${up.id}&parts=${parts}`, { method: "POST", headers: { "x-gameport-upload": token } }), env);
const count = (table) => db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n;
const list = async (extra = "") => (await listReports(new URL(`${BASE}/x?env=prod${extra}`), env)).json();
/** One small sending, from start to finish. */
async function sendOne(extra = {}, prefix = "") {
  const up = await (await start(extra, undefined, prefix)).json();
  assert.equal((await part(up, 1, zipOf(100), prefix)).status, 204);
  assert.equal((await finish(up, 1, prefix)).status, 204);
  return up;
}

beforeEach(() => {
  db = new DatabaseSync(":memory:");
  db.exec(readFileSync(new URL("./schema.sql", import.meta.url), "utf8"));
  env = { DB: d1(db), FILES: bucket(), VOTER_SALT: "salt", DISCORD_ADMIN_WEBHOOK: HOOK };
  sent = [];
  realFetch = globalThis.fetch;
  globalThis.fetch = async (url, options) => {
    if (String(url) === HOOK) sent.push(JSON.parse(options.body));
    return new Response(null, { status: 404 });
  };
});
afterEach(() => { globalThis.fetch = realFetch; });

describe("sending the files of a game", () => {
  it("takes a zip in parts and gives it back byte for byte, with its game, its version of GamePort and its files", async () => {
    const whole = zipOf(FILE_PART_BYTES + 12_345);
    const up = await (await start()).json();
    assert.equal(up.partBytes, FILE_PART_BYTES);
    assert.equal((await list()).total, 0);
    assert.equal((await part(up, 1, whole.subarray(0, FILE_PART_BYTES))).status, 204);
    assert.equal((await part(up, 2, whole.subarray(FILE_PART_BYTES))).status, 204);
    assert.equal((await list()).total, 0);
    assert.equal((await finish(up, 2)).status, 204);
    const { reports, total, unhandled } = await list();
    assert.deepEqual([total, unhandled], [1, 1]);
    const [line] = reports;
    assert.deepEqual([line.kind, line.appId, line.app, line.device, line.size, line.files, line.label], ["files", 3504270, "0.11.1-alpha.39", "quest", whole.length, FILES, "some.player"]);
    const answer = await downloadReport(new URL(`${BASE}/x?env=prod&kind=files&id=${line.id}`), env);
    assert.equal(answer.headers.get("content-disposition"), `attachment; filename="gameport-files-3504270-${line.id}.zip"`);
    assert.ok(Buffer.from(await answer.arrayBuffer()).equals(whole));
    // Taking it handles it, as for a report.
    assert.notEqual((await list()).reports[0].handled, null);
  });

  it("tells the developer's channel once, with the game's files, and never the id the app keeps nor the token", async () => {
    const up = await sendOne();
    assert.equal((await finish(up, 1)).status, 204);
    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.equal(sent.length, 1);
    const [embed] = sent[0].embeds;
    assert.match(embed.title, /New game files/);
    assert.equal(embed.fields.find((f) => f.name === "Files").value, "• libUnreal.so (158.0 MB)");
    assert.equal(embed.fields.find((f) => f.name === "GamePort").value, "0.11.1-alpha.39");
    assert.equal(embed.fields.filter((f) => f.name === "Discord").length, 1);
    assert.ok(embed.description.includes("kind=files&id=1"));
    assert.ok(!JSON.stringify(sent).includes(VOTER) && !JSON.stringify(sent).includes(up.token));
    assert.ok(!JSON.stringify(db.prepare("SELECT * FROM game_file_uploads").all()).includes(up.token));
  });

  it("takes a part again, and refuses to finish while one is missing or cut short", async () => {
    const up = await (await start()).json();
    const first = zipOf(FILE_PART_BYTES);
    await part(up, 1, first.subarray(0, 50));
    await part(up, 2, zipOf(10));
    assert.equal((await finish(up, 2)).status, 400);
    assert.equal((await part(up, 1, first)).status, 204);
    assert.equal((await finish(up, 3)).status, 400);
    assert.equal((await finish(up, 2)).status, 204);
    assert.equal(env.FILES.objects.size, 1);
    assert.equal((await part(up, 1, first)).status, 409);
  });

  it("finishes when an earlier call put the zip together and stopped before writing its line", async () => {
    const up = await (await start()).json();
    await part(up, 1, zipOf(100));
    const row = db.prepare("SELECT object, upload FROM game_file_uploads").get();
    const [{ etag }] = db.prepare("SELECT etag FROM game_file_upload_parts").all();
    await env.FILES.resumeMultipartUpload(row.object, row.upload).complete([{ partNumber: 1, etag }]);
    assert.equal((await finish(up, 1)).status, 204);
    assert.equal(count("game_files"), 1);
  });

  it("opens an upload only to its token, in its own set", async () => {
    const up = await (await start()).json();
    assert.equal((await part(up, 1, zipOf(10), "", "0".repeat(64))).status, 404);
    assert.equal((await part(up, 1, zipOf(10), "", "")).status, 400);
    assert.equal((await part(up, 1, zipOf(10), "/test")).status, 404);
    assert.equal((await finish(up, 1, "", "0".repeat(64))).status, 404);
  });

  it("refuses a start without a name, with bad facts or a bad list, and keeps nothing of it", async () => {
    for (const discord of ["", "@@"]) assert.equal((await start({ discord })).status, 400);
    assert.equal((await start({ appId: "0" })).status, 400);
    const bad = ["", "{}", "[]", JSON.stringify({ files: [] }), JSON.stringify({ files: [{ name: "../x", size: 1 }] }), JSON.stringify({ files: [{ name: "a.so", size: -1 }] }), JSON.stringify({ files: [{ name: "<b>", size: 1 }] }),
      JSON.stringify({ files: Array(301).fill({ name: "a.so", size: 1 }) }), JSON.stringify({ files: FILES, x: "x".repeat(100_000) })];
    for (const body of bad) assert.equal((await start({}, body)).status, 400, body.slice(0, 60));
    assert.equal(count("game_file_uploads"), 0);
    assert.equal(env.FILES.uploads.size, 0);
  });

  it("refuses what is not a zip, a part too large and a zip too large", async () => {
    const up = await (await start()).json();
    assert.equal((await part(up, 1, Buffer.from("not a zip"))).status, 400);
    assert.equal((await part(up, 1, zipOf(FILE_PART_BYTES + 1))).status, 413);
    assert.equal((await part(up, 0, zipOf(10))).status, 400);
    assert.equal((await part(up, Math.floor(MAX_FILES_BYTES / FILE_PART_BYTES) + 2, zipOf(10))).status, 413);
    assert.equal(count("game_file_upload_parts"), 0);
  });

  it("takes nothing more once the bucket nears what is free", async () => {
    const up = await (await start()).json();
    db.prepare("INSERT INTO game_files_test (app_id, voter, app, device, size, names, object, updated) VALUES (1, 'a', '0.1.0', 'quest', ?, '[]', 'x', '2999-01-01')").run(MAX_STORED_BYTES);
    assert.equal((await start({ appId: "7" })).status, 507);
    assert.equal((await part(up, 1, zipOf(10))).status, 507);
  });

  it("forgets the unfinished try of a player who starts again for the same game, and no one else's", async () => {
    const first = await (await start()).json();
    await part(first, 1, zipOf(10));
    await start({ voter: "f".repeat(32) });
    await start({ appId: "7" });
    const again = await (await start()).json();
    assert.equal((await part(first, 1, zipOf(10))).status, 404);
    assert.equal((await part(again, 1, zipOf(10))).status, 204);
    assert.deepEqual([count("game_file_uploads"), env.FILES.uploads.size], [3, 3]);
  });

  it("lets one player keep a gigabyte waiting, without closing the door to the others", async () => {
    await sendOne();
    db.prepare("UPDATE game_files SET size = ?").run(MAX_PLAYER_BYTES);
    assert.equal((await start()).status, 429);
    assert.equal((await start({ voter: "f".repeat(32) })).status, 200);
  });

  it("lists nothing when the end could not be written whole, and takes the same end again", async () => {
    const up = await (await start()).json();
    await part(up, 1, zipOf(100));
    db.exec("CREATE TRIGGER broken BEFORE UPDATE ON game_file_uploads BEGIN SELECT RAISE(ABORT, 'down'); END");
    assert.equal((await finish(up, 1)).status, 500);
    assert.equal(count("game_files"), 0);
    db.exec("DROP TRIGGER broken");
    assert.equal((await finish(up, 1)).status, 204);
    assert.equal(count("game_files"), 1);
  });

  it("never removes the bytes of a sending that is listed", async () => {
    await sendOne();
    db.prepare("UPDATE game_file_uploads SET done = 0").run();
    await tidyFiles(env, Date.now() + 7 * 3_600_000);
    assert.deepEqual([count("game_files"), count("game_file_uploads"), env.FILES.objects.size], [1, 0, 1]);
  });

  it("answers 405 to a GET, 429 when the limiter says stop, and 503 without a bucket", async () => {
    assert.equal((await worker.fetch(new Request(`${BASE}/files/start?${query()}`), env)).status, 405);
    env.LIMITER = { limit: async () => ({ success: false }) };
    assert.equal((await start()).status, 429);
    delete env.LIMITER;
    delete env.FILES;
    assert.equal((await start()).status, 503);
  });
});

describe("the files of games in the console", () => {
  it("removes a sending with its bytes, and keeps the two sets apart", async () => {
    await sendOne();
    await sendOne({}, "/test");
    assert.equal(env.FILES.objects.size, 2);
    assert.equal((await list()).total, 1);
    assert.equal((await handleReport({ kind: "files", id: 1, handled: true }, env, null, "prod")).status, 200);
    assert.equal((await removeReport({ kind: "files", id: 1 }, env, null, "prod")).status, 200);
    assert.equal(count("game_files"), 0);
    assert.equal(count("game_files_test"), 1);
    assert.equal(env.FILES.objects.size, 1);
    assert.equal((await downloadReport(new URL(`${BASE}/x?env=prod&kind=files&id=1`), env)).status, 404);
  });

  it("counts and clears the old ones with the reports", async () => {
    await sendOne();
    db.prepare("UPDATE game_files SET updated = '2020-01-01T00:00:00Z'").run();
    assert.equal((await (await purgeReports({ days: 7 }, env, null, "prod")).json()).count, 1);
    assert.equal(env.FILES.objects.size, 1);
    await purgeReports({ days: 7, confirm: true }, env, null, "prod");
    assert.equal(env.FILES.objects.size, 0);
    assert.equal(count("game_files"), 0);
  });

  it("removes by itself what is a week old and the uploads that were never finished, and nothing younger", async () => {
    await sendOne();
    const up = await (await start()).json();
    await part(up, 1, zipOf(10));
    await tidyFiles(env, Date.now() + 5 * 3_600_000);
    assert.deepEqual([count("game_files"), count("game_file_uploads"), env.FILES.uploads.size], [1, 2, 1]);
    await tidyFiles(env, Date.now() + 7 * 3_600_000);
    // The finished one is still there: only the trace of its upload went.
    assert.deepEqual([count("game_files"), count("game_file_uploads"), count("game_file_upload_parts"), env.FILES.uploads.size, env.FILES.objects.size], [1, 0, 0, 0, 1]);
    let work;
    db.prepare("UPDATE game_files SET updated = '2020-01-01T00:00:00Z'").run();
    await worker.scheduled({}, env, { waitUntil: (promise) => { work = promise; } });
    await work;
    assert.deepEqual([count("game_files"), env.FILES.objects.size], [0, 0]);
  });

  it("still lists the reports on a database without the tables of the files", async () => {
    db.exec("DROP TABLE game_files; DROP TABLE game_files_test; DROP TABLE game_file_uploads; DROP TABLE game_file_upload_parts;");
    db.prepare("INSERT INTO reports (app_id, voter, app, device, size, data, updated) VALUES (5, 'aaaaaaaaaaaa', '0.9.5', 'pico', 4, 'UEsDBA==', '2026-12-01')").run();
    const { reports, total } = await list();
    assert.deepEqual([reports.length, total, reports[0].kind, reports[0].files], [1, 1, "report", undefined]);
    assert.equal((await list("&light=1")).unhandled, 1);
    assert.equal((await (await purgeReports({ days: 7 }, env, null, "prod")).json()).count >= 0, true);
    await tidyFiles(env);
    assert.equal((await start()).status, 503);
  });
});

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { beforeEach, describe, it } from "node:test";
import worker from "./src/server/worker.ts";
import { analysisText, analyzeReport, appendToZip, fingerprintOf, mainFinding, readZip, summaryOf } from "./src/server/services/report-analysis.ts";
import { zip } from "./zip_support.js";

const VOTER = "0123456789abcdef0123456789abcdef";
const RUNNING = "hook of GamePort ran in the game: yes\nOpenXR session reached focus: yes\nframe rate: median 71 of 72, lowest tenth 20, over 41 s\n";
const CRASH = (module, offset, build) => ({
  "diagnosis.txt": `${RUNNING}native crash seen in the log of the game: signal 11 (SIGSEGV), fault address 0x1c, thread Thread-4\n`,
  "crash-forensics.txt": `call stack printed in game: signal 11 (SIGSEGV), code 1, fault address 0x1c, thread Thread-4\n  #00 pc 0x${offset} ${module} (sym+12)${build ? ` BuildId: ${build}` : ""}\n`,
});
const AUTH = (line) => ({
  "diagnosis.txt": RUNNING,
  "game-own-log.txt": `${line}\n`,
});
const text = (files) => Object.fromEntries(Object.entries(files).map(([name, body]) => [name, { text: body }]));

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

describe("fingerprintOf", () => {
  const first = (files) => mainFinding(analyzeReport(files, { verdict: "fails" }));

  it("signs a located crash with its module, offset and the start of its BuildId", () => {
    const found = first(CRASH("/data/app/x/lib/arm64/libunity.so", "16da00", "abcdef0123456789"));
    assert.equal(found.code, "NATIVE_CRASH_LOCATED");
    assert.equal(fingerprintOf(found), "crash:libunity.so+16da00:abcdef01");
    assert.equal(fingerprintOf(first(CRASH("libgame.so", "10", null))), "crash:libgame.so+10");
  });

  it("groups the same crash of two players and tells another offset apart", () => {
    const a = fingerprintOf(first(CRASH("/a/b/libunity.so", "16da00", "abcdef0123456789")));
    const b = fingerprintOf(first(CRASH("/other/path/libunity.so", "16da00", "abcdef0123456789")));
    assert.equal(a, b);
    assert.notEqual(a, fingerprintOf(first(CRASH("libunity.so", "16da04", "abcdef0123456789"))));
  });

  it("signs a crash inside the Vulkan driver by its frame", () => {
    const files = {
      "diagnosis.txt": `${RUNNING}native crash seen in the log of the game: signal 11 (SIGSEGV), fault address 0x1c, thread Thread-4\n`,
      "game-log.txt": "12-18 15:04:19.606 F DEBUG   :       #00 pc 000000000016da00  /vendor/lib64/hw/vulkan.kona.so (BuildId: abcdef0123456789)\n",
    };
    const found = analyzeReport(files, { verdict: "fails" }).find((f) => f.code === "PICO_VULKAN_DRIVER_CRASH");
    assert.equal(fingerprintOf(found), "crash:vulkan.kona.so+000000000016da00:abcdef01");
  });

  it("signs a refused sign-in by its error with the numbers and hex taken out", () => {
    const one = first(AUTH("12-18 15:04:19.606 Shutting down Fusion Runner: CustomAuthenticationFailed code 0x1F3A id deadbeef12"));
    const two = first(AUTH("01-02 03:05:07.999 Shutting down Fusion Runner: CustomAuthenticationFailed code 0x22 id 99aabbccdd"));
    assert.equal(one.code, "AUTH_REFUSED");
    assert.equal(fingerprintOf(one), fingerprintOf(two));
    assert.match(fingerprintOf(one), /^auth:[a-z_ ]+$/);
    assert.ok(fingerprintOf(one).length <= 5 + 60);
    assert.ok(fingerprintOf(one).includes("customauthenticationfailed"));
  });

  it("is the code of the finding for any other, and null for none", () => {
    assert.equal(fingerprintOf({ code: "LOW_MEMORY_KILL", evidence: ["x"] }), "LOW_MEMORY_KILL");
    assert.equal(fingerprintOf(null), null);
    assert.deepEqual(summaryOf([]), { finding: null, fingerprint: null });
  });

  it("picks the first cause of high or medium confidence, else the first mismatch", () => {
    const f = (code, confidence, kind) => ({ code, confidence, kind, blocking: true, evidence: [], todo: "" });
    assert.equal(mainFinding([f("A", "low", "cause"), f("B", "medium", "cause"), f("C", "high", "cause")]).code, "B");
    assert.equal(mainFinding([f("A", "low", "cause"), f("M", "info", "mismatch"), f("L", "high", "limit")]).code, "M");
    assert.equal(mainFinding([f("A", "low", "cause")]), null);
  });
});

describe("appendToZip", () => {
  const original = () => zip({ "diagnosis.txt": { text: "hello", deflate: true }, "report.json": { text: "{}" }, "device.txt": { text: "kept as it is" } });

  it("adds a stored file that readZip reads, and keeps every original file byte for byte", async () => {
    const before = original();
    const after = appendToZip(before, "analyse.txt", "findings: é\nline two");
    assert.ok(after.length > before.length);
    const { files, warnings } = await readZip(after, ["diagnosis.txt", "report.json", "device.txt", "analyse.txt"]);
    assert.deepEqual(warnings, []);
    assert.deepEqual(files, { "diagnosis.txt": "hello", "report.json": "{}", "device.txt": "kept as it is", "analyse.txt": "findings: é\nline two" });
    // The old local entries are untouched, at the same place.
    assert.deepEqual(after.subarray(0, 40), before.subarray(0, 40));
  });

  it("writes a correct CRC and the right counts in the end record", () => {
    const after = Buffer.from(appendToZip(original(), "analyse.txt", "abc"));
    const end = after.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
    assert.equal(after.readUInt16LE(end + 10), 4);
    assert.equal(after.readUInt32LE(end + 16) + after.readUInt32LE(end + 12), end);
    const central = after.lastIndexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]));
    assert.equal(after.readUInt32LE(central + 16), 0x352441c2);
  });

  it("can be done twice only once for a name, and gives the zip back for anything doubtful", () => {
    const once = appendToZip(original(), "analyse.txt", "a");
    assert.deepEqual(appendToZip(once, "analyse.txt", "b"), once);
    const junk = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 1, 2, 3, 250, 255]);
    assert.deepEqual(appendToZip(junk, "analyse.txt", "x"), junk);
    assert.deepEqual(appendToZip(new Uint8Array(), "analyse.txt", "x"), new Uint8Array());
    // zip64 marks: a count that overflowed, then a locator before the end record.
    const big = Buffer.from(original());
    const end = big.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
    const overflow = Buffer.from(big);
    overflow.writeUInt16LE(0xffff, end + 10);
    assert.deepEqual(appendToZip(new Uint8Array(overflow), "analyse.txt", "x"), new Uint8Array(overflow));
    const locator = Buffer.concat([big.subarray(0, end), Buffer.from([0x50, 0x4b, 0x06, 0x07]), Buffer.alloc(16), big.subarray(end)]);
    assert.deepEqual(appendToZip(new Uint8Array(locator), "analyse.txt", "x"), new Uint8Array(locator));
    // Bytes after the end record (a comment that does not match) are a doubt too.
    const trailing = Buffer.concat([big, Buffer.from("tail")]);
    assert.deepEqual(appendToZip(new Uint8Array(trailing), "analyse.txt", "x"), new Uint8Array(trailing));
    // A directory that does not end where the end record starts.
    const gap = Buffer.from(big);
    gap.writeUInt32LE(gap.readUInt32LE(end + 12) + 1, end + 12);
    assert.deepEqual(appendToZip(new Uint8Array(gap), "analyse.txt", "x"), new Uint8Array(gap));
  });

  it("keeps the comment of the zip", async () => {
    const base = Buffer.from(original());
    const end = base.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
    base.writeUInt16LE(5, end + 20);
    const withComment = new Uint8Array(Buffer.concat([base, Buffer.from("hello")]));
    const after = appendToZip(withComment, "analyse.txt", "x");
    assert.equal(Buffer.from(after).subarray(-5).toString(), "hello");
    assert.equal((await readZip(after, ["analyse.txt"])).files["analyse.txt"], "x");
  });

  it("writes the findings as plain text", () => {
    const found = analyzeReport(CRASH("libunity.so", "16da00", "abcdef0123456789"), { verdict: "fails" });
    const out = analysisText(found, { counts: { players: 2, works: 1, fails: 1 }, notes: [{ code: "GAME_WIDE", text: "none works" }] });
    assert.match(out, /\[high\] NATIVE_CRASH_LOCATED/);
    assert.match(out, /evidence: top frame: libunity\.so/);
    assert.match(out, /to do: /);
    assert.match(out, /GAME_WIDE: none works/);
    assert.match(analysisText([], null), /No rule matched/);
  });
});

describe("the analysis kept when a report arrives", () => {
  let db;
  let env;
  const bytes = (files) => zip(text(files));
  const send = (body, path = "/test/report", extra = {}, ctx) =>
    worker.fetch(new Request(`https://relay.example.invalid${path}?${new URLSearchParams({ appId: "726830", app: "0.9.5", device: "pico", voter: VOTER, ...extra })}`, { method: "POST", body }), env, ctx);
  const row = () => db.prepare("SELECT finding, fingerprint FROM reports_test").get();

  beforeEach(() => {
    db = new DatabaseSync(":memory:");
    db.exec(readFileSync(new URL("./schema.sql", import.meta.url), "utf8"));
    env = { DB: d1(db), VOTER_SALT: "salt" };
  });

  it("stores the finding and the fingerprint of the report", async () => {
    assert.equal((await send(bytes(CRASH("libunity.so", "16da00", "abcdef0123456789")))).status, 204);
    assert.deepEqual({ ...row() }, { finding: "NATIVE_CRASH_LOCATED", fingerprint: "crash:libunity.so+16da00:abcdef01" });
  });

  it("stores nothing when no rule matches, and replaces the finding when the same player sends another report", async () => {
    await send(bytes(CRASH("libunity.so", "16da00", "abcdef0123456789")));
    await send(bytes({ "report.json": "{}" }));
    assert.deepEqual({ ...row() }, { finding: null, fingerprint: null });
  });

  it("answers at once and finishes in the background when the platform lends a context", async () => {
    const pending = [];
    const answer = await send(bytes(CRASH("libunity.so", "16da00", "abcdef0123456789")), "/test/report", {}, { waitUntil: (p) => pending.push(p) });
    assert.equal(answer.status, 204);
    await Promise.all(pending);
    assert.equal(row().finding, "NATIVE_CRASH_LOCATED");
  });

  it("takes a zip that cannot be read, without failing the upload", async () => {
    const junk = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 1, 2, 3, 250, 255]);
    assert.equal((await send(junk)).status, 204);
    assert.deepEqual({ ...row() }, { finding: null, fingerprint: null });
  });

  it("takes the report from a database that has not had migration 0041", async () => {
    db.exec("ALTER TABLE reports_test DROP COLUMN finding; ALTER TABLE reports_test DROP COLUMN fingerprint;");
    assert.equal((await send(bytes(CRASH("libunity.so", "16da00", "abcdef0123456789")))).status, 204);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM reports_test").get().n, 1);
  });

  it("does not analyse the libraries of a game", async () => {
    const answer = await send(bytes(CRASH("libunity.so", "16da00", "abcdef0123456789")), "/test/libraries", { discord: "some.player" });
    assert.equal(answer.status, 204);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM libraries_test").get().n, 1);
  });
});

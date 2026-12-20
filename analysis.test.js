import assert from "node:assert/strict";
import { deflateRawSync } from "node:zlib";
import { describe, it } from "node:test";
import { analyzeReport, crossFindings, readZip, readZipTexts } from "./src/server/services/report-analysis.ts";

/** A zip as the device makes it, built by hand: each file stored or deflated. */
function zip(files) {
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const [name, { text, deflate }] of Object.entries(files)) {
    const raw = Buffer.from(text);
    const data = deflate ? deflateRawSync(raw) : raw;
    const nameBytes = Buffer.from(name);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(deflate ? 8 : 0, 8);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(nameBytes.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(deflate ? 8 : 0, 10);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(raw.length, 24);
    central.writeUInt16LE(nameBytes.length, 28);
    central.writeUInt32LE(offset, 42);
    locals.push(local, nameBytes, data);
    centrals.push(central, nameBytes);
    offset += 30 + nameBytes.length + data.length;
  }
  const directory = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(Object.keys(files).length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return new Uint8Array(Buffer.concat([...locals, directory, end]));
}

const RUNNING = "hook of GamePort ran in the game: yes\nOpenXR session reached focus: yes\nframe rate: median 71 of 72, lowest tenth 20, over 41 s\n";

describe("reading a report", () => {
  it("takes the files the rules read, stored or deflated, and leaves the others", async () => {
    const bytes = zip({ "diagnosis.txt": { text: "hello", deflate: true }, "report.json": { text: "{}" }, "device.txt": { text: "not wanted" } });
    const files = await readZipTexts(bytes);
    assert.deepEqual(Object.keys(files).sort(), ["diagnosis.txt", "report.json"]);
    assert.equal(files["diagnosis.txt"], "hello");
  });

  it("gives nothing, and does not fail, for something that is not a zip", async () => {
    assert.deepEqual(await readZipTexts(new Uint8Array([1, 2, 3])), {});
  });
});

describe("the findings", () => {
  const codes = (list) => list.map((f) => f.code);

  it("says a game that runs and is refused by its online server is not a crash, with the line that proves it", () => {
    const files = {
      "diagnosis.txt": `${RUNNING}sign-in problems in the log: 2 line(s) (the first ones are in log-digest.txt)\nSteam tickets asked by the game: web ticket for "client" x1; given to it: 1\n`,
      "game-log.txt": "12-18 15:04:19.076 I Unity   : OnApplicationPause == false detected.\n12-18 15:04:19.606 I Unity   : Shutting down Fusion Runner: CustomAuthenticationFailed\n",
      "report.json": '{"player.symptoms":""}',
    };
    const found = analyzeReport(files, { verdict: "fails" });
    assert.deepEqual(codes(found), ["RUNS_BUT_ONLINE_AUTH_FAILS", "VERDICT_FAILS_BUT_RUNS"]);
    assert.ok(found[0].evidence.some((line) => line.includes("CustomAuthenticationFailed")));
    assert.ok(found[0].evidence.some((line) => line.includes("resuming from a pause")));
    assert.equal(found[0].blocking, false);
  });

  it("reads what the player chose when asked how far the game went", () => {
    const found = analyzeReport({ "diagnosis.txt": RUNNING, "report.json": '{"player.reached":"menu"}' }, { verdict: "fails" });
    assert.equal(found[0].code, "VERDICT_FAILS_BUT_RUNS");
    assert.ok(found[0].evidence.some((line) => line.includes("reached a menu")));
  });

  it("flags a works answer whose run shows a blocking cause", () => {
    const files = { "diagnosis.txt": "hook of GamePort ran in the game: no\nrefuses a re-signed game whose package name is one the Pico store knows\n" };
    const found = analyzeReport(files, { verdict: "works" });
    assert.ok(codes(found).includes("HOOK_NEVER_RAN"));
    assert.ok(codes(found).includes("VERDICT_WORKS_BUT_FAILED"));
  });

  it("finds a path under the original package in the game's own log, which the system log loses", () => {
    const found = analyzeReport({ "diagnosis.txt": RUNNING, "game-own-log.txt": "Invalid path in AssetBundleProvider: sdcard/Android/obb/original.package/map.bundle\n" }, { verdict: "fails" });
    assert.equal(found[0].code, "OBB_ORIGINAL_PACKAGE_PATH");
  });

  it("does not name a cause for a report that holds nothing", () => {
    assert.deepEqual(analyzeReport({}, { verdict: "fails" }), []);
  });
});

describe("the comparison with the other answers", () => {
  const peer = (voter, verdict, game, model, app = "0.11.0") => ({ voter, verdict, game, model, app });

  it("says a change of the game is only possible with one other player, and suspected with two", () => {
    const one = crossFindings([peer("a", "works", "7.1.19", "Pico 4 Ultra"), peer("me", "fails", "8.3.0", "Pico 4 Ultra")], [peer("me", "fails", "8.3.0", "Pico 4 Ultra")], "me");
    assert.deepEqual(one.notes.map((n) => n.code), ["VERSION_REGRESSION_POSSIBLE"]);
    const two = crossFindings([peer("a", "works", "7.1.19", "Pico 4 Ultra"), peer("b", "works", "7.1.19", "Quest 3"), peer("me", "fails", "8.3.0", "Pico 4 Ultra")], [peer("me", "fails", "8.3.0", "Pico 4 Ultra")], "me");
    assert.deepEqual(two.notes.map((n) => n.code), ["VERSION_REGRESSION_SUSPECT"]);
  });

  it("compares nothing by version when the version of the game is not known", () => {
    const { notes } = crossFindings([peer("a", "works", "7.1.19", "Quest 3"), peer("me", "fails", null, "Quest 3")], [peer("me", "fails", null, "Quest 3")], "me");
    assert.deepEqual(notes, []);
  });

  it("also reads a game that works offline only", () => {
    const { notes } = crossFindings([peer("a", "works", "8.3.0", "Quest 3"), peer("me", "offline_only", "8.3.0", "Pico 4 Ultra")], [peer("me", "offline_only", "8.3.0", "Pico 4 Ultra")], "me");
    assert.equal(notes[0].code, "SAME_VERSION_WORKS_ELSEWHERE");
  });

  it("does not say a player used to work when nothing changed between the two answers", () => {
    const mine = [peer("me", "works", "8.3.0", "Quest 3"), peer("me", "fails", "8.3.0", "Quest 3")];
    assert.ok(!crossFindings([mine[1]], mine, "me").notes.some((n) => n.code === "PLAYER_USED_TO_WORK"));
  });

  it("names the same version that works for others as a lead to the device, the version of GamePort or the account", () => {
    const { notes } = crossFindings([peer("a", "works", "8.3.0", "Quest 3"), peer("me", "fails", "8.3.0", "Pico 4 Ultra")], [peer("me", "fails", "8.3.0", "Pico 4 Ultra")], "me");
    assert.equal(notes[0].code, "SAME_VERSION_WORKS_ELSEWHERE");
  });

  it("tells what changed for a player who had it working", () => {
    const mine = [peer("me", "works", "7.1.19", "Pico 4 Ultra", "0.9.5"), peer("me", "fails", "8.3.0", "Pico 4 Ultra", "0.11.0")];
    const { notes } = crossFindings([mine[1]], mine, "me");
    assert.ok(notes.some((n) => n.code === "PLAYER_USED_TO_WORK" && n.text.includes("7.1.19") && n.text.includes("8.3.0")));
  });

  it("keeps quiet with no other player to compare", () => {
    const { notes, counts } = crossFindings([peer("me", "fails", "8.3.0", "Quest 3")], [peer("me", "fails", "8.3.0", "Quest 3")], "me");
    assert.deepEqual(notes, []);
    assert.equal(counts.players, 0);
  });
});

describe("what the reviews found", () => {
  const codes = (list) => list.map((f) => f.code);

  it("says why a zip could not be read, and does not inflate more than it should", async () => {
    assert.deepEqual((await readZip(new Uint8Array([1, 2, 3]))).warnings, ["not a readable zip: no end of directory"]);
    const bomb = zip({ "game-log.txt": { text: "x".repeat(20_000_000), deflate: true } });
    const { files } = await readZip(bomb);
    assert.ok(files["game-log.txt"].length <= 600_000);
  });

  it("keeps the end of a game log and the start of the digest", async () => {
    const long = Array.from({ length: 80_000 }, (_, i) => `line ${i}`).join("\n");
    const { files } = await readZip(zip({ "game-log.txt": { text: long, deflate: true }, "log-digest.txt": { text: long, deflate: true } }));
    assert.ok(files["game-log.txt"].endsWith("line 79999"));
    assert.ok(files["log-digest.txt"].startsWith("line 0\n"));
  });

  it("does not take a frame check of the layer for a sign-in problem", () => {
    const files = {
      "diagnosis.txt": `${RUNNING}sign-in problems in the log: 1 line(s) (the first ones are in log-digest.txt)\n`,
      "log-digest.txt": "Sign-in problems: 1 line(s), the first different ones:\n  12-18 15:04:19.606 10313 14565 I GPXR    : frame check sign-in login token\n",
    };
    assert.ok(!codes(analyzeReport(files, { verdict: "fails" })).includes("RUNS_BUT_ONLINE_AUTH_FAILS"));
  });

  it("does not count an end that the diagnosis says belongs to an earlier run", () => {
    const files = { "diagnosis.txt": `${RUNNING}The game was started again since: that end does not explain the run of this report\n`, "last-exits.txt": "reason=LOW_MEMORY\n" };
    const low = analyzeReport(files, { verdict: "fails" }).find((f) => f.code === "LOW_MEMORY_KILL");
    assert.equal(low.blocking, false);
    assert.equal(low.confidence, "low");
  });

  it("calls a short run after focus an early end, not a clean run", () => {
    const found = analyzeReport({ "diagnosis.txt": RUNNING, "report.json": '{"lastSession.seconds":"6"}' }, { verdict: "fails" });
    assert.equal(found[0].code, "EARLY_END_AFTER_FOCUS");
  });

  it("names the Vulkan driver when the first frame of a crash is inside it, and says the cause is known", () => {
    const files = {
      "diagnosis.txt": `${RUNNING}native crash seen in the log of the game: signal 11 (SIGSEGV), fault address 0x1c, thread Thread-4\n`,
      "game-log.txt": "12-18 15:04:19.606 F DEBUG   :       #00 pc 000000000016da00  /vendor/lib64/hw/vulkan.kona.so (BuildId: abc)\n",
    };
    const found = analyzeReport(files, { verdict: "fails" });
    const driver = found.find((f) => f.code === "PICO_VULKAN_DRIVER_CRASH");
    assert.equal(driver.known.status, "not ours");
  });

  it("recognises a ticket reused after a pause in the new files", () => {
    const files = {
      "diagnosis.txt": RUNNING,
      "ticket-events.txt": "12-18 15:03:54.100 ticket-event kind=web request=1 identity=client tookMs=600 answer=ok bytes=234 sinceLastMs=0 sameAsLast=no\n12-18 15:04:18.900 ticket-event kind=web request=2 identity=client tookMs=40 answer=ok bytes=234 sinceLastMs=45000 sameAsLast=yes\n",
      "game-own-log.txt": "12-18 15:04:19.606 Shutting down Fusion Runner: CustomAuthenticationFailed\n",
    };
    const found = analyzeReport(files, { verdict: "fails" });
    assert.ok(codes(found).includes("TICKET_REUSED_AFTER_PAUSE"));
    assert.ok(codes(found).includes("AUTH_REFUSED"));
  });
});

describe("the native traces", () => {
  const codes = (list) => list.map((f) => f.code);
  it("names a black screen when frames are asked for and never ended", () => {
    const files = { "diagnosis.txt": RUNNING, "frame-counters.txt": "total t=60000 windows=6 wait=5400 begin=5400 end=0 acquire=0 release=0 endEmpty=0 layersMin=0 layersMax=0 swapchains=1 sinceLastEndMs=-1 sessionEnded=no\n" };
    assert.ok(codes(analyzeReport(files, { verdict: "fails" })).includes("BLACK_SCREEN_NO_END_FRAME"));
  });
  it("does not name one for a game that ends its frames", () => {
    const files = { "diagnosis.txt": RUNNING, "frame-counters.txt": "total t=60000 windows=6 wait=5400 begin=5400 end=5400 acquire=5400 release=5400 endEmpty=0 layersMin=1 layersMax=1 swapchains=1 sinceLastEndMs=10 sessionEnded=no\n" };
    assert.ok(!codes(analyzeReport(files, { verdict: "fails" })).some((c) => c.startsWith("BLACK_SCREEN")));
  });
  it("names a ticket handed again right after a resume", () => {
    const files = { "diagnosis.txt": RUNNING, "ticket-trace.txt": "seq=1 t=1000 call=GetAuthTicketForWebApi handle=7 identity=client bytes=234 ageMs=0 same=no result=1 sinceResumeMs=-1 lastPauseMs=0\nseq=2 t=50000 call=GetAuthTicketForWebApi handle=8 identity=client bytes=234 ageMs=0 same=yes result=1 sinceResumeMs=400 lastPauseMs=20000\n" };
    assert.ok(codes(analyzeReport(files, { verdict: "fails" })).includes("TICKET_SAME_AFTER_RESUME"));
  });
});

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { analyzeReport } from "./src/server/services/report-analysis.ts";

const RUN = "hook of GamePort ran in the game: yes\nOpenXR session reached focus: yes\nframe rate: median 72 of 72, lowest tenth 69, over 40 s\n";
const codes = (files, context = { verdict: "fails" }) => analyzeReport(files, context).map((f) => f.code);
const pose = (name, reads, located, valid) => `pose|a1|${name}|hand=-|state_reads=${reads}|state_active=${reads}|located=${located}|pos_valid=${valid}|ori_valid=${valid}|t1=-`;

describe("rules added after reports 255 to 259", () => {
  it("says the device was offline only when the run agrees", () => {
    const withSign = { "diagnosis.txt": RUN, "diag-network-state.txt": "no active network\n", "game-log.txt": "I Unity   : Status Text: Steam is not initialized!\n" };
    const found = analyzeReport(withSign, { verdict: "fails" }).find((f) => f.code === "DEVICE_OFFLINE");
    assert.equal(found.confidence, "high");
    assert.equal(found.blocking, true);
    assert.ok(!codes(withSign).includes("STEAM_INIT_FAILED"), "the Steam failure is the consequence, not a second cause");
    const alone = analyzeReport({ "diagnosis.txt": RUN, "diag-network-state.txt": "no active network\n" }, { verdict: "fails" }).find((f) => f.code === "DEVICE_OFFLINE");
    assert.equal(alone.confidence, "medium");
    assert.equal(alone.blocking, false);
  });

  it("takes an unreadable or empty network state for unknown", () => {
    for (const state of ["the network state cannot be read (SecurityException)\n", "", "wifi=true\ninternet=true validated=true\n"]) {
      assert.ok(!codes({ "diagnosis.txt": RUN, "diag-network-state.txt": state, "game-log.txt": "Status Text: Offline\n" }).includes("DEVICE_OFFLINE"));
    }
  });

  it("reports a Steam start that failed on a device that was not offline", () => {
    const files = { "diagnosis.txt": RUN, "diag-network-state.txt": "wifi=true\ninternet=true validated=true\n", "game-log.txt": "Failed to authenticate client! Shutting down.\n" };
    assert.ok(codes(files).includes("STEAM_INIT_FAILED"));
    assert.equal(analyzeReport(files, { verdict: "works" }).find((f) => f.code === "STEAM_INIT_FAILED").confidence, "low");
  });

  it("needs a storm of shader link failures, not a few", () => {
    const lines = (n) => "I AdrenoVK-0: Failed to link shaders.\nI AdrenoVK-0: Pipeline create failed\n".repeat(n);
    assert.ok(!codes({ "diagnosis.txt": RUN, "game-log.txt": lines(2) }).includes("GPU_PIPELINE_LINK_FAILED"));
    assert.ok(codes({ "diagnosis.txt": RUN, "game-log.txt": lines(20) }).includes("GPU_PIPELINE_LINK_FAILED"));
    assert.equal(analyzeReport({ "diagnosis.txt": RUN, "game-log.txt": lines(20) }, { verdict: "works" }).find((f) => f.code === "GPU_PIPELINE_LINK_FAILED").blocking, false);
  });

  it("flags a controller that is read but never located while the other is tracked", () => {
    const usage = [pose("left-controller-grip-pose", 1900, 3800, 0), pose("right-controller-grip-pose", 2000, 3900, 3800)].join("\n");
    assert.ok(codes({ "diagnosis.txt": RUN, "controller-usage.txt": usage }).includes("CONTROLLER_NOT_TRACKED"));
  });

  it("does not take a palm pose, an unread pose or two untracked hands for a lost controller", () => {
    const palm = [pose("left-controller-palm-pose", 1900, 3800, 0), pose("right-controller-grip-pose", 2000, 3900, 3800)].join("\n");
    const unread = [pose("left-controller-aim-pose", 0, 3800, 0), pose("right-controller-aim-pose", 2000, 3900, 3800)].join("\n");
    const both = [pose("left-controller-grip-pose", 1900, 3800, 0), pose("right-controller-grip-pose", 2000, 3900, 0)].join("\n");
    for (const usage of [palm, unread, both]) assert.ok(!codes({ "diagnosis.txt": RUN, "controller-usage.txt": usage }).includes("CONTROLLER_NOT_TRACKED"));
  });

  it("tells an old GamePort from one that already follows the hand", () => {
    const dg = RUN + "controllers, pose palmpose (left): active 0 of 5000 answers, never located by the game\n";
    const make = (version) => ({ "diagnosis.txt": dg, "report.json": JSON.stringify({ gameport: version }) });
    const old = analyzeReport(make("0.9.6 (906)"), { verdict: "works" }).find((f) => f.code === "PALM_POSE_NEVER_LOCATED");
    const current = analyzeReport(make("0.11.0 (1100)"), { verdict: "works" }).find((f) => f.code === "PALM_POSE_NEVER_LOCATED");
    assert.equal(old.confidence, "high");
    assert.match(old.evidence.join(" "), /this report is from GamePort 0\.9\.6/);
    assert.equal(current.confidence, "medium");
    assert.match(current.evidence.join(" "), /already follows the hand/);
    // The version the game was run with decides, not the one that made the report (GamePort may have been updated between the two); without it, the one of the report does.
    const palmOf = (report) => analyzeReport({ "diagnosis.txt": dg, "report.json": JSON.stringify(report) }, { verdict: "works" }).find((f) => f.code === "PALM_POSE_NEVER_LOCATED");
    const updated = palmOf({ gameport: "0.11.0 (1100)", "run.gameport": "0.9.6" });
    assert.equal(updated.confidence, "high");
    assert.match(updated.evidence.join(" "), /the run is from GamePort 0\.9\.6/);
    assert.equal(palmOf({ gameport: "0.9.6 (906)", "run.gameport": "0.11.0" }).confidence, "medium");
    for (const none of [null, ""]) assert.equal(palmOf({ gameport: "0.9.6 (906)", "run.gameport": none }).confidence, "high");
  });

  it("flags one message the game writes on every frame, not a stack or a short run", () => {
    const run = (count, span = "from 16:18:42.726 to 16:19:12.790") => ({
      "diagnosis.txt": RUN,
      "log-digest.txt": `${span}\nLines repeated the most (numbers set aside):\n  ${count}x  [Unity]  12-20 16:18:50.343 12469 12531 W Unity   : Failed to find OpenXR instance function 'xrFake'\n  ${count}x  [Unity]  12-20 16:18:50.343 12469 12531 W Unity   : Valve.OpenXR.Utils.Feature:GetThing(Vector2&, Vector2&)\n`,
    });
    const found = analyzeReport(run(1609), { verdict: "fails" }).find((f) => f.code === "MESSAGE_EVERY_FRAME");
    assert.ok(found, "a message on every frame");
    assert.match(found.evidence[0], /xrFake/);
    assert.doesNotMatch(found.evidence.join(" "), /GetThing/, "the frame of a stack is not the message");
    assert.equal(found.blocking, false);
    assert.ok(!codes(run(120)).includes("MESSAGE_EVERY_FRAME"), "a few lines in 30 s are ordinary noise");
    assert.ok(!codes(run(1609, "from 16:18:42.726 to 16:18:47.790")).includes("MESSAGE_EVERY_FRAME"), "a run under 10 s says too little");
  });

  it("names the game's own purchase check, and puts it before the early end", () => {
    const files = {
      "diagnosis.txt": RUN,
      "report.json": JSON.stringify({ "lastSession.seconds": "21" }),
      "description.txt": "Says your purchase could not be verified.",
      "game-log.txt": "I Unity   : FingerprintCheck:HashCheck\nI Unity   : [SceneLoader] Entitlement failed.\n",
    };
    const found = analyzeReport(files, { verdict: "fails" });
    const cause = found.find((f) => f.code === "META_ENTITLEMENT_FAILED");
    assert.equal(cause.confidence, "high");
    assert.equal(cause.blocking, true);
    assert.match(cause.evidence.join(" "), /signature/);
    assert.ok(!found.some((f) => f.code === "EARLY_END_AFTER_FOCUS"), "the symptom does not hide the cause");
    assert.ok(!codes({ "diagnosis.txt": RUN, "game-log.txt": "I Unity   : all fine\n" }).includes("META_ENTITLEMENT_FAILED"));
  });
});

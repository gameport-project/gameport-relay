import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { brandOf, groupDevices, sizeKindOf, stateOf, verdictOf } from "./src/server/api/game-performance.ts";

const run = (over) => ({ device: "quest", model: "Quest 3S", size_mode: "default", size_percent: null, drawn_w: 1596, drawn_h: 1672, given_w: null, fps_median: 72, fps_low: 71, fps_target: 72, sharpening: null, space_warp: null, run_seconds: 600, ...over });

describe("how a game ran, by device", () => {
  it("reads a run against the rate asked for", () => {
    assert.equal(stateOf(71, 72), "good");
    assert.equal(stateOf(65, 72), "mid");
    assert.equal(stateOf(58, 72), "bad");
    assert.equal(stateOf(36, 72, true), "good", "a game with space warp is read against half");
    assert.equal(stateOf(10, 0), null);
  });

  it("puts a Quest and a Pico under their brand and any other under the first word of its name", () => {
    assert.equal(brandOf("quest", "Meta Quest 3S"), "Meta Quest");
    assert.equal(brandOf("pico", "Pico 4"), "Pico");
    assert.equal(brandOf("other", "Samsung Galaxy XR"), "Samsung");
    assert.equal(brandOf("samsung", "SM-I999"), "Samsung");
    assert.equal(brandOf("other", null), "Other devices");
    assert.equal(brandOf("other", "SM-I610"), "Other devices");
  });

  it("reads the size by what the run was given, as the console does", () => {
    assert.deepEqual(sizeKindOf(run({ size_mode: "custom", size_percent: 200, given_w: null })), { kind: "default" }, "a choice may have been made after the run: without the size given nothing says the run used it");
    assert.deepEqual(sizeKindOf(run({ size_mode: "custom", size_percent: 50, given_w: 916, given_h: 960 })), { kind: "custom", percent: 50 });
    const quest2 = { given_w: 3664, given_h: 3840, recommended_w: 1440, recommended_h: 1584 };
    assert.deepEqual(sizeKindOf(run(quest2), "Meta Quest 2"), { kind: "custom", percent: 200 }, "the size given wins over the mode of the answer");
    assert.deepEqual(sizeKindOf(run({ ...quest2, size_mode: "optimizer" }), "Meta Quest 2"), { kind: "custom", percent: 200 });
    assert.deepEqual(sizeKindOf(run(quest2), "XR-1234"), { kind: "default" }, "the site writes the percentage of every custom line: none is sent without it");
    const pico = { size_mode: "custom", given_w: 2160, given_h: 2160, size_percent: 100 };
    assert.deepEqual(sizeKindOf(run({ ...pico, recommended_w: 1504, recommended_h: 1504 }), "Pico 4"), { kind: "custom", percent: 100 });
    assert.deepEqual(sizeKindOf(run({ ...pico, recommended_w: 1920, recommended_h: 1920 }), "Pico 4 Ultra"), { kind: "custom", percent: 100 });
    assert.deepEqual(sizeKindOf(run({ ...pico, given_w: 1512, given_h: 1512, size_percent: 70, recommended_w: 1504, recommended_h: 1504 }), "Pico 4"), { kind: "default" }, "the size advised");
    assert.deepEqual(sizeKindOf(run({ size_mode: "optimizer", recommended_w: 2184, recommended_h: 2288 }), "Meta Quest 3"), { kind: "forced" });
    assert.deepEqual(sizeKindOf(run({ size_mode: "optimizer", recommended_w: 1680, recommended_h: 1760 }), "Meta Quest 3"), { kind: "default" }, "an optimizer that left the size as it was");
    assert.deepEqual(sizeKindOf(run({ size_mode: "optimizer" })), { kind: "forced" });
  });

  it("groups the runs of a device by rate, size and sharpening and leaves out the ones too short or empty", () => {
    const brands = groupDevices([
      run({}), run({ fps_low: 72 }), run({ run_seconds: 30 }), run({ fps_median: 0 }),
      run({ drawn_w: 916, drawn_h: 960, size_mode: "custom", size_percent: 50, given_w: 916, given_h: 960, fps_median: 73 }),
      run({ model: "Quest 2", fps_low: 65 }), run({ model: "Quest 2", fps_low: 70 }),
      run({ device: "pico", model: "A8210", fps_target: 90, fps_median: 90, fps_low: 88, drawn_w: 1504, drawn_h: 1504, sharpening: "high" }),
      run({ device: "pico", model: "A8210", fps_target: 90, fps_median: 90, fps_low: 88, drawn_w: 1504, drawn_h: 1504, sharpening: "off" }),
    ]);
    assert.deepEqual(brands.map((b) => b.brand), ["Meta Quest", "Pico"]);
    const [q3s, q2] = brands[0].devices;
    assert.equal(q3s.name, "Meta Quest 3S");
    assert.equal(q3s.n, 3);
    assert.deepEqual(q3s.lines.map((l) => [l.w, l.size, l.n, l.low]), [[1596, "default", 2, [71, 72]], [916, "custom", 1, [71, 71]]]);
    assert.equal(q2.state, "mid");
    assert.deepEqual(q2.lines[0].low, [65, 70]);
    const pico = brands[1].devices[0];
    assert.equal(pico.name, "Pico 4 Pro");
    assert.deepEqual(pico.lines.map((l) => l.sharpening ?? "none").sort(), ["high", "none"], "sharpening off is not shown");
    assert.ok(!JSON.stringify(brands).includes("voter"));
  });

  it("keeps the runs of another size apart from the default ones, in the format the site reads", () => {
    const usual = { model: "Quest 2", drawn_w: 1440, drawn_h: 1584, recommended_w: 1440, recommended_h: 1584 };
    const large = { ...usual, drawn_w: 3664, drawn_h: 3840, given_w: 3664, given_h: 3840, fps_median: 35, fps_low: 20 };
    const [group] = groupDevices([run(usual), run(usual), run(large), run({ ...large, size_mode: "custom", size_percent: 200 })]);
    assert.deepEqual(group.devices[0].lines, [
      { hz: 72, w: 3664, h: 3840, size: "custom", percent: 200, fps: 35, low: [20, 20], n: 2, state: "bad" },
      { hz: 72, w: 1440, h: 1584, size: "default", fps: 72, low: [71, 71], n: 2, state: "good" },
    ]);
  });

  it("says a device holds one rate and not the other", () => {
    const lines = [{ hz: 90, n: 2, state: "mid" }, { hz: 72, n: 1, state: "good" }];
    assert.deepEqual(verdictOf(lines), { state: "mid", hz: 90, other: { state: "good", hz: 72 } });
    assert.deepEqual(verdictOf([{ hz: 72, n: 1, state: "good" }]), { state: "good", hz: 72 });
  });

  it("names a Quest that gives \"Quest\" as its model by its codename, and leaves out a run with no lowest tenth or no picture", () => {
    const [group] = groupDevices([run({ model: "Quest", codename: "eureka" }), run({ fps_low: null }), run({ drawn_h: null })]);
    assert.equal(group.devices[0].name, "Meta Quest 3");
    assert.equal(group.devices[0].n, 1);
  });

  it("keeps the runs with space warp apart and reads only them against half the rate", () => {
    const [group] = groupDevices([run({ fps_target: 90, fps_median: 45, fps_low: 44, space_warp: 1 }), run({ fps_target: 90, fps_median: 40, fps_low: 38 })]);
    const states = Object.fromEntries(group.devices[0].lines.map((l) => [l.spaceWarp ? "warp" : "plain", l.state]));
    assert.deepEqual(states, { warp: "good", plain: "bad" });
  });

  it("never gives a lowest tenth above the median", () => {
    const [group] = groupDevices([run({ fps_median: 70, fps_low: 90 })]);
    assert.deepEqual(group.devices[0].lines[0].low, [70, 70]);
  });

  it("shows a device nobody can name under its model, in the other devices", () => {
    const [group] = groupDevices([run({ device: "other", model: "XR-1234", fps_target: 60, fps_median: 60, fps_low: 58 })]);
    assert.equal(group.brand, "Other devices");
    assert.equal(group.devices[0].name, "XR-1234");
  });
});

import { gamePerformance } from "./src/server/api/game-performance.ts";
describe("the route of the figures", () => {
  const env = (rows) => ({ DB: { prepare: () => ({ bind: () => ({ all: async () => ({ results: rows }) }) }) } });
  it("answers every game, or one, and an empty list when the table is missing", async () => {
    const rows = [run({ app_id: 7 }), run({ app_id: 7 }), run({ app_id: 9, run_seconds: 5 })];
    const all = await (await gamePerformance(env(rows), "votes", null)).json();
    assert.deepEqual(Object.keys(all.games), ["7"], "a game with no run that counts is left out");
    const one = await (await gamePerformance(env(rows.slice(0, 2)), "votes", 7)).json();
    assert.equal(one.brands[0].devices[0].n, 2);
    const broken = await (await gamePerformance({ DB: { prepare: () => { throw new Error("no table"); } } }, "votes", null)).json();
    assert.deepEqual(broken, { v: 1, games: {} });
    // A database that lacks the newer columns: the first two tries fail, the last one answers.
    const asked = [];
    const older = { DB: { prepare: (sql) => ({ bind: () => ({ all: async () => { asked.push(sql); if (/sharpening/.test(sql)) throw new Error("no column"); return { results: rows }; } }) }) } };
    assert.deepEqual(Object.keys((await (await gamePerformance(older, "votes", null)).json()).games), ["7"]);
    assert.equal(asked.length, 3);
  });
});

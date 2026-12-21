import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { recentFrom, staleOf, trendOf } from "./src/server/services/trend.ts";

const a = (verdict, version, n = 1) => Array.from({ length: n }, () => ({ verdict, version }));

describe("whether a game works better or worse lately", () => {
  it("takes the older of the two newest releases as where recent starts, and ignores test builds", () => {
    assert.equal(recentFrom(["0.9.4", "0.10.0", "0.11.0", "0.11.1-alpha.3", "0.9.9", "nope"]), "0.10.0");
    assert.equal(recentFrom(["0.11.0"]), null);
    assert.equal(recentFrom([]), null);
  });

  it("says it works better when the recent answers are much better", () => {
    const answers = [...a("fails", "0.9.5", 4), ...a("works", "0.9.6", 1), ...a("works", "0.11.0", 4), ...a("fails", "0.10.0", 1)];
    assert.deepEqual(trendOf(answers, "0.10.0"), { dir: "up", since: "0.10.0", recent: 5, older: 5 });
  });

  it("says it works less well when the recent answers are much worse", () => {
    const answers = [...a("works", "0.9.4", 5), ...a("fails", "0.11.0", 4), ...a("works", "0.11.0", 1)];
    assert.equal(trendOf(answers, "0.10.0").dir, "down");
  });

  it("says nothing with too few answers on a side, a small shift, or no known start", () => {
    assert.equal(trendOf([...a("fails", "0.9.4", 5), ...a("works", "0.11.0", 2)], "0.10.0"), null);
    assert.equal(trendOf([...a("works", "0.9.4", 6), ...a("works", "0.11.0", 5), ...a("fails", "0.11.0", 1)], "0.10.0"), null, "a shift under 20 points");
    assert.equal(trendOf(a("fails", "0.9.4", 5), null), null);
  });

  it("leaves out an answer whose version is not one", () => {
    const answers = [...a("fails", "admin", 9), ...a("fails", "0.9.4", 3), ...a("works", "0.11.0", 3)];
    assert.deepEqual(trendOf(answers, "0.10.0"), { dir: "up", since: "0.10.0", recent: 3, older: 3 });
  });
});

describe("whether the answers saying it does not work look out of date", () => {
  it("says so when most of them come from older versions", () => {
    const answers = [...a("fails", "0.9.4", 7), ...a("fails", "0.11.0", 2), ...a("works", "0.11.0", 3)];
    assert.deepEqual(staleOf(answers, "0.10.0"), { old: 7, total: 9, since: "0.10.0" });
  });

  it("says nothing with few of them, mostly recent ones, or no known start", () => {
    assert.equal(staleOf(a("fails", "0.9.4", 2), "0.10.0"), null);
    assert.equal(staleOf([...a("fails", "0.9.4", 3), ...a("fails", "0.11.0", 5)], "0.10.0"), null);
    assert.equal(staleOf(a("fails", "0.9.4", 5), null), null);
  });
});

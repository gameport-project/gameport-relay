import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { changesOf } from "./src/server/services/changes.ts";

const line = (appId, voter, verdict, app, game = null) => ({ appId, voter, verdict, app, game });

describe("the changes of the players between two versions", () => {
  it("reads a player who answered several times on a version by their last answer", () => {
    // It did not work, then on the new version it worked once, and an hour later it did not again: nothing changed.
    assert.deepEqual(changesOf([line(5, "a", "fails", "0.9.5"), line(5, "a", "works", "0.11.0"), line(5, "a", "fails", "0.11.0")]), []);
    const better = changesOf([line(5, "a", "fails", "0.9.5"), line(5, "a", "fails", "0.11.0"), line(5, "a", "works", "0.11.0")]);
    assert.equal(better.length, 1);
    assert.equal(better[0].kind, "improvement");
    const worse = changesOf([line(5, "a", "fails", "0.9.5"), line(5, "a", "works", "0.9.5"), line(5, "a", "fails", "0.11.0")]);
    assert.equal(worse.length, 1);
    assert.equal(worse[0].kind, "regression");
  });

  it("tells a regression and an improvement, for the same player and game", () => {
    const found = changesOf([
      line(5, "a", "works", "0.9.0"), line(5, "a", "fails", "0.9.1"),
      line(6, "b", "fails", "0.9.0"), line(6, "b", "works", "0.9.1"),
      line(6, "c", "offline_only", "0.9.0"), line(6, "c", "works", "0.9.1"),
    ]);
    assert.deepEqual(found.map((c) => [c.appId, c.from, c.to, c.kind]), [[5, "0.9.0", "0.9.1", "regression"], [6, "0.9.0", "0.9.1", "improvement"], [6, "0.9.0", "0.9.1", "improvement"]]);
  });

  it("leaves out an answer that did not change, a change on the same version, and a version that goes down", () => {
    assert.deepEqual(changesOf([line(5, "a", "works", "0.9.0"), line(5, "a", "works", "0.9.1")]), []);
    assert.deepEqual(changesOf([line(5, "a", "works", "0.9.1"), line(5, "a", "fails", "0.9.1")]), []);
    assert.deepEqual(changesOf([line(5, "a", "works", "0.9.1"), line(5, "a", "fails", "0.9.0")]), []);
  });

  it("does not mix players or games, and compares versions as numbers", () => {
    assert.deepEqual(changesOf([line(5, "a", "works", "0.9.9"), line(5, "b", "fails", "0.9.10"), line(6, "a", "fails", "0.9.10")]), []);
    assert.equal(changesOf([line(5, "a", "works", "0.9.9"), line(5, "a", "fails", "0.9.10")]).length, 1);
    // A test build comes before its release.
    assert.equal(changesOf([line(5, "a", "fails", "0.9.2-alpha.3"), line(5, "a", "works", "0.9.2")])[0].kind, "improvement");
  });

  it("leaves out a line whose version is not one, such as an answer added by hand", () => {
    assert.deepEqual(changesOf([line(5, "a", "works", "admin"), line(5, "a", "fails", "0.9.1")]), []);
  });

  it("says whether the game was the same build, another one, or unknown", () => {
    const game = (before, after) => changesOf([line(5, "a", "works", "0.9.0", before), line(5, "a", "fails", "0.9.1", after)])[0].game;
    assert.equal(game("1.2.3", "1.2.3"), "same");
    assert.equal(game("1.2.3", "1.2.4"), "changed");
    assert.equal(game(null, "1.2.4"), "unknown");
    assert.equal(game(null, null), "unknown");
  });

  it("says what the same player answered on the release after a change seen on a test build", () => {
    const stable = (...after) => changesOf([line(5, "a", "fails", "0.9.4"), line(5, "a", "works", "0.9.5-alpha.1"), ...after])[0].stable;
    assert.equal(stable(), null);
    assert.equal(stable(line(5, "a", "works", "0.9.5")), "works");
    assert.equal(stable(line(5, "a", "fails", "0.9.5")), "fails");
    assert.equal(stable(line(5, "a", "works", "0.9.6")), null);
    assert.equal("stable" in changesOf([line(5, "a", "fails", "0.9.4"), line(5, "a", "works", "0.9.5")])[0], false);
  });

  it("names an answer \"it works, but not the controls\" without making a change of it", () => {
    const controls = (appId, voter, app) => ({ ...line(appId, voter, "works", app), issues: "no_controls" });
    assert.deepEqual(changesOf([line(5, "a", "works", "0.9.0"), controls(5, "a", "0.9.1")]), []);
    const found = changesOf([controls(5, "a", "0.9.0"), line(5, "a", "fails", "0.9.1"), line(6, "b", "fails", "0.9.0"), controls(6, "b", "0.9.1-alpha.2"), controls(6, "b", "0.9.1")]);
    assert.deepEqual(found.map((c) => [c.appId, c.was, c.now, c.kind, c.stable]), [[5, "works_controls", "fails", "regression", undefined], [6, "fails", "works_controls", "improvement", "works_controls"]]);
    // A mark "fixed" put on a line later is not a move of the player.
    assert.equal(changesOf([{ ...line(5, "a", "fails", "0.9.0"), fixed: "2026-11-02" }, line(5, "a", "works", "0.9.1")])[0].was, "fails");
  });
});

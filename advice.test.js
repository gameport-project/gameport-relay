import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { adviceOf, readOptions } from "./src/server/services/advice.ts";

const listed = (extra = {}) => ({ meta: new Set(), pico: new Set(), defaults: {}, ...extra });
const vote = (options, extra = {}) => ({ device: "quest", verdict: "works", fixed: null, issues: null, deviceName: "Meta Quest 3", ...(options === null ? {} : { context: { options } }), ...extra });
const said = (votes, list = listed()) => adviceOf(5, votes, list).map((a) => [a.family, a.action, a.option, a.settle ?? null]);

describe("the options suggested for a game", () => {
  it("reads what an answer said, and tells none from not said", () => {
    assert.deepEqual(readOptions("presence:on,recenter:auto"), { presence: "on", recenter: "auto" });
    assert.deepEqual(readOptions(""), {});
    assert.equal(readOptions(undefined), null);
  });

  it("asks for every player for whom the game works", () => {
    assert.deepEqual(said([vote("presence:on"), vote("presence:on")]), [["meta", "on", "presence", { id: "presence", on: true }]]);
    assert.deepEqual(said([vote("presence:on"), vote("")]), []);
    assert.deepEqual(said([vote("presence:on"), vote("presence:off")]), []);
  });

  it("never lets an answer that does not fully work make or break a suggestion", () => {
    assert.deepEqual(said([vote("presence:on", { verdict: "fails" })]), []);
    assert.deepEqual(said([vote("presence:on", { verdict: "fails", fixed: "2026-12-01" })]), []);
    assert.deepEqual(said([vote("presence:on", { issues: "no_controls" })]), []);
    const [one] = adviceOf(5, [vote("presence:on"), vote("", { verdict: "fails" }), vote("presence:off", { verdict: "offline_only" })], listed());
    assert.deepEqual([one.option, one.players, one.fails], ["presence", 1, 1]);
  });

  it("keeps each brand apart, and says nothing for the others", () => {
    assert.deepEqual(said([vote("presence:on"), vote("", { device: "pico" }), vote("presence:on", { device: "samsung" })]), [["meta", "on", "presence", { id: "presence", on: true }]]);
    assert.deepEqual(said([vote("presence:on")], listed({ pico: new Set(["presence"]) })).length, 1);
    assert.deepEqual(said([vote("presence:on")], listed({ meta: new Set(["presence"]) })), []);
  });

  it("suggests nothing where GamePort already does it by itself", () => {
    assert.deepEqual(said([vote("steam_frame_extensions:auto"), vote("steam_frame_extensions:auto")]), []);
    assert.deepEqual(said([vote("steam_frame_extensions:on"), vote("steam_frame_extensions:auto")]), []);
    assert.deepEqual(said([vote("passthrough:on")], listed({ defaults: { passthrough: "on" } })), []);
  });

  it("suggests switching off what every player switched off, only when it is on", () => {
    const list = listed({ meta: new Set(["presence"]) });
    assert.deepEqual(said([vote("presence:off")], list), [["meta", "off", "presence", { id: "presence", on: false }]]);
    assert.deepEqual(said([vote("presence:off"), vote("presence:auto")], list), []);
    assert.deepEqual(said([vote("presence:off")]), []);
  });

  it("holds the extensions back and lets them go through their own line of the list", () => {
    const held = listed({ meta: new Set(["steam_frame_extensions_off"]) });
    assert.deepEqual(said([vote("steam_frame_extensions:off")]), [["meta", "off", "steam_frame_extensions", { id: "steam_frame_extensions_off", on: true }]]);
    assert.deepEqual(said([vote("steam_frame_extensions:off")], held), []);
    assert.deepEqual(said([vote("steam_frame_extensions:on")], held), [["meta", "on", "steam_frame_extensions", { id: "steam_frame_extensions_off", on: false }]]);
  });

  it("judges a setting that holds for every device on every brand", () => {
    const pico = (options) => vote(options, { device: "pico", deviceName: "Pico 4" });
    const on = listed({ defaults: { passthrough: "on" } });
    for (const other of ["passthrough:off", ""]) {
      assert.deepEqual(said([vote("passthrough:on"), vote("passthrough:on"), pico(other), pico(other)]), []);
      assert.deepEqual(said([vote("passthrough:on"), vote("passthrough:on"), pico(other), pico(other)], on), []);
    }
    assert.deepEqual(said([vote("passthrough:on"), pico("passthrough:on")]).length, 2);
    assert.deepEqual(said([vote("passthrough:off"), pico("passthrough:off")], on).length, 2);
  });

  it("says nothing of an option it does not know", () => {
    assert.deepEqual(said([vote("constructor:on,made_up:on"), vote("constructor:on,made_up:on")]), []);
  });

  it("tells what cannot be sent to the app, and how sure it is", () => {
    const [one] = adviceOf(5, [vote("recenter:on"), vote("recenter:on"), vote("recenter:on")], listed());
    assert.deepEqual([one.relay, one.settle, one.solid, one.home], [undefined, undefined, true, true]);
    const many = adviceOf(5, [vote("recenter:on"), vote("recenter:on"), vote(null), vote(null), vote(null)], listed())[0];
    assert.deepEqual([many.players, many.unknown, many.solid, many.home], [2, 3, false, false]);
  });
});

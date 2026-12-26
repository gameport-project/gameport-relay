// What the answers of the players suggest about the compatibility options of a game: switch one on, or stop switching it on. Only ever a suggestion, read by the developer.
import { answerKindOf } from "./issues.ts";

type Row = Record<string, any>;

/** The kinds of device the app reads a list of workarounds for. The others have none, so nothing can be suggested for them. */
export const FAMILY_OF = { quest: "meta", pico: "pico" };

const EXTENSIONS = "steam_frame_extensions";
const EXTENSIONS_OFF = "steam_frame_extensions_off";
/** The options the developer can set for a game, as a workaround of a family of device or as a setting of the game. The others can only be told about. */
const WORKAROUNDS = new Set(["presence", "steam_frame_gpu", "steam_frame_identity", "ovrplugin_stand_in", EXTENSIONS]);
const DEFAULTS = new Set(["passthrough"]);

/** What the app says of the others: known here, so that an answer cannot put a word of its own in a suggestion. */
const TOLD_ONLY = new Set(["recenter", "eye_foveation", "package_name", "open_in_vr", "store_disguise", "all_files", "hand_tilt"]);

/** From how many players who told their options the suggestion is shown on the home, and is called solid. */
const HOME_PLAYERS = 2;
const SOLID_PLAYERS = 3;

/** "id:on,id:off,id:auto" as an object, or null when the answer did not say its options (an older app). An empty text is an answer too: no option in effect. */
export function readOptions(text): Record<string, string> | null {
  if (typeof text !== "string") return null;
  return Object.fromEntries(text.split(",").filter(Boolean).map((item) => item.split(":")));
}

/** Among [votes], the answers that say the game fully works: those whose options are known, with them, and how many did not say theirs. */
function fullWorks(votes) {
  const works = votes.filter((vote) => !vote.fixed && answerKindOf(vote) === "works");
  const known = works.map((vote) => ({ vote, options: readOptions(vote.context?.options) })).filter((one) => one.options);
  return { known, unknown: works.length - known.length };
}

/**
 * The suggestions for one game. [votes] are the last answer of each player, with `context.options` when it was said; [listed] is what the developer already set for the game:
 * {meta: Set of ids, pico: Set of ids, defaults: {setting: value}}.
 *
 * Only a full "works" weighs: a game may fail for a reason that has nothing to do with an option, so "does not work" never makes nor breaks a suggestion and is only counted beside it. An answer
 * marked as fixed is left out too: the player had said that it did not work, with the options of that moment.
 */
export function adviceOf(appId, votes, listed) {
  const out = [];
  // A setting of the game holds for every device: a brand whose players do without it (or with it) speaks against the change too.
  const everywhere = fullWorks(votes.filter((vote) => FAMILY_OF[vote.device])).known;
  for (const [device, family] of Object.entries(FAMILY_OF)) {
    const own = votes.filter((vote) => vote.device === device);
    const { known, unknown } = fullWorks(own);
    if (!known.length) continue;
    const on = listed[family];
    const isListed = (id) => (DEFAULTS.has(id) ? listed.defaults[id] === "on" : on.has(id));
    for (const id of new Set<string>(known.flatMap(({ options }) => Object.keys(options)))) {
      const relay = WORKAROUNDS.has(id) ? "workaround" : DEFAULTS.has(id) ? "default" : null;
      if (!relay && !TOLD_ONLY.has(id)) continue;
      const states = known.map(({ options }) => options[id]);
      const all = relay === "default" ? everywhere.map(({ options }) => options[id]) : states;
      const held = id === EXTENSIONS && on.has(EXTENSIONS_OFF);
      let action = null;
      let settle = null;
      if (all.every((state) => state === "on" || state === "auto") && states.includes("on")) {
        // Where GamePort already does it by itself (its own detection, or the list), there is nothing to switch on.
        if (held || (!isListed(id) && !all.includes("auto"))) {
          action = "on";
          settle = held ? { id: EXTENSIONS_OFF, on: false } : { id, on: true };
        }
      } else if (all.every((state) => state === "off")) {
        // The extensions are offered by the game's own detection: stopping them is a line of the list, not the removal of one.
        if (id === EXTENSIONS ? !held : isListed(id)) {
          action = "off";
          settle = id === EXTENSIONS ? { id: EXTENSIONS_OFF, on: true } : { id, on: false };
        }
      }
      if (!action) continue;
      out.push({
        appId, family, option: id, action,
        ...(relay ? { relay, settle } : {}),
        players: known.length, chosen: states.filter((state) => state !== "auto").length, unknown, fails: own.filter((vote) => !vote.fixed && vote.verdict === "fails").length,
        devices: [...new Set(known.map(({ vote }) => vote.deviceName).filter(Boolean))].sort(),
        solid: known.length >= SOLID_PLAYERS && unknown === 0,
        // Shown on the home: more than one player, and not a few among many whose options are not known.
        home: known.length >= HOME_PLAYERS && known.length >= unknown,
      });
    }
  }
  return out.sort((a, b) => Number(b.solid) - Number(a.solid) || b.players - a.players || a.option.localeCompare(b.option));
}

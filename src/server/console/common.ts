// What every route of the console shares: the two sets of tables, the answers as JSON, the checks of an id.
import { GAME_SETTINGS } from "../worker.ts";
import { FILE_TABLES } from "../db/game-files.ts";
import { list } from "../routes/votes.ts";
import { player } from "../routes/players.ts";
import { version } from "../routes/versions-and-devices.ts";

export const VERDICTS = new Set(["works", "offline_only", "fails"]);
export const DEVICES = new Set(["quest", "pico", "samsung", "phone", "tablet", "other"]);
const MAX_APP_ID = 2_000_000_000;
const MAX_BODY_BYTES = 4096;
// The two sets of votes the console reaches. The names come from here and from nowhere else.
export const TABLES = { prod: "votes", test: "votes_test" };
// The technical reports a player's app sent after "it did not work", for the same two sets.
export const REPORT_TABLES = { prod: "reports", test: "reports_test" };
// The votes each set of reports goes with: a report and the vote of the same player for the same game share the app and the hashed player.
export const VOTE_OF_REPORTS = { reports: "votes", reports_test: "votes_test" };
export const MAX_REPORTS_LISTED = 200;
// The libraries a player chose to send with a report (see migration 0028), for the same two sets, and the tables of parts each kind of zip is cut into. The names come from here and nowhere else.
export const LIBRARY_TABLES = { prod: "libraries", test: "libraries_test" };
export const PART_TABLES = { reports: "report_parts", reports_test: "report_parts_test", libraries: "library_parts", libraries_test: "library_parts_test" };
export const KINDS = ["report", "libraries", "files"];
/** The table of one kind of zip ("report", "libraries", or "files", whose bytes are in the R2 bucket) in one set, or null when the kind or the set is not one. */
export const zipTable = (environment, kind = "report") => (kind === "files" ? FILE_TABLES : kind === "libraries" ? LIBRARY_TABLES : kind === "report" ? REPORT_TABLES : {})[environment] ?? null;
/** How many reports a page of the list holds, and the most it can be asked for. */
export const REPORTS_PAGE = 50;
export const MAX_REPORTS_PAGE = 200;
/** The ages (in days) the console can clear reports of. */
export const PURGE_DAYS = new Set([7, 14, 30]);
// The names the developer gives to players (a Discord name, say), for the same two sets: the player stays a short hash everywhere else.
export const LABEL_TABLES = { prod: "player_labels", test: "player_labels_test" };
const MAX_LABEL = 40;
// The Discord name each player typed in the app, for the same two sets: shown as the player's name when the developer gave none. Only the console reads it.
export const CONTACT_TABLES = { prod: "player_contacts", test: "player_contacts_test" };
// The games confirmed as incompatible, for the same two sets.
export const INCOMPATIBLE_TABLES = { prod: { games: "incompatible", reasons: "incompatible_reasons" }, test: { games: "incompatible_test", reasons: "incompatible_reasons_test" } };
// The messages shown on the page of a game, apart from its compatibility (see migration 0030), for the same two sets.
export const NOTICE_TABLES = { prod: "game_notices", test: "game_notices_test" };
export const NOTICE_TONES = new Set(["warning", "info"]);
// The messages of the developer to a player (see migration 0042), for the same two sets.
export const REQUEST_SET_TABLES = { prod: "player_requests", test: "player_requests_test" };
// The feedback of players on the controllers (see migration 0029), for the same two sets.
export const CONTROLLER_TABLES = { prod: "controller_feedback", test: "controller_feedback_test" };
// The console groups the same mapping across the families of device and ranks them, so it reads far more of them than the app is given.
export const CONSOLE_MAPPINGS = 50;
// What the developer tells the app about each game, for the same two sets (see GAME_SETTINGS in worker.js).
export const DEFAULTS_TABLES = { prod: "game_defaults", test: "game_defaults_test" };
export const HEADER = "x-gameport-console";

export const json = (status, body, extra = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store", ...extra } });
export const notFound = () => new Response(JSON.stringify({ error: "not found" }), { status: 404, headers: { "content-type": "application/json" } });

export const validId = (appId) => Number.isInteger(appId) && appId >= 1 && appId <= MAX_APP_ID;
export const validVersion = (version) => typeof version === "string" && /^\d{1,3}\.\d{1,3}\.\d{1,3}(-alpha\.\d{1,5})?$/.test(version);
export const MAX_GROUP_VOTES = 1000;
export const MAX_HISTORY_LINES = 20000;
// A device is known by its name; the spellings (model and codename) that share it are few.
export const MAX_DEVICE_SPELLINGS = 30;
export const validDeviceName = (name) => typeof name === "string" && /^[\w %.\-:]{1,80}$/.test(name);
// A page of a whole kind of device is asked as "kind:quest".
export const DEVICE_KINDS = new Set(["quest", "pico", "samsung", "phone", "tablet", "other"]);
export const validVoter = (voter) => typeof voter === "string" && /^[0-9a-f]{12}$/.test(voter);
/** A name for a player: one line of text, no markup and no control character. Returns the trimmed text, or null. */
export const checkLabel = (text) => {
  if (typeof text !== "string") return null;
  const label = text.trim();
  return label.length >= 1 && label.length <= MAX_LABEL && !/[\u0000-\u001f\u007f<>]/.test(label) ? label : null;
};
export const validFixedIn = (text) => text === null || (typeof text === "string" && /^[0-9A-Za-z._ -]{1,32}$/.test(text));

export const SELECT = (table) => `SELECT app_id AS appId, voter, verdict, app, game, device, offline, updated, fixed, fixed_in AS fixedIn, issues, model, codename, report_state AS reportState FROM ${table}`;

export function log(action, detail) {
  // The journal of what was changed: Cloudflare keeps the logs of the relay. Nothing about the person is in it.
  console.log(JSON.stringify({ console: action, ...detail }));
}

export async function body(request) {
  const text = await request.text();
  if (new TextEncoder().encode(text).length > MAX_BODY_BYTES) return { error: "too large", status: 413 };
  try {
    const message = JSON.parse(text);
    if (message === null || typeof message !== "object" || Array.isArray(message)) return { error: "not an object", status: 400 };
    return { message };
  } catch {
    return { error: "not json", status: 400 };
  }
}

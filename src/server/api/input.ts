// What the app may send, and how each part of it is checked before anything is kept.
import type { IncomingVote, Row } from "../../shared/vote.ts";
import { STEAM_ONLINE } from "../../shared/vote.ts";
import { cleanEngine } from "../../shared/engine.ts";
import { ISSUES, keptIssues } from "../services/issues.ts";
import { vote } from "./vote.ts";
import { report } from "./report.ts";
import { controllers } from "./controllers.ts";

// "offline_only": the game works, but only without the network (its online or multiplayer part does not).
const VERDICTS = new Set(["works", "offline_only", "fails"]);
// What became of the report that goes with an answer, as the app tells it: `sent` (the relay has it), `waiting` (kept on the device, no network or the relay busy), `refused` (the relay will
// not take it) and `none` (there is none: the game is not installed, or the report is too large).
export const REPORT_STATES = new Set(["sent", "waiting", "refused", "none"]);
// The arguments a game is started with: one line of at most MAX_LAUNCH_ARGS characters, letters, digits, spaces and . _ - = : , + / only. An empty text is "no argument at all".
export const MAX_LAUNCH_ARGS = 120;
const LAUNCH_ARGS = /^[A-Za-z0-9 ._:=,+\/-]*$/;
/** Where the arguments of an answer came from: the player's own choice, the developer's list, Steam's launch options, or nowhere (no argument was given). */
const LAUNCH_SOURCES = new Set(["player", "list", "steam", "none"]);
/** What an app sends in place of the text a player typed, which never leaves the device. */
const TYPED_ARGS = "custom";
/** The arguments with the spaces at the ends taken off and the runs of spaces made one, or null when they are not a short line of the characters allowed. */
export function cleanLaunchArgs(raw) {
  if (typeof raw !== "string" || !LAUNCH_ARGS.test(raw)) return null;
  const args = raw.trim().replace(/ {2,}/g, " ");
  return args.length <= MAX_LAUNCH_ARGS ? args : null;
}
/** The arguments an answer was given with, as {args, source}, or null when they are not understood: the answer is then saved without them. */
export function cleanLaunch(launch) {
  if (launch === null || typeof launch !== "object" || Array.isArray(launch) || !LAUNCH_SOURCES.has(launch.source)) return null;
  const args = cleanLaunchArgs(launch.args);
  if (args === null || (launch.source === "none" && args !== "")) return null;
  return { args, source: launch.source };
}
// The flags of Unity that make a game load code or data from somewhere else, with or without "=value" (or ":value") after them.
const LOADING_FLAGS = /(?:^| )-+(?:xrsdk-pre-init-library|datafolder|overridemonosearchpath|monoprofiler)(?=$|[ =:])/i;
/**
 * A default of the arguments as the developer gives it, which every player's app applies: already clean, never the word that stands for a text a player typed, and held to more than
 * the arguments an answer reports: no "/" (so no path) and none of the flags that load code or data.
 */
const isLaunchDefault = (value) => typeof value === "string" && value !== TYPED_ARGS && cleanLaunchArgs(value) === value && !value.includes("/") && !LOADING_FLAGS.test(value);

// What the developer can tell the app about a game, from the console: the setting, and the values it takes (a list of words, or a check of a text). The app reads them on a public
// route (ids and short texts) and applies them where the player did not choose; a setting that is not here is refused by the console and never published.
// `controls` names the controls the app gives a game where the player left them on automatic.
export const WORKAROUND_ID = /^[a-z][a-z0-9_]{0,31}$/;
export const WORKAROUND_FAMILIES = new Set(["meta", "pico"]);
export const GAME_SETTINGS = { passthrough: new Set(["on"]), launch_args: { has: isLaunchDefault }, controls: new Set(["frame", "touch"]), wanted_files: { has: isFileNames }, gpu_driver: { has: isDriverRules }, mapping_quest: { has: isMappingDefault }, mapping_pico: { has: isMappingDefault }, official_client: new Set(["off"]) };
/** The settings that can be given to every game at once (kept with the number 0): "official_client" pauses Valve's own Steam client in the app. It has one word, so it can only turn off. */
export const EVERY_GAME = 0;
export const EVERY_GAME_SETTINGS = new Set(["official_client"]);

/** The files of a game the developer asks the players for, by their names separated by commas ("libUnreal.so,classes.dex"): the app ticks them in the list it offers with a report. */
function isFileNames(value) {
  return typeof value === "string" && value.length <= 400 && value.split(",").every((name) => /^[\w][\w.+\-]{0,99}$/.test(name));
}

/**
 * The graphics driver Automatic gives a game in the app, as rules separated by semicolons ("A9210=turnip-26.3.0-r9;meta=device"): a model, a product or a family (`meta`, `pico`),
 * then a driver's id or "device". The app passes over a driver it does not carry, so a new one needs nothing here.
 */
function isDriverRules(value) {
  return typeof value === "string" && value.length <= 400 && value.split(";").every((rule) => /^[0-9A-Za-z][0-9A-Za-z ._+\-]{0,39}=[a-z0-9][a-z0-9.\-]{0,47}$/.test(rule));
}

/** A mapping the developer names for a game: one of the ready-made presets, or the links themselves as a player's feedback carries them. */
function isMappingDefault(value) {
  return typeof value === "string" && value !== "auto" && (CONTROLLER_PRESETS.has(value) || (value.length <= MAX_MAPPING_CHARS && MAPPING.test(value) && value.split(";").length <= MAX_MAPPING_BINDINGS));
}
export const DEVICES = new Set(["quest", "pico", "samsung", "phone", "tablet", "other"]);
// The models of the Samsung XR headsets, never a phone or a tablet of the brand: an app from before the kind "samsung" sends them as "other".
const SAMSUNG_HEADSET_MODELS = new Set(["SM-I610"]);
/** The kind of device an answer counts under: what the app says, but for a Samsung XR headset an older app calls "other". */
export const deviceKind = (device, model) => (device === "other" && SAMSUNG_HEADSET_MODELS.has(model) ? "samsung" : device);
export { ISSUES };
/** The one code of incident an answer "works" may carry: the game works, but the controls do not. */
export const WORKS_CODE = "no_controls";
// An answer with everything it may carry (the figures of a run, the arguments, the problems, the names) is a little over 1 KB.
export const MAX_BODY_BYTES = 1536;
// A report is a zip of text. A row of the database holds 2 MB at most and the zip is stored as base64 (a third larger), so a zip of more than CHUNK_BYTES is cut into parts,
// each in a row of its own: the largest report accepted still fits.
// A release is "0.9.1"; a test build of the CI adds its own mark, "0.9.1-alpha.2".
const APP_VERSION = /^\d{1,3}\.\d{1,3}\.\d{1,3}(-alpha\.\d{1,5})?$/;
export const validAppVersion = (app) => typeof app === "string" && APP_VERSION.test(app);
export const MAX_REPORT_BYTES = 2_000_000;
export const CHUNK_BYTES = 600_000;
// The table of parts that goes with each table of reports. The names come from here and from nowhere else.
export const PARTS = { reports: "report_parts", reports_test: "report_parts_test", libraries: "library_parts", libraries_test: "library_parts_test" };
// The libraries of a game that a player chose to send with a report (see migration 0028): the same way as a report, with a larger limit and a Discord name that must come with them.
// The votes each set goes with, for the Discord name.
export const LIBRARIES = { libraries: "votes", libraries_test: "votes_test" };
export const MAX_LIBRARY_BYTES = 8_000_000;
export const REPORT_DAYS = 30;
/** Fewer seconds of measured play than this say nothing about a game: the hook of GamePort gives no number below it, and the relay keeps none. */
export const MIN_PERF_SECONDS = 180;
/** How many players must have sent their numbers before a model shows a figure: one player is not a statistic. */
export const MIN_PERF_PLAYERS = 3;
const MAX_APP_ID = 2_000_000_000;

/** What a device calls itself: a short plain name (letters, digits, space and . _ + - / ( )). Anything else is no name. */
export function deviceName(value) {
  return typeof value === "string" && /^[0-9A-Za-z][0-9A-Za-z ._+\-\/()]{0,39}$/.test(value.trim()) ? value.trim() : null;
}

/** Checks a message from the app. Returns {vote} with only the known fields, or {error}. Anything else is refused, never repaired. */
export function validate(message) {
  if (message === null || typeof message !== "object" || Array.isArray(message)) return { error: "not an object" };
  if (message.v !== 1) return { error: "unknown version" };
  if (!Number.isInteger(message.appId) || message.appId < 1 || message.appId > MAX_APP_ID) return { error: "bad appId" };
  if (!VERDICTS.has(message.verdict)) return { error: "bad verdict" };
  if (typeof message.app !== "string" || !APP_VERSION.test(message.app)) return { error: "bad app version" };
  if (!DEVICES.has(message.device)) return { error: "bad device" };
  if (typeof message.voter !== "string" || !/^[0-9a-f]{32}$/.test(message.voter)) return { error: "bad voter" };
  if (message.game !== undefined && (typeof message.game !== "string" || !/^[0-9A-Za-z._-]{1,32}$/.test(message.game))) return { error: "bad game" };
  if (message.offline !== undefined && typeof message.offline !== "boolean") return { error: "bad offline" };
  if (message.issues !== undefined && (!Array.isArray(message.issues) || message.issues.length > 32 || message.issues.some((code) => typeof code !== "string"))) return { error: "bad issues" };
  const vote: IncomingVote = { appId: message.appId, verdict: message.verdict, app: message.app, device: message.device, voter: message.voter };
  // The model and the codename of the device as it names itself (Build.MODEL, Build.DEVICE): a value that is not a plain short name is left out, never a reason to lose the vote.
  const model = deviceName(message.model);
  const codename = deviceName(message.codename);
  if (model) vote.model = model;
  if (codename) vote.codename = codename;
  vote.device = deviceKind(message.device, model);
  // A Pico gives its commercial name as its product ("PICO 4 Enterprise"). Nothing else is kept: other devices put a codename there.
  const product = message.device === "pico" ? deviceName(message.product) : null;
  if (model && product && /^pico [0-9A-Za-z][0-9A-Za-z +]*$/i.test(product)) vote.product = product.replace(/^pico/i, "Pico");
  if (message.game !== undefined) vote.game = message.game;
  // The Discord name the player chose to give, to talk about their answers: present (empty when they have none or took it away) or absent for an app that does not say. Never a reason to lose the vote.
  if (typeof message.discord === "string") vote.discord = cleanDiscordName(message.discord) ?? "";
  // "Worked offline" only means something for a game that worked: a vote that says it did not work never carries it.
  vote.offline = message.offline === true && message.verdict === "works";
  // What went wrong only means something for an answer that says something did; a code this version does not know (a newer app) is left out, not refused. One code goes with "works"
  // too: "no_controls" (the game works, the controls do not), counted apart and never against the game; every other code is dropped from such an answer.
  vote.issues = keptIssues(message.verdict, ISSUES.filter((code) => (message.issues ?? []).includes(code)));
  // What became of the technical report the app sent just before this answer: only for an answer that says something went wrong, and a state this version does not know is left out.
  if (message.verdict !== "works" && REPORT_STATES.has(message.report)) vote.report = message.report;
  // How steadily the game ran, when the player agreed to send it: three whole numbers that make sense together, else left out (never a reason to lose the vote).
  const perf = message.perf;
  if (perf !== null && typeof perf === "object" && !Array.isArray(perf)
    && Number.isInteger(perf.seconds) && Number.isInteger(perf.held) && Number.isInteger(perf.target)
    && perf.seconds >= MIN_PERF_SECONDS && perf.seconds <= 86_400 && perf.held >= 0 && perf.held <= perf.seconds && perf.target >= 24 && perf.target <= 240) {
    vote.perf = { seconds: perf.seconds, held: perf.held, target: perf.target };
  }
  const run = cleanRun(message.run);
  if (run) vote.run = run;
  // Whether the game carries Valve's Unreal plugin for the Steam Frame and GamePort offered it the plugin's extensions: a boolean, else left out (never a reason to lose the vote).
  if (typeof message.framePlugin === "boolean") vote.framePlugin = message.framePlugin;
  // Which of Steam's online functions the game was seen using: the codes known here, else left out (never a reason to lose the vote). Nothing said means nothing is known, never a no.
  const steamOnline = Array.isArray(message.steamOnline) ? STEAM_ONLINE.filter((code) => message.steamOnline.includes(code)) : [];
  if (steamOnline.length) vote.steamOnline = steamOnline;
  // The engine of the game and its version: an engine that is not known here is left out (never a reason to lose the vote).
  const engine = cleanEngine(message.engine);
  if (engine) vote.engine = engine;
  // The arguments the game was started with when the player answered, and where they came from; absent for an older app, left out when not understood.
  const launch = cleanLaunch(message.launch);
  if (launch) vote.launch = launch;
  // What the device and the game were like at the answer (system, patch, space, settings, length of the run): whole numbers and short plain names, else left out (never a reason to lose the vote).
  const context = cleanContext(message.ctx);
  if (context) vote.context = context;
  return { vote };
}

/** The whole numbers the context of an answer may carry, with their bounds (a value outside them, or not whole, is left out). Sizes are megabytes, the run seconds. */
const CONTEXT_NUMBERS = { sdk: [1, 99], pat: [0, 10_000_000], free: [0, 100_000_000], ram: [256, 1_000_000], hz: [0, 240], cpu: [-1, 9], gpu: [-1, 9], run: [0, 86_400] };

/** "id:on,id:off,id:auto": who decided each option, the player (on, off) or GamePort (auto). */
const OPTIONS_TEXT = /^(?:[a-z][a-z0-9_]{0,31}:(?:on|off|auto)(?:,(?!$)|$))*$/;
const MAX_OPTIONS_LENGTH = 600;

/** A graphics driver as the app names it ("device", "turnip-26.3.0-r9"), and its version ("512.772.0"). */
const DRIVER_ID = /^[a-z0-9][a-z0-9.\-]{0,39}$/;
const DRIVER_VERSION = /^[0-9][0-9.]{0,19}$/;

/** The context of an answer as the app says it, with only the known fields that make sense; null when none does. */
export function cleanContext(raw) {
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) return null;
  const context: Row = {};
  for (const [key, [low, high]] of Object.entries(CONTEXT_NUMBERS)) if (Number.isInteger(raw[key]) && raw[key] >= low && raw[key] <= high) context[key] = raw[key];
  // The version of Android is a short number ("10", "14"), the system of the maker a short plain name or number ("5.13.8").
  if (typeof raw.os === "string" && /^[0-9][0-9.]{0,11}$/.test(raw.os)) context.os = raw.os;
  const build = deviceName(raw.osb);
  if (build) context.osb = build;
  if (typeof raw.cur === "boolean" && context.pat !== undefined) context.cur = raw.cur;
  // The compatibility options in effect. An empty text is kept: "none" is not the same as an app that does not say.
  if (typeof raw.opt === "string" && raw.opt.length <= MAX_OPTIONS_LENGTH && OPTIONS_TEXT.test(raw.opt)) context.opt = raw.opt;
  if (typeof raw.drv === "string" && DRIVER_ID.test(raw.drv)) context.drv = raw.drv;
  if (typeof raw.drvv === "string" && DRIVER_VERSION.test(raw.drvv) && context.drv !== undefined) context.drvv = raw.drvv;
  if (typeof raw.drvs === "string" && DRIVER_ID.test(raw.drvs)) context.drvs = raw.drvs;
  if (raw.drvr === true) context.drvr = true;
  return Object.keys(context).length ? context : null;
}

/** The whole numbers a run may carry, with their bounds (a value outside them, or not whole, is left out). Sizes are pixels of one eye, memories megabytes, times seconds. */
const RUN_NUMBERS = {
  ramMb: [256, 1_000_000], sizePercent: [10, 1000], sharpenArea: [10, 100], spaceWarp: [1, 1],
  drawnW: [64, 16384], drawnH: [64, 16384], givenW: [64, 16384], givenH: [64, 16384], recommendedW: [64, 16384], recommendedH: [64, 16384],
  fpsMedian: [0, 1000], fpsLow: [0, 1000], fpsTarget: [0, 1000], fpsSamples: [0, 86_400], slowestStretch: [0, 86_400],
  peakMb: [0, 1_000_000], minFreeMb: [0, 1_000_000], startupS: [0, 3600], runSeconds: [0, 86_400],
};
// "optimizer": a tool of the device (Quest Games Optimizer, or system settings of the same kind) forced the image, and GamePort's own settings were left out.
const SIZE_MODES = new Set(["default", "custom", "optimizer"]);
// "on" where there is no strength to choose; "stopped" when the sharpening turned itself off in the game.
const SHARPENINGS = new Set(["off", "on", "low", "medium", "high", "stopped"]);

/**
 * What a run measured, as the app sends it with the answer: known whole numbers within their bounds, the chip and the system build as short plain names, and whether a size was chosen.
 * Anything else is left out. Null when nothing is left, so an answer without figures stores none.
 */
export function cleanRun(run) {
  if (run === null || typeof run !== "object" || Array.isArray(run)) return null;
  const out: Row = {};
  for (const [key, [low, high]] of Object.entries(RUN_NUMBERS)) {
    if (Number.isInteger(run[key]) && run[key] >= low && run[key] <= high) out[key] = run[key];
  }
  const soc = deviceName(run.soc);
  const osBuild = deviceName(run.osBuild);
  if (soc) out.soc = soc;
  if (osBuild) out.osBuild = osBuild;
  if (SIZE_MODES.has(run.sizeMode)) out.sizeMode = run.sizeMode;
  if (SHARPENINGS.has(run.sharpening)) out.sharpening = run.sharpening;
  if (typeof run.driver === "string" && DRIVER_ID.test(run.driver)) out.driver = run.driver;
  if (typeof run.driverVersion === "string" && DRIVER_VERSION.test(run.driverVersion) && out.driver !== undefined) out.driverVersion = run.driverVersion;
  return Object.keys(out).length ? out : null;
}

/**
 * The figure for a group of players who sent how steadily the game ran at the same frame rate: how many they are and the middle player's share of seconds that held it (percent:
 * one player who played for hours does not weigh more than the others). [rows] are {seconds, held}, never empty.
 */
export function performanceOf(rows) {
  const shares = rows.map((row) => Math.round((100 * row.held) / row.seconds)).sort((a, b) => a - b);
  const middle = shares.length >> 1;
  const pct = shares.length % 2 ? shares[middle] : Math.round((shares[middle - 1] + shares[middle]) / 2);
  return { n: rows.length, pct };
}

/**
 * One figure for each frame rate the screens asked for: a player can run the same game at 72, 90 or 120 frames a second (an app such as QGO changes it), and those are not the same
 * thing to hold. A frame rate shows only from MIN_PERF_PLAYERS players; the one most players ran comes first, then the higher. [rows] are {seconds, held, target}.
 */
export function performanceByTarget(rows) {
  const byTarget = new Map();
  for (const row of rows) byTarget.set(row.target, [...(byTarget.get(row.target) ?? []), row]);
  return [...byTarget.entries()]
    .filter(([, list]) => list.length >= MIN_PERF_PLAYERS)
    .map(([target, list]) => ({ target, ...performanceOf(list) }))
    .sort((a, b) => b.n - a.n || b.target - a.target);
}

/** The id of a port in the catalog: a lowercase slug. A port has no Steam app id, and its answers are kept apart from those of the games. */
export const PORT_ID = /^[a-z0-9][a-z0-9-]{1,40}$/;
/** The version of a port as its installed app says it: short, with a digit and no space, so that no sentence can be published under this name. */
const PORT_VERSION = /^(?=.*\d)[0-9A-Za-z._+\-()]{1,24}$/;
const PORT_VERDICTS = new Set(["works", "fails"]);

/** Checks an answer about a port. Returns {vote} with only the known fields, or {error}. What says nothing sure about the device or the version is left out, never a reason to lose the answer. */
export function validatePortVote(message) {
  if (message === null || typeof message !== "object" || Array.isArray(message)) return { error: "not an object" };
  if (message.v !== 1) return { error: "unknown version" };
  if (typeof message.port !== "string" || !PORT_ID.test(message.port)) return { error: "bad port" };
  if (!PORT_VERDICTS.has(message.verdict)) return { error: "bad verdict" };
  if (!validAppVersion(message.app)) return { error: "bad app version" };
  if (!DEVICES.has(message.device)) return { error: "bad device" };
  if (typeof message.voter !== "string" || !/^[0-9a-f]{32}$/.test(message.voter)) return { error: "bad voter" };
  const model = deviceName(message.model);
  const codename = deviceName(message.codename);
  const vote: Row = { port: message.port, verdict: message.verdict, app: message.app, device: deviceKind(message.device, model), voter: message.voter };
  if (model) vote.model = model;
  if (codename) vote.codename = codename;
  if (typeof message.version === "string" && PORT_VERSION.test(message.version.trim())) vote.version = message.version.trim();
  return { vote };
}

/** The voter is stored as a short hash, so the id the app keeps is never in the database. */
export async function voterHash(voter, salt) {
  const bytes = new TextEncoder().encode(`${salt ?? ""}${voter}`);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 12);
}

// The feedback on the controllers (see migration 0029): how a player's mapping of the game's controls onto the device's buttons went, for one game and one family of device.
export const CONTROLLER_ANSWERS = new Set(["works", "partial", "fails"]);
// "auto" is GamePort's own split, with no choice of the player: it is judged too, to tell whether it is right. The other three are the presets a player picks.
export const CONTROLLER_PRESETS = new Set(["auto", "faces", "dpad_vertical", "dpad_horizontal"]);
export const MAX_CONTROLLER_BODY_BYTES = 2048;
const MAX_MAPPING_CHARS = 700;
const MAX_MAPPING_BINDINGS = 60;
const CONTROLLER_FIELDS = new Set(["v", "appId", "device", "voter", "app", "answer", "mapping", "preset"]);
// A mapping is the effective split of the game's commands over the device's buttons: `source>target[+target…]` (up to four targets) bindings joined by `;`, a command written `hand:group`, and `none` for a command that goes nowhere.
// Only the shape is checked here, never what it means.
const COMMAND = "(?:left|right):[a-z_]{1,20}";
const MAPPING = new RegExp(`^${COMMAND}>(?:none|${COMMAND}(?:\\+${COMMAND}){0,3})(?:;${COMMAND}>(?:none|${COMMAND}(?:\\+${COMMAND}){0,3}))*$`);
/** How many mappings the public list of a game holds at most. */
export const MAX_CONTROLLER_MAPPINGS = 10;

/** Checks a feedback on the controllers. Returns {feedback} with the known fields only, or {error}. Anything unknown, malformed or too large is refused, never repaired. */
export function validateController(message) {
  if (message === null || typeof message !== "object" || Array.isArray(message)) return { error: "not an object" };
  if (Object.keys(message).some((key) => !CONTROLLER_FIELDS.has(key))) return { error: "unknown field" };
  if (message.v !== 1) return { error: "unknown version" };
  if (!Number.isInteger(message.appId) || message.appId < 1 || message.appId > MAX_APP_ID) return { error: "bad appId" };
  if (!DEVICES.has(message.device)) return { error: "bad device" };
  if (typeof message.voter !== "string" || !/^[0-9a-f]{32}$/.test(message.voter)) return { error: "bad voter" };
  if (typeof message.app !== "string" || !APP_VERSION.test(message.app)) return { error: "bad app version" };
  if (!CONTROLLER_ANSWERS.has(message.answer)) return { error: "bad answer" };
  if (typeof message.mapping !== "string" || message.mapping.length > MAX_MAPPING_CHARS || !MAPPING.test(message.mapping) || message.mapping.split(";").length > MAX_MAPPING_BINDINGS) return { error: "bad mapping" };
  if (message.preset !== undefined && !CONTROLLER_PRESETS.has(message.preset)) return { error: "bad preset" };
  const feedback: Row = { appId: message.appId, device: message.device, voter: message.voter, app: message.app, answer: message.answer, mapping: message.mapping };
  if (message.preset !== undefined) feedback.preset = message.preset;
  return { feedback };
}

/** Checks the facts that come with a report, in the address. Returns {meta} or {error}. */
export function validateReportMeta(params) {
  const appId = Number(params.get("appId"));
  if (!Number.isInteger(appId) || appId < 1 || appId > MAX_APP_ID) return { error: "bad appId" };
  const app = params.get("app");
  if (typeof app !== "string" || !APP_VERSION.test(app)) return { error: "bad app version" };
  const device = params.get("device");
  if (!DEVICES.has(device)) return { error: "bad device" };
  const voter = params.get("voter");
  if (typeof voter !== "string" || !/^[0-9a-f]{32}$/.test(voter)) return { error: "bad voter" };
  // The answer the player gave with this report, when the app says it: the answer itself reaches the relay just after the report, so the report cannot read it from the votes yet. Never a reason to refuse the report.
  const answer = params.get("answer");
  // "it works, but not the controls": the app says so with the report, so the channel does not tell a plain "works".
  return { meta: { appId, app, device, voter, ...(VERDICTS.has(answer) ? { answer } : {}), ...(answer === "works" && params.get("noControls") === "1" ? { noControls: true } : {}) } };
}

const MAX_DISCORD_NAME = 40;

/**
 * The Discord name a player typed, made safe to keep and to show: no control character or angle bracket, no leading "@", at most 40 characters. Null when nothing is left. It is
 * text the player chose to give, to talk about a report: it is never a reason to refuse the report, and nothing checks that it belongs to them.
 */
export function cleanDiscordName(raw) {
  if (typeof raw !== "string") return null;
  const name = raw.replace(/[\u0000-\u001f\u007f<>]/g, "").trim().replace(/^@+/, "").trim().slice(0, MAX_DISCORD_NAME).trim();
  return name.length > 0 ? name : null;
}

/** A zip starts with "PK\x03\x04": anything else is not a report. */
export function looksLikeZip(bytes) {
  return bytes.length > 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04;
}

export function toBase64(bytes) {
  let text = "";
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(text);
}

export function fromBase64(text) {
  const raw = atob(text);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

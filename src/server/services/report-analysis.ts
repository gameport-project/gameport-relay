import { forensicsFindings, linkFindings } from "./report-analysis-forensics.ts";
import { KNOWN_CAUSES } from "./known-causes.ts";
// What a problem report says by itself: the zip is read, rules look for the signatures that explain a failure, and each finding comes with the lines that prove it.
// Nothing here is stored: the analysis is made when a report is opened, so a better rule also reads the reports that came before it.

const versionOf = (text) => {
  const m = String(text ?? "").match(/^(\d+)\.(\d+)\.(\d+)/);
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
};
const olderThan = (v, ref) => Boolean(v) && (v[0] - ref[0] || v[1] - ref[1] || v[2] - ref[2]) < 0;

/** The files of a report that the rules read, and the most of each one that is taken (the logs are long, the end and the start are what matter). */
export const WANTED = [
  "report.json", "diagnosis.txt", "log-digest.txt", "game-log.txt", "game-log-start.txt", "missing-native.txt", "last-exits.txt", "install.txt", "description.txt",
  "crash-forensics.txt", "ticket-events.txt", "game-own-log.txt", "game-own-log-prev.txt", "previous-run-log-digest.txt", "crash-summary.txt", "ticket-trace.txt", "frame-counters.txt", "app-state-timeline.txt", "package-state.txt", "diag-network-state.txt", "controller-usage.txt",
];
const MAX_FILE_BYTES = 600_000;
/** The most that is inflated for one entry, whatever it says: a hostile zip cannot exhaust the memory of the Worker. */
const MAX_INFLATED_BYTES = 3_000_000;
/** The logs whose end matters (the last lines before the end); every other file is kept from its start. */
const KEEP_END = new Set(["game-log.txt", "game-own-log.txt", "game-own-log-prev.txt", "previous-run-log.txt", "ticket-events.txt"]);

const u16 = (b, at) => b[at] | (b[at + 1] << 8);
const u32 = (b, at) => (b[at] | (b[at + 1] << 8) | (b[at + 2] << 16) | (b[at + 3] << 24)) >>> 0;

/** Inflates a raw deflate stream, stopping once [limit] bytes are out. */
async function inflateRaw(bytes, limit = MAX_INFLATED_BYTES) {
  const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
  const chunks = [];
  let total = 0;
  while (total < limit) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    total += value.length;
  }
  await reader.cancel().catch(() => {});
  const out = new Uint8Array(Math.min(total, limit));
  let at = 0;
  for (const chunk of chunks) {
    const take = Math.min(chunk.length, out.length - at);
    out.set(chunk.subarray(0, take), at);
    at += take;
  }
  return out;
}

/** The wanted files of a zip, and what went wrong on the way (a zip that cannot be read says why, so an empty analysis is never taken for a clean report). */
export async function readZip(bytes, wanted = WANTED) {
  const files: Record<string, string> = {};
  const warnings: string[] = [];
  let end = -1;
  for (let at = bytes.length - 22; at >= Math.max(0, bytes.length - 65_557); at--) {
    if (u32(bytes, at) === 0x06054b50) {
      end = at;
      break;
    }
  }
  if (end < 0) return { files, warnings: ["not a readable zip: no end of directory"] };
  const count = u16(bytes, end + 10);
  const directory = u32(bytes, end + 16);
  if (count === 0xffff || directory === 0xffffffff) return { files, warnings: ["zip64 is not read"] };
  let at = directory;
  const decoder = new TextDecoder("utf-8", { fatal: false });
  for (let i = 0; i < count && at + 46 <= bytes.length && u32(bytes, at) === 0x02014b50; i++) {
    const flags = u16(bytes, at + 8);
    const method = u16(bytes, at + 10);
    const packed = u32(bytes, at + 20);
    const nameLength = u16(bytes, at + 28);
    const extraLength = u16(bytes, at + 30);
    const commentLength = u16(bytes, at + 32);
    const local = u32(bytes, at + 42);
    const name = decoder.decode(bytes.subarray(at + 46, at + 46 + nameLength));
    at += 46 + nameLength + extraLength + commentLength;
    if (!wanted.includes(name) || name in files) continue;
    if (flags & 1) { warnings.push(`${name}: encrypted`); continue; }
    if (local + 30 > bytes.length || u32(bytes, local) !== 0x04034b50) { warnings.push(`${name}: bad local header`); continue; }
    const first = local + 30 + u16(bytes, local + 26) + u16(bytes, local + 28);
    if (first + packed > bytes.length) { warnings.push(`${name}: cut short`); continue; }
    const data = bytes.subarray(first, first + packed);
    try {
      const raw = method === 0 ? data.subarray(0, MAX_INFLATED_BYTES) : method === 8 ? await inflateRaw(data) : null;
      if (!raw) { warnings.push(`${name}: method ${method}`); continue; }
      const kept = raw.length <= MAX_FILE_BYTES ? raw : KEEP_END.has(name) ? raw.subarray(raw.length - MAX_FILE_BYTES) : raw.subarray(0, MAX_FILE_BYTES);
      files[name] = decoder.decode(kept);
    } catch {
      warnings.push(`${name}: not readable`);
    }
  }
  return { files, warnings };
}

/** The text of the wanted files of a zip, by name (see [readZip] for what went wrong). */
export async function readZipTexts(bytes, wanted = WANTED) {
  return (await readZip(bytes, wanted)).files;
}

type Finding = { known?: { status: string; title: string; note: string }; relates?: string[]; code: string; confidence: "high" | "medium" | "low" | "info"; kind: "cause" | "mismatch" | "limit"; blocking: boolean; evidence: string[]; todo: string };

const finding = (code: string, confidence: Finding["confidence"], evidence, todo: string, kind: Finding["kind"] = "cause", blocking = true): Finding => ({ code, confidence, kind, blocking, evidence: (Array.isArray(evidence) ? evidence : [evidence]).filter(Boolean), todo });

/** The first line of [text] that [pattern] matches, cut short, or null. */
const lineOf = (pattern, text, size = 200) => {
  const found = text.match(pattern);
  return found ? found[0].trim().slice(0, size) : null;
};

/** How the player's answer reads: the verdict stored for the report, and what they chose when asked how far the game went. */
export type Context = { verdict?: string | null; reached?: string | null };

const REACHED_WORDS = { never_started: "it never started", menu: "it reached a menu", in_game: "it was in a game or level", offline_only: "it worked but not online", other: "it worked but something looked or felt wrong" };

/** The findings of one report, the most certain first. [files] is what [readZipTexts] gave. */
export function analyzeReport(files, context: Context = {}) {
  const dg = files["diagnosis.txt"] ?? "";
  const digest = files["log-digest.txt"] ?? "";
  const gameLog = (files["game-log.txt"] ?? "") + (files["game-log-start.txt"] ?? "");
  const ownLog = files["game-own-log.txt"] ?? "";
  const exits = files["last-exits.txt"] ?? "";
  const install = files["install.txt"] ?? "";
  const forensics = files["crash-forensics.txt"] ?? "";
  let meta: any = {};
  try {
    meta = JSON.parse(files["report.json"] ?? "{}");
  } catch {
    meta = {};
  }
  const symptoms = String(meta["player.symptoms"] ?? "");
  const reached = context.reached ?? (typeof meta["player.reached"] === "string" ? meta["player.reached"] : null);
  let out: Finding[] = [];
  const hook = lineOf(/^hook of GamePort ran in the game: (\w+)/m, dg);
  const focus = dg.includes("session reached focus: yes") || dg.includes("OpenXR session reached focus: yes");
  const fps = dg.match(/frame rate: median (\d+) of (\d+), lowest tenth (\d+), over (\d+) s/);
  const thermal = dg.match(/thermal status (\d)/);
  const signIn = dg.match(/sign-in problems in the log: (\d+)/);
  const crash = lineOf(/native crash seen in the log of the game: .*/, dg);
  const session = Number(meta["lastSession.seconds"] ?? 0);

  if (meta["install.error"] || meta["game.installed"] === "false" || /^(Install error|Error): /m.test(install)) {
    out.push(finding("INSTALL_FAILED", "high", [meta["install.error"] ? `install.error=${meta["install.error"]}` : null, lineOf(/^(Install error|Error): .*/m, install)], "read the install log: there is no run to analyse"));
  }
  const answered = lineOf(/the game answered after that launch.*?: (yes|no)/, dg);
  if (!out.length && hook && (hook.endsWith("no") || (hook.endsWith("unknown") && answered && answered.endsWith("no")))) {
    const why = [];
    if (dg.includes("refuses a re-signed game whose package name is one the Pico store knows")) why.push("the store's refusal of a re-signed game is in the diagnosis");
    if (dg.includes("nothing came back from it")) why.push("the game started and nothing came back before the hook ran");
    out.push(finding("HOOK_NEVER_RAN", why.length ? "high" : "medium", [hook, ...why], "the game died before the hook: check the maker's checks (disguise), the exits and any permission window"));
  }
  if (crash) {
    const address = crash.match(/fault address (0x[0-9a-f]+)/);
    const nearNull = address && parseInt(address[1], 16) < 0x10000;
    const frames = forensics.split("\n").filter((l) => /#0\d /.test(l)).slice(0, 3).map((l) => l.trim().slice(0, 160));
    out.push(finding("NATIVE_CRASH", "high", [crash, ...frames], nearNull ? "a null dereference: read the frames, compare with the same game for other players" : "read the frames in the game log"));
  }
  if (/LOW_MEMORY/.test(exits)) out.push(finding("LOW_MEMORY_KILL", "high", ["the last exits hold LOW_MEMORY"], "memory pressure: the size of the game or other apps"));
  if (dg.includes("encrypted app ticket asked by the game")) out.push(finding("ENCRYPTED_TICKET_REFUSED", focus || context.verdict === "works" ? "low" : "medium", [lineOf(/encrypted app ticket.*/, dg)], "the online service checks the publisher's encryption: nothing the player can do, offline only", "cause", false));

  // The lines the device counted as sign-in problems: some are frame checks of the layer (GPXR) and not a sign-in at all.
  const listed = (digest.match(/Sign-in problems:[^\n]*\n((?:  [^\n]*\n){0,3})/)?.[1] ?? "").split("\n").filter(Boolean);
  const realSignIn = !listed.length || listed.some((l) => !/\b(GPXR|APxrRuntime|PxrMetric)\b/.test(l));
  const signInCount = signIn && realSignIn ? Number(signIn[1]) : 0;
  if (signInCount && focus) {
    const evidence = [lineOf(/sign-in problems.*/, dg)];
    const first = digest.match(/Sign-in problems:.*?\n((?:  .*\n){1,2})/);
    if (first) evidence.push(first[1].trim().split("\n")[0].slice(0, 160));
    evidence.push(lineOf(/Steam tickets asked by the game: .*/, dg) ?? lineOf(/Steam session and web tickets.*/, dg));
    if (fps) evidence.push(`frame rate ${fps[1]} of ${fps[2]}`);
    // A refusal that comes within a second of the game resuming from a pause: the session or the ticket it kept is old.
    const lines = gameLog.split("\n");
    const failure = lines.findIndex((l) => /\b(Unity|UE\w*)\b/.test(l) && /CustomAuthenticationFailed|AuthenticationFailed|sign-?in (failed|error)/i.test(l));
    const seconds = (l) => {
      const t = l.match(/(\d\d):(\d\d):(\d\d)\.(\d+)/);
      return t ? Number(t[1]) * 3600 + Number(t[2]) * 60 + Number(t[3]) + Number("0." + t[4]) : null;
    };
    if (failure >= 0 && !evidence.some((e) => e && e.includes(lines[failure].trim().slice(-40)))) evidence.push(lines[failure].trim().slice(0, 160));
    const failedAt = failure >= 0 ? seconds(lines[failure]) : null;
    const resumed = failedAt === null ? [] : lines.filter((l) => /OnApplicationPause == false|APP_CMD_RESUME|activity_resume/i.test(l)).map(seconds).filter((t) => t !== null && (failedAt - t + 86400) % 86400 <= 3);
    if (resumed.length) evidence.push("the refusal comes within 3 s of the game resuming from a pause: an old session or ticket is suspected");
    out.push(finding("RUNS_BUT_ONLINE_AUTH_FAILS", "high", evidence, "the game itself runs, only the online sign-in is refused: compare the same game for other players (version, device)", "cause", false));
  } else if (dg.includes("it never asked Steam for a session ticket") && focus && /(Authentication|PlayFab|Login)\w*(Exception|Failed)|Must be logged in|Player ID is missing|Player id was null/.test(digest + gameLog)) {
    out.push(finding("ONLINE_LOGIN_NO_TICKET", "medium", [lineOf(/Steam tickets asked by the game: none.*/, dg), lineOf(/.*(PlayFab|CloudSave|Player id|Must be logged).*/, digest)], "the game signs in somewhere other than Steam: not a GamePort fault unless a ticket was expected", "cause", false));
  }
  const renderErrors = [...digest.matchAll(/(\d+)x [^\n]*RenderGraphResourceRegistry/g)].reduce((sum, m) => sum + Number(m[1]), 0);
  if (renderErrors >= 50) out.push(finding("ENGINE_RENDERGRAPH_EXCEPTION_LOOP", "high", [`${renderErrors} NullReferenceException lines from RenderGraphResourceRegistry`], "the render graph throws every frame: a black or frozen image, try the graphics options of the game and compare the devices"));

  if (/IOException: Permission denied/.test(digest)) out.push(finding("GAME_FILE_PERMISSION_DENIED", "medium", [lineOf(/.*Permission denied.*/, digest)], "the game wrote where it cannot: a redirect of its folder"));
  if (/expansion files declared by the game: yes/.test(dg)) {
    if (/access to all files given to GamePort: no/.test(dg)) out.push(finding("OBB_NEEDS_ALL_FILES_ACCESS", "high", [lineOf(/expansion files declared.*/, dg), lineOf(/access to all files.*/, dg)], "the access to all files is missing: the app should ask and repair"));
    else if (/cannot be listed|folder is empty/.test(dg)) out.push(finding("OBB_MISSING_OR_UNREADABLE", focus || context.verdict === "works" ? "low" : "medium", [lineOf(/expansion files declared.*/, dg)], "the expansion files are not in place: repair"));
  }
  // Signatures the game's own log gives, which the system log often loses.
  const both = ownLog + "\n" + gameLog + "\n" + digest;
  const invalidPath = lineOf(/Invalid path in AssetBundleProvider.*/, both);
  if (invalidPath) out.push(finding("OBB_ORIGINAL_PACKAGE_PATH", "high", [invalidPath], "the game reads its files under the name of the original package: the redirect of the layer must cover this path"));
  const tooOld = lineOf(/\[BuildCheck\][^\n]*TOO OLD[^\n]*/, both);
  if (tooOld) out.push(finding("GAME_BUILD_TOO_OLD", "high", [tooOld], "the game itself refuses this build: a newer build is needed"));
  const inputTimeout = lineOf(/Input dispatching timed out[^\n]*/, both);
  if (inputTimeout) out.push(finding("ANR_INPUT_TIMEOUT", "high", [inputTimeout, lineOf(/.*(requestPermissions|EYE_TRACKING|GrantPermissions)[^\n]*/, both)], "the system found the game not answering: a permission window or a long start on the main thread"));
  const illegal = lineOf(/illegal signature[^\n]*/i, both + (files["description.txt"] ?? ""));
  if (illegal) out.push(finding("PICO_STORE_REFUSAL", "high", [illegal], "the store of the device refuses the re-signed game: the disguise must be applied and the game repatched"));

  if (/OpenXR loader loaded: no/.test(dg)) out.push(finding("NO_OPENXR_LOADER", "medium", [lineOf(/OpenXR loader loaded.*/, dg)], "a flat game, or the loader failed"));
  else if (hook && hook.endsWith("yes") && /OpenXR layer of GamePort loaded: no/.test(dg) && !digest.includes("OpenXR layer active") && !focus) out.push(finding("LAYER_NOT_LOADED", "medium", [lineOf(/OpenXR layer of GamePort loaded.*/, dg)], "the layer was not injected"));
  if (hook && hook.endsWith("yes") && dg.includes("OpenXR loader loaded: yes") && !focus && session > 15) out.push(finding("XR_NEVER_FOCUSED", "medium", [lineOf(/OpenXR session reached focus.*/, dg), `session ${Math.round(session)} s`], "read the steps of the digest: where it stops (idle, ready, visible)"));

  if (thermal && Number(thermal[1]) >= 3 && fps && Number(fps[1]) < 0.85 * Number(fps[2])) out.push(finding("THERMAL_THROTTLE", "high", [(lineOf(/device temperature.*/, dg) ?? "").slice(0, 120), `frame rate ${fps[1]} of ${fps[2]}`], "the device was hot: retest once it has cooled", "cause", false));
  else if (fps && Number(fps[4]) >= 30 && Number(fps[1]) < 0.85 * Number(fps[2])) out.push(finding("LOW_FRAME_RATE", "medium", [lineOf(/frame rate:.*/, dg)], "the refresh rate, the levels and the image size", "cause", false));
  const span = digest.match(/from (\d+):(\d+):(\d+)\.\d+ to (\d+):(\d+):(\d+)/);
  if (span && !focus && digest.includes("OpenXR layer active") && !crash && !out.some((f) => f.kind === "cause")) {
    const a = span.slice(1).map(Number);
    const seconds = a[3] * 3600 + a[4] * 60 + a[5] - (a[0] * 3600 + a[1] * 60 + a[2]);
    if (seconds < 30) out.push(finding("EARLY_DEATH_NO_TRACE", "medium", [`the log lasts ${seconds} s, the layer is active, no session state, no crash line, no exit recorded`], "the process died silently: it needs the system's exit trace and the native crash lines"));
  }
  if (/controls/.test(symptoms)) {
    const evidence = [];
    const used = lineOf(/controllers, used during the run.*/, dg);
    if (used && used.includes("no control was used")) evidence.push(used.slice(0, 140));
    if (/presented=auto, applied=not reported/.test(dg)) evidence.push("the layer did not report the profile it chose");
    if (evidence.length) out.push(finding("NO_CONTROLS_EVIDENCE", "medium", evidence, "controller-tables.txt and the mapping", "cause", false));
  }
  if (/Nothing came from the game after \+0 s/.test(dg)) out.push(finding("GAME_SILENT_AFTER_START", "medium", [(lineOf(/ {2}Nothing came from the game after.*/, dg) ?? "").slice(0, 150)], "the process froze or stopped after its start"));
  if (dg.includes("engine wrote no line to the system log")) out.push(finding("UNREAL_NO_LOG", "info", ["the engine wrote no line to the system log"], "no signal: the game's own log is needed", "limit", false));

  // The counters of the layer: frames asked and never ended are a black screen, whatever the game's own log says.
  const totals = (files["frame-counters.txt"] ?? "").match(/^total [^\n]*$/m)?.[0];
  if (totals) {
    const n = (key) => Number(totals.match(new RegExp(`\\b${key}=(-?\\d+)`))?.[1] ?? NaN);
    if (n("end") === 0 && (n("wait") >= 60 || n("begin") >= 60)) out.push(finding("BLACK_SCREEN_NO_END_FRAME", "high", [totals.slice(0, 200)], "the game waits for and begins frames but never ends one: nothing reaches the display, look at its swapchain and render pipeline"));
    else if (n("end") > 0 && n("endEmpty") >= 0.9 * n("end") && n("end") >= 60) out.push(finding("BLACK_SCREEN_EMPTY_LAYERS", "high", [totals.slice(0, 200)], "the game ends its frames with no layer: nothing is shown"));
  }
  // The shim's own trace of the tickets: the same ticket handed again right after a resume.
  const trace = (files["ticket-trace.txt"] ?? "").split("\n").filter((l) => /\bcall=/.test(l));
  const pairs = (l) => Object.fromEntries([...l.matchAll(/(\w+)=(\S*)/g)].map((m) => [m[1], m[2]]));
  const resumed = trace.map(pairs).filter((e: any) => e.same === "yes" && Number(e.sinceResumeMs) >= 0 && Number(e.sinceResumeMs) <= 5000);
  if (resumed.length) out.push(finding("TICKET_SAME_AFTER_RESUME", "high", [`${resumed.length} ticket(s) identical to the previous one handed within 5 s of a resume`, `call=${(resumed[0] as any).call} ageMs=${(resumed[0] as any).ageMs}`], "the game replays an old ticket after a pause: GamePort must hand a fresh one", "cause", false));
  const cancelled = trace.map(pairs).filter((e: any) => /Cancel/.test(e.call ?? "") && Number(e.result) !== 1);
  if (cancelled.length) out.push(finding("TICKET_CANCEL_FAILED", "medium", [`${cancelled.length} cancel call(s) did not return success`], "a cancel the game made was refused: the next ticket may be rejected", "cause", false));
  // Signatures seen in several real reports.
  const frames = forensics + "\n" + gameLog;
  const driver = lineOf(/#\d\d\s+pc\s+[0-9a-f]+\s+\S*vulkan\.[a-z0-9]+\.so[^\n]*/, frames);
  if (crash && driver) out.push(finding("PICO_VULKAN_DRIVER_CRASH", "high", [crash, driver], "the crash is inside the Vulkan driver of the device, called by the engine: compare the same offset across players"));
  const connectLoop = [...(ownLog + gameLog + digest).matchAll(/Custom authentication succeeded/g)].length >= 3 && [...(ownLog + gameLog + digest).matchAll(/DisconnectByClientLogic/g)].length >= 3;
  if (connectLoop) out.push(finding("PHOTON_CONNECT_LOOP", "medium", [lineOf(/[^\n]*DisconnectByClientLogic[^\n]*/, ownLog + gameLog + digest)], "the sign-in succeeds then the client drops the connection in a loop: the reason is in the game's own client logic", "cause", false));
  // GamePort 0.11.0 follows the hand for a game that binds a palm pose: a run of an older one with this signature is the known bug, a newer one is not.
  const palm = dg.match(/controllers, pose palmpose \((left|right)\): active 0 of (\d+) answers/);
  if (palm && Number(palm[2]) >= 200) {
    // The version the game was run with: the one that made the report may be newer. A report from before the app said it has only the latter.
    const ran = meta["run.gameport"] || meta["gameport"];
    const old = olderThan(versionOf(ran), [0, 11, 0]);
    out.push(finding("PALM_POSE_NEVER_LOCATED", old ? "high" : "medium", [lineOf(/controllers, pose palmpose.*/, dg), old ? `${meta["run.gameport"] ? "the run" : "this report"} is from GamePort ${ran}: the hand has been followed since 0.11.0` : ran ? `GamePort ${ran} already follows the hand: the cause is something else` : null], old ? "update GamePort to 0.11.0 or later and test again: the palm pose is translated there" : "the binding of the palm action (grip_surface) must be translated, and this version should already do it: check the layer log", "cause", false));
  }
  // The device had no network, and the run says so too: the network state is read when the report is made, so alone it proves nothing about the run.
  const noNetwork = /^no active network/m.test(files["diag-network-state.txt"] ?? "");
  const steamInit = lineOf(/[^\n]*(Steam is not initialized|Failed to authenticate client|SteamAPI_Init\w* (failed|returned false))[^\n]*/, both);
  const offlineSign = lineOf(/[^\n]*(UnknownHostException|Unable to resolve host|No address associated with hostname|Status Text: Offline|ENETUNREACH)[^\n]*/, both);
  const offlineRun = noNetwork && Boolean(steamInit || offlineSign);
  if (noNetwork) {
    out.push(finding("DEVICE_OFFLINE", offlineRun ? "high" : "medium", [lineOf(/^no active network.*/m, files["diag-network-state.txt"] ?? ""), offlineSign, offlineRun ? steamInit : "the state is read when the report is made: the run itself does not say it was offline"], "the device had no network: the game's online sign-in cannot work, ask the player to test again with the network on", "cause", offlineRun && context.verdict !== "works"));
  }
  // The game's own Steam start failed while the device was not known to be offline: its interfaces or its ticket are the lead.
  if (steamInit && !offlineRun) {
    out.push(finding("STEAM_INIT_FAILED", context.verdict === "works" ? "low" : "medium", [steamInit, lineOf(/Steam tickets asked by the game: .*/, dg)], "the game could not start Steam on a device that was not offline: compare steam-calls.txt and steam-interfaces.txt with a working game (an interface version GamePort does not serve)", "cause", context.verdict !== "works"));
  }
  // The graphics driver could not build the pipelines the engine asks for: a few failures happen anywhere, a storm of them is the driver.
  const linkFailures = [...(gameLog + "\n" + digest).matchAll(/Failed to link shaders|Pipeline create failed/g)].length;
  if (linkFailures >= 10) {
    const inDriver = lineOf(/#\d\d\s+pc\s+[0-9a-f]+\s+\S*(vulkan|gles|egl)\S*\.so[^\n]*(vkCreateGraphicsPipelines|CreateGraphicsPipelines)[^\n]*/i, forensics + "\n" + gameLog) ?? lineOf(/[^\n]*vkCreateGraphicsPipelines[^\n]*/, forensics + "\n" + gameLog);
    out.push(finding("GPU_PIPELINE_LINK_FAILED", crash || inDriver ? "high" : "medium", [`${linkFailures} lines "Failed to link shaders" or "Pipeline create failed" in the logs`, lineOf(/[^\n]*Failed to link shaders[^\n]*/, gameLog + "\n" + digest), inDriver ?? (crash && `with a native crash: ${crash}`)], "the driver of the device cannot build the engine's pipelines: look for the same lines in other reports of the same model and the same GPU, then for an engine option that skips the shader warm-up", "cause", context.verdict !== "works"));
  }
  // A controller the game reads but the runtime never locates, while the other one is tracked: asleep, off or unpaired, nothing to translate.
  const poses = (files["controller-usage.txt"] ?? "").split("\n").map((l) => l.split("|")).filter((c) => c[0] === "pose" && /(left|right)/i.test(c[2] ?? "") && /(grip|aim)/i.test(c[2] ?? "") && !/palm/i.test(c[2] ?? ""));
  const stat = (c, key) => Number(c.find((x) => x.startsWith(key + "="))?.slice(key.length + 1) ?? NaN);
  const handOf = (c) => (/left/i.test(c[2]) ? "left" : "right");
  const lost = poses.filter((c) => stat(c, "state_reads") >= 50 && stat(c, "located") >= 200 && stat(c, "pos_valid") === 0);
  for (const c of lost) {
    const other = poses.find((o) => handOf(o) !== handOf(c) && stat(o, "located") >= 200 && stat(o, "pos_valid") >= 0.5 * stat(o, "located"));
    if (!other) continue;
    out.push(finding("CONTROLLER_NOT_TRACKED", "medium", [`the ${handOf(c)} controller was read ${stat(c, "state_reads")} times and never had a valid position (located ${stat(c, "located")} times)`, `the ${handOf(other)} controller was tracked (${stat(other, "pos_valid")} valid of ${stat(other, "located")})`, lineOf(/[^\n]*no valid pose; space not locatable[^\n]*/, gameLog + "\n" + digest)], "the controller was not tracked by the device (asleep, off, not paired or out of sight): ask the player whether the menu of the device showed it", "cause", false));
    break;
  }
  const display = lineOf(/\[XR\] Error loading subsystem: Display[^\n]*/, both);
  if (display) out.push(finding("XR_DISPLAY_SUBSYSTEM_FAILED", "high", [display], "Unity's XR display subsystem did not load (header mismatch): the plugin and the runtime disagree"));
  const unrealFatal = lineOf(/(RequestExit\(1, !GIsGuarded\)|LogAndroid: Error: Fatal|LogWindows: Error: appError|Fatal error: )[^\n]*/, both);
  if (unrealFatal) out.push(finding("UNREAL_FATAL", "high", [unrealFatal], "the engine ended the game on a fatal error: the lines before it in the game's own log say why"));

  // The game's own purchase check (Meta's platform) answered no, and the player read it: the game shows its refusal screen while the engine and the display carry on, so nothing else in the files explains the end.
  // The package may be the original one (no disguise): the check asks the Meta store whether this account owns the game there, which a Steam purchase does not give.
  const entitlement = lineOf(/[^\n]*(Entitlement failed|ShowEntitlementFailed|not entitled|EntitlementCheck\w* failed)[^\n]*/i, both);
  const saidUnverified = /purchase could not be verified|could not verify (your|the) purchase|not verified|verify your purchase/i.test(files["description.txt"] ?? "");
  if (entitlement) {
    const fingerprint = lineOf(/[^\n]*(ApkFingerprintCheck|FingerprintCheck|HashCheck|signature (check|mismatch))[^\n]*/i, both);
    const short = session > 0 && session < 60;
    out.push(finding("META_ENTITLEMENT_FAILED", short || saidUnverified ? "high" : "medium", [entitlement, fingerprint ? `a check of the game's own signature runs just before: ${fingerprint}` : null, saidUnverified ? "the player wrote that the purchase could not be verified" : null, short ? `the run lasted only ${Math.round(session)} s` : null], "the game's own check of the purchase on Meta's store failed: it is not a fault of the display or the controls; which of the two checks (purchase, signature of the file) shows the screen needs the game's code", "cause", context.verdict !== "works"));
  }
  // One message the game writes on every frame of the run, whatever it says: a loop that waits for something that never comes (a function the runtime hides, a state that never changes).
  // The frames of a stack and the messages other rules already own are left out; the rate is per second of the run, so a long run of ordinary noise does not count.
  const runSpan = digest.match(/from (\d+):(\d+):(\d+)\.\d+ to (\d+):(\d+):(\d+)/);
  const seconds = runSpan ? (Number(runSpan[4]) * 3600 + Number(runSpan[5]) * 60 + Number(runSpan[6]) - (Number(runSpan[1]) * 3600 + Number(runSpan[2]) * 60 + Number(runSpan[3])) + 86400) % 86400 : 0;
  if (focus && seconds >= 10 && !out.some((f) => f.code === "ENGINE_RENDERGRAPH_EXCEPTION_LOOP")) {
    const stackFrame = /^\s*(<[^>]+>[\w$]*:)?[\w.<>`$+]+:[\w<>`$.+]+\(.*\)\s*$/;
    const ownedElsewhere = /RenderGraph|GPXR|GamePort|DisconnectByClientLogic|Custom authentication|no valid pose/;
    for (const m of digest.matchAll(/^ +(\d+)x +\[[^\]]+\] +(.*)$/gm)) {
      const count = Number(m[1]);
      const message = m[2].replace(/^\d\d-\d\d \d\d:\d\d:\d\d\.\d+\s+\d+\s+\d+\s+[VDIWEF]\s+\S+\s*:\s?/, "").trim();
      if (count < 300 || count < 20 * seconds || !message || stackFrame.test(message) || ownedElsewhere.test(message)) continue;
      out.push(finding("MESSAGE_EVERY_FRAME", "medium", [`${count} times in ${seconds} s (about ${Math.round(count / seconds)} a second): ${message.slice(0, 160)}`], "the game repeats this on every frame: a loop of its own waits for something that never comes, so the game may never go past it; find what the message asks for and whether the device or GamePort hides it", "cause", false));
      break;
    }
  }
  const causes = out.filter((f) => f.kind === "cause");
  const blocking = causes.some((f) => f.blocking && f.confidence !== "info");
  const runsFine = focus && !crash && (!fps || Number(fps[1]) >= 0.85 * Number(fps[2]));
  if (context.verdict === "fails" && !blocking && runsFine && session > 0 && session < 30) {
    out.push(finding("EARLY_END_AFTER_FOCUS", "medium", [`the game reached focus but the run lasted only ${Math.round(session)} s`, "no crash line and no blocking cause in the files"], "the process ended early without a trace: the exit reason and the end of the game's own log are what is missing", "cause", true));
  } else if (context.verdict === "fails" && !blocking && runsFine) {
    const said = reached && REACHED_WORDS[reached] ? `the player says ${REACHED_WORDS[reached]}` : "no symptom was given";
    out.push(finding("VERDICT_FAILS_BUT_RUNS", "medium", [`the game reached focus and ran${fps ? ` at ${fps[1]} of ${fps[2]}` : ""}, no crash and no blocking cause in the files`, said], "what failed is not in the data: ask the player, or treat it as an online or content problem when a cause above is online", "mismatch", false));
  } else if (!causes.length && runsFine) {
    out.push(finding("RUNS_FINE_NO_FAULT_SEEN", "medium", [`focused${fps ? `, frame rate ${fps[1]} of ${fps[2]}` : ""}`, symptoms ? `symptoms: ${symptoms}` : "no symptom ticked"], "what the player experienced is not in the data", "mismatch", false));
  }
  if (context.verdict === "works" && causes.some((f) => f.blocking && f.confidence === "high")) {
    out.push(finding("VERDICT_WORKS_BUT_FAILED", "medium", ["the player answered works, but the run of this report shows a blocking cause above"], "the report may come from another run than the answer: read the date of each", "mismatch", false));
  }
  if (reached === "never_started" && hook && hook.endsWith("yes") && focus) out.push(finding("REACHED_CONTRADICTS_LOG", "medium", ["the player says the game never started, the log shows the session in focus"], "the player may mean a later launch", "mismatch", false));
  out.push(...forensicsFindings(files));
  // A crash or a stale exit older than the run: the diagnosis says so, and it must not count as a cause.
  if (dg.includes("does not explain the run of this report")) for (const f of out) if (f.code === "NATIVE_CRASH" || f.code === "LOW_MEMORY_KILL") { f.confidence = "low"; f.blocking = false; f.evidence.push("the diagnosis says the game was started again since: this end is not of the reported run"); }
  out = linkFindings(out);
  for (const f of out) if (KNOWN_CAUSES[f.code]) f.known = KNOWN_CAUSES[f.code];
  const order = { high: 0, medium: 1, low: 2, info: 3 };
  out.sort((a, b) => order[a.confidence] - order[b.confidence] || Number(b.blocking) - Number(a.blocking));
  return out;
}

/** What the other votes of the same game say about this report: the version of the game, the model and the version of GamePort that work or fail around it. */
export async function crossReport(env, voteHistory, appId, voter) {
  const [peers, mine] = await Promise.all([
    env.DB.prepare(`SELECT voter, verdict, game, model, app, issues FROM ${voteHistory} WHERE app_id = ?1 AND id IN (SELECT MAX(id) FROM ${voteHistory} WHERE app_id = ?1 GROUP BY voter)`).bind(appId).all(),
    env.DB.prepare(`SELECT verdict, game, model, app, voted_at FROM ${voteHistory} WHERE app_id = ?1 AND voter = ?2 ORDER BY id`).bind(appId, voter).all(),
  ]);
  return crossFindings(peers.results, mine.results, voter);
}

/** The pure part of [crossReport]: [peers] is the last answer of every player, [mine] every answer of this one, oldest first. */
export function crossFindings(peers, mine, voter) {
  const notes = [];
  const last = mine[mine.length - 1];
  const others = peers.filter((p) => p.voter !== voter);
  const works = others.filter((p) => p.verdict === "works");
  const fails = others.filter((p) => p.verdict === "fails");
  const set = (rows, key) => [...new Set(rows.map((r) => r[key]).filter(Boolean))].sort();
  const counts = { players: others.length, works: works.length, fails: fails.length };
  if (last && (last.verdict === "fails" || last.verdict === "offline_only")) {
    const sameVersion = last.game ? works.filter((p) => p.game === last.game) : [];
    const otherVersion = last.game ? works.filter((p) => p.game && p.game !== last.game) : [];
    if (sameVersion.length) notes.push({ code: "SAME_VERSION_WORKS_ELSEWHERE", text: `the same version of the game (${last.game}) works for ${sameVersion.length} other player(s), on ${set(sameVersion, "model").join(", ") || "unknown models"}: look at the device, the version of GamePort or the account` });
    else if (otherVersion.length >= 2) notes.push({ code: "VERSION_REGRESSION_SUSPECT", text: `no other player has it working on ${last.game}; ${otherVersion.length} have it working on ${set(otherVersion, "game").join(", ")}: a change of the game is suspected` });
    else if (otherVersion.length === 1) notes.push({ code: "VERSION_REGRESSION_POSSIBLE", text: `one other player has it working, on ${otherVersion[0].game} (not ${last.game}): a change of the game is possible, one player is not enough to say` });
    // The same device, whatever the version of the game: only said when the model is known on both sides.
    const worksHere = last.model ? works.filter((p) => p.model === last.model) : [];
    const failsHere = last.model ? fails.filter((p) => p.model === last.model) : [];
    const worksElsewhere = last.model ? works.filter((p) => p.model && p.model !== last.model) : [];
    if (last.model && worksElsewhere.length && !worksHere.length && failsHere.length) notes.push({ code: "HEADSET_SPECIFIC", text: `it works on ${set(worksElsewhere, "model").join(", ")} and fails on ${last.model} (${failsHere.length + 1} players)` });
    const oldApp = last.app ? works.filter((p) => p.app && p.app !== last.app) : [];
    if (oldApp.length >= 2 && !works.some((p) => p.app === last.app)) notes.push({ code: "GAMEPORT_VERSION_SUSPECT", text: `it works only with other versions of GamePort (${set(oldApp, "app").join(", ")}), not with ${last.app}` });
    if (others.length >= 2 && !works.length) notes.push({ code: "GAME_WIDE", text: `none of the ${others.length} other players has it working` });
  }
  const worked = mine.filter((m) => m.verdict === "works").pop();
  if (worked && last && last.verdict !== "works" && (worked.game !== last.game || worked.app !== last.app || worked.model !== last.model)) {
    notes.push({ code: "PLAYER_USED_TO_WORK", text: `this player had it working on game ${worked.game ?? "?"} with GamePort ${worked.app ?? "?"} (${worked.model ?? "?"}), now ${last.verdict === "fails" ? "fails" : "works offline only"} on game ${last.game ?? "?"} with GamePort ${last.app ?? "?"}: the change between the two is the lead` });
  }
  return { counts, notes, last: last ? { verdict: last.verdict, game: last.game ?? null, model: last.model ?? null, app: last.app ?? null } : null };
}

/** The finding a report is known by in the list: the first cause of high or medium confidence (the findings come most certain first), else the first mismatch, else none. */
export function mainFinding(findings: Finding[]): Finding | null {
  return findings.find((f) => f.kind === "cause" && (f.confidence === "high" || f.confidence === "medium")) ?? findings.find((f) => f.kind === "mismatch") ?? null;
}

/** The text of an error with what changes from one run to the next taken out (hex, digits, punctuation), so the same error reads the same: lower case, at most 60 characters. */
const normalised = (text: string) => text.toLowerCase().replace(/0x[0-9a-f]+/g, " ").replace(/\b[0-9a-f]{6,}\b/g, " ").replace(/[^a-z_]+/g, " ").trim().slice(0, 60).trim();

/**
 * A short signature that groups the same bug across players. A located crash is `crash:<module>+<offset>:<first 8 of BuildId>` (the same offset in the same build is the same bug), a refused
 * sign-in is `auth:<the error, normalised>`, anything else is the code of the finding. Null when there is no finding.
 */
export function fingerprintOf(found: Finding | null): string | null {
  if (!found) return null;
  const lines = found.evidence ?? [];
  if (found.code === "NATIVE_CRASH_LOCATED") {
    const top = lines.map((l) => String(l).match(/^top frame: (\S+) \+0x([0-9a-f]+)(?:.*? BuildId ([0-9a-f]+))?/)).find(Boolean);
    if (top) return `crash:${top[1].split("/").pop()}+${top[2]}${top[3] ? ":" + top[3].slice(0, 8) : ""}`;
  } else if (found.code === "PICO_VULKAN_DRIVER_CRASH") {
    const frame = lines.map((l) => String(l).match(/#\d+\s+pc\s+([0-9a-f]+)\s+(\S+)(?:.*?BuildId:?\s*([0-9a-f]+))?/)).find(Boolean);
    if (frame) return `crash:${frame[2].split("/").pop()}+${frame[1]}${frame[3] ? ":" + frame[3].slice(0, 8) : ""}`;
  } else if (found.code === "AUTH_REFUSED") {
    const text = normalised(String(lines[0] ?? ""));
    if (text) return `auth:${text}`;
  }
  return found.code;
}

/** The finding and the fingerprint to store for a report: both null when nothing explains it. */
export function summaryOf(findings: Finding[]) {
  const main = mainFinding(findings);
  return { finding: main ? main.code : null, fingerprint: fingerprintOf(main) };
}

/** The findings and the notes of the comparison as plain text, to travel inside the zip that is downloaded. */
export function analysisText(findings: Finding[], cross: { counts?: any; notes?: { code: string; text: string }[] } | null, warnings: string[] = []): string {
  const out = ["GamePort report analysis", `made when the report was downloaded; ${findings.length} finding(s)`, ""];
  for (const f of findings) {
    out.push(`[${f.confidence}] ${f.code} (${f.kind}${f.blocking ? ", blocking" : ""})`);
    for (const line of f.evidence) out.push(`  evidence: ${line}`);
    out.push(`  to do: ${f.todo}`);
    if (f.known) out.push(`  known cause (${f.known.status}): ${f.known.title}. ${f.known.note}`);
    out.push("");
  }
  if (!findings.length) out.push("No rule matched this report.", "");
  if (cross?.notes?.length) {
    out.push("Compared with the other players of the game");
    if (cross.counts) out.push(`  ${cross.counts.players} other player(s): ${cross.counts.works} works, ${cross.counts.fails} fails`);
    for (const n of cross.notes) out.push(`  ${n.code}: ${n.text}`);
    out.push("");
  }
  for (const w of warnings) out.push(`warning: ${w}`);
  return out.join("\n").replace(/\n+$/, "\n");
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();
const crc32 = (bytes: Uint8Array) => {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};

/**
 * The zip [bytes] with one more file, [name], stored (not compressed) and holding [text]. The new entry goes in front of the central directory, the directory gets its line and the end
 * record is corrected; every other byte is kept. On any doubt (not a zip, zip64, several disks, a directory that does not end right before the end record, the name already there) the
 * original bytes come back unchanged. Nothing is stored: it is made for the download.
 */
export function appendToZip(bytes: Uint8Array, name: string, text: string): Uint8Array {
  try {
    let end = -1;
    for (let at = bytes.length - 22; at >= Math.max(0, bytes.length - 65_557); at--) {
      if (u32(bytes, at) === 0x06054b50) { end = at; break; }
    }
    if (end < 0) return bytes;
    const commentLength = u16(bytes, end + 20);
    if (end + 22 + commentLength !== bytes.length) return bytes;
    // zip64 (a locator right before the end record, or a field that overflowed) and several disks are not handled.
    if (end >= 20 && u32(bytes, end - 20) === 0x07064b50) return bytes;
    const count = u16(bytes, end + 10);
    const size = u32(bytes, end + 12);
    const directory = u32(bytes, end + 16);
    if (u16(bytes, end + 4) !== 0 || u16(bytes, end + 6) !== 0 || u16(bytes, end + 8) !== count) return bytes;
    if (count === 0xffff || size === 0xffffffff || directory === 0xffffffff || count === 0) return bytes;
    if (directory + size !== end) return bytes;
    // The directory must really be one: every line is read, and none carries the name.
    const wanted = new TextEncoder().encode(name);
    const decoder = new TextDecoder("utf-8", { fatal: false });
    let at = directory;
    for (let i = 0; i < count; i++) {
      if (at + 46 > end || u32(bytes, at) !== 0x02014b50) return bytes;
      const nameLength = u16(bytes, at + 28);
      if (decoder.decode(bytes.subarray(at + 46, at + 46 + nameLength)) === name) return bytes;
      if (u32(bytes, at + 42) >= directory) return bytes;
      at += 46 + nameLength + u16(bytes, at + 30) + u16(bytes, at + 32);
    }
    if (at !== end) return bytes;
    const data = new TextEncoder().encode(text);
    const localLength = 30 + wanted.length + data.length;
    const centralLength = 46 + wanted.length;
    if (count + 1 >= 0xffff || directory + localLength + size + centralLength >= 0xffffffff) return bytes;
    const out = new Uint8Array(bytes.length + localLength + centralLength);
    const view = new DataView(out.buffer);
    out.set(bytes.subarray(0, directory), 0);
    // Local header and data, from 1980-01-01 00:00 (the zip is a copy that was made for the download, not an event).
    let p = directory;
    view.setUint32(p, 0x04034b50, true);
    view.setUint16(p + 4, 20, true);
    view.setUint16(p + 6, 0x0800, true);
    view.setUint16(p + 10, 0, true);
    view.setUint16(p + 12, 0x0021, true);
    view.setUint32(p + 14, crc32(data), true);
    view.setUint32(p + 18, data.length, true);
    view.setUint32(p + 22, data.length, true);
    view.setUint16(p + 26, wanted.length, true);
    out.set(wanted, p + 30);
    out.set(data, p + 30 + wanted.length);
    p += localLength;
    out.set(bytes.subarray(directory, directory + size), p);
    p += size;
    view.setUint32(p, 0x02014b50, true);
    view.setUint16(p + 4, 20, true);
    view.setUint16(p + 6, 20, true);
    view.setUint16(p + 8, 0x0800, true);
    view.setUint16(p + 12, 0, true);
    view.setUint16(p + 14, 0x0021, true);
    view.setUint32(p + 16, crc32(data), true);
    view.setUint32(p + 20, data.length, true);
    view.setUint32(p + 24, data.length, true);
    view.setUint16(p + 28, wanted.length, true);
    view.setUint16(p + 36, 1, true);
    view.setUint32(p + 42, directory, true);
    out.set(wanted, p + 46);
    p += centralLength;
    out.set(bytes.subarray(end, end + 22 + commentLength), p);
    view.setUint16(p + 8, count + 1, true);
    view.setUint16(p + 10, count + 1, true);
    view.setUint32(p + 12, size + centralLength, true);
    view.setUint32(p + 16, directory + localLength, true);
    return out;
  } catch {
    return bytes;
  }
}

// The engine of the game, read from what its report holds. Never a guess: what cannot be tied to the game is not used.
import { cleanBuild, cleanEngineVersion } from "../../shared/engine.ts";

/** The files of a report the engine is read from. */
export const ENGINE_FILES = ["report.json", "manifest.txt", "engine-settings.txt", "game-log-start.txt", "game-log.txt", "apk-contents.txt"];

const LIBRARIES = { "libunity.so": "unity", "libUnreal.so": "unreal", "libUE4.so": "unreal", "libgodot_android.so": "godot" };
/** "12-23 23:35:26.363 20841 20948 D UE      : the message", as the system writes it: the process, then the tag and the message. */
const LOG_LINE = /^\d\d-\d\d \d\d:\d\d:\d\d\.\d+ +(\d+) +\d+ [A-Z] (.*)$/;
/** What an engine or the hook says of itself is short: a longer line is not read. */
const MAX_LINE = 1000;
/** The tags of GamePort's own code inside the game: the process that writes them is the game. */
const HOOK_TAGS = new Set(["GPHook", "GamePortHook"]);
/** What each engine writes of itself when it starts. "Compatible Engine Version" is another line of Unreal and never the version of the game. */
const LOG_VERSIONS = [
  { name: "unity", tags: new Set(["Unity"]), says: /^(?:Built from '[^']*' branch, Version '|Unity version: )([0-9A-Za-z.+-]+)/ },
  { name: "unreal", tags: new Set(["UE", "UE4"]), says: /^(?:\[[^\]]*\] ?)*LogInit: (?:Display: )?Engine Version: (\d+(?:\.\d+)+)/ },
];

/** A line of the log as {pid, tag, text}, or null when it is not one. */
function logLine(line: string) {
  const found = line.length <= MAX_LINE ? line.match(LOG_LINE) : null;
  const colon = found ? found[2].indexOf(":") : -1;
  return colon < 0 ? null : { pid: found[1], tag: found[2].slice(0, colon).trim(), text: found[2].slice(colon + 1).replace(/^ /, "") };
}

/** A text of the report, or empty: a field that holds anything else says nothing. */
const textOf = (value) => (typeof value === "string" ? value : "");

/** The engine whose library is in the game's own files, or null when there is none, or more than one. */
function engineOfFiles(contents: string) {
  const found = new Set([...contents.matchAll(/^ *lib\/[^/\s]+\/(\S+)/gm)].filter((m) => Object.hasOwn(LIBRARIES, m[1])).map((m) => LIBRARIES[m[1]]));
  return found.size === 1 ? [...found][0] as string : null;
}

/** What the log of the run says, from the lines of the game's own process only. Two versions in one log prove nothing. */
function engineOfLog(files, packageName: string) {
  const lines = `${files["game-log-start.txt"] ?? ""}\n${files["game-log.txt"] ?? ""}`.split("\n").map(logLine).filter(Boolean);
  const own = new Set(lines.filter(({ tag, text }) => HOOK_TAGS.has(tag) || (packageName && tag === "ActivityThread" && text.startsWith(`onBindApplication, processName: ${packageName},`))).map(({ pid }) => pid));
  const found = new Map();
  for (const { pid, tag, text } of lines) {
    if (!own.has(pid)) continue;
    for (const { name, tags, says } of LOG_VERSIONS) {
      const version = tags.has(tag) ? cleanEngineVersion(text.match(says)?.[1]) : null;
      if (version) found.set(`${name} ${version}`, { name, version });
    }
  }
  return found.size === 1 ? [...found.values()][0] : null;
}

/** Whether the game was installed again after the run the log is about: the report then names the build of that run, and its files are those of the build that came after. */
function installedSince(files, meta) {
  const run = (files["game-log-start.txt"] ?? "").match(/^(\d\d-\d\d \d\d:\d\d:\d\d)\.\d+ /m)?.[1];
  const [created, updated] = [textOf(meta.created), textOf(meta["game.updatedAt"])];
  if (!run || !/^\d{4}-/.test(created) || !/^\d{4}-/.test(updated)) return false;
  // The log has no year: the one of the report, or the one before for a run of December told in January.
  const year = Number(created.slice(0, 4));
  const at = `${year}-${run}` <= created ? `${year}-${run}` : `${year - 1}-${run}`;
  return updated > at;
}

/** The facts of a report, or none when they cannot be read. */
function metaOf(files): any {
  try {
    return JSON.parse(files["report.json"] ?? "{}") ?? {};
  } catch {
    return {};
  }
}

/** The build of the game a report is about, named as an answer names it. Empty when the report does not tell it, or may name another one than that of its run. */
export function buildOfReport(files: Record<string, string>) {
  const meta = metaOf(files);
  return installedSince(files, meta) ? "" : cleanBuild(meta["game.versionName"]);
}

/**
 * The engine of the game of a report, the most certain source first: the manifest of an Unreal game, GamePort's own reading of the files, the log of the game's process, then the engine alone
 * from the library in the game's files. {engine, build, from}, or {reason} when nothing says it. `build`: see [buildOfReport].
 */
export function engineOfReport(files: Record<string, string>) {
  const meta = metaOf(files);
  const build = buildOfReport(files);
  const manifest = cleanEngineVersion((files["manifest.txt"] ?? "").match(/^ *com\.epicgames\.(?:ue4|unreal)\.GameActivity\.EngineVersion = (\d+(?:\.\d+)+)/m)?.[1]);
  if (manifest) return { engine: { name: "unreal", version: manifest }, build, from: "manifest" };
  const settings = (files["engine-settings.txt"] ?? "").match(/^engine: (Unity|Unreal|Godot|Web)(?: ([0-9]\S*))?(?: |\r?$)/im);
  const said = settings?.[1].toLowerCase() ?? null;
  const version = cleanEngineVersion(settings?.[2]);
  if (said && version) return { engine: { name: said, version }, build, from: "settings" };
  const inFiles = engineOfFiles(files["apk-contents.txt"] ?? "");
  const alone = said ?? inFiles;
  const log = engineOfLog(files, textOf(meta["game.package"]));
  // A log that names another engine than the game's files is not about the game.
  if (log && (!alone || alone === log.name)) return { engine: log, build, from: "log" };
  if (alone) return { engine: { name: alone }, build, from: said ? "settings" : "files" };
  if (meta["game.installed"] === "false" || meta["game.installed"] === false) return { reason: "the game was not installed" };
  if (!files["apk-contents.txt"] && !files["engine-settings.txt"]) return { reason: "the report has no list of the game's files" };
  return { reason: "no known engine in the game's files" };
}

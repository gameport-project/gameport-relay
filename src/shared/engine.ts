// The engine a game is made with, read the same way from an answer and from a report.
export const ENGINES = new Set(["unity", "unreal", "godot", "web"]);
const ENGINE_VERSION = /^[0-9A-Za-z.+-]{1,24}$/;
/** The version name of a game as an answer may carry it. */
const GAME_BUILD = /^[0-9A-Za-z._-]{1,32}$/;

export interface Engine {
  name: string;
  version?: string;
}

/** The version of an engine when it is a short plain text, else null. */
export const cleanEngineVersion = (value) => (typeof value === "string" && ENGINE_VERSION.test(value) ? value : null);

/** The version name of a game when an answer could carry it, else empty: both sources name a build the same way. */
export const cleanBuild = (value) => (typeof value === "string" && GAME_BUILD.test(value.trim()) ? value.trim() : "");

/** The engine an answer names, or null when it is not one known here. A version that is not a short plain text is left out, the engine stays. */
export function cleanEngine(raw): Engine | null {
  if (raw === null || typeof raw !== "object" || Array.isArray(raw) || !ENGINES.has(raw.name)) return null;
  const version = cleanEngineVersion(raw.version);
  return version ? { name: raw.name, version } : { name: raw.name };
}

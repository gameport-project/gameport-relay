// Whether a game works better or worse lately, for each kind of device: the last answer of every player, split by the version of GamePort it was given on. Pure functions, so the
// rules are tried without a database. Only versions and counts: nothing about any player.
import { compareVersions, parseVersion } from "./turns.ts";

/** How many of the newest releases count as "recent" (0.10.0 and 0.11.0 when those are the two newest seen). */
export const RECENT_RELEASES = 2;
/** Answers needed on each side before a trend is said: fewer is a guess. */
export const MIN_TREND_ANSWERS = 3;
/** How far the share of players who say it works must move, between the older answers and the recent ones, for it to be a trend. */
export const MIN_TREND_SHIFT = 0.2;

const isRelease = (version) => {
  const parsed = parseVersion(version);
  return Boolean(parsed) && parsed[3] === Infinity;
};

/** The oldest of the newest [RECENT_RELEASES] releases found in [versions] (test builds and things that are not versions are left out), or null when there are not that many. */
export function recentFrom(versions, count = RECENT_RELEASES) {
  const releases = [...new Set(versions.filter(isRelease))].sort((a, b) => compareVersions(b, a));
  return releases.length >= count ? releases[count - 1] : null;
}

/**
 * The trend of one kind of device of one game. [answers] are `{verdict, version}` (a fixed answer is given as "works"). An answer is recent when its version is [since] or newer; an answer
 * whose version is not one is left out. Returns `{dir: "up" | "down", since, recent: n, older: n}` when the share of "works" moved by MIN_TREND_SHIFT or more with at least MIN_TREND_ANSWERS on
 * each side, else null.
 */
export function trendOf(answers, since) {
  if (!since) return null;
  const share = (list) => list.filter((a) => a.verdict === "works").length / list.length;
  const recent = [];
  const older = [];
  for (const answer of answers) {
    const order = compareVersions(answer.version, since);
    if (order === null) continue;
    (order >= 0 ? recent : older).push(answer);
  }
  if (recent.length < MIN_TREND_ANSWERS || older.length < MIN_TREND_ANSWERS) return null;
  const shift = share(recent) - share(older);
  if (Math.abs(shift) < MIN_TREND_SHIFT) return null;
  return { dir: shift > 0 ? "up" : "down", since, recent: recent.length, older: older.length };
}

/** How many "does not work" answers are needed before saying they may be out of date. */
export const MIN_STALE_FAILS = 3;
/** The share of "does not work" answers given on versions older than [since] from which they are said to look out of date. */
export const STALE_SHARE = 0.6;

/**
 * Whether the "does not work" answers of one kind of device mostly come from versions older than [since] (7 of 9, for instance): then they look out of date. Returns
 * `{old: n, total: n, since}` or null. Only answers whose version is one are counted.
 */
export function staleOf(answers, since) {
  if (!since) return null;
  const fails = answers.filter((a) => a.verdict === "fails" && parseVersion(a.version));
  const old = fails.filter((a) => compareVersions(a.version, since) < 0).length;
  if (fails.length < MIN_STALE_FAILS || old / fails.length < STALE_SHARE) return null;
  return { old, total: fails.length, since };
}

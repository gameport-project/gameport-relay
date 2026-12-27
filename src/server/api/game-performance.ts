// How one game ran on each device, for the page of the game on the site: what the runs measured, grouped by device and by the settings they used.
import DEVICE_RESOLUTIONS from "../../../device_resolutions.json" with { type: "json" };
import { readSize } from "../../shared/image-size.ts";
import { deviceName } from "../services/device_names.ts";
import { MIN_PERF_SECONDS } from "./input.ts";
import { reply } from "./reply.ts";

export const PERFORMANCE_RUNS = { votes: "run_figures", votes_test: "run_figures_test" };
const OTHER_BRAND = "Other devices";
// The sharpening values that mean it was on: "off", "stopped" and nothing are not shown.
const SHARPENING_ON = new Set(["on", "low", "medium", "high"]);
const STATE_RANK = { bad: 0, mid: 1, good: 2 };
const BRAND_FIRST = ["Meta Quest", "Pico"];

/** How a run held the rate asked for: "good" when its slowest tenth stayed within 2 frames of it, "mid" within 15 %, else "bad". A game that hands over half of the frames (space warp) is read against half. */
export function stateOf(low, target, spaceWarp = false) {
  const wanted = spaceWarp ? target / 2 : target;
  if (!(wanted > 0)) return null;
  if (low >= wanted - 2) return "good";
  return low >= 0.85 * wanted ? "mid" : "bad";
}

const median = (numbers) => {
  const sorted = [...numbers].sort((a, b) => a - b);
  const middle = sorted.length >> 1;
  return sorted.length % 2 ? sorted[middle] : Math.round((sorted[middle - 1] + sorted[middle]) / 2);
};

/** The brand a device is shown under: the kind for a Quest, a Pico or a Samsung headset, else the first word of its name, and "Other devices" for a model nobody could name. */
export function brandOf(kind, name) {
  if (kind === "quest") return "Meta Quest";
  if (kind === "pico") return "Pico";
  if (kind === "samsung") return "Samsung";
  const first = typeof name === "string" ? name.trim().split(/\s+/) : [];
  return first.length > 1 ? first[0] : OTHER_BRAND;
}

/**
 * How the size of the picture was set, by the rule of the console ([readSize]), in the words the site knows. "forced": a tool of the device (an app such as QGO) set it, or one is there and nothing
 * says whether it did. "custom": a size of the player's choice, always with [percent], a share of the device's screen (never of the size the system advises). Else "default": also a choice with
 * no size given known (the player may have made it after the run), one whose share of the screen is not known, since the site writes the percentage of every "custom" line, and a size the system moved by itself. [name] is the device as device_resolutions.json names it.
 */
export function sizeKindOf(row, name = "") {
  const known = DEVICE_RESOLUTIONS[name];
  const run = { sizeMode: row.size_mode, sizePercent: row.size_percent, givenW: row.given_w, givenH: row.given_h, recommendedW: row.recommended_w, recommendedH: row.recommended_h };
  const size = readSize(run, known ? { w: known.width, h: known.height } : null, known?.screen);
  if (size.mode === "optimizer" || size.mode === "unverified") return { kind: "forced" };
  if (size.mode === "custom" && size.given && size.percent) return { kind: "custom", percent: size.percent };
  return { kind: "default" };
}

/** The lines of one device: one for each rate asked for, size of the picture and sharpening that runs had in common. */
function linesOf(runs, name) {
  const grouped = new Map();
  for (const run of runs) {
    const size = sizeKindOf(run, name);
    const sharpened = SHARPENING_ON.has(run.sharpening);
    const key = [run.fps_target, run.drawn_w, run.drawn_h, size.kind, size.percent ?? 0, sharpened ? run.sharpening : "", run.space_warp ? "warp" : ""].join("|");
    const line = grouped.get(key) ?? { hz: run.fps_target, w: run.drawn_w, h: run.drawn_h, size: size.kind, ...(run.space_warp ? { spaceWarp: true } : {}), ...(size.percent ? { percent: size.percent } : {}), ...(sharpened ? { sharpening: run.sharpening } : {}), runs: [] };
    line.runs.push(run);
    grouped.set(key, line);
  }
  return [...grouped.values()].map((line) => {
    const lows = line.runs.map((run) => Math.min(run.fps_low, run.fps_median));
    const { runs, ...rest } = line;
    return {
      ...rest,
      fps: median(runs.map((run) => run.fps_median)),
      low: [Math.min(...lows), Math.max(...lows)],
      n: runs.length,
      state: stateOf(median(lows), line.hz, Boolean(line.spaceWarp)),
    };
  }).sort((a, b) => b.n - a.n || b.hz - a.hz || (b.w ?? 0) - (a.w ?? 0));
}

/**
 * What a device is said to do: the state of the rate most runs asked for, and, when another rate of that device does differently, the other state at that rate.
 * A rate takes the state of the line with most runs (the worse one on a tie).
 */
export function verdictOf(lines) {
  const byRate = new Map();
  for (const line of lines) byRate.set(line.hz, [...(byRate.get(line.hz) ?? []), line]);
  const rates = [...byRate.entries()].map(([hz, list]) => {
    const top = [...list].sort((a, b) => b.n - a.n || STATE_RANK[a.state] - STATE_RANK[b.state])[0];
    return { hz, n: list.reduce((sum, line) => sum + line.n, 0), state: top.state };
  }).sort((a, b) => b.n - a.n || b.hz - a.hz);
  const main = rates[0];
  const other = rates.find((rate) => rate.state !== main.state);
  return { state: main.state, hz: main.hz, ...(other ? { other: { state: other.state, hz: other.hz } } : {}) };
}

/** The rows of the runs the figures are built from: the ones that ran long enough to mean something. */
export function groupDevices(rows) {
  const devices = new Map();
  for (const row of rows) {
    if (!(row.fps_median > 0) || !(row.fps_target > 0) || row.fps_low == null || !(row.fps_low >= 0) || !(row.drawn_w > 0) || !(row.drawn_h > 0) || !(row.run_seconds >= MIN_PERF_SECONDS)) continue;
    const name = deviceName(row.model, row.codename || null, row.device);
    const key = `${row.device}|${name ?? row.model ?? ""}`;
    const entry = devices.get(key) ?? { name: name ?? row.model ?? "", brand: brandOf(row.device, name), runs: [] };
    entry.runs.push(row);
    devices.set(key, entry);
  }
  const brands = new Map();
  for (const entry of devices.values()) {
    const lines = linesOf(entry.runs, entry.name);
    const device = { name: entry.name, n: entry.runs.length, ...verdictOf(lines), lines };
    brands.set(entry.brand, [...(brands.get(entry.brand) ?? []), device]);
  }
  const rank = (brand) => (BRAND_FIRST.includes(brand) ? BRAND_FIRST.indexOf(brand) : brand === OTHER_BRAND ? 1e6 : 1000);
  return [...brands.entries()]
    .map(([brand, list]) => ({ brand, devices: list.sort((a, b) => b.n - a.n || a.name.localeCompare(b.name)) }))
    .sort((a, b) => rank(a.brand) - rank(b.brand) || b.devices.reduce((s, d) => s + d.n, 0) - a.devices.reduce((s, d) => s + d.n, 0) || a.brand.localeCompare(b.brand));
}

/**
 * What the page of a game shows: `GET /performance/<appId>` for one game, `GET /performance` for every game that has runs (what the site copies at build time, since a browser may not ask the relay).
 * Nothing about any player: only counts and figures of the runs. A game with no run, or a table that does not exist yet, has no brands.
 */
export async function gamePerformance(env, table, appId) {
  let rows = [];
  // The codename of the answer the run came with (a Quest 2, 3 or 3S may give "Quest" as its model, see COUNTED_MODEL), then, for a database that lacks a migration, fewer columns.
  const base = "app_id, device, model, size_mode, size_percent, drawn_w, drawn_h, given_w, given_h, recommended_w, recommended_h, fps_median, fps_low, fps_target, run_seconds";
  const attempts = [
    { select: `${base}, sharpening, space_warp, (SELECT v.codename FROM ${table} v WHERE v.app_id = r.app_id AND v.voter = r.voter LIMIT 1) AS codename` },
    { select: `${base}, sharpening, space_warp` },
    { select: base },
  ];
  for (const { select } of attempts) {
    try {
      const sql = `SELECT ${select} FROM ${PERFORMANCE_RUNS[table]} r WHERE run_seconds >= ?${appId === null ? "" : " AND app_id = ?"}`;
      const statement = env.DB.prepare(sql);
      rows = (await (appId === null ? statement.bind(MIN_PERF_SECONDS) : statement.bind(MIN_PERF_SECONDS, appId)).all()).results;
      break;
    } catch {
      // No such table (migration 0031) or column (0034, 0038): the next try asks for less.
    }
  }
  const headers = { "cache-control": "public, max-age=300" };
  if (appId !== null) return reply(200, { v: 1, appId, brands: groupDevices(rows) }, headers);
  const byGame = new Map();
  for (const row of rows) byGame.set(row.app_id, [...(byGame.get(row.app_id) ?? []), row]);
  const games = {};
  for (const [id, list] of [...byGame.entries()].sort((x, y) => x[0] - y[0])) {
    const brands = groupDevices(list);
    if (brands.length) games[id] = brands;
  }
  return reply(200, { v: 1, games }, headers);
}

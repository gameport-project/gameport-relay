// The page of a version of GamePort and the page of a device.
import { changesOf } from "../services/changes.ts";
import { compareVersions } from "../services/turns.ts";
import { deviceName as nameOf } from "../services/device_names.ts";
import { HISTORY, deviceName } from "../worker.ts";
import { CONTACT_TABLES, DEVICE_KINDS, LABEL_TABLES, MAX_DEVICE_SPELLINGS, MAX_HISTORY_LINES, SELECT, TABLES, json, validDeviceName, validVersion } from "../console/common.ts";
import { change, list } from "./votes.ts";
import { votesWhere } from "../db/answers.ts";
import { reportRows } from "./reports.ts";
import { player } from "./players.ts";

/** The moves of the players between two versions of GamePort among the lines of the history that match [where]; none when the database has no history yet. */
async function changesWhere(environment, where, binds, env) {
  try {
    const lines = (await env.DB.prepare(`SELECT app_id AS appId, voter, verdict, app, game FROM ${HISTORY[TABLES[environment]]} WHERE ${where} ORDER BY app_id, voter, id LIMIT ${MAX_HISTORY_LINES}`).bind(...binds).all()).results;
    return changesOf(lines);
  } catch {
    return [];
  }
}

/** The newest release (test builds left out) among the versions of the answers kept: what a vote added without a version is told to come from. Null when there is none. */
export async function newestRelease(env, table) {
  try {
    const rows = (await env.DB.prepare(`SELECT DISTINCT app FROM ${HISTORY[table]}`).all()).results;
    return rows.map((row) => row.app).filter((app) => !app.includes("-alpha") && compareVersions(app, app) === 0).sort((a, b) => compareVersions(b, a))[0] ?? null;
  } catch {
    return null;
  }
}

/** The newest release of GamePort the relay has seen answers from (never an alpha): what the console puts in the version of a vote added by hand. */
export async function newestReleaseOf(url, env) {
  const environment = url.searchParams.get("env");
  if (!TABLES[environment]) return json(400, { error: "bad env" });
  return json(200, { version: await newestRelease(env, TABLES[environment]) });
}

/**
 * The answers given on one version of GamePort. `votes` is one per player and game, the last they gave on that version, which is what is counted: an answer given later on another
 * version does not take it away. `replaced` are the ones the player then answered again on the same version: shown, not counted.
 */
async function answersOn(environment, app, env) {
  const table = TABLES[environment];
  const current = await votesWhere(environment, "v.app = ?", [app], env);
  const read = (withContact) => env.DB.prepare(
    `SELECT h.app_id AS appId, h.voter, h.verdict, h.app, h.game, h.device, h.offline, h.updated, h.fixed, h.fixed_in AS fixedIn, h.issues, h.model, h.codename, h.report_state AS reportState, ` +
    `${withContact ? "COALESCE(l.label, c.discord)" : "l.label"} AS label FROM ${HISTORY[table]} h LEFT JOIN ${LABEL_TABLES[environment]} l ON l.voter = h.voter ` +
    `${withContact ? `LEFT JOIN ${CONTACT_TABLES[environment]} c ON c.voter = h.voter ` : ""}WHERE h.app = ? ORDER BY h.id LIMIT ${MAX_HISTORY_LINES}`,
  ).bind(app).all();
  let lines = [];
  try {
    lines = (await read(true)).results;
  } catch {
    try {
      lines = (await read(false)).results;
    } catch {
      return { votes: current, replaced: [] };
    }
  }
  const last = new Map();
  const replaced = [];
  for (const line of lines) {
    const row = { ...line, label: line.label ?? null, offline: line.offline === 1, deviceName: nameOf(line.model, line.codename, line.device) };
    const key = `${line.appId} ${line.voter}`;
    if (last.has(key)) replaced.push({ ...last.get(key), replaced: true });
    last.set(key, row);
  }
  // An answer that is still the player's last one for the game comes as the other pages show it, with what it was cast with.
  const standing = new Set(current.map((vote) => `${vote.appId} ${vote.voter}`));
  const past = [...last].filter(([key]) => !standing.has(key)).map(([, row]) => row);
  return { votes: [...current, ...past], replaced: replaced.reverse() };
}

/** Every answer and every report that came from one version of GamePort: the page of a version, the same shape as the page of a player. */
export async function version(url, env) {
  const environment = url.searchParams.get("env");
  if (!TABLES[environment]) return json(400, { error: "bad env" });
  const app = url.searchParams.get("app");
  if (!validVersion(app)) return json(400, { error: "bad version" });
  const { votes, replaced } = await answersOn(environment, app, env);
  const reports = await reportRows(environment, " WHERE r.app = ?", [app], env);
  // The moves of the players who answered on this version: those who arrived on it from an older one, and those who went on from it to a newer one.
  const history = HISTORY[TABLES[environment]];
  const changes = (await changesWhere(environment, `(app_id, voter) IN (SELECT app_id, voter FROM ${history} WHERE app = ?)`, [app], env)).filter((change) => change.from === app || change.to === app);
  return json(200, { app, votes, replaced, reports, changes });
}

/** What a device is called on its page: its name when the list knows it, else its model, else the kind of device. The console groups the same way. */
export const groupName = (device, model, codename) => nameOf(model, codename, device) ?? (model || device);

/**
 * Every answer and every report that came from one device (a headset, say), or from a whole kind of device when the name is "kind:quest": the devices that carry the same name are one,
 * whatever model or codename each one reports. `choices` lists the kinds and the devices of the set, for the page's own list to switch from one to another.
 */
export async function deviceGroup(url, env) {
  const environment = url.searchParams.get("env");
  const table = TABLES[environment];
  if (!table) return json(400, { error: "bad env" });
  const name = url.searchParams.get("name");
  if (!validDeviceName(name)) return json(400, { error: "bad name" });
  const seen = (await env.DB.prepare(`SELECT DISTINCT device, model, codename FROM ${table}`).all()).results;
  const choices = {
    kinds: [...new Set(seen.map((row) => row.device).filter(Boolean))],
    devices: [...new Map(seen.map((row) => [groupName(row.device, row.model, row.codename), row.device])).entries()].map(([device, kind]) => ({ name: device, kind })),
  };
  if (name.startsWith("kind:")) {
    const kind = name.slice(5);
    if (!DEVICE_KINDS.has(kind)) return json(400, { error: "bad name" });
    const votes = await votesWhere(environment, "v.device = ?", [kind], env);
    const reports = await reportRows(environment, " WHERE r.device = ?", [kind], env);
    return json(200, { name, votes, reports, changes: await changesWhere(environment, "device = ?", [kind], env), choices });
  }
  const same = seen.filter((row) => groupName(row.device, row.model, row.codename) === name).slice(0, MAX_DEVICE_SPELLINGS);
  if (!same.length) return json(200, { name, votes: [], reports: [], changes: [], choices });
  const matches = (device, model, codename) => same.map(() => `(${device} = ? AND ${model} IS ? AND ${codename} IS ?)`).join(" OR ");
  const binds = same.flatMap((row) => [row.device, row.model ?? null, row.codename ?? null]);
  const votes = await votesWhere(environment, `(${matches("v.device", "v.model", "v.codename")})`, binds, env);
  const reports = await reportRows(environment, ` WHERE (${matches("r.device", "v.model", "v.codename")})`, binds, env);
  const changes = await changesWhere(environment, `(${matches("device", "model", "codename")})`, binds, env);
  return json(200, { name, votes, reports, changes, choices });
}

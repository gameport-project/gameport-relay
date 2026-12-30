import { COUNTED_MODEL } from "../services/device_names.ts";
// Saving an answer and what comes with it: its history, its run, its context, the player's Discord name.
import { vote } from "../api/vote.ts";
import { report } from "../api/report.ts";

// The columns a database may or may not have yet: level 3 has the state of the report too (migration 0017), level 2 the model and the codename (0013), level 1 the issues (0011), level 0 none.
export const upsert = (table, level = 3) => `INSERT INTO ${table} (app_id, voter, verdict, app, game, device, offline, updated, voted_at${level >= 1 ? ", issues" : ""}${level >= 2 ? ", model, codename" : ""}${level >= 3 ? ", report_state" : ""}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?${level >= 1 ? ", ?" : ""}${level >= 2 ? ", ?, ?" : ""}${level >= 3 ? ", ?" : ""})
  ON CONFLICT (app_id, voter) DO UPDATE SET verdict = excluded.verdict, app = excluded.app, game = excluded.game, device = excluded.device, offline = excluded.offline, updated = excluded.updated, voted_at = excluded.voted_at${level >= 1 ? ", issues = excluded.issues" : ""}${level >= 2 ? ", model = excluded.model, codename = excluded.codename" : ""}${level >= 3 ? ", report_state = excluded.report_state" : ""}, fixed = NULL, fixed_in = NULL`;

// Where each set of votes is written: every answer is a line of its history; what is read is the view of the same name as the set (the last line of each player and game).
export const HISTORY = { votes: "vote_history", votes_test: "vote_history_test" };
// The Discord name each player typed, for the same two sets: read by the console only.
export const RUN_FIGURES = { votes: "run_figures", votes_test: "run_figures_test" };
export const CONTACTS = { votes: "player_contacts", votes_test: "player_contacts_test" };
// What an answer says of a game besides its verdict (the plugin of the Steam Frame), for the same two sets: read by the developer only.
export const FEATURES = { votes: "vote_features", votes_test: "vote_features_test" };
// The arguments a game was started with, one line per answer that says them, for the same two sets: read by the console only.
export const LAUNCHES = { votes: "vote_launch", votes_test: "vote_launch_test" };
// What the device and the game were like when a player answered, one line for each player and game, for the same two sets: read by the console only.
export const CONTEXTS = { votes: "vote_context", votes_test: "vote_context_test" };
/** The source of the line that marks an answer that said no arguments, after one that did: the relay writes it, an app cannot send it. */
export const UNKNOWN_LAUNCH = "unknown";

/**
 * Records an answer in the history of the player for the game: a new line when the answer, the version of GamePort or the build of the game is not what the last line says, else the
 * last line is renewed (a game that does not work is asked about again every day, and the same answer again is not a new fact). A renewed answer counts again, as before: it is no
 * longer marked as fixed. Returns false when the database has no history yet (migration 0019): the answer is then saved the old way.
 */
export async function recordVote(env, table, values, issues, checked) {
  const history = HISTORY[table];
  const [appId, voter, verdict, app, game, device, offline, today, hour] = values;
  const more = [issues, checked.model ?? null, checked.codename ?? null, checked.report ?? null];
  const perf = [checked.perf?.seconds ?? null, checked.perf?.held ?? null, checked.perf?.target ?? null];
  // A database that has not had migration 0020 cannot hold the numbers of the performance: the answer is then saved without them, which is better than none.
  for (const withPerf of [true, false]) {
    try {
      const [last] = (await env.DB.prepare(`SELECT id, verdict, app, game FROM ${history} WHERE app_id = ? AND voter = ? ORDER BY id DESC LIMIT 1`).bind(appId, voter).all()).results;
      if (last && last.verdict === verdict && last.app === app && (last.game ?? null) === game) {
        // A renewed answer that comes without the numbers keeps the ones the player sent before.
        await env.DB.prepare(`UPDATE ${history} SET device = ?, offline = ?, updated = ?, voted_at = ?, issues = ?, model = ?, codename = ?, report_state = ?${withPerf ? ", perf_seconds = COALESCE(?, perf_seconds), perf_held = COALESCE(?, perf_held), perf_target = COALESCE(?, perf_target)" : ""}, fixed = NULL, fixed_in = NULL WHERE id = ?`)
          .bind(device, offline, today, hour, ...more, ...(withPerf ? perf : []), last.id).run();
      } else {
        await env.DB.prepare(`INSERT INTO ${history} (app_id, voter, verdict, app, game, device, offline, updated, voted_at, issues, model, codename, report_state${withPerf ? ", perf_seconds, perf_held, perf_target" : ""}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?${withPerf ? ", ?, ?, ?" : ""})`)
          .bind(appId, voter, verdict, app, game, device, offline, today, hour, ...more, ...(withPerf ? perf : [])).run();
        await markFirstDay(env, history, appId, voter, today);
      }
      return true;
    } catch {
      // The next try holds less.
    }
  }
  return false;
}

/**
 * The last answer of the player for the game that is not the one just given (null when there is none, or when the database has no history yet): the channel says it, so a "works"
 * that follows a "does not work" is seen as the change it is. Read from the history, where every answer is a line.
 */
export async function previousAnswer(env, table, appId, voter, verdict) {
  // With the issues, so that an earlier "works, but not the controls" is not told as a plain "works"; a database without that column answers without them.
  for (const columns of ["verdict, app, updated, issues", "verdict, app, updated"]) {
    try {
      const [row] = (await env.DB.prepare(`SELECT ${columns} FROM ${HISTORY[table]} WHERE app_id = ? AND voter = ? AND verdict <> ? ORDER BY id DESC LIMIT 1`).bind(appId, voter, verdict).all()).results;
      return row ?? null;
    } catch {
      // Try without the issues.
    }
  }
  return null;
}

/**
 * The day a line of the history began: kept apart from `updated`, which a renewed answer moves forward, so the first sight of a player on a version and the day an answer was
 * first given stay known. A database that has not had migration 0023 has no such column: nothing is kept, and the answer is never lost for it.
 */
async function markFirstDay(env, history, appId, voter, today) {
  try {
    await env.DB.prepare(`UPDATE ${history} SET first_day = ? WHERE id = (SELECT MAX(id) FROM ${history} WHERE app_id = ? AND voter = ?)`).bind(today, appId, voter).run();
  } catch {
    // No column for it yet.
  }
}

/**
 * Gives the older lines of a player that came without a model (the app did not send it yet, only the kind of device) the model of a newer answer of the same kind of device, when the
 * player has given one model of that kind and no other: the same install is the same device. With two models of the kind nothing is guessed, and a line that has a model is never touched.
 * A database with no history yet has nothing to align: the answer is never lost for it.
 */
export async function alignDevice(env, table, voter, device, model, codename) {
  const history = HISTORY[table];
  try {
    await env.DB.prepare(
      `UPDATE ${history} SET model = ?, codename = CASE WHEN codename IS NULL OR codename = '' THEN ? ELSE codename END WHERE voter = ? AND device = ? AND (model IS NULL OR model = '') ` +
      `AND (SELECT COUNT(DISTINCT model) FROM ${history} WHERE voter = ? AND device = ? AND model IS NOT NULL AND model <> '') = 1`,
    ).bind(model, codename ?? null, voter, device, voter, device).run();
  } catch {
    // Nothing to align.
  }
}

export const RUN_COLUMNS = [
  ["soc", "soc"], ["ram_mb", "ramMb"], ["os_build", "osBuild"], ["size_mode", "sizeMode"], ["size_percent", "sizePercent"],
  ["drawn_w", "drawnW"], ["drawn_h", "drawnH"], ["given_w", "givenW"], ["given_h", "givenH"], ["recommended_w", "recommendedW"], ["recommended_h", "recommendedH"],
  ["fps_median", "fpsMedian"], ["fps_low", "fpsLow"], ["fps_target", "fpsTarget"], ["fps_samples", "fpsSamples"], ["slowest_stretch", "slowestStretch"],
  ["peak_mb", "peakMb"], ["min_free_mb", "minFreeMb"], ["startup_s", "startupS"], ["run_seconds", "runSeconds"], ["sharpening", "sharpening"], ["sharpen_area", "sharpenArea"], ["space_warp", "spaceWarp"],
  ["driver", "driver"], ["driver_version", "driverVersion"],
];

// The columns added since the table was made, newest first: driver and driver_version (migration 0053), space_warp (0038), sharpen_area (0035), sharpening (0034).
const LATER_RUN_COLUMNS = ["driver_version", "driver", "space_warp", "sharpen_area", "sharpening"];

/** Runs [work] with every column of the figures, then without those a database behind in its migrations lacks, the newest first: the figures are not lost for it. */
export async function withRunColumns(work) {
  for (let left = 0; left < LATER_RUN_COLUMNS.length; left++) {
    try {
      return await work(RUN_COLUMNS.filter(([column]) => !LATER_RUN_COLUMNS.slice(0, left).includes(column)));
    } catch {
      // Tried again with one column less.
    }
  }
  return work(RUN_COLUMNS.filter(([column]) => !LATER_RUN_COLUMNS.includes(column)));
}

/**
 * Keeps what a run measured, one line per answer that carries it, in a table of its own that only the developer reads: never in the votes the site and the totals are made from. A database
 * that has not had migration 0031 has no such table: nothing is kept, and the answer is never lost for it.
 */
export async function saveRunFigures(env, table, voter, checked) {
  const run = checked.run;
  if (!run) return;
  try {
    await withRunColumns(async (figures) => {
      const columns = ["app_id", "voter", "voted_at", "verdict", "app", "device", "model", ...figures.map(([column]) => column)];
      const values = [checked.appId, voter, new Date().toISOString(), checked.verdict, checked.app, checked.device, checked.model ?? null, ...figures.map(([, key]) => run[key] ?? null)];
      await env.DB.prepare(`INSERT INTO ${RUN_FIGURES[table]} (${columns.join(", ")}) VALUES (${columns.map(() => "?").join(", ")})`).bind(...values).run();
    });
  } catch {
    // No table for it yet.
  }
}

/**
 * Keeps the Discord name the player typed, one per player (not per game): every answer that carries one renews it, an empty one takes it away. It goes in a table of its own that only
 * the console reads, never in the votes the site and the totals are made from. A database that has not had migration 0022 has no such table: nothing is kept, and the answer is never lost for it.
 */
export async function saveContact(env, table, voter, discord) {
  const contacts = CONTACTS[table];
  try {
    if (discord === "") await env.DB.prepare(`DELETE FROM ${contacts} WHERE voter = ?`).bind(voter).run();
    else await env.DB.prepare(`INSERT INTO ${contacts} (voter, discord, updated) VALUES (?, ?, ?) ON CONFLICT (voter) DO UPDATE SET discord = excluded.discord, updated = excluded.updated`).bind(voter, discord, new Date().toISOString().slice(0, 10)).run();
  } catch {
    // No table for it yet.
  }
}

/**
 * Keeps what the answer says of the game's plugin for the Steam Frame, one line for each player and game, renewed by the next answer. A database that has not had migration 0032 has no
 * such table: nothing is kept, and the answer is never lost for it. An answer that says nothing about it leaves the line as it is.
 */
export async function saveFeatures(env, table, voter, checked) {
  if (typeof checked.framePlugin !== "boolean") return;
  try {
    await env.DB.prepare(`INSERT INTO ${FEATURES[table]} (app_id, voter, frame_plugin, updated) VALUES (?, ?, ?, ?) ON CONFLICT (app_id, voter) DO UPDATE SET frame_plugin = excluded.frame_plugin, updated = excluded.updated`)
      .bind(checked.appId, voter, checked.framePlugin ? 1 : 0, new Date().toISOString()).run();
  } catch {
    // No table for it yet.
  }
}

/**
 * Keeps what the device and the game were like at the answer, one line for each player and game, renewed by the next answer that says it. A database that has not had migration 0037 has no
 * such table: nothing is kept, and the answer is never lost for it. An answer that says nothing leaves the line as it is.
 */
export async function saveContext(env, table, voter, checked) {
  const c = checked.context;
  if (!c) return;
  const values = { os: c.os, sdk: c.sdk, os_build: c.osb, patch: c.pat, up_to_date: c.cur === undefined ? null : c.cur ? 1 : 0, free_mb: c.free, ram_mb: c.ram, hz: c.hz, cpu: c.cpu, gpu: c.gpu, run_s: c.run, options: c.opt,
    driver: c.drv, driver_version: c.drvv, driver_asked: c.drvs, driver_reverted: c.drvr ? 1 : null };
  const save = (columns) => env.DB.prepare(
    `INSERT INTO ${CONTEXTS[table]} (app_id, voter, ${columns.join(", ")}, updated) VALUES (?, ?, ${columns.map(() => "?").join(", ")}, ?) ` +
    `ON CONFLICT (app_id, voter) DO UPDATE SET ${columns.map((column) => `${column} = excluded.${column}`).join(", ")}, updated = excluded.updated`,
  ).bind(checked.appId, voter, ...columns.map((column) => values[column] ?? null), new Date().toISOString()).run();
  try {
    // A database that has not had migration 0053 (the driver) or 0046 (the options) keeps the rest. Any other failure keeps nothing: the line must not be renewed with what an
    // earlier answer said.
    let columns = Object.keys(values);
    for (;;) {
      try {
        await save(columns);
        break;
      } catch (error) {
        const without = /driver/.test(String(error)) ? columns.filter((column) => !column.startsWith("driver")) : /options/.test(String(error)) ? columns.filter((column) => column !== "options") : columns;
        if (without.length === columns.length) throw error;
        columns = without;
      }
    }
  } catch {
    // No table for it yet.
  }
}

/**
 * Keeps the arguments the game was started with, one line per answer that says them, in a table of its own that only the console reads: never in the votes the site and the totals are
 * made from. An answer that says none, from a player who has such a line for the game, adds a line of source UNKNOWN_LAUNCH, so it never inherits what an earlier answer said. A
 * database that has not had migration 0033 has no such table: nothing is kept, and the answer is never lost for it.
 */
export async function saveLaunch(env, table, voter, checked) {
  const lines = LAUNCHES[table];
  const { args, source } = checked.launch ?? { args: "", source: UNKNOWN_LAUNCH };
  const values = [checked.appId, voter, new Date().toISOString(), checked.verdict, checked.app, checked.device, checked.model ?? null, args, source];
  const onlyAfterOne = checked.launch ? "" : ` WHERE EXISTS (SELECT 1 FROM ${lines} WHERE app_id = ? AND voter = ?)`;
  try {
    await env.DB.prepare(`INSERT INTO ${lines} (app_id, voter, voted_at, verdict, app, device, model, args, source) SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?${onlyAfterOne}`)
      .bind(...values, ...(checked.launch ? [] : [checked.appId, voter])).run();
  } catch {
    // No table for it yet.
  }
}

/** The relay's own clock, UTC, rounded down to the hour: the app never sends a time, and none of a player's is used. */
export const thisHour = (now = new Date()) => `${now.toISOString().slice(0, 13)}:00:00Z`;
// A vote marked as fixed counts as "works": the problem it reported was solved, whatever it said.
/** The codename the votes gave for each model (Build.MODEL to Build.DEVICE): a model the list does not know is named by its codename, the way the console does. Empty before the migration of the codename. */
export async function modelCodenames(env, table) {
  try {
    const rows = (await env.DB.prepare(`SELECT ${COUNTED_MODEL} AS counted, MAX(codename) AS codename FROM ${table} WHERE model IS NOT NULL AND model <> '' AND codename IS NOT NULL AND codename <> '' GROUP BY counted`).all()).results;
    return new Map(rows.map((row) => [row.counted, row.codename]));
  } catch {
    return new Map();
  }
}

// The files of a game a player chose to send: their lines in the database and their bytes in the R2 bucket (binding FILES).

/** The tables of the two sets. The names come from here and from nowhere else. */
export const FILE_TABLES = { prod: "game_files", test: "game_files_test" };
/** The age, in days, at which the files are removed: the run is daily, so they never live more than the seven days the player is told. */
export const FILE_DAYS = 6;
/** An upload that is not finished after this long is given up. */
const UPLOAD_MS = 6 * 3_600_000;
/** How many uploads one run gives up, each being several calls: the next run takes the others. */
const MOST_GIVEN_UP = 10;

/** True when the database has the tables of migration 0047. */
export async function hasFiles(env, environment) {
  try {
    await env.DB.prepare(`SELECT 1 FROM ${FILE_TABLES[environment]} LIMIT 1`).all();
    return true;
  } catch {
    return false;
  }
}

/** Removes the sendings of [table] that match [where]: the bytes first, then the lines, so a failure leaves a line that can be removed again and never bytes nobody knows of. */
export async function forgetFiles(env, table, where, binds) {
  const rows = (await env.DB.prepare(`SELECT id, object FROM ${table} WHERE ${where}`).bind(...binds).all()).results;
  // The database takes a hundred values at most in one query.
  for (let at = 0; at < rows.length; at += 50) {
    const some = rows.slice(at, at + 50);
    await env.FILES.delete(some.map((row) => row.object));
    await env.DB.prepare(`DELETE FROM ${table} WHERE id IN (${some.map(() => "?").join(", ")})`).bind(...some.map((row) => row.id)).run();
  }
}

/** What the bucket holds, in bytes: the finished sendings of both sets and the parts of the ones under way. */
export async function storedBytes(env) {
  const [row] = (await env.DB.prepare(`SELECT (SELECT COALESCE(SUM(size), 0) FROM game_files) + (SELECT COALESCE(SUM(size), 0) FROM game_files_test)
    + (SELECT COALESCE(SUM(p.size), 0) FROM game_file_upload_parts p JOIN game_file_uploads u ON u.id = p.upload_id WHERE u.done = 0) AS n`).all()).results;
  return Number(row.n);
}

/** Gives up the uploads that match [where]: their parts, the trace of them, and the bytes of one that was put together without its line being written. */
export async function giveUpUploads(env, where, binds) {
  const rows = (await env.DB.prepare(`SELECT id, object, upload, done FROM game_file_uploads WHERE ${where} ORDER BY started LIMIT ${MOST_GIVEN_UP}`).bind(...binds).all()).results;
  for (const row of rows) {
    if (!row.done) {
      try {
        await env.FILES.resumeMultipartUpload(row.object, row.upload).abort();
      } catch (error) {
        // R2 gives up an upload by itself after a week: the line does not wait for it.
        console.log(JSON.stringify({ files: "abort-failed", id: row.id, error: String(error) }));
      }
      const listed = (await env.DB.prepare("SELECT 1 FROM game_files WHERE object = ? UNION ALL SELECT 1 FROM game_files_test WHERE object = ?").bind(row.object, row.object).all()).results;
      if (!listed.length) await env.FILES.delete(row.object);
    }
    await env.DB.prepare("DELETE FROM game_file_upload_parts WHERE upload_id = ?").bind(row.id).run();
    await env.DB.prepare("DELETE FROM game_file_uploads WHERE id = ?").bind(row.id).run();
  }
}

/** Removes the files older than [FILE_DAYS] and gives up the uploads that were never finished. Run every day and before each new sending; a failure is told and tried again the next time. */
export async function tidyFiles(env, now = Date.now()) {
  if (!env.FILES || !env.DB || !(await hasFiles(env, "prod"))) return;
  try {
    const cutoff = new Date(now - FILE_DAYS * 86_400_000).toISOString();
    for (const table of Object.values(FILE_TABLES)) await forgetFiles(env, table, "updated < ?", [cutoff]);
    await giveUpUploads(env, "started < ?", [now - UPLOAD_MS]);
  } catch (error) {
    console.log(JSON.stringify({ files: "tidy-failed", error: String(error) }));
  }
}

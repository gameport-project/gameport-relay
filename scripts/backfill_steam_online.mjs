// Reads Steam's online functions in the reports the relay still keeps, with the rule the relay uses when one arrives, and prints what it would add to what the reports show.
//   node scripts/backfill_steam_online.mjs            the real reports, nothing is written
//   node scripts/backfill_steam_online.mjs --test     the reports of the test set
//   node scripts/backfill_steam_online.mjs --write    adds the lines (migration 0051 first); safe to run again
// The reports stay in memory: none is written to the disk. The player of a report is neither asked for nor printed: the database copies it from the line of the report.
import { pathToFileURL } from "node:url";
import { readZip } from "../src/server/services/report-analysis.ts";
import { ENGINE_FILES, buildOfReport } from "../src/server/services/report-engine.ts";
import { STEAM_CALLS_FILE, steamOnlineOfReport } from "../src/server/services/report-steam-online.ts";
import { STEAM_ONLINE_AGAIN, STEAM_ONLINE_TABLES } from "../src/server/db/steam-online.ts";
import { reportsOf, runStatements } from "./backfill_engines.mjs";

/** What the reports show, one line for each that shows something, and how many were read, have a table and have none. [reports] are {id, appId, day, bytes}. */
export async function gather(reports) {
  const lines = [];
  const count = { read: 0, table: 0, none: 0, failed: 0 };
  for await (const { id, appId, day, bytes } of reports) {
    count.read++;
    try {
      const { files, warnings } = await readZip(bytes, [...ENGINE_FILES, STEAM_CALLS_FILE]);
      if (!Object.keys(files).length) throw new Error(warnings[0] ?? "empty");
      const codes = steamOnlineOfReport(files);
      count[codes ? "table" : "none"]++;
      if (codes?.length) lines.push({ id, appId, day, build: buildOfReport(files), codes });
    } catch {
      // One odd report does not stop the others.
      count.failed++;
    }
  }
  return { lines: lines.sort((a, b) => a.appId - b.appId || (a.day < b.day ? -1 : 1)), count };
}

/** The statements that add [lines] to what the reports of [reports] show: one for each function, with the player taken from the line of the report. A report removed since adds nothing. */
export function statements(reports, lines) {
  return lines.flatMap(({ id, appId, day, build, codes }) => codes.map((code) => {
    if (![id, appId].every(Number.isInteger) || ![day, build, code].every((text) => /^[0-9A-Za-z._-]*$/.test(text))) throw new Error("not a plain text");
    return `INSERT INTO ${STEAM_ONLINE_TABLES[reports]} (app_id, voter, build, code, first_seen, last_seen) SELECT app_id, voter, '${build}', '${code}', '${day}', '${day}' FROM ${reports} WHERE id = ${id} AND app_id = ${appId} ${STEAM_ONLINE_AGAIN};`;
  })).join("\n");
}

async function main(options) {
  const { table, write, reports } = reportsOf(options);
  const { lines, count } = await gather(reports);
  console.log(["game", "build", "functions", "day"].join("\t"));
  for (const line of lines) console.log([line.appId, line.build || "?", line.codes.join(","), line.day].join("\t"));
  console.log(`\n${count.read} reports: ${count.table} with the table of the calls, ${count.none} without, ${count.failed} not readable.`);
  if (!write) {
    console.log(`${lines.length} reports would be added to ${STEAM_ONLINE_TABLES[table]}. Nothing was written (--write adds them).`);
    return;
  }
  if (!lines.length) return;
  runStatements(statements(table, lines));
  console.log(`${lines.length} reports added to ${STEAM_ONLINE_TABLES[table]}.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main(process.argv.slice(2));

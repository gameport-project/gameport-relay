// Reads the engine of each game in the reports the relay still keeps, with the rule the relay uses when one arrives, and prints what it would add to the table of the engines.
//   node scripts/backfill_engines.mjs            the real reports, nothing is written
//   node scripts/backfill_engines.mjs --test     the reports of the test set
//   node scripts/backfill_engines.mjs --write    adds the lines (migration 0050 first); safe to run again
// The reports stay in memory: none is written to the disk, and nothing about a player is asked for nor printed.
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { readZip } from "../src/server/services/report-analysis.ts";
import { ENGINE_FILES, engineOfReport } from "../src/server/services/report-engine.ts";
import { ENGINE_TABLES, engineUpsert } from "../src/server/db/engines.ts";

const BATCH_BYTES = 1_500_000;

/** The lines to add, one for a game, a build, an engine and a version, with how many reports say it, and the reports nothing was found in. [reports] are {appId, day, bytes}. */
export async function gather(reports) {
  const lines = new Map();
  const missing = [];
  for await (const { appId, day, bytes } of reports) {
    let read;
    try {
      const { files, warnings } = await readZip(bytes, ENGINE_FILES);
      read = Object.keys(files).length ? engineOfReport(files) : { reason: `the zip cannot be read (${warnings[0] ?? "empty"})` };
    } catch (error) {
      // One odd report does not stop the others.
      read = { reason: `the report cannot be read (${error?.name ?? "error"})` };
    }
    const { engine, build, from, reason } = read;
    if (!engine) {
      missing.push({ appId, day, reason });
      continue;
    }
    const key = [appId, build, engine.name, engine.version ?? ""].join(" ");
    const line = lines.get(key) ?? { appId, build, engine: engine.name, version: engine.version ?? "", first: day, last: day, reports: 0, from: new Set() };
    line.first = day < line.first ? day : line.first;
    line.last = day > line.last ? day : line.last;
    line.reports++;
    line.from.add(from);
    lines.set(key, line);
  }
  return { lines: [...lines.values()].sort((a, b) => a.appId - b.appId || (a.first < b.first ? -1 : 1)), missing };
}

/** The statements that add [lines] to [table]. Every text was checked when it was read, and is refused here if it holds anything that could end it. */
export function statements(table, lines) {
  const quoted = (value) => {
    if (Number.isInteger(value)) return String(value);
    if (!/^[0-9A-Za-z._+-]*$/.test(value)) throw new Error("not a plain text");
    return `'${value}'`;
  };
  return lines.map((line) => {
    const values = [line.appId, line.build, line.engine, line.version, line.first, line.last];
    return `${engineUpsert(table).replace(/\?/g, () => quoted(values.shift()))};`;
  }).join("\n");
}

function wrangler(...args) {
  return execFileSync("npx", ["wrangler", "d1", "execute", "gameport-votes", "--remote", ...args], {
    encoding: "utf8", maxBuffer: 256_000_000, stdio: ["ignore", "pipe", "inherit"], env: { ...process.env, WRANGLER_SEND_METRICS: "false", WRANGLER_WRITE_LOGS: "false" },
  });
}
const query = (sql) => JSON.parse(wrangler("--json", "--command", sql))[0].results;

/** Every report of [table], read a few at a time: {id, appId, day, bytes}. */
async function* readReports(table, parts) {
  const all = query(`SELECT id, app_id AS appId, size, substr(updated, 1, 10) AS day FROM ${table} ORDER BY id`);
  while (all.length) {
    const some = [all.shift()];
    let size = some[0].size;
    while (all.length && size + all[0].size <= BATCH_BYTES) size += (some.push(all.shift()), some.at(-1).size);
    const ids = some.map((row) => row.id).join(",");
    const texts = new Map(query(`SELECT id, data FROM ${table} WHERE id IN (${ids})`).map((row) => [row.id, [row.data]]));
    for (const row of query(`SELECT report_id AS id, data FROM ${parts} WHERE report_id IN (${ids}) ORDER BY report_id, seq`)) texts.get(row.id)?.push(row.data);
    // A report replaced or removed since the list was read is passed over.
    for (const { id, appId, day } of some) if (texts.has(id)) yield { id, appId, day, bytes: new Uint8Array(Buffer.concat(texts.get(id).map((text) => Buffer.from(text, "base64")))) };
  }
}

/** Runs statements on the real database, from a file that is removed after. */
export function runStatements(sql) {
  const folder = mkdtempSync(join(tmpdir(), "backfill-"));
  try {
    writeFileSync(join(folder, "lines.sql"), sql);
    wrangler("--yes", "--file", join(folder, "lines.sql"));
  } finally {
    rmSync(folder, { recursive: true });
  }
}

/** Every report of the set the options name, and whether they ask to write. An option that is not known stops everything. */
export function reportsOf(options) {
  const unknown = options.filter((option) => !["--test", "--write"].includes(option));
  if (unknown.length) throw new Error(`unknown option: ${unknown.join(" ")}`);
  const table = options.includes("--test") ? "reports_test" : "reports";
  return { table, write: options.includes("--write"), reports: readReports(table, table === "reports" ? "report_parts" : "report_parts_test") };
}

async function main(options) {
  const { table, write, reports } = reportsOf(options);
  const { lines, missing } = await gather(reports);
  console.log(["game", "build", "engine", "version", "reports", "first", "last", "read from"].join("\t"));
  for (const line of lines) console.log([line.appId, line.build || "?", line.engine, line.version || "?", line.reports, line.first, line.last, [...line.from].join(",")].join("\t"));
  console.log(`\nNot found: ${missing.length}`);
  for (const { appId, day, reason } of missing) console.log([appId, day, reason].join("\t"));
  if (!write) {
    console.log(`\n${lines.length} lines would be added to ${ENGINE_TABLES[table]}. Nothing was written (--write adds them).`);
    return;
  }
  if (!lines.length) return;
  runStatements(statements(ENGINE_TABLES[table], lines));
  console.log(`\n${lines.length} lines added to ${ENGINE_TABLES[table]}.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main(process.argv.slice(2));

// The test set made a copy of production.
import { SELECT, json, log } from "../console/common.ts";
import { unnameSteamOnline } from "../db/steam-online.ts";
import { player } from "./players.ts";

// What the copy of the production data into the test set takes: the tables whose lines are told apart by a key of their own (a line of the test set with the same key is kept)
// and the ones that only grow (the lines of a player for a game come together, and only when the test set has none of that player for that game: what the test set holds is never
// passed over by a copied line, and a second copy adds only the new players and games). Never the reports nor the libraries the players sent.
const COPY_KEYED = ["incompatible_reasons", "incompatible", "game_notices", "game_defaults", "workarounds", "game_workarounds", "player_labels", "player_contacts", "controller_feedback", "vote_features", "vote_context", "game_engines", "steam_online_reports"];
const COPY_LINES = ["vote_history", "controller_feedback_history", "run_figures", "vote_launch"];

/** Adds to the test set everything the production holds about the games and the players. Nothing of the test set is removed or changed, and doing it again adds only what is new. What the reports showed comes without its player: the reports are not copied. */
export async function copyToTest(_message, env, _table, environment) {
  if (environment !== "test") return json(400, { error: "only into the test set" });
  const columnsOf = async (table) => (await env.DB.prepare(`PRAGMA table_info(${table})`).all()).results.map((column) => column.name);
  const shared = async (table) => {
    const there = new Set(await columnsOf(`${table}_test`));
    return (await columnsOf(table)).filter((column) => there.has(column));
  };
  const added = {};
  const skipped = [];
  const run = async (name, sql) => {
    const result = await env.DB.prepare(sql).run();
    added[name] = (added[name] ?? 0) + Number(result.meta?.changes ?? result.changes ?? 0);
  };
  // A database that lacks a table (a migration not run) is told, and the rest is copied.
  const each = async (name, work) => {
    try {
      await work();
    } catch {
      skipped.push(name);
    }
  };
  for (const table of COPY_KEYED) {
    await each(table, async () => {
      // A number the database gives itself is left to the test set; a name that is the key (a reason's id) is copied.
      const columns = (await shared(table)).filter((column) => !(column === "id" && table === "controller_feedback"));
      await run(table, `INSERT OR IGNORE INTO ${table}_test (${columns.join(", ")}) SELECT ${columns.join(", ")} FROM ${table}`);
    });
  }
  for (const table of COPY_LINES) {
    await each(table, async () => {
      const columns = (await shared(table)).filter((column) => column !== "id");
      await run(table, `INSERT INTO ${table}_test (${columns.join(", ")}) SELECT ${columns.join(", ")} FROM ${table} WHERE (app_id, voter) NOT IN (SELECT app_id, voter FROM ${table}_test) ORDER BY id`);
    });
  }
  await unnameSteamOnline(env, "reports_test");
  log("copy-to-test", { added, skipped });
  return json(200, { added, skipped });
}

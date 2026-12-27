// Which games use Steam's own online functions, as the answers say. Only a yes is ever said: a game that no answer names may well use them.
import { STEAM_ONLINE } from "../../shared/vote.ts";
import { HISTORY } from "./answers-write.ts";

/**
 * Adds what the answer says of the game to its line of the history, the one just written or renewed: a yes said before stays. A database that has not had migration 0049 has no such column:
 * nothing is kept, and the answer is never lost for it.
 */
export async function saveSteamOnline(env, table, voter, checked) {
  if (!checked.steamOnline?.length) return;
  const history = HISTORY[table];
  try {
    const [line] = (await env.DB.prepare(`SELECT id, steam_online AS said FROM ${history} WHERE app_id = ? AND voter = ? ORDER BY id DESC LIMIT 1`).bind(checked.appId, voter).all()).results;
    if (!line) return;
    const before = String(line.said ?? "").split(",");
    const said = STEAM_ONLINE.filter((code) => before.includes(code) || checked.steamOnline.includes(code)).join(",");
    if (said !== line.said) await env.DB.prepare(`UPDATE ${history} SET steam_online = ? WHERE id = ?`).bind(said, line.id).run();
  } catch {
    // No column for it yet.
  }
}

/** For each game (only [appId] when given) with at least one yes: how many different players gave one for each function, whatever their answer was, over the whole history. Empty before the migration. */
export async function steamOnlineCounts(env, table, appId = null) {
  const counts = STEAM_ONLINE.map((code) => `COUNT(DISTINCT CASE WHEN instr(',' || steam_online || ',', ',${code},') > 0 THEN voter END) AS ${code}`).join(", ");
  try {
    return (await env.DB.prepare(`SELECT app_id AS appId, ${counts} FROM ${HISTORY[table]} WHERE steam_online IS NOT NULL${appId === null ? "" : " AND app_id = ?"} GROUP BY app_id ORDER BY COUNT(DISTINCT voter) DESC, app_id`)
      .bind(...(appId === null ? [] : [appId])).all()).results;
  } catch {
    return [];
  }
}

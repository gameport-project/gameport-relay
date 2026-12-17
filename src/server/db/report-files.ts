// A problem report as it is kept in the database, in pieces.
import { PARTS, fromBase64 } from "../api/input.ts";
import { report } from "../api/report.ts";

/** The zip of a report: whole in its row, or put together from its parts. Null when there is no such report. */
export async function readReport(env, table, id) {
  const [row] = (await env.DB.prepare(`SELECT app_id AS appId, data FROM ${table} WHERE id = ?`).bind(id).all()).results;
  if (!row) return null;
  if (row.data !== "") return { appId: row.appId, bytes: fromBase64(row.data) };
  const parts = (await env.DB.prepare(`SELECT data FROM ${PARTS[table]} WHERE report_id = ? ORDER BY seq`).bind(id).all()).results;
  if (!parts.length) return null;
  const pieces = parts.map((part) => fromBase64(part.data));
  const bytes = new Uint8Array(pieces.reduce((sum, piece) => sum + piece.length, 0));
  let at = 0;
  for (const piece of pieces) {
    bytes.set(piece, at);
    at += piece.length;
  }
  return { appId: row.appId, bytes };
}

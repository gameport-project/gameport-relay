// What only the developer may read, with their token.
import { readReport } from "../db/report-files.ts";
import { withRunColumns } from "../db/answers-write.ts";
import { reply } from "./reply.ts";
import { report } from "./report.ts";

/** True when the request carries the developer's token. No token set in the relay means nobody can read. */
async function isDeveloper(request, env) {
  const given = request.headers.get("authorization") ?? "";
  if (!env.ADMIN_TOKEN || !given.startsWith("Bearer ")) return false;
  const [a, b] = await Promise.all([given.slice(7), env.ADMIN_TOKEN].map(async (t) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)))));
  return a.every((byte, i) => byte === b[i]);
}

/** The figures runs sent with their answers, newest first, for one game (?app=<id>) or all of them (at most 500 lines). Developer only: the voter is a hash, never shown. */
export async function adminRunFigures(request, env, table) {
  if (!(await isDeveloper(request, env))) return reply(404, { error: "not found" });
  const app = new URL(request.url).searchParams.get("app");
  if (app !== null && !/^\d{1,10}$/.test(app)) return reply(400, { error: "bad app" });
  try {
    const rows = (await withRunColumns((figures) => {
      const columns = ["app_id AS appId", "voted_at AS votedAt", "verdict", "app", "device", "model", ...figures.map(([column, key]) => `${column} AS ${key}`)];
      const statement = env.DB.prepare(`SELECT ${columns.join(", ")} FROM ${table} ${app === null ? "" : "WHERE app_id = ?"} ORDER BY id DESC LIMIT 500`);
      return app === null ? statement.all() : statement.bind(Number(app)).all();
    })).results;
    return reply(200, { runs: rows });
  } catch {
    return reply(500, { error: "not read" });
  }
}

export async function admin(request, env, table, id) {
  if (!(await isDeveloper(request, env))) return reply(404, { error: "not found" });
  try {
    if (id === undefined) {
      const rows = (await env.DB.prepare(`SELECT id, app_id AS appId, app, device, size, updated FROM ${table} ORDER BY updated DESC, id DESC`).all()).results;
      return reply(200, { reports: rows });
    }
    const found = await readReport(env, table, id);
    if (!found) return reply(404, { error: "not found" });
    return new Response(found.bytes, { status: 200, headers: { "content-type": "application/zip", "content-disposition": `attachment; filename="gameport-report-${found.appId}-${id}.zip"` } });
  } catch {
    return reply(500, { error: "not read" });
  }
}

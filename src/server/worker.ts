// The relay: which function answers which address.
import { handleConsole } from "./console.ts";
import { summary } from "./api/summary.ts";
import { reply } from "./api/reply.ts";
import { vote } from "./api/vote.ts";
import { report } from "./api/report.ts";
import { controllers, gameControllers } from "./api/controllers.ts";
import { admin, adminRunFigures } from "./api/admin.ts";
import { gameReports } from "./api/game-reports.ts";
import { gamePerformance } from "./api/game-performance.ts";
import { declineRequest, requestsOf } from "./api/requests.ts";
import { gameDefaults, incompatibleList, noticesList } from "./api/game-lists.ts";
export { CONTACTS } from "./db/answers-write.ts";
export { CONTEXTS } from "./db/answers-write.ts";
export { CONTROLLER_ANSWERS } from "./api/input.ts";
export { CONTROLLER_HISTORY } from "./db/tables.ts";
export { CONTROLLER_PRESETS } from "./api/input.ts";
export { FEATURES } from "./db/answers-write.ts";
export { GAME_SETTINGS } from "./api/input.ts";
export { HISTORY } from "./db/answers-write.ts";
export { LAUNCHES } from "./db/answers-write.ts";
export { MAX_CONTROLLER_MAPPINGS } from "./api/input.ts";
export { MAX_LAUNCH_ARGS } from "./api/input.ts";
export { MIN_PERF_PLAYERS } from "./api/input.ts";
export { MIN_PERF_SECONDS } from "./api/input.ts";
export { REPORT_STATES } from "./api/input.ts";
export { RUN_COLUMNS } from "./db/answers-write.ts";
export { RUN_FIGURES } from "./db/answers-write.ts";
export { UNKNOWN_LAUNCH } from "./db/answers-write.ts";
export { WORKAROUND_FAMILIES } from "./api/input.ts";
export { WORKAROUND_ID } from "./api/input.ts";
export { WORKS_CODE } from "./api/input.ts";
export { cleanContext } from "./api/input.ts";
export { cleanDiscordName } from "./api/input.ts";
export { cleanLaunch } from "./api/input.ts";
export { cleanLaunchArgs } from "./api/input.ts";
export { cleanRun } from "./api/input.ts";
export { controllerMappings } from "./api/controllers.ts";
export { deviceName } from "./api/input.ts";
export { looksLikeZip } from "./api/input.ts";
export { performanceByTarget } from "./api/input.ts";
export { performanceOf } from "./api/input.ts";
export { readReport } from "./db/report-files.ts";
export { readTurns } from "./api/game-reports.ts";
export { thisHour } from "./db/answers-write.ts";
export { validate } from "./api/input.ts";
export { validateController } from "./api/input.ts";
export { validateReportMeta } from "./api/input.ts";
export { voterHash } from "./api/input.ts";
export { withRunColumns } from "./db/answers-write.ts";

// The routes and the table each one reads and writes. The names of the tables come from here and from nowhere else, never from a message.
const ROUTES = {
  "/vote": { table: "votes", write: true },
  "/summary": { table: "votes", write: false },
  "/test/vote": { table: "votes_test", write: true },
  "/test/summary": { table: "votes_test", write: false },
  "/report": { table: "reports", report: true },
  "/test/report": { table: "reports_test", report: true },
  "/libraries": { table: "libraries", report: true },
  "/test/libraries": { table: "libraries_test", report: true },
  "/game-defaults": { table: "game_defaults", defaults: true },
  "/test/game-defaults": { table: "game_defaults_test", defaults: true },
  "/controllers": { table: "controller_feedback", controllers: true },
  "/test/controllers": { table: "controller_feedback_test", controllers: true },
  "/incompatible": { table: "incompatible", reasons: "incompatible_reasons", list: true },
  "/test/incompatible": { table: "incompatible_test", reasons: "incompatible_reasons_test", list: true },
  "/notices": { table: "game_notices", notices: true },
  "/test/notices": { table: "game_notices_test", notices: true },
  "/requests": { table: "player_requests", requests: "list" },
  "/test/requests": { table: "player_requests_test", requests: "list" },
  "/requests/decline": { table: "player_requests", requests: "decline" },
  "/test/requests/decline": { table: "player_requests_test", requests: "decline" },
};
// The reports of one game, listed for its details: the route says which table (the real votes or the test ones).
const GAME_PERFORMANCE = { "/performance": "votes", "/test/performance": "votes_test" };
const GAME_REPORTS = { "/reports": "votes", "/test/reports": "votes_test" };
// The feedback on the controllers of one game, read on a public route: /controllers/<appId>?device=<family> (the real set) or /test/controllers/<appId> (the test one).
const GAME_CONTROLLERS = { "/controllers": "controller_feedback", "/test/controllers": "controller_feedback_test" };
// What only the developer reads: the list of reports and each report. The route says which table (the real one or the test one).
const ADMIN_RUNS = { "/admin/run-figures": "run_figures", "/admin/test/run-figures": "run_figures_test" };
const ADMIN = { "/admin/reports": "reports", "/admin/test/reports": "reports_test" };

/**
 * The summary, kept a minute in the cache of the data centre: it is the heaviest read of the database (a dozen queries over the whole history), asked by every page of the console and the site.
 * `fresh=1` skips the copy (the console asks it right after a change, so what it just did shows at once) and renews it.
 */
// The Cache API does nothing on a workers.dev address, so the summary is also kept in the memory of the running instance: without it every visit re-read the whole history (13 million rows in a day).
const keptSummaries = new Map<string, { at: number; status: number; body: string; headers: [string, string][] }>();
const KEPT_SUMMARY_MS = 120_000;

async function cachedSummary(request, env, table, ctx) {
  if (env.KEEP_SUMMARY !== "1") return cachedSummaryFromStore(request, env, table, ctx);
  const memoryKey = new URL(request.url).pathname + "|" + table;
  const freshAsked = new URL(request.url).searchParams.get("fresh") === "1";
  const inMemory = keptSummaries.get(memoryKey);
  if (inMemory && !freshAsked && Date.now() - inMemory.at < KEPT_SUMMARY_MS) return new Response(inMemory.body, { status: inMemory.status, headers: inMemory.headers });
  const answer = await cachedSummaryFromStore(request, env, table, ctx);
  if (answer.status === 200) {
    const body = await answer.clone().text();
    keptSummaries.set(memoryKey, { at: Date.now(), status: 200, body, headers: [...answer.headers.entries()] });
  }
  return answer;
}

async function cachedSummaryFromStore(request, env, table, ctx) {
  const store = typeof caches === "undefined" ? null : (caches as any).default;
  const url = new URL(request.url);
  const fresh = url.searchParams.get("fresh") === "1";
  url.searchParams.delete("fresh");
  const key = new Request(url.toString());
  if (store && !fresh) {
    const kept = await store.match(key);
    if (kept) return kept;
  }
  const answer = await summary(env, table);
  if (store && answer.status === 200) {
    const copy = new Response(answer.clone().body, answer);
    copy.headers.set("cache-control", "public, max-age=60");
    if (ctx?.waitUntil) ctx.waitUntil(store.put(key, copy)); else await store.put(key, copy);
  }
  return answer;
}

export default {
  async fetch(request, env, ctx) {
    const path = new URL(request.url).pathname;
    // Anything that writes makes the summary kept in memory out of date.
    if (request.method !== "GET" && request.method !== "HEAD" && request.method !== "OPTIONS") keptSummaries.clear();
    // The developer's console answers its own routes (see console.js); to everyone else they do not exist.
    const consoleAnswer = await handleConsole(request, env, ctx);
    if (consoleAnswer) return consoleAnswer;
    // The reports of one game, for its details: /reports/<appId> (the real votes) or /test/reports/<appId> (the test ones).
    const reportsRoute = Object.keys(GAME_REPORTS).find((base) => path.startsWith(`${base}/`));
    if (reportsRoute) {
      const appId = path.slice(reportsRoute.length + 1);
      if (!/^\d{1,9}$/.test(appId)) return reply(404, { error: "not found" });
      if (!env.DB) return reply(500, { error: "relay not configured" });
      return request.method === "GET" ? gameReports(env, GAME_REPORTS[reportsRoute], Number(appId)) : reply(405, { error: "use GET" });
    }
    // How one game ran on each device, for its page on the site: /performance/<appId>, or /performance for every game (the real runs), and /test/performance[/<appId>] (the test ones).
    const performanceRoute = Object.keys(GAME_PERFORMANCE).find((base) => path === base || path.startsWith(`${base}/`));
    if (performanceRoute) {
      const appId = path.slice(performanceRoute.length + 1);
      if (appId !== "" && !/^\d{1,9}$/.test(appId)) return reply(404, { error: "not found" });
      if (!env.DB) return reply(500, { error: "relay not configured" });
      return request.method === "GET" ? gamePerformance(env, GAME_PERFORMANCE[performanceRoute], appId === "" ? null : Number(appId)) : reply(405, { error: "use GET" });
    }
    // The feedback on the controllers of one game, read by the app: /controllers/<appId>?device=<family> (the real set) or /test/controllers/<appId> (the test one).
    const controllersRoute = Object.keys(GAME_CONTROLLERS).find((base) => path.startsWith(`${base}/`));
    if (controllersRoute) {
      const appId = path.slice(controllersRoute.length + 1);
      if (!/^\d{1,9}$/.test(appId)) return reply(404, { error: "not found" });
      if (!env.DB) return reply(500, { error: "relay not configured" });
      return request.method === "GET" ? gameControllers(env, GAME_CONTROLLERS[controllersRoute], Number(appId), new URL(request.url).searchParams.get("device")) : reply(405, { error: "use GET" });
    }
    if (ADMIN_RUNS[path]) {
      if (!env.DB) return reply(500, { error: "relay not configured" });
      return request.method === "GET" ? adminRunFigures(request, env, ADMIN_RUNS[path]) : reply(405, { error: "use GET" });
    }
    const developerRoute = Object.keys(ADMIN).find((base) => path === base || path.startsWith(`${base}/`));
    if (developerRoute) {
      if (!env.DB) return reply(500, { error: "relay not configured" });
      if (request.method !== "GET") return reply(405, { error: "use GET" });
      const rest = path.slice(developerRoute.length + 1);
      if (rest !== "" && !/^\d{1,9}$/.test(rest)) return reply(404, { error: "not found" });
      return admin(request, env, ADMIN[developerRoute], rest === "" ? undefined : Number(rest));
    }
    const route = ROUTES[path];
    if (!route) return reply(404, { error: "not found" });
    if (!env.DB) return reply(500, { error: "relay not configured" });
    if (route.defaults) return request.method === "GET" ? gameDefaults(env, route.table, route.table.endsWith("_test") ? "test" : "prod") : reply(405, { error: "use GET" });
    if (route.requests === "list") return request.method === "GET" ? requestsOf(request, env, route.table, ctx) : reply(405, { error: "use GET" });
    if (route.requests === "decline") return request.method === "POST" ? declineRequest(request, env, route.table) : reply(405, { error: "use POST" });
    if (route.notices) return request.method === "GET" ? noticesList(env, route.table) : reply(405, { error: "use GET" });
    if (route.list) return request.method === "GET" ? incompatibleList(env, route.table, route.reasons, new URL(request.url).searchParams.get("v") === "2") : reply(405, { error: "use GET" });
    if (route.controllers) return request.method === "POST" ? controllers(request, env, route.table) : reply(405, { error: "use POST" });
    if (route.report) return request.method === "POST" ? report(request, env, route.table, ctx) : reply(405, { error: "use POST" });
    if (!route.write) return request.method === "GET" ? cachedSummary(request, env, route.table, ctx) : reply(405, { error: "use GET" });
    return request.method === "POST" ? vote(request, env, route.table, ctx) : reply(405, { error: "use POST" });
  },
};

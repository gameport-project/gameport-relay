// The developer's console: the page, and which function answers which address.
import { searchModels } from "./services/device_names.ts";
import { consolePage } from "../../console_page.js";
import { TABLES, body, json, notFound } from "./console/common.ts";
import { fromThePage, isSignedIn } from "./console/auth.ts";
import { add, change, list, performance, remove } from "./routes/votes.ts";
import { appInfo, appPrice } from "./routes/steam.ts";
import { analyseReport, downloadReport, handleReport, listReports, purgeReports, removeReport } from "./routes/reports.ts";
import { player, playersList, setLabel } from "./routes/players.ts";
import { controllersOf, home } from "./routes/home.ts";
import { deviceGroup, newestReleaseOf, version } from "./routes/versions-and-devices.ts";
import { listIncompatible, removeIncompatible, removeReason, setIncompatible, setReason } from "./routes/incompatible.ts";
import { listNotices, removeNotice, setNotice } from "./routes/notices.ts";
import { listDefaults, listWorkarounds, removeWorkaround, saveWorkaround, setDefault, setGameWorkaround } from "./routes/game-settings.ts";
import { listEngines } from "./routes/engines.ts";
import { listPorts, portLines, removePortVote } from "./routes/ports.ts";
import { listOfficialClient } from "./routes/official-client.ts";
import { cancelRequest, createRequest, listRequests } from "./routes/requests.ts";
import { copyToTest } from "./routes/copy-to-test.ts";
import { steamLinkPoll, steamLinkRemove, steamLinkStart, steamLinkStatus, steamOwned } from "./routes/steam-link.ts";
export { checkVote } from "./routes/votes.ts";
export { isSignedIn } from "./console/auth.ts";

const WRITES = { "/console/api/request-create": createRequest, "/console/api/request-cancel": cancelRequest, "/console/api/copy-to-test": copyToTest, "/console/api/game-default-set": setDefault, "/console/api/workaround-save": saveWorkaround, "/console/api/workaround-remove": removeWorkaround, "/console/api/game-workaround-set": setGameWorkaround, "/console/api/add": add, "/console/api/change": change, "/console/api/remove": remove, "/console/api/port-remove": removePortVote, "/console/api/report-handled": handleReport, "/console/api/report-remove": removeReport, "/console/api/reports-purge": purgeReports, "/console/api/incompatible-set": setIncompatible, "/console/api/reason-set": setReason, "/console/api/reason-remove": removeReason, "/console/api/incompatible-remove": removeIncompatible, "/console/api/notice-set": setNotice, "/console/api/notice-remove": removeNotice,"/console/api/player-label": setLabel, "/console/api/steam-link-start": steamLinkStart, "/console/api/steam-link-poll": steamLinkPoll, "/console/api/steam-link-remove": steamLinkRemove, "/console/api/steam-owned": steamOwned };

/** The page answers at /console and at an address that names the set and what is open: /console/prod, /console/test/1125240, /console/prod/version/0.9.4, /console/prod/reports, /console/test/reasons. */
const PAGE_PATH = /^\/console\/?$|^\/console\/(test|prod)(\/(\d{1,10}|reports|reasons|incompatible|notices|defaults|players|performance|ports|port\/[a-z0-9][a-z0-9-]{1,40}|player\/[0-9a-f]{12}|version\/\d{1,3}\.\d{1,3}\.\d{1,3}(?:-alpha\.\d{1,5})?|device\/[\w%.\-:]{1,80}))?\/?$/;

/** The routes of the console. Returns a response, or null when the path is not one of the console's. */
export async function handleConsole(request, env, ctx) {
  const url = new URL(request.url);
  if (url.pathname !== "/console" && !url.pathname.startsWith("/console/")) return null;
  if (!(await isSignedIn(request, env))) return notFound();
  if (!env.DB) return json(500, { error: "relay not configured" });
  try {
    if (PAGE_PATH.test(url.pathname)) {
      if (request.method !== "GET") return json(405, { error: "use GET" });
      const nonce = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16))));
      return new Response(consolePage(nonce), {
        headers: {
          "content-type": "text/html; charset=utf-8",
          "cache-control": "no-store",
          "x-content-type-options": "nosniff",
          "referrer-policy": "no-referrer",
          "content-security-policy": `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; connect-src 'self' https://raw.githubusercontent.com; img-src https://*.steamstatic.com data:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'`,
        },
      });
    }
    if (url.pathname === "/console/api/performance") return request.method === "GET" ? await performance(url, env) : json(405, { error: "use GET" });
    if (url.pathname === "/console/api/votes") return request.method === "GET" ? await list(url, env) : json(405, { error: "use GET" });
    if (url.pathname === "/console/api/controllers") return request.method === "GET" ? await controllersOf(url, env) : json(405, { error: "use GET" });
    if (url.pathname === "/console/api/models") return request.method === "GET" ? json(200, { models: searchModels(url.searchParams.get("q")) }) : json(405, { error: "use GET" });
    if (url.pathname === "/console/api/steam-link") return request.method === "GET" ? await steamLinkStatus(url, env) : json(405, { error: "use GET" });
    if (url.pathname === "/console/api/app") return request.method === "GET" ? await appInfo(url) : json(405, { error: "use GET" });
    if (url.pathname === "/console/api/price") return request.method === "GET" ? await appPrice(url) : json(405, { error: "use GET" });
    if (url.pathname === "/console/api/incompatible") return request.method === "GET" ? await listIncompatible(url, env) : json(405, { error: "use GET" });
    if (url.pathname === "/console/api/notices") return request.method === "GET" ? await listNotices(url, env) : json(405, { error: "use GET" });
    if (url.pathname === "/console/api/reports") return request.method === "GET" ? await listReports(url, env) : json(405, { error: "use GET" });
    if (url.pathname === "/console/api/requests") return request.method === "GET" ? await listRequests(url, env) : json(405, { error: "use GET" });
    if (url.pathname === "/console/api/workarounds") return request.method === "GET" ? await listWorkarounds(url, env) : json(405, { error: "use GET" });
    if (url.pathname === "/console/api/game-defaults") return request.method === "GET" ? await listDefaults(url, env) : json(405, { error: "use GET" });
    if (url.pathname === "/console/api/official-client") return request.method === "GET" ? await listOfficialClient(url, env) : json(405, { error: "use GET" });
    if (url.pathname === "/console/api/ports") return request.method === "GET" ? await listPorts(url, env) : json(405, { error: "use GET" });
    if (url.pathname === "/console/api/port") return request.method === "GET" ? await portLines(url, env) : json(405, { error: "use GET" });
    if (url.pathname === "/console/api/engines") return request.method === "GET" ? await listEngines(url, env) : json(405, { error: "use GET" });
    if (url.pathname === "/console/api/players") return request.method === "GET" ? await playersList(url, env) : json(405, { error: "use GET" });
    if (url.pathname === "/console/api/player") return request.method === "GET" ? await player(url, env) : json(405, { error: "use GET" });
    if (url.pathname === "/console/api/version") return request.method === "GET" ? await version(url, env) : json(405, { error: "use GET" });
    if (url.pathname === "/console/api/newest-release") return request.method === "GET" ? await newestReleaseOf(url, env) : json(405, { error: "use GET" });
    if (url.pathname === "/console/api/home") return request.method === "GET" ? await home(url, env) : json(405, { error: "use GET" });
    if (url.pathname === "/console/api/device") return request.method === "GET" ? await deviceGroup(url, env) : json(405, { error: "use GET" });
    if (url.pathname === "/console/api/report-analysis") return request.method === "GET" ? await analyseReport(url, env) : json(405, { error: "use GET" });
    if (url.pathname === "/console/api/report") return request.method === "GET" ? await downloadReport(url, env) : json(405, { error: "use GET" });
    const write = WRITES[url.pathname];
    if (!write) return notFound();
    if (request.method !== "POST") return json(405, { error: "use POST" });
    if (!fromThePage(request)) return json(403, { error: "not from the console" });
    const { message, error, status } = await body(request);
    if (error) return json(status, { error });
    const table = TABLES[message.env];
    if (!table) return json(400, { error: "bad env" });
    return await write(message, env, table, message.env, ctx, url.origin);
  } catch {
    return json(500, { error: "not done" });
  }
}

// The developer's own Steam account, linked once by a QR code, so the console can read the games it owns (every one: free ones and licences too, which the public API leaves out).
import { json } from "../console/common.ts";

const AUTH = "https://api.steampowered.com/IAuthenticationService/";
const API = "https://api.steampowered.com/";
const STORE = "https://store.steampowered.com/dynamicstore/userdata/";
const TIMEOUT_MS = 8000;
const SHORT = /^[0-9A-Za-z+/=_-]{1,64}$/;

async function steamPost(method, form) {
  const answer = await fetch(`${AUTH}${method}/v1/`, { method: "POST", body: new URLSearchParams(form), signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!answer.ok) throw new Error(`steam answered ${answer.status}`);
  return ((await answer.json()) as any).response ?? {};
}

/** The account number a token names (its "sub"); null when the token is not one. */
function accountOf(token) {
  try {
    const part = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const sub = JSON.parse(atob(part + "=".repeat((4 - (part.length % 4)) % 4))).sub;
    return /^\d{5,20}$/.test(sub) ? sub : null;
  } catch {
    return null;
  }
}

async function storedToken(env) {
  try {
    return (await env.DB.prepare("SELECT refresh_token FROM steam_link WHERE id = 1").all()).results[0]?.refresh_token ?? null;
  } catch (error) {
    // No table yet means nothing is linked; any other failure (the database refusing reads, say) is not "not linked": it must not ask the player to scan a code again.
    if (/no such table/i.test(String(error))) return null;
    throw error;
  }
}

/** Whether an account is linked. */
export async function steamLinkStatus(_url, env) {
  try {
    return json(200, { linked: (await storedToken(env)) !== null });
  } catch {
    return json(503, { error: "the database did not answer" });
  }
}

/** Asks Steam for a QR sign-in; the console draws the QR from `challengeUrl` and then asks again and again if it was scanned. */
export async function steamLinkStart() {
  try {
    const r = await steamPost("BeginAuthSessionViaQR", { device_friendly_name: "GamePort console", platform_type: "2" });
    if (typeof r.challenge_url !== "string" || !r.client_id || !r.request_id) return json(502, { error: "steam gave no QR code" });
    return json(200, { challengeUrl: r.challenge_url, clientId: String(r.client_id), requestId: r.request_id });
  } catch {
    return json(502, { error: "steam did not answer" });
  }
}

/** Has the QR been scanned? When it has, the token Steam gives is kept; the answer says `linked`. A QR Steam renews comes back as a new `challengeUrl`. */
export async function steamLinkPoll(message, env) {
  if (!SHORT.test(String(message.clientId ?? "")) || !SHORT.test(String(message.requestId ?? ""))) return json(400, { error: "bad session" });
  let r;
  try {
    r = await steamPost("PollAuthSessionStatus", { client_id: message.clientId, request_id: message.requestId });
  } catch (error) {
    return json(502, { error: `steam did not answer: ${String((error as any)?.message ?? error).slice(0, 120)}` });
  }
  if (typeof r.refresh_token !== "string" || !accountOf(r.refresh_token)) {
    return json(200, { linked: false, challengeUrl: typeof r.new_challenge_url === "string" ? r.new_challenge_url : undefined });
  }
  await env.DB.prepare("INSERT INTO steam_link (id, refresh_token, updated) VALUES (1, ?, ?) ON CONFLICT (id) DO UPDATE SET refresh_token = excluded.refresh_token, updated = excluded.updated")
    .bind(r.refresh_token, new Date().toISOString()).run();
  return json(200, { linked: true });
}

/** Forgets the account. */
export async function steamLinkRemove(_message, env) {
  await env.DB.prepare("DELETE FROM steam_link WHERE id = 1").run();
  return json(200, { linked: false });
}

/** The cookie of the store's sign-in for the linked account, made from the long-lived token the way the store's own page does it; null when Steam refuses the token. */
/** Steam answers a request with no browser name more readily with a refusal. */
const BROWSER = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";
async function storeSession(refreshToken) {
  const session = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, "0")).join("");
  const page = { origin: "https://store.steampowered.com", referer: "https://store.steampowered.com/" };
  const finished = await fetch("https://login.steampowered.com/jwt/finalizelogin", {
    method: "POST",
    headers: { cookie: `sessionid=${session}`, "user-agent": BROWSER, accept: "application/json, text/plain, */*", ...page },
    body: new URLSearchParams({ nonce: refreshToken, sessionid: session, redir: "https://store.steampowered.com/login/?redir=&redir_ssl=1" }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  // A Steam that fails on its side is not a refusal of the token: the caller must not ask for a new scan.
  if (!finished.ok) throw new Error(`steam answered ${finished.status} to the sign-in`);
  const login = (await finished.json()) as any;
  const step = (login.transfer_info ?? []).find((t) => t.url === "https://store.steampowered.com/login/settoken");
  if (!step || !login.steamID) throw new Error(login.error ? `steam said ${login.error} to the sign-in` : "steam gave no sign-in step");
  const set = await fetch(step.url, { method: "POST", headers: { cookie: `sessionid=${session}`, "user-agent": BROWSER, ...page }, body: new URLSearchParams({ ...step.params, steamID: login.steamID }), signal: AbortSignal.timeout(TIMEOUT_MS) });
  const cookie = set.headers.getSetCookie().find((c) => c.startsWith("steamLoginSecure="));
  if (!cookie) throw new Error(`steam answered ${set.status} and set no cookie`);
  return { cookie: cookie.split(";")[0], steamId: String(login.steamID) };
}

/**
 * The app ids of every game the linked account owns. The store's list leaves out the demos, some free games, the family's games and the playtests, so the answer joins it with the official list, the family library and the apps of every owned package.
 * `relink` says the token no longer works.
 */
export async function steamOwned(_message, env) {
  let token;
  try {
    token = await storedToken(env);
  } catch {
    return json(503, { error: "the database did not answer, try again" });
  }
  if (!token || !accountOf(token)) return json(409, { error: "not linked", relink: true });
  try {
    const signed = await storeSession(token);
    const headers = { cookie: signed.cookie, "user-agent": "gameport-relay", accept: "application/json" };
    const store = await fetch(STORE, { headers, signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!store.ok) return json(502, { error: `steam answered ${store.status}` });
    const store_json = (await store.json()) as any;
    const owned = store_json.rgOwnedApps;
    if (!Array.isArray(owned) || !owned.length) return json(409, { error: "steam sent no game", relink: true });
    const ids = new Set(owned);
    // The other lists are a bonus: one that fails leaves the others, so the answer is never empty because of it.
    const access = decodeURIComponent(signed.cookie.slice("steamLoginSecure=".length)).split("||")[1];
    const ask = async (path, params) => {
      const answer = await fetch(`${API}${path}?${new URLSearchParams({ access_token: access, ...params })}`, { signal: AbortSignal.timeout(TIMEOUT_MS) });
      return answer.ok ? (((await answer.json()) as any).response ?? {}) : {};
    };
    const more = [
      // What the official list holds: the demos and some free games the store's list leaves out.
      async () => { for (const g of (await ask("IPlayerService/GetOwnedGames/v1/", { steamid: signed.steamId, include_free_sub: "1", include_played_free_games: "1", skip_unvetted_apps: "0" })).games ?? []) ids.add(g.appid); },
      // The games shared by the family group.
      async () => {
        const group = (await ask("IFamilyGroupsService/GetFamilyGroupForUser/v1/", { steamid: signed.steamId })).family_groupid;
        if (!group) return;
        for (const g of (await ask("IFamilyGroupsService/GetSharedLibraryApps/v1/", { family_groupid: String(group), steamid: signed.steamId, include_own: "1", include_excluded: "1", include_free: "1", include_non_games: "1" })).apps ?? []) ids.add(g.appid);
      },
      // The apps inside every package owned: a playtest or a demo is granted by a package, not always listed as an app.
      async () => {
        const packages = ((store_json as any).rgOwnedPackages ?? []).filter((n) => Number.isInteger(n));
        for (let i = 0; i < packages.length; i += 50) {
          const input = JSON.stringify({ ids: packages.slice(i, i + 50).map((packageid) => ({ packageid })), context: { language: "english", country_code: "US" }, data_request: {} });
          const items = (await ask("IStoreBrowseService/GetItems/v1/", { input_json: input })).store_items ?? [];
          for (const item of items) for (const id of item.included_appids ?? []) ids.add(id);
        }
      },
    ];
    await Promise.all(more.map((get) => get().catch(() => {})));
    return json(200, { ids: [...ids].filter((n) => Number.isInteger(n) && n > 0).sort((a, b) => a - b) });
  } catch (error) {
    return json(502, { error: `steam did not answer: ${String((error as any)?.message ?? error).slice(0, 120)}` });
  }
}

// Who may open the console: the token of Cloudflare Access, and a write that comes from the page itself.
import { HEADER, body, json } from "./common.ts";
import { add } from "../routes/votes.ts";

const b64url = (text) => Uint8Array.from(atob(text.replaceAll("-", "+").replaceAll("_", "/").padEnd(Math.ceil(text.length / 4) * 4, "=")), (c) => c.charCodeAt(0));
const decode = (part) => JSON.parse(new TextDecoder().decode(b64url(part)));

let cachedKeys = { at: 0, keys: [] };

/** The public keys Cloudflare signs the tokens with: kept ten minutes. The tests give them in ACCESS_JWKS instead. */
async function signingKeys(env, now) {
  if (env.ACCESS_JWKS) return JSON.parse(env.ACCESS_JWKS).keys;
  if (now - cachedKeys.at < 600_000 && cachedKeys.keys.length) return cachedKeys.keys;
  const answer = await fetch(`https://${env.ACCESS_TEAM}.cloudflareaccess.com/cdn-cgi/access/certs`);
  if (!answer.ok) return [];
  cachedKeys = { at: now, keys: ((await answer.json()) as { keys?: any[] }).keys ?? [] };
  return cachedKeys.keys;
}

/** True when the request carries a valid token from Cloudflare Access, made for this application and for the developer's address. */
export async function isSignedIn(request, env, now = Date.now()) {
  if (!env.ACCESS_TEAM || !env.ACCESS_AUD || !env.ADMIN_EMAIL) return false;
  const token = request.headers.get("cf-access-jwt-assertion");
  if (!token) return false;
  const parts = token.split(".");
  if (parts.length !== 3) return false;
  try {
    const header = decode(parts[0]);
    const payload = decode(parts[1]);
    if (header.alg !== "RS256") return false;
    const jwk = (await signingKeys(env, now)).find((key) => key.kid === header.kid);
    if (!jwk) return false;
    const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
    const signed = new TextEncoder().encode(`${parts[0]}.${parts[1]}`);
    if (!(await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, b64url(parts[2]), signed))) return false;
    const seconds = Math.floor(now / 1000);
    const audience = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
    if (!audience.includes(env.ACCESS_AUD)) return false;
    if (payload.iss !== `https://${env.ACCESS_TEAM}.cloudflareaccess.com`) return false;
    if (typeof payload.exp !== "number" || payload.exp <= seconds) return false;
    if (typeof payload.nbf === "number" && payload.nbf > seconds + 60) return false;
    return typeof payload.email === "string" && payload.email.toLowerCase() === env.ADMIN_EMAIL.toLowerCase();
  } catch {
    return false;
  }
}

/** A request that writes comes from the console's own page: its own origin, a header another site cannot add, and a JSON body. */
export function fromThePage(request) {
  if (request.headers.get(HEADER) !== "1") return false;
  if (!(request.headers.get("content-type") ?? "").startsWith("application/json")) return false;
  const origin = request.headers.get("origin");
  return origin !== null && origin === new URL(request.url).origin;
}

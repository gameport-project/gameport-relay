// What Steam says of an app: its name and its price.
import { json, validId } from "../console/common.ts";
import { version } from "./versions-and-devices.ts";

// What Steam says of an app that is not in the catalog (a demo, a game without an Android version): kept an hour, in the memory of the relay.
const appNames = new Map();
const NAME_TTL_MS = 3_600_000;

/**
 * The name of an app, from Steam's public store. Only a number reaches the address, so nothing else can be asked. An answer that has a name is kept an hour;
 * one that has none (Steam refused, was slow or does not know the app) is not kept, so the next look asks again, and says why in `why`.
 */
export async function appInfo(url) {
  const id = Number(url.searchParams.get("id"));
  if (!validId(id)) return json(400, { error: "bad id" });
  const kept = appNames.get(id);
  if (kept && Date.now() - kept.at < NAME_TTL_MS) return json(200, kept.info);
  const nothing = (why) => json(200, { id, name: null, type: null, image: null, why });
  let answer;
  try {
    answer = await fetch(`https://store.steampowered.com/api/appdetails?appids=${id}&filters=basic&cc=us&l=english`, {
      headers: { "user-agent": "gameport-relay", accept: "application/json" },
      signal: AbortSignal.timeout(5000),
    });
  } catch {
    return nothing("steam did not answer");
  }
  if (!answer.ok) return nothing(`steam answered ${answer.status}`);
  let data;
  try {
    data = (await answer.json())[String(id)];
  } catch {
    return nothing("steam did not answer with data");
  }
  if (!data || !data.success || !data.data || typeof data.data.name !== "string") return nothing("steam does not know this app");
  const image = typeof data.data.header_image === "string" && /^https:\/\/[a-z0-9.-]+\.steamstatic\.com\//.test(data.data.header_image) ? data.data.header_image : null;
  const info = { id, name: data.data.name.slice(0, 200), type: typeof data.data.type === "string" ? data.data.type : null, image };
  appNames.set(id, { at: Date.now(), info });
  return json(200, info);
}

const appPrices = new Map();

/**
 * The price of an app on Steam's store, in euros, for the Steam button of the console: what it costs now, what it cost before when it is on sale, and the
 * discount. Only a number reaches the address. An answer is kept an hour; when Steam does not answer, nothing is said and the next look asks again.
 */
export async function appPrice(url) {
  const id = Number(url.searchParams.get("id"));
  if (!validId(id)) return json(400, { error: "bad id" });
  const kept = appPrices.get(id);
  if (kept && Date.now() - kept.at < NAME_TTL_MS) return json(200, kept.price);
  const nothing = { id, free: false, price: null, before: null, discount: 0 };
  try {
    const answer = await fetch(`https://store.steampowered.com/api/appdetails?appids=${id}&filters=basic,price_overview&cc=fr&l=english`, {
      headers: { "user-agent": "gameport-relay", accept: "application/json" },
      signal: AbortSignal.timeout(5000),
    });
    const data = answer.ok ? (await answer.json())[String(id)] : null;
    if (!data || !data.success || !data.data) return json(200, nothing);
    const overview = data.data.price_overview;
    const text = (value) => (typeof value === "string" && value.length <= 24 ? value : null);
    const discount = Number.isInteger(overview?.discount_percent) ? overview.discount_percent : 0;
    const price = {
      id,
      free: data.data.is_free === true,
      price: text(overview?.final_formatted),
      before: discount > 0 ? text(overview?.initial_formatted) : null,
      discount,
    };
    appPrices.set(id, { at: Date.now(), price });
    return json(200, price);
  } catch {
    return json(200, nothing);
  }
}

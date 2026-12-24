import generated from "../../../device_names.generated.js";

// The headsets that Google Play's list does not have (they are not certified by Google), by hand. Only what is certain is here: a model not listed shows as its raw code.
const HEADSET_MODELS = {
  Quest: "Meta Quest 1",
  "Quest 2": "Meta Quest 2",
  "Quest 3": "Meta Quest 3",
  "Quest 3S": "Meta Quest 3S",
  "Quest Pro": "Meta Quest Pro",
  A8110: "Pico 4",
  A81E0: "Pico 4",
  A8150: "Pico 4",
  A8170: "Pico 4",
  A81X0: "Pico 4",
  A8210: "Pico 4 Pro",
  A92Y0: "Pico 4 Ultra",
  A921C: "Pico 4 Ultra",
  A9210: "Pico 4 Ultra",
  A921D: "Pico 4 Ultra",
  A921J: "Pico 4 Ultra",
  A92U0: "Pico 4 Ultra",
  A94Y0: "Pico 4 Ultra",
  A8E40: "Pico 4 Enterprise",
  "Pico Neo 3": "Pico Neo 3",
  B3110: "Pico Space Pro",
  "SM-I610": "Samsung Galaxy XR",
  // Read from public device listings and from code that matches on these strings, not yet seen from a player. Capitals count.
  A8140: "Pico 4",
  A8120: "Pico 4",
  "Pico Neo3 Link": "Pico Neo 3 Link",
  "Pico Neo 2": "Pico Neo 2",
  "Pico G2": "Pico G2",
  "Pico G2 4K": "Pico G2 4K",
  "VIVE Focus 3": "HTC Vive Focus 3",
  "VIVE Focus Vision": "HTC Vive Focus Vision",
  "VIVE XR Series": "HTC Vive XR Elite",
  "Vive Focus Plus": "HTC Vive Focus Plus",
  "Vive Flow": "HTC Vive Flow",
  "Lynx-R1": "Lynx R1",
  "PFDM MR": "Play For Dream MR",
  "YVR 1": "YVR 1",
  "YVR 2": "YVR 2",
  VRX: "Lenovo VRX",
  "Magic Leap 2": "Magic Leap 2",
};
/** The headsets the console lists by kind of device, by the model code the app sends and the name shown: the first model of each name. */
export const DEVICE_CHOICES = Object.entries(HEADSET_MODELS)
  .filter(([, label], i, all) => all.findIndex(([, other]) => other === label) === i)
  .map(([model, label]) => ({ model, label, kind: label.startsWith("Pico") ? "pico" : label.startsWith("Meta") ? "quest" : label.startsWith("Samsung") ? "samsung" : "other" }));

const HEADSET_CODENAMES = {
  monterey: "Meta Quest 1",
  hollywood: "Meta Quest 2",
  eureka: "Meta Quest 3",
  panther: "Meta Quest 3S",
  seacliff: "Meta Quest Pro",
  PICOA8110: "Pico 4",
  sparrow: "Pico 4 Ultra",
  swan: "Pico Space Pro",
};

// The names headsets gave themselves, by model code (table `device_products`), read again every ten minutes. Shown in the console's alert, next to the name in use: they never name a device.
let declared = new Map();
let declaredAt = 0;

export async function loadDeclaredNames(env, now = Date.now()) {
  if (!env.DB || (declaredAt && now - declaredAt < 600_000)) return;
  declaredAt = now;
  try {
    declared = new Map((await env.DB.prepare("SELECT model, product FROM device_products").all()).results.map((row) => [row.model, row.product]));
  } catch {
    // No table for it yet (migration 0039).
  }
}

/** Keeps what a headset says it is, for a model not listed by hand. The first name given stays. Never a reason to lose the vote. */
export async function keepDeclaredName(env, model, product) {
  if (!model || !product || model in HEADSET_MODELS || declared.has(model)) return;
  try {
    await env.DB.prepare("INSERT OR IGNORE INTO device_products (model, product) VALUES (?, ?)").bind(model, product).run();
    declared.set(model, product);
  } catch {
    // No table for it yet.
  }
}

/** Some Quests give "Quest", the model of the first one, whatever they are: with these codenames they are this model. */
const QUESTS_CALLED_QUEST = { hollywood: "Quest 2", eureka: "Quest 3", panther: "Quest 3S", seacliff: "Quest Pro" };

/** The model an answer counts for, as SQL over a row that has `model` and `codename`: what every total by model groups on, so a Quest 3 that calls itself "Quest" is not counted with the first Quest. */
export const COUNTED_MODEL = `CASE ${Object.entries(QUESTS_CALLED_QUEST).map(([codename, model]) => `WHEN model = 'Quest' AND codename = '${codename}' THEN '${model}'`).join(" ")} ELSE model END`;

/**
 * What a device is called, from the model and the codename it reports: the headsets first, then Google Play's list by model, then by codename.
 * Returns null when nothing is known, so the caller shows the raw code.
 */
export function deviceLabel(model, codename) {
  // Some Quest 3 and 3S give "Quest", the model of the first Quest: their codename is the one to believe.
  if (model === "Quest" && HEADSET_CODENAMES[codename]) return HEADSET_CODENAMES[codename];
  return HEADSET_MODELS[model] ?? generated.models[model] ?? HEADSET_CODENAMES[codename] ?? generated.codenames[codename] ?? null;
}

/**
 * The headsets whose answers carry a model code that is not listed by hand: they show as a guess from their codename, or as their raw code. Each code once, with the name shown, how many
 * answers and how many players, the most answered first: what the console's home asks to have named.
 */
export function unlistedHeadsets(rows) {
  const found = new Map();
  for (const { device, model, codename, voter } of rows) {
    if (!HEADSET_KINDS[device] || !model || model in HEADSET_MODELS) continue;
    const key = [device, model, codename ?? ""].join("|");
    const entry = found.get(key) ?? { device, model, codename: codename ?? null, shown: deviceName(model, codename, device), declared: declared.get(model) ?? null, answers: 0, voters: new Set() };
    entry.answers++;
    entry.voters.add(voter);
    found.set(key, entry);
  }
  return [...found.values()].map(({ voters, ...entry }) => ({ ...entry, players: voters.size })).sort((a, b) => b.answers - a.answers);
}

const HEADSET_KINDS = { quest: "Quest", pico: "Pico", samsung: "Samsung" };

/**
 * What a headset is called when its model is not in the list: its kind with its code ("Pico A8150"), so that it is never shown as a bare code, and the same way on the site, in the app and in
 * the console. Null for a model that is known (use [deviceLabel]), and for a device that is not a headset or carries no code.
 */
export function unknownHeadsetName(kind, model) {
  if (typeof model !== "string" || model === "" || !HEADSET_KINDS[kind]) return null;
  // Some headsets give their name as their model ("Pico Neo 3"): the brand is not said twice.
  return model.toLowerCase().startsWith(`${HEADSET_KINDS[kind].toLowerCase()} `) ? model : `${HEADSET_KINDS[kind]} ${model}`;
}

/**
 * THE name of a device, from its kind, its model and its codename: the one every place that shows a device calls (the summary the site and the app read, the details of a game, the console,
 * the messages), so that two places never give a device two names. Null when the kind is not a headset and nothing is known.
 */
export function deviceName(model, codename, kind) {
  return deviceLabel(model, codename) ?? unknownHeadsetName(kind, model);
}

const DEVICE_KINDS = new Set(["quest", "pico", "samsung", "phone", "tablet", "other"]);

const plainName = (name) => String(name).trim().toLowerCase().replace(/^meta /, "").replace(/^oculus /, "").trim();

/**
 * The model codes and the codenames of the devices that go by these names ("Quest 3", "Pico 4"): what the app compares with what its device calls itself, so that the app keeps no list of names
 * of its own. The headsets are looked at first; Google Play's list only for a name that no headset has.
 */
export function codesOf(names) {
  const codes = new Set();
  for (const name of names) {
    const wanted = plainName(name);
    // A kind of device ("quest", "pico") is not the name of a device: the app compares its own kind as it is, and "quest" must not become the codes of the first Quest.
    if (DEVICE_KINDS.has(wanted)) continue;
    const before = codes.size;
    for (const table of [HEADSET_MODELS, HEADSET_CODENAMES]) for (const [code, label] of Object.entries(table)) if (plainName(label) === wanted) codes.add(code);
    if (codes.size === before) for (const table of [generated.models, generated.codenames]) for (const [code, label] of Object.entries(table)) if (plainName(label) === wanted) codes.add(code);
  }
  return [...codes];
}

/** True for a model code the relay can name: a headset it lists by hand, or a device of Google Play's list. */
export function knownModel(model) {
  return typeof model === "string" && (model in HEADSET_MODELS || model in generated.models);
}

/** The devices whose name or model code holds [query] (at least two characters, no matter the case), the headsets first: for the console's search of a precise device. */
export function searchModels(query, limit = 20) {
  const text = typeof query === "string" ? query.trim().toLowerCase() : "";
  if (text.length < 2) return [];
  const found = [];
  const seen = new Set();
  const add = (model, label) => {
    if (found.length >= limit || seen.has(model)) return;
    if (model.toLowerCase().includes(text) || label.toLowerCase().includes(text)) { seen.add(model); found.push({ model, label }); }
  };
  for (const [model, label] of Object.entries(HEADSET_MODELS)) add(model, label);
  for (const [model, label] of Object.entries(generated.models)) add(model, label);
  return found;
}

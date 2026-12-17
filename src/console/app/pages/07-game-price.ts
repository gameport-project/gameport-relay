function money(cents?: any) {
  try { return new Intl.NumberFormat(LANG === "fr" ? "fr-FR" : "en-GB", { style: "currency", currency: "EUR" }).format(cents / 100); } catch (e) { return (cents / 100).toFixed(2) + " €"; }
}
var PRICE_VERDICTS = { lowest: "Lowest price seen", great: "Great price", good: "Good price", fair: "Fair price", wait: "Better to wait", usual: "Usual price" };
/** Whether the price now is worth it, by what the history has seen (the same thresholds as the app): null when there is too little history. */
function priceVerdict(rows?: any, now?: any, lowestCents?: any) {
  if (rows.length < 2) return null;
  var price = now[1];
  var onSale = now[2] !== null && now[2] !== undefined && now[2] > price;
  var sales = rows.some(function (r?: any) { return r[1] !== null && r[1] !== undefined && r[2] !== null && r[2] !== undefined && r[2] > r[1]; });
  if (price <= lowestCents) return "lowest";
  if (!onSale && !sales) return "usual";
  if (price * 100 <= lowestCents * 115) return "great";
  if (onSale && price * 100 <= lowestCents * 135) return "good";
  if (onSale) return "fair";
  return sales ? "wait" : "usual";
}
function drawPrice(hero?: any, appid?: any, game?: any) {
  fetch(PRICES + "/history/" + appid + ".json").then(function (r?: any) { if (!r.ok) throw new Error("no history"); return r.json(); }).then(function (data?: any) {
    if (state.current !== game) return;
    var rows = ((data && data.lines) || {}).fr || [];
    var priced = rows.filter(function (r?: any) { return r[1] !== null && r[1] !== undefined; });
    if (!priced.length || priced.every(function (r?: any) { return r[1] === 0; })) return;
    var lowest = priced.reduce(function (m?: any, r?: any) { return r[1] < m[1] ? r : m; }, priced[0]);
    var now = priced[priced.length - 1];
    var nowOff = now[2] !== null && now[2] !== undefined && now[2] > now[1] ? Math.floor((now[2] - now[1]) * 100 / now[2]) : 0;
    var lowOff = lowest[2] !== null && lowest[2] !== undefined && lowest[2] > lowest[1] ? Math.floor((lowest[2] - lowest[1]) * 100 / lowest[2]) : 0;
    var verdict = priceVerdict(rows, now, lowest[1]);
    // One discreet line under the title, on the image: the price now, the lowest price seen with its day, and what the history says of it.
    hero.firstChild.appendChild(el("div", { class: "hero-price" + (verdict ? " pv-" + verdict : "") }, [
      el("small", { text: "Now" }),
      document.createTextNode(" " + money(now[1]) + (nowOff ? " (-" + nowOff + " %)" : "") + " · "),
      el("small", { text: "Lowest" }),
      document.createTextNode(" " + money(lowest[1]) + (lowOff ? " (-" + lowOff + " %)" : "") + " · " + formatDay(lowest[0])),
      verdict ? document.createTextNode(" · ") : null,
      verdict ? el("span", { class: "hp-chip", text: PRICE_VERDICTS[verdict] }) : null,
    ]));
  }).catch(function () {});
}

// What players said about the controllers of the game, for each kind of device: the players whose last answer is works, partly or not (a player counts once, with the current mapping), the
// votes "the game works, but not the controls" (still a "works" for the game), and the mappings most confirmed. Nothing is drawn when nobody said anything.
var PRESET_NAMES = { auto: "Automatic mapping", faces: "Face buttons A, B, X, Y", dpad_vertical: "D-pad up and down", dpad_horizontal: "D-pad left and right" };
// The drawing of a mapping: the two controllers of the device, and beside each of their buttons, in its colour, the controls of the Steam Frame it receives.
var PAD_ROWS = [
  { group: ["trigger"], y: 30, x: 292, shape: "pill", color: "#ff9f45", name: ["Trigger", "Trigger"] },
  { group: ["squeeze"], y: 82, x: 250, shape: "pill", color: "#b98cff", name: ["Grip", "Grip"] },
  { group: ["y", "b"], y: 134, x: 306, shape: "round", color: "#ffd84d", name: ["Y", "B"] },
  { group: ["x", "a"], y: 186, x: 270, shape: "round", color: "#52b7ff", name: ["X", "A"] },
  { group: ["thumbstick"], y: 238, x: 310, shape: "stick", color: "#4fd68b", name: ["Stick", "Stick"] },
  { group: ["menu"], y: 290, x: 266, shape: "dot", color: "#ff6f9c", name: ["☰", "☰"] },
];
var SOURCE_NAMES = { dpad_up: "D-pad ↑", dpad_down: "D-pad ↓", dpad_left: "D-pad ←", dpad_right: "D-pad →", thumbstick: "Stick", squeeze: "Grip", trigger: "Trigger", menu: "Menu", view: "View", bumper: "Bumper", shoulder: "Bumper" };


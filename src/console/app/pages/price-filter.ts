/**
 * The filter by price of the list: a range between two steps, on the price the list shows (the discount included). Most games cost less than 10, so the steps are close together at the
 * bottom and wide at the top. The last step is open: it means that price and everything above, so no game is ever out of reach.
 */
var PRICE_STEPS = [0, 1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30];
var PRICE_TOP = PRICE_STEPS.length - 1;

// The choice, kept with the other filters: "all", "0-10", or "20-" when the top is open. It is written in money, so other steps later do not change what it means.
state.price = "all";
FILTER_FIELDS.push("price");

/** The two steps [choice] stands for. Anything that is not a range of the steps is the whole range. */
function priceRange(choice?: any) {
  var m = /^(\d+)-(\d*)$/.exec(choice);
  var low = m ? PRICE_STEPS.indexOf(Number(m[1])) : 0;
  var high = m && m[2] ? PRICE_STEPS.indexOf(Number(m[2])) : PRICE_TOP;
  // One step alone holds games only at the two ends.
  return low < 0 || high < low || (low === high && low !== 0 && low !== PRICE_TOP) ? [0, PRICE_TOP] : [low, high];
}

function priceChoice(low?: any, high?: any) {
  return low === 0 && high === PRICE_TOP ? "all" : PRICE_STEPS[low] + "-" + (high === PRICE_TOP ? "" : PRICE_STEPS[high]);
}

/** The range once a handle (0 the low one, 1 the high one) is moved to [step]: they never cross, and only meet at the two ends ("Free", "30 and more"), where the range still holds games. */
function priceMove(range?: any, handle?: any, step?: any) {
  if (handle === 0) return [Math.min(step, range[1] === PRICE_TOP ? PRICE_TOP : Math.max(0, range[1] - 1)), range[1]];
  return [range[0], Math.max(step, range[0] === 0 ? 0 : Math.min(PRICE_TOP, range[0] + 1))];
}

function priceStepText(step?: any) {
  if (step === 0) return L("Free", "Gratuit");
  return PRICE_STEPS[step].toLocaleString(LANG === "fr" ? "fr-FR" : "en-GB", { style: "currency", currency: state.priceCurrency || "EUR", maximumFractionDigits: 0 });
}

/** The range in words: "Free to €10", "€20 and more". "Free" alone says that it has the demos, which the button "Free" leaves out, unless the demos are hidden. */
function priceText(range?: any) {
  if (range[0] === 0 && range[1] === PRICE_TOP) return L("All prices", "Tous les prix");
  if (range[1] === PRICE_TOP) return priceStepText(range[0]) + L(" and more", " et plus");
  if (range[1] === 0) return priceStepText(0) + (state.hideDemos ? "" : L(", demos included", ", démos comprises"));
  return priceStepText(range[0]) + L(" to ", " à ") + priceStepText(range[1]);
}

/** What a game costs now, in cents, as the list shows it: nothing for a demo or a free game, null when no price is known (coming, removed, not sold). */
function priceNow(game?: any) {
  if (game.type === "demo") return 0;
  var price = state.prices[game.appid];
  return price ? price[0] : null;
}

function priceMatches(cents?: any, range?: any) {
  return cents !== null && cents >= PRICE_STEPS[range[0]] * 100 && (range[1] === PRICE_TOP || cents <= PRICE_STEPS[range[1]] * 100);
}

/** Whether the list is narrowed to a price: like the engine, a choice waits and hides nothing as long as the prices are not known. */
function pricesKnown() { return Object.keys(state.prices).length > 0; }
function priceFilterOn() { return priceChoice.apply(null, priceRange(state.price)) !== "all" && pricesKnown(); }

/**
 * The slider, the row "Sale, Best deal, Free" and the button "Demos" all speak of the price. Where a range and one of them can give nothing together, the one just touched ([slider] or not) wins:
 * "Free" with any range, a sale with the range "Free" alone, and "Demos", which cost nothing, with a range that starts above.
 */
function settlePrice(slider?: any) {
  var range = priceRange(state.price);
  var deal = state.deal === "free" ? priceChoice(range[0], range[1]) !== "all" : state.deal !== "all" && range[1] === 0;
  var demos = state.onlyDemos && range[0] > 0;
  if (!deal && !demos) return;
  if (!slider) { state.price = "all"; return; }
  if (deal) state.deal = "all";
  if (demos) state.onlyDemos = false;
}

/** Shows the range in the menu and, once the list is drawn, how many games are left out only because their price is not known: under the slider and above the list. */
function drawPriceFilter(unknown?: any) {
  var range = priceRange(state.price);
  document.getElementById("price").hidden = !pricesKnown();
  document.getElementById("price-text").textContent = priceText(range);
  var track = document.getElementById("price-track");
  ["price-low", "price-high"].forEach(function (id?: any, i?: any) {
    var input = document.getElementById(id);
    input.setAttribute("max", String(PRICE_TOP));
    input.value = String(range[i]);
    input.setAttribute("aria-valuetext", priceStepText(range[i]) + (range[i] === PRICE_TOP ? L(" and more", " et plus") : ""));
    track.style.setProperty(i ? "--high" : "--low", String(range[i] / PRICE_TOP));
  });
  if (unknown === undefined) return;
  ["price-unknown", "price-unknown-list"].forEach(function (id?: any) {
    var note = document.getElementById(id);
    note.textContent = N(unknown, "game with no known price, hidden", "games with no known price, hidden", "jeu sans prix connu, masqué", "jeux sans prix connu, masqués");
    note.hidden = !unknown;
  });
}

/** A handle and its words move at once; the list follows after they are on the screen, once for all the steps gone through meanwhile. */
var priceDrawing = false;
function setPriceStep(handle?: any, step?: any) {
  var range = priceMove(priceRange(state.price), handle, step);
  var choice = priceChoice(range[0], range[1]);
  var same = choice === state.price;
  state.price = choice;
  // "Free" goes with no range at all: it leaves at once, so the two are never shown together.
  if (state.deal === "free") settlePrice(true);
  // Even when nothing changes: the keyboard moves the handle by itself, and one that may not go there is put back.
  drawPriceFilter();
  if (same || priceDrawing) return;
  priceDrawing = true;
  requestAnimationFrame(function () { setTimeout(function () { priceDrawing = false; drawGames(); }); });
}

/**
 * The pointer works on the whole width of the track, for the handle that is the nearest; the keyboard and the screen readers use the two fields themselves.
 * A finger that lands on the track may be there to scroll: nothing moves until it goes sideways, or is lifted where it landed.
 */
function startPriceFilter() {
  var track = document.getElementById("price-track");
  var inputs = [document.getElementById("price-low"), document.getElementById("price-high")];
  var held = -1;
  var landed: any = null;
  var stepAt = function (event?: any) {
    var box = track.getBoundingClientRect();
    // The middle of a handle goes from half a handle after the left edge to half a handle before the right one.
    var part = (event.clientX - box.left - 11) / (box.width - 22);
    return Math.round(Math.max(0, Math.min(1, part)) * PRICE_TOP);
  };
  // Settled when the handle is let go: going through a range that a sale or the demos do not go with, on the way to another, does not lose them.
  var settle = function () { settlePrice(true); drawGames(); };
  /** Takes the handle nearest to where the pointer landed. */
  var hold = function (event?: any) {
    var step = stepAt(event);
    var range = priceRange(state.price);
    // Both on the same step: at the start only the high one can move, at the end only the low one.
    held = range[0] === range[1] ? (range[0] === 0 ? 1 : 0) : Math.abs(step - range[0]) <= Math.abs(step - range[1]) ? 0 : 1;
    landed = null;
    track.setPointerCapture(event.pointerId);
    inputs[held].focus({ preventScroll: true });
  };
  var release = function () { landed = null; if (held >= 0) { held = -1; settle(); } };
  track.addEventListener("pointerdown", function (event?: any) {
    if (event.button !== 0 || !event.isPrimary) return;
    event.preventDefault();
    if (event.pointerType !== "mouse") { landed = event; return; }
    hold(event);
    setPriceStep(held, stepAt(event));
  });
  track.addEventListener("pointermove", function (event?: any) {
    if (!event.isPrimary) return;
    if (landed) {
      var across = Math.abs(event.clientX - landed.clientX);
      var down = Math.abs(event.clientY - landed.clientY);
      if (Math.max(across, down) < 6) return;
      if (down >= across) { landed = null; return; }
      hold(landed);
    }
    if (held >= 0) setPriceStep(held, stepAt(event));
  });
  track.addEventListener("pointerup", function (event?: any) {
    if (!event.isPrimary) return;
    // A tap: the nearest handle comes to it.
    if (landed) { hold(landed); setPriceStep(held, stepAt(event)); }
    release();
  });
  // The browser took the finger to scroll.
  track.addEventListener("pointercancel", function (event?: any) { if (event.isPrimary) release(); });
  inputs.forEach(function (input?: any, handle?: any) {
    input.addEventListener("input", function () { setPriceStep(handle, Number(input.value)); });
    input.addEventListener("change", settle);
  });
}

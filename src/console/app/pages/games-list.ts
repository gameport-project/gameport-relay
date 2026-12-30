/** The totals of every game. With [fresh] (right after a change) the relay reads them again; else it may answer with the copy it kept for a minute. */
function loadCounts(fresh?: any) {
  var path = (state.env === "prod" ? "/summary" : "/test/summary") + (fresh ? "?fresh=1" : "");
  // Never from the browser's memory: the summary is kept five minutes for the public, and a vote just changed has to show at once.
  return fetch(path, { cache: "no-store" }).then(function (r?: any) { return r.ok ? r.json() : { games: [] }; }).then(function (data?: any) {
    state.counts = {};
    (data.games || []).forEach(function (g?: any) { state.counts[g.appId] = { total: g.works + g.offlineOnly + g.fails, works: g.works, offline_only: g.offlineOnly, fails: g.fails, works_controls: g.worksControls || 0, devices: g.devices || {} }; });
    // The votes of an app that is not in the catalog (a demo, a game without an Android version) still have to be reachable: the name comes from Steam.
    Object.keys(state.counts).forEach(function (id?: any) {
      var n = Number(id);
      if (state.games.some(function (g?: any) { return g.appid === n; }) || state.extra[n]) return;
      state.extra[n] = { appid: n, name: "App " + n, vr: false, installable: true, extra: true };
      resolveName(state.extra[n]);
    });
    drawDeviceOptions();
  }).catch(function () { state.counts = {}; drawDeviceOptions(); });
}

/** The votes of a game for the device chosen in the filter (all of them for "All devices"), or null when there is none. */
function deviceCounts(c?: any) {
  if (!c || !c.total) return null;
  if (state.device === "all") return c;
  var d = c.devices && c.devices[state.device];
  if (!d) return null;
  var total = d.works + d.offlineOnly + d.fails;
  return total ? { total: total, works: d.works, offline_only: d.offlineOnly, fails: d.fails, works_controls: d.worksControls || 0 } : null;
}

/** The filter lists "All devices" and each device that has at least one vote in this set; a choice that has no vote any more goes back to all. */
function drawDeviceOptions() {
  var select = document.getElementById("device");
  var present = {};
  Object.keys(state.counts).forEach(function (id?: any) {
    var devices = state.counts[id].devices || {};
    Object.keys(devices).forEach(function (d?: any) { var v = devices[d]; if (v.works + v.offlineOnly + v.fails > 0) present[d] = true; });
  });
  if (state.device !== "all" && !present[state.device]) state.device = "all";
  select.textContent = "";
  select.appendChild(el("option", { value: "all", text: "All devices" }));
  DEVICES.forEach(function (d?: any) { if (present[d]) select.appendChild(el("option", { value: d, text: d.charAt(0).toUpperCase() + d.slice(1) })); });
  select.value = state.device;
}

/** Asks the relay for the name Steam gives an app, and puts it in the game and everywhere the game is shown. */
function resolveName(game?: any) {
  game.pending = call("/console/api/app?id=" + game.appid).then(function (info?: any) {
    if (info.name) { game.name = info.name; game.type = info.type; game.why = null; } else if (info.why) game.why = info.why;
    if (info.image) game.banner = info.image;
    drawGames();
    if (state.current && state.current.appid === game.appid && state.view !== "reports") drawDetail();
    return game;
  }).catch(function () { return game; });
  return game.pending;
}

function allGames() {
  return state.games.concat(Object.keys(state.extra).map(function (id?: any) { return state.extra[id]; })).sort(function (a?: any, b?: any) { return a.name.localeCompare(b.name); });
}

/** How many reports wait in this set, and for which games: the badge of the button and the dots of the list. */
function loadWaiting() {
  return call("/console/api/reports?env=" + state.env + "&light=1").then(function (data?: any) {
    state.unhandled = data.unhandled;
    state.waiting = {};
    Object.keys(data.waiting || {}).forEach(function (id?: any) { state.waiting[Number(id)] = data.waiting[id]; });
    var badge = document.getElementById("latest-count");
    badge.textContent = String(state.unhandled);
    badge.hidden = !state.unhandled;
    drawGames();
  }).catch(function () {});
}

/** The answer most votes of a game give: the colour of its badge. When two answers are equal, the more careful one wins. */
function majority(c?: any) {
  if (c.fails >= c.works && c.fails >= c.offline_only) return "fails";
  if (c.offline_only >= c.works) return "offline_only";
  // `works` here counts every answer that says it works: "controls" is a status of its own when at least half of them have the controls wrong.
  return (c.works_controls || 0) * 2 >= c.works ? "works_controls" : "works";
}

/** The address says the set and what is open (/console/prod/1125240, /console/test/reports): a refresh, a copied link or a bookmark comes back to the same place. */
/** The filters of the list, kept in this browser: a refresh finds them as they were left. */
var FILTER_KEY = "gp-console-filters";
var FILTER_FIELDS = ["sort", "device", "engine", "steamOnly", "kind", "deal", "avail", "statuses", "onlyVoted", "noVotes", "onlyDemos", "hideDemos", "hideAdult", "onlyAdult", "mine", "notMine"];
function saveFilters() {
  var kept: any = {};
  FILTER_FIELDS.forEach(function (k?: any) { kept[k] = state[k]; });
  try { localStorage.setItem(FILTER_KEY, JSON.stringify(kept)); } catch (e) { /* not kept */ }
}
function loadFilters() {
  try {
    var kept = JSON.parse(localStorage.getItem(FILTER_KEY) || "null");
    if (kept) FILTER_FIELDS.forEach(function (k?: any) { if (kept[k] !== undefined && typeof kept[k] === typeof state[k]) state[k] = kept[k]; });
  } catch (e) { /* a broken copy is ignored */ }
  settlePrice();
}
function syncUrl() {
  document.body.setAttribute("data-view", state.view || "");
  if (!state.ready) return;
  var tail = state.view === "player" && state.playerId ? "/player/" + state.playerId : state.view === "group" && state.groupKind ? "/" + state.groupKind + "/" + encodeURIComponent(state.groupValue) : state.view === "game" && state.current ? "/" + state.current.appid : state.view === "port" && state.portId ? "/port/" + state.portId : state.view === "ports" || state.view === "reports" || state.view === "reasons" || state.view === "incompatible" || state.view === "notices" || state.view === "defaults" || state.view === "players" || state.view === "performance" ? "/" + state.view : "";
  var path = "/console/" + state.env + tail + (state.onlyVoted ? "?voted" : "");
  if (location.pathname + location.search !== path) history.pushState(null, "", path);
}

/** The games the developer owns, kept in this browser only (never sent anywhere, never in the repository): the app ids pasted in the list, for the filter "My games". */
var MINE_KEY = "gp-console-my-games";
var mineSet = {};
function readMine() {
  try { var raw = JSON.parse(localStorage.getItem(MINE_KEY) || "[]"); return Array.isArray(raw) ? raw.filter(function (n?: any) { return Number.isInteger(n) && n > 0; }) : []; } catch (e) { return []; }
}
/** The number beside "My games": how many of them have an Android version in the catalog, out of all the games owned. */
function drawMineCount(total?: any) {
  var count = document.getElementById("mine-count");
  var android = state.games.filter(function (g?: any) { return mineSet[g.appid]; }).length;
  count.textContent = total ? "(" + android + " / " + total + ")" : "";
  count.title = total ? L(android + " with an Android version, out of " + total + " games owned", android + " avec une version Android, sur " + total + " jeux possédés") : "";
}
/** Keeps [list] as the list of my games. */
function setMine(list?: any) {
  mineSet = {};
  list.forEach(function (n?: any) { mineSet[n] = true; });
  try { localStorage.setItem(MINE_KEY, JSON.stringify(list)); } catch (e) {}
  drawMineCount(list.length);
  if (!list.length && (state.mine || state.notMine)) { state.mine = false; state.notMine = false; drawMineButton(); }
}
/**
 * The button "Sync from Steam": the relay reads the games of the linked Steam account and the list of my games becomes exactly those (every game, free ones and licences too).
 * Without a linked account, or when Steam no longer accepts the link, a QR code is shown instead: scanned once with the Steam mobile app, it links the account, and the sync goes on by itself.
 */
var steamBusy = false;
function steamSyncNote(text?: any, bad?: any) {
  var note = document.getElementById("steam-sync-note");
  note.textContent = text || "";
  note.classList.toggle("bad", !!bad);
}
function steamSync() {
  if (steamBusy) return;
  steamBusy = true;
  document.getElementById("steam-qr").hidden = true;
  steamSyncNote(L("Reading the games from Steam…", "Lecture des jeux sur Steam…"));
  call("/console/api/steam-owned", {}).then(function (data?: any) {
    setMine(data.ids);
    drawGames();
    steamSyncNote(L(data.ids.length + " games taken from Steam", data.ids.length + " jeux repris depuis Steam"));
    steamBusy = false;
  }).catch(function (e?: any) {
    steamBusy = false;
    if (/not linked|refused|no game/.test(e.message)) steamLinkStart();
    else steamSyncNote(L("Steam did not answer, try again.", "Steam n'a pas répondu, réessayer.") + " (" + e.message + ")", true);
  });
}

/** Shows the QR code of a Steam sign-in and waits until it is scanned; then the sync starts. */
function steamLinkStart() {
  steamBusy = true;
  call("/console/api/steam-link-start", {}).then(function (session?: any) {
    var box = document.getElementById("steam-qr");
    var draw = function (url?: any) {
      var code = qrcode(0, "M");
      code.addData(url);
      code.make();
      document.getElementById("steam-qr-img").setAttribute("src", code.createDataURL(4, 4));
    };
    draw(session.challengeUrl);
    box.hidden = false;
    steamSyncNote(L("Scan this code once with the Steam mobile app (Steam Guard, Scan a QR code).", "Scanner ce code une fois avec l'appli Steam du téléphone (Steam Guard, Scanner un code QR)."));
    var tries = 0;
    var wait = function () {
      if (++tries > 90 || box.hidden) { steamBusy = false; box.hidden = true; steamSyncNote(L("The code expired, click again.", "Le code a expiré, recliquer."), true); return; }
      call("/console/api/steam-link-poll", { clientId: session.clientId, requestId: session.requestId }).then(function (r?: any) {
        if (r.linked) { box.hidden = true; steamBusy = false; steamSync(); return; }
        if (r.challengeUrl) draw(r.challengeUrl);
        setTimeout(wait, 3000);
      }).catch(function () { setTimeout(wait, 3000); });
    };
    setTimeout(wait, 3000);
  }).catch(function () {
    steamBusy = false;
    steamSyncNote(L("Steam did not answer, try again.", "Steam n'a pas répondu, réessayer."), true);
  });
}

/** Adds a game to the list of my games, or takes it off: the button on the image of the game. */
function toggleMine(appid?: any) {
  var list = readMine();
  var at = list.indexOf(appid);
  if (at === -1) list.push(appid); else list.splice(at, 1);
  setMine(list);
  if (state.mine) drawGames();
}
/** The button "My games" shows which of its three states is on: off, only mine, only the ones that are not mine. */
function drawMineButton() {
  var button = document.getElementById("mine");
  button.setAttribute("aria-pressed", String(state.mine || state.notMine));
  button.classList.toggle("mine-not", !!state.notMine);
  document.getElementById("mine-label").textContent = state.notMine ? L("Not mine", "Pas à moi") : L("My games", "Mes jeux");
  document.getElementById("mine-icon").setAttribute("d", state.notMine ? "M6 6l12 12M18 6L6 18" : "M4 12.5l5 5L20 6.5");
}
/**
 * The order of the list: by name as it comes, by price now or by the number of answers. A game whose price is not known comes after the others, both ways, and games that tie stay in the
 * order of their names.
 */
function sortGames(list?: any) {
  if (state.sort === "price-up" || state.sort === "price-down") {
    var way = state.sort === "price-up" ? 1 : -1;
    list.sort(function (a?: any, b?: any) {
      var x = priceNow(a), y = priceNow(b);
      return x === null || y === null ? (x === null ? 1 : 0) - (y === null ? 1 : 0) : way * (x - y);
    });
  } else if (state.sort === "votes") {
    var total = function (g?: any) { var n = deviceCounts(state.counts[g.appid]); return n ? n.total : 0; };
    list.sort(function (a?: any, b?: any) { return total(b) - total(a); });
  }
}
function drawGames() {
  saveFilters();
  drawMineButton();
  syncUrl();
  drawActiveFilters();
  var q = document.getElementById("q").value.trim().toLowerCase();
  if (/^\d{1,10}$/.test(q) && Number(q) >= 1 && Number(q) <= 2000000000 && !allGames().some(function (g?: any) { return g.appid === Number(q); })) {
    state.extra[Number(q)] = { appid: Number(q), name: "App " + q, vr: false, installable: true, extra: true };
    resolveName(state.extra[Number(q)]);
  }
  var box = document.getElementById("games");
  box.textContent = "";
  var priced = priceFilterOn() ? priceRange(state.price) : null;
  var unpriced = 0;
  var shown = allGames().filter(function (g?: any) {
    if ((state.onlyVoted || state.device !== "all") && !deviceCounts(state.counts[g.appid])) return false;
    if (engineFilterOn() && !engineMatches(state.gameEngines[g.appid], state.engine)) return false;
    if (steamFilterOn() && !state.steamGames[g.appid]) return false;
    if (state.mine && !mineSet[g.appid]) return false;
    if (state.notMine && mineSet[g.appid]) return false;
    if (state.onlyDemos && g.type !== "demo") return false;
    if (state.hideDemos && g.type === "demo") return false;
    if (state.hideAdult && g.adult) return false;
    if (state.onlyAdult && !g.adult) return false;
    if (state.noVotes && deviceCounts(state.counts[g.appid])) return false;
    // A game that is not in the catalog (only its votes are known) cannot be told VR or flat.
    if (state.avail !== "all" && !g.extra && (state.avail === "now" ? !g.installable : state.avail === "gone" ? !g.delisted : (g.installable || g.delisted))) return false;
    if (state.avail !== "all" && g.extra) return false;
    if (state.deal === "free") { var fr = state.prices[g.appid]; if (!fr || fr[0] !== 0 || g.type === "demo") return false; } else if (state.deal !== "all") { var pr = state.prices[g.appid]; if (!pr || !(pr[1] > pr[0]) || (state.deal === "best" && !state.lowest[g.appid])) return false; }
    if (state.kind !== "all" && (g.extra || g.vr !== (state.kind === "vr"))) return false;
    // The status a game shows (the colour of its badge, for the chosen device): only the games whose status is ticked, none that has no vote. Only the last answer of each player counts, since a
    // player's earlier answers are no longer in the totals. "Works, controls problem" is a status of its own: the games that work where at least half of the answers have the controls wrong.
    var ticked = Object.keys(state.statuses).filter(function (k?: any) { return state.statuses[k]; });
    if (ticked.length) {
      var own = deviceCounts(state.counts[g.appid]);
      if (!own || !ticked.some(function (k?: any) { return k === majority(own); })) return false;
    }
    if (q && g.name.toLowerCase().indexOf(q) === -1 && String(g.appid) !== q) return false;
    // Last, so the games counted as left out for want of a price are only those every other filter keeps.
    if (!priced) return true;
    var cents = priceNow(g);
    if (cents === null) unpriced++;
    return priceMatches(cents, priced);
  });
  drawPriceFilter(unpriced);
  sortGames(shown);
  // The number follows every filter (search, device, status, only the voted) and is the number of lines in the list: none is left out.
  var gcount = document.getElementById("gcount");
  gcount.textContent = "· " + shown.length;
  gcount.title = "";
  shown.forEach(function (g?: any) {
    var n = deviceCounts(state.counts[g.appid]);
    var thumb = g.cover ? el("img", { src: g.cover, alt: "", loading: "lazy" }) : el("span");
    box.appendChild(el("button", { type: "button", class: "game", "aria-pressed": String(state.current && state.current.appid === g.appid), onclick: function () { state.current = g; state.view = "game"; drawGames(); loadVotes(); setGamesOpen(false); window.scrollTo(0, 0); } }, [
      el("span", { class: "cover" }, [thumb, !state.mine && mineSet[g.appid] ? el("span", { class: "owned", title: L("In my games", "Dans mes jeux") }, [iconSvg(ICON_HANDLED, 11, "")]) : null]),
      el("span", { class: "t" }, [el("b", { text: g.name }), el("small", {}, [document.createTextNode(g.extra ? (g.type || "not in the catalog") : (g.vr ? "VR" : "Flat") + (g.installable ? "" : g.delisted ? goneShort(g) : L(" · soon", " · bientôt"))), saleTag(g.appid, g.type), steamOnlineMark(g.appid)])]),
      state.incompat[g.appid] ? el("span", { class: "n n-fails", text: "✕", title: "Incompatible" }) : null,
      state.waiting[g.appid] ? el("span", { class: "wait", title: state.waiting[g.appid] + L(" report(s) to handle", " rapport(s) à traiter") }) : null,
      n ? el("span", { class: "n n-" + majority(n), text: String(n.total) }) : null,
    ]));
  });
}

/** The newest release of GamePort, asked of the relay once a day and kept in this browser (one per environment), to fill in the version of a vote added by hand. */
function loadNewestRelease() {
  var key = "gp-console-newest-release-" + state.env;
  var today = new Date().toISOString().slice(0, 10);
  try {
    var kept = JSON.parse(localStorage.getItem(key) || "null");
    if (kept && kept.day === today && kept.version) return Promise.resolve(kept.version);
  } catch (e) { /* asked again */ }
  return call("/console/api/newest-release?env=" + state.env).then(function (data?: any) {
    try { if (data.version) localStorage.setItem(key, JSON.stringify({ day: today, version: data.version })); } catch (e) { /* not kept */ }
    return data.version;
  });
}

/** The button on the image of a game: adds it to the list "My games", or takes it off. */
function mineButton(appid?: any) {
  var button = el("button", { type: "button", class: "btn glass" });
  var paint = function () {
    var on = !!mineSet[appid];
    button.setAttribute("aria-pressed", String(on));
    button.textContent = on ? "In my list" : "Add to my list";
  };
  button.addEventListener("click", function () { toggleMine(appid); paint(); });
  paint();
  return button;
}

/** The history of the price of a game, in euros, from the catalog repository like in the app: on the image, what it is worth now, the price curve, and the lowest price with its day. */
var PRICES = CATALOG.replace("catalog.json", "prices");

/**
 * The filters that are on, each as a chip with a cross that takes it off, under the search; the button of the filters counts them and its menu shows their controls in the state they are in.
 * Everything that filters goes through [state], so a cross, a control in the menu and the address all say the same thing.
 */
function drawActiveFilters() {
  var active: any[] = [];
  if (state.device !== "all") active.push([state.device.charAt(0).toUpperCase() + state.device.slice(1), function () { state.device = "all"; }]);
  if (engineFilterOn()) active.push([engineText(state.engine), function () { state.engine = "all"; }]);
  if (steamFilterOn()) active.push([L("Uses Steam online", "Utilise Steam en ligne"), function () { state.steamOnly = false; }]);
  if (state.notMine) active.push([L("Not mine", "Pas à moi"), function () { state.notMine = false; }]);
  if (state.avail !== "all") active.push([state.avail === "now" ? L("Available", "Disponibles") : state.avail === "soon" ? L("Soon", "À venir") : L("Removed", "Retirés"), function () { state.avail = "all"; }]);
  if (state.deal !== "all") active.push([state.deal === "best" ? L("Best deal", "Super promo") : state.deal === "free" ? L("Free", "Gratuit") : L("Sale", "Promo"), function () { state.deal = "all"; }]);
  if (priceFilterOn()) active.push([priceText(priceRange(state.price)), function () { state.price = "all"; }]);
  if (state.kind !== "all") active.push([state.kind === "vr" ? "VR" : L("Flat", "Plat"), function () { state.kind = "all"; }]);
  STATUS_CHOICES.forEach(function (c?: any) { if (state.statuses[c[0]]) active.push([L(c[1], STATUS_FR[c[0]]), function () { state.statuses[c[0]] = false; }, c[0]]); });
  if (state.onlyVoted) active.push([L("With votes", "Avec votes"), function () { state.onlyVoted = false; }]);
  if (state.onlyDemos) active.push([L("Demos", "Démos"), function () { state.onlyDemos = false; }]);
  if (state.hideDemos) active.push([L("No demos", "Sans démos"), function () { state.hideDemos = false; }]);
  if (state.noVotes) active.push([L("No votes", "Sans votes"), function () { state.noVotes = false; }]);
  if (state.onlyAdult) active.push([L("Adult only", "Adultes"), function () { state.onlyAdult = false; }]);
  if (state.hideAdult) active.push([L("No adult", "Sans adultes"), function () { state.hideAdult = false; }]);
  var row = document.getElementById("active-filters");
  row.textContent = "";
  active.forEach(function (f?: any) {
    var chip = el("button", { type: "button", class: "btn chip active-chip" + (f[2] ? " st-" + f[2] : ""), "aria-label": L("Remove the filter ", "Retirer le filtre ") + f[0] }, [document.createTextNode(f[0]), iconSvg(["M6 6l12 12", "M18 6L6 18"], 12, "")]);
    chip.addEventListener("click", function () { f[1](); drawGames(); if (state.view === "game" && state.current) drawDetail(); });
    row.appendChild(chip);
  });
  row.hidden = !active.length;
  var count = document.getElementById("filters-count");
  count.textContent = String(active.length);
  count.hidden = !active.length;
  document.getElementById("filters").classList.toggle("on", active.length > 0);
  document.getElementById("device").value = state.device;
  document.getElementById("sort").value = state.sort;
  document.getElementById("engine").value = state.engine;
  document.getElementById("steam-only").setAttribute("aria-pressed", String(!!state.steamOnly));
  var votes = document.getElementById("only");
  votes.setAttribute("aria-pressed", String(state.onlyVoted || state.noVotes));
  votes.classList.toggle("mine-not", !!state.noVotes);
  votes.textContent = state.noVotes ? L("No votes", "Sans votes") : L("With votes", "Avec votes");
  var demos = document.getElementById("demos");
  demos.setAttribute("aria-pressed", String(state.onlyDemos || state.hideDemos));
  demos.classList.toggle("mine-not", !!state.hideDemos);
  demos.textContent = state.hideDemos ? L("No demos", "Sans démos") : L("Demos", "Démos");
  var adult = document.getElementById("adult");
  adult.setAttribute("aria-pressed", String(state.hideAdult || state.onlyAdult));
  adult.classList.toggle("mine-not", !!state.hideAdult);
  adult.textContent = state.onlyAdult ? L("Adult only", "Adultes") : L("No adult", "Sans adultes");
  Array.prototype.forEach.call(document.querySelectorAll("#kind button"), function (b?: any) { b.setAttribute("aria-pressed", String(b.getAttribute("data-kind") === state.kind)); });
  Array.prototype.forEach.call(document.querySelectorAll("#avail button"), function (b?: any) { b.setAttribute("aria-pressed", String(b.getAttribute("data-avail") === state.avail)); });
  Array.prototype.forEach.call(document.querySelectorAll("#deal button"), function (b?: any) { b.setAttribute("aria-pressed", String(b.getAttribute("data-deal") === state.deal)); });
  Array.prototype.forEach.call(document.querySelectorAll("#status-chips button"), function (b?: any) { b.setAttribute("aria-pressed", String(!!state.statuses[b.getAttribute("data-status")])); });
}
var STATUS_FR = { works: "Marche", works_controls: "Marche, souci de commandes", offline_only: "Hors ligne seulement", fails: "Ne marche pas" };

/** The colour of a sale goes with its size: under SMALL_SALE percent a quiet one, from BIG_SALE percent a vivid one; the flame is for a price that is the lowest the game has had. */
var SMALL_SALE = 30;
var BIG_SALE = 50;
var ICON_FLAME = ["M22 17l-8.5-8.5-5 5L2 7", "M16 17h6v-6"];
/** The mark of a game that is on sale, in the colour of a sale after the kind and the state of the game on its second line: the discount and the price now, and the usual price and the end of the sale in its tip. Nothing for a game at its usual price. */
function saleTag(appId?: any, type?: any) {
  var p = state.prices[appId];
  var money = function (cents?: any) { return (cents / 100).toLocaleString(LANG === "fr" ? "fr-FR" : "en-GB", { style: "currency", currency: state.priceCurrency || "EUR" }); };
  // Every game shows its price: a demo says so, a free game says so, a game not on sale shows the usual price in the plain colour.
  var plain = function (text?: any) { var f = document.createDocumentFragment(); f.appendChild(document.createTextNode(" · " + text)); return f; };
  if (type === "demo") return plain(L("Demo", "Démo"));
  if (!p) return null;
  if (!(p[1] > p[0])) return plain(p[0] === 0 ? L("Free", "Gratuit") : money(p[0]));
  var off = Math.round(100 * (p[1] - p[0]) / p[1]);
  var until = p[2] ? L(", until ", ", jusqu'au ") + new Date(p[2] * 1000).toLocaleDateString(LANG === "fr" ? "fr-FR" : "en-GB", { day: "numeric", month: "short" }) : "";
  var mark = el("span", { class: "sale " + (state.lowest[appId] ? "sale-best" : off >= BIG_SALE ? "sale-big" : off >= SMALL_SALE ? "sale-mid" : "sale-small"), title: money(p[0]) + L(" instead of ", " au lieu de ") + money(p[1]) + until + (state.lowest[appId] ? L(". Lowest price seen.", ". Prix le plus bas jamais vu.") : "") }, (state.lowest[appId] ? [iconSvg(ICON_FLAME, 16, "flame")] : []).concat([document.createTextNode("-" + off + "% " + money(p[0]))]));
  // The separator stays in the colour of the rest of the line; only the sale is coloured.
  var line = document.createDocumentFragment();
  line.appendChild(document.createTextNode(" · "));
  line.appendChild(mark);
  return line;
}

/** On a phone the list of games is a sheet that a button of the banner opens, and that closes when a game is picked; on a wide window it is always there and this does nothing visible. */
function setGamesOpen(on?: any) {
  if (on) setMenuOpen(false);
  document.body.classList.toggle("games-open", !!on);
  var button = document.getElementById("games-toggle");
  if (button) button.setAttribute("aria-expanded", String(!!on));
}

/** The menu of the banner on a phone: the pages, the privacy mode and the language, under the banner's first row. */
function setMenuOpen(on?: any) {
  if (on) setGamesOpen(false);
  document.body.classList.toggle("menu-open", !!on);
  var button = document.getElementById("menu-toggle");
  if (button) button.setAttribute("aria-expanded", String(!!on));
}

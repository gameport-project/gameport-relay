function loadCounts() {
  var path = state.env === "prod" ? "/summary" : "/test/summary";
  // Never from the browser's memory: the summary is kept five minutes for the public, and a vote just changed has to show at once.
  return fetch(path, { cache: "no-store" }).then(function (r?: any) { return r.ok ? r.json() : { games: [] }; }).then(function (data?: any) {
    state.counts = {};
    (data.games || []).forEach(function (g?: any) { state.counts[g.appId] = { total: g.works + g.offlineOnly + g.fails, works: g.works, offline_only: g.offlineOnly, fails: g.fails, devices: g.devices || {} }; });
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
  return total ? { total: total, works: d.works, offline_only: d.offlineOnly, fails: d.fails } : null;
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
  return call("/console/api/reports?env=" + state.env + "&limit=1").then(function (data?: any) {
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
  return "works";
}

/** The address says the set and what is open (/console/prod/1125240, /console/test/reports): a refresh, a copied link or a bookmark comes back to the same place. */
function syncUrl() {
  document.body.setAttribute("data-view", state.view || "");
  if (!state.ready) return;
  var tail = state.view === "player" && state.playerId ? "/player/" + state.playerId : state.view === "group" && state.groupKind ? "/" + state.groupKind + "/" + encodeURIComponent(state.groupValue) : state.view === "game" && state.current ? "/" + state.current.appid : state.view === "reports" || state.view === "reasons" || state.view === "incompatible" || state.view === "notices" || state.view === "defaults" || state.view === "players" || state.view === "performance" ? "/" + state.view : "";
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
  if (!list.length && state.mine) { state.mine = false; document.getElementById("mine").setAttribute("aria-pressed", "false"); }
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
    else steamSyncNote(L("Steam did not answer, try again.", "Steam n'a pas répondu, réessayer."), true);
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
function drawGames() {
  syncUrl();
  var q = document.getElementById("q").value.trim().toLowerCase();
  if (/^\d{1,10}$/.test(q) && Number(q) >= 1 && Number(q) <= 2000000000 && !allGames().some(function (g?: any) { return g.appid === Number(q); })) {
    state.extra[Number(q)] = { appid: Number(q), name: "App " + q, vr: false, installable: true, extra: true };
    resolveName(state.extra[Number(q)]);
  }
  var box = document.getElementById("games");
  box.textContent = "";
  var shown = allGames().filter(function (g?: any) {
    if ((state.onlyVoted || state.device !== "all") && !deviceCounts(state.counts[g.appid])) return false;
    if (state.mine && !mineSet[g.appid]) return false;
    if (state.onlyDemos && g.type !== "demo") return false;
    // The status a game shows (the colour of its badge, for the chosen device): only the games whose status is ticked, none that has no vote.
    var ticked = Object.keys(state.statuses).filter(function (k?: any) { return state.statuses[k]; });
    if (ticked.length) {
      var own = deviceCounts(state.counts[g.appid]);
      if (!own || ticked.indexOf(majority(own)) === -1) return false;
    }
    return !q || g.name.toLowerCase().indexOf(q) !== -1 || String(g.appid) === q;
  });
  // The number follows every filter (search, device, status, only the voted) and is the number of lines in the list: none is left out.
  var gcount = document.getElementById("gcount");
  gcount.textContent = "· " + shown.length;
  gcount.title = "";
  shown.forEach(function (g?: any) {
    var n = deviceCounts(state.counts[g.appid]);
    var thumb = g.cover ? el("img", { src: g.cover, alt: "", loading: "lazy" }) : el("span");
    box.appendChild(el("button", { type: "button", class: "game", "aria-pressed": String(state.current && state.current.appid === g.appid), onclick: function () { state.current = g; state.view = "game"; drawGames(); loadVotes(); } }, [
      el("span", { class: "cover" }, [thumb, !state.mine && mineSet[g.appid] ? el("span", { class: "owned", title: L("In my games", "Dans mes jeux") }, [iconSvg(ICON_HANDLED, 11, "")]) : null]),
      el("span", { class: "t" }, [el("b", { text: g.name }), el("small", { text: g.extra ? (g.type || "not in the catalog") : (g.vr ? "VR" : "Flat") + (g.installable ? "" : L(" · soon", " · bientôt")) })]),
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

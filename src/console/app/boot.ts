// Short words, so the three statuses fit on one line of the menu of the filters.
var STATUS_SHORT = { works: L("Works", "Marche"), works_controls: L("Controls", "Commandes"), offline_only: L("Offline", "Hors ligne"), fails: L("Fails", "Échec") };
function drawStatusMenu() {
  var menu = document.getElementById("status-chips");
  STATUS_CHOICES.forEach(function (choice?: any) {
    // The colour comes from a class: the page's policy allows no style attribute.
    var chip = el("button", { type: "button", class: "btn chip st-" + choice[0], "data-status": choice[0], "aria-pressed": "false" }, [document.createTextNode(STATUS_SHORT[choice[0]])]);
    chip.addEventListener("click", function () { state.statuses[choice[0]] = !state.statuses[choice[0]]; drawGames(); });
    menu.appendChild(chip);
  });
}
drawStatusMenu();
document.addEventListener("click", function (event?: any) { var box = document.getElementById("filters"); if (box.open && !box.contains(event.target)) box.open = false; });
document.addEventListener("keydown", function (event?: any) { if (event.key === "Escape") { document.getElementById("filters").open = false; setGamesOpen(false); } });
document.getElementById("b-test").addEventListener("click", function () { setEnv("test"); });
document.getElementById("b-prod").addEventListener("click", function () { setEnv("prod"); });
document.getElementById("q").addEventListener("input", drawGames);
document.getElementById("device").addEventListener("change", function () {
  state.device = this.value;
  drawGames();
  if (state.view === "game" && state.current) drawDetail();
});
document.getElementById("sort").addEventListener("change", function () { state.sort = this.value; drawGames(); });
document.getElementById("steam-only").addEventListener("click", function () { state.steamOnly = !state.steamOnly; drawGames(); });
document.getElementById("engine").addEventListener("change", function () { state.engine = this.value; drawGames(); });
document.getElementById("games-toggle").addEventListener("click", function () {
  var open = !document.body.classList.contains("games-open");
  setGamesOpen(open);
  if (open) document.getElementById("q").focus();
});
document.getElementById("menu-toggle").addEventListener("click", function () { setMenuOpen(!document.body.classList.contains("menu-open")); });
Array.prototype.forEach.call(document.querySelectorAll(".pages a.banner-btn, #brand"), function (link?: any) { link.addEventListener("click", function () { setGamesOpen(false); setMenuOpen(false); }); });
document.getElementById("latest").addEventListener("click", navClick(showLatestReports));
document.getElementById("incompatible").addEventListener("click", navClick(showIncompatible));
document.getElementById("performance").addEventListener("click", navClick(showPerformance));
document.getElementById("notices").addEventListener("click", navClick(showNotices));
document.getElementById("defaults").addEventListener("click", navClick(showDefaults));
document.getElementById("players").addEventListener("click", navClick(showPlayers));
document.getElementById("ports").addEventListener("click", navClick(showPorts));
Array.prototype.forEach.call(document.querySelectorAll("#lang button"), function (b?: any) { b.addEventListener("click", function () {
  // The screenshot mode is in English: asking for French leaves it.
  if (b.getAttribute("data-lang") === "fr" && document.documentElement.classList.contains("private")) setPrivate(false);
  setLang(b.getAttribute("data-lang"));
}); });
/**
 * Whether the console is set for a screenshot: the ids of the players are painted over and the page is in English. Kept by the browser, so a reload does not show them again; the language
 * the page was in comes back when it is turned off.
 */
function setPrivate(on?: any) {
  var was = document.documentElement.classList.contains("private");
  try {
    var kept = "gameport-console-lang-before";
    if (on && !was && localStorage.getItem("gameport-console-private") !== "1") localStorage.setItem(kept, LANG);
    if (on && LANG !== "en") setLang("en");
    if (!on && was && localStorage.getItem(kept)) { setLang(localStorage.getItem(kept)); localStorage.removeItem(kept); }
  } catch (e) {}
  document.documentElement.classList.toggle("private", on);
  document.getElementById("privacy").setAttribute("aria-pressed", String(on));
  try { localStorage.setItem("gameport-console-private", on ? "1" : "0"); } catch (e) {}
}
document.getElementById("privacy").addEventListener("click", function () { setPrivate(!document.documentElement.classList.contains("private")); });

// The column of games sits under the banner, whose height changes when its buttons wrap on a narrow window.
(function () {
  var banner: any = document.querySelector(".banner");
  var measure = function () { document.documentElement.style.setProperty("--banner-h", banner.offsetHeight + "px"); };
  measure();
  if (window.ResizeObserver) new ResizeObserver(measure).observe(banner); else window.addEventListener("resize", measure);
})();
document.getElementById("brand").addEventListener("click", function (event?: any) { event.preventDefault(); showHome(); });
document.getElementById("mine").addEventListener("click", function () {
  // With no list yet the button reads it from Steam, rather than doing nothing.
  if (!Object.keys(mineSet).length) { steamSync(); return; }
  // Three states in a row: all the games, only mine, only the ones that are not mine.
  if (state.mine) { state.mine = false; state.notMine = true; } else if (state.notMine) state.notMine = false; else state.mine = true;
  drawGames();
});
(function () {
  setMine(readMine());
  loadFilters();
  if (!Object.keys(mineSet).length) { state.mine = false; state.notMine = false; }
  document.getElementById("steam-sync").addEventListener("click", steamSync);
})();
Array.prototype.forEach.call(document.querySelectorAll("#kind button"), function (b?: any) {
  b.addEventListener("click", function () {
    state.kind = b.getAttribute("data-kind");
    drawGames();
  });
});
Array.prototype.forEach.call(document.querySelectorAll("#avail button"), function (b?: any) {
  b.addEventListener("click", function () { state.avail = b.getAttribute("data-avail"); drawGames(); });
});
Array.prototype.forEach.call(document.querySelectorAll("#deal button"), function (b?: any) {
  b.addEventListener("click", function () { state.deal = b.getAttribute("data-deal"); settlePrice(); drawGames(); });
});
startPriceFilter();
document.getElementById("adult").addEventListener("click", function () {
  // Three states in a row: all the games, none of the adult ones, only the adult ones.
  if (state.hideAdult) { state.hideAdult = false; state.onlyAdult = true; } else if (state.onlyAdult) state.onlyAdult = false; else state.hideAdult = true;
  drawGames();
});
document.getElementById("demos").addEventListener("click", function () {
  // Three states in a row: all the games, only the demos, no demo.
  if (state.onlyDemos) { state.onlyDemos = false; state.hideDemos = true; } else if (state.hideDemos) state.hideDemos = false; else state.onlyDemos = true;
  settlePrice();
  drawGames();
});
document.getElementById("only").addEventListener("click", function () {
  // Three states in a row: all the games, only those with votes, only those without.
  if (state.onlyVoted) { state.onlyVoted = false; state.noVotes = true; } else if (state.noVotes) state.noVotes = false; else state.onlyVoted = true;
  drawGames();
});

// What each game costs now, in one small file of the catalog: a game on sale gets a tag on its row. Without it the list is just as it was.
fetch(PRICES + "/now/fr.json").then(function (r?: any) { return r.json(); }).then(function (data?: any) { state.prices = data.prices || {}; state.priceCurrency = data.currency || "EUR"; if (state.ready) drawGames(); }).catch(function () {});
// The games whose price now is the lowest their history shows: they get the flame. A file the catalog has not written yet leaves them without.
fetch(PRICES + "/lowest/fr.json").then(function (r?: any) { return r.ok ? r.json() : { apps: [] }; }).then(function (data?: any) { state.lowest = {}; (data.apps || []).forEach(function (id?: any) { state.lowest[id] = true; }); if (state.ready) drawGames(); }).catch(function () {});
fetch(CATALOG).then(function (r?: any) { return r.json(); }).then(function (data?: any) {
  state.games = data.apps.slice().sort(function (a?: any, b?: any) { return a.name.localeCompare(b.name); });
  drawMineCount(Object.keys(mineSet).length);
  // The address says what to open: /console/prod/1125240 a game in production, /console/test/reports or /reasons a page, ?voted only the games with votes.
  // The old addresses (#1125240/prod, #reports, #voted) still open the same thing, and are rewritten.
  var route = location.pathname.match(/^\/console\/(test|prod)(?:\/(\d+|reports|reasons|incompatible|notices|defaults|players|performance|ports|port\/[a-z0-9][a-z0-9-]{1,40}|player\/[0-9a-f]{12}|version\/\d{1,3}\.\d{1,3}\.\d{1,3}(?:-alpha\.\d{1,5})?|device\/[\w%.\-:]{1,80}))?\/?$/);
  var env = route ? route[1] : "test";
  var section = route ? route[2] : null;
  var old = location.hash.match(/^#(?:(\d+)|(reports))(\/prod)?$/);
  if (!route && old) { env = old[3] ? "prod" : "test"; section = old[1] || old[2]; }
  if (location.search === "?voted" || location.hash === "#voted") { state.onlyVoted = true; document.getElementById("only").setAttribute("aria-pressed", "true"); }
  setEnv(env);
  if (section === "reports") showLatestReports();
  else if (section === "reasons") showReasons();
  else if (section === "incompatible") showIncompatible();
  else if (section === "notices") showNotices();
  else if (section === "defaults") showDefaults();
  else if (section === "performance") showPerformance();
  else if (section === "players") showPlayers();
  else if (section === "ports") showPorts();
  else if (section && section.indexOf("port/") === 0) showPort(section.slice(5));
  else if (!section) showHome();
  else if (section && section.indexOf("player/") === 0) showPlayer(section.slice(7));
  else if (section && section.indexOf("version/") === 0) showGroup("version", section.slice(8));
  else if (section && section.indexOf("device/") === 0) showGroup("device", decodeURIComponent(section.slice(7)));
  else if (section) {
    var id = Number(section);
    var found = state.games.filter(function (g?: any) { return g.appid === id; })[0];
    if (!found) { found = { appid: id, name: "App " + id, vr: false, installable: true, extra: true }; state.extra[id] = found; resolveName(found); }
    state.current = found; state.view = "game"; drawGames(); loadVotes();
  }
  state.ready = true;
  history.replaceState(null, "", "/console/" + state.env + (section ? "/" + section : "") + (state.onlyVoted ? "?voted" : ""));
}).catch(function () { toast("The catalog could not be read", true); setEnv("test"); });
window.addEventListener("popstate", function () { location.reload(); });
setLang(LANG);
setPrivate((function () { try { return localStorage.getItem("gameport-console-private") === "1"; } catch (e) { return false; } })());

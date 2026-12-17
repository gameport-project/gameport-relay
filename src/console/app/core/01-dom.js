function el(tag, attrs, children) {
  var node = document.createElement(tag);
  Object.keys(attrs || {}).forEach(function (k) {
    if (k === "text") node.textContent = attrs[k];
    else if (k === "class") node.className = attrs[k];
    else if (k.slice(0, 2) === "on") node.addEventListener(k.slice(2), attrs[k]);
    else node.setAttribute(k, attrs[k]);
  });
  (children || []).forEach(function (c) { if (c) node.appendChild(c); });
  return node;
}

function toast(text, bad) {
  var t = document.getElementById("toast");
  t.textContent = text;
  t.className = "toast show" + (bad ? " bad" : "");
  setTimeout(function () { t.className = "toast"; }, 2600);
}

function call(path, message) {
  var options = message === undefined
    ? { credentials: "same-origin" }
    : { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json", "x-gameport-console": "1" }, body: JSON.stringify(Object.assign({ env: state.env }, message)) };
  return fetch(path, options).then(function (r) {
    return r.json().then(function (data) {
      if (!r.ok) throw new Error(data.error || "error " + r.status);
      return data;
    });
  });
}

/** Every change in production asks first, with what it is about. */
function confirmWrite(text) {
  return state.env !== "prod" || window.confirm("PRODUCTION\n\n" + text + "\n\nThis changes the real votes at once.");
}

/** Removing reports cannot be undone, in production or in the test set: it always asks first, with what it is about. */
function confirmRemoval(text) {
  return window.confirm((state.env === "prod" ? "PRODUCTION\n\n" : "") + text + "\n\nThis cannot be undone.");
}

var NAV_PATHS = { latest: "/reports", players: "/players", incompatible: "/incompatible", notices: "/notices", defaults: "/defaults" };

/** A click on a link of the bar opens the page here; with a key held or the middle button, the browser opens the link as it does for any link. */
function navClick(show) {
  return function (event) {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    show();
  };
}

function setEnv(env) {
  state.env = env;
  document.getElementById("brand").setAttribute("href", "/console/" + env);
  // The links of the bar open their page in a new tab from the context menu, so they point to the page of the set that is shown.
  Object.keys(NAV_PATHS).forEach(function (id) { document.getElementById(id).setAttribute("href", "/console/" + env + NAV_PATHS[id]); });
  syncUrl();
  document.body.className = env;
  document.getElementById("b-test").setAttribute("aria-pressed", String(env === "test"));
  document.getElementById("b-prod").setAttribute("aria-pressed", String(env === "prod"));
  loadWaiting();
  loadPerfRefs();
  loadIncompatible();
  loadDefaults();
  loadNotices();
  loadCounts().then(function () {
    drawGames();
    if (state.view === "reports") showLatestReports();
    else if (state.view === "defaults") showDefaults();
    else if (state.view === "performance") showPerformance();
    else if (state.view === "notices") showNotices();
    else if (state.view === "players") showPlayers();
    else if (state.view === "home") showHome();
    else if (state.view === "player" && state.playerId) showPlayer(state.playerId);
    else if (state.view === "group" && state.groupKind) showGroup(state.groupKind, state.groupValue);
    else if (state.current) loadVotes();
  });
}


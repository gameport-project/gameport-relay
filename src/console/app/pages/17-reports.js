/** The cover of a game before its name in a list, or an empty place when it has none. */
function gameCover(g) {
  return g.cover ? el("img", { src: g.cover, alt: "", loading: "lazy" }) : el("span", { class: "ac-mark" });
}

/**
 * The list drawn under a search field (a native list cannot show a picture). A line is { value, mark }: [mark] makes the node drawn before the text, or is null.
 * [onChoose] gets the line clicked or taken with Enter. The arrows move, Escape closes. With [enterTakesFirst], Enter takes the first line when none is lit.
 */
function listMenu(onChoose, enterTakesFirst) {
  var node = el("div", { class: "ac-menu", hidden: "" });
  var lines = [];
  var buttons = [];
  var active = -1;
  function close() { node.hidden = true; active = -1; }
  /** Draws [next]; [empty] is said when there is no line, and without it the list stays closed. */
  function show(next, empty) {
    lines = next;
    active = -1;
    node.textContent = "";
    buttons = lines.map(function (line) {
      var button = el("button", { type: "button", class: "ac-item", tabindex: "-1", onmousedown: function (event) { event.preventDefault(); onChoose(line); } },
        [line.mark ? line.mark() : null, el("span", { class: "ac-text", text: line.value })]);
      node.appendChild(button);
      return button;
    });
    if (!lines.length && empty) node.appendChild(el("p", { class: "muted dev-none", text: empty }));
    node.hidden = !lines.length && !empty;
  }
  /** The keys of the field; [reopen] draws the list again when an arrow finds it closed. */
  function key(event, reopen) {
    if (event.key === "Escape") close();
    else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      if (node.hidden) reopen();
      if (!buttons.length) return;
      event.preventDefault();
      active = (active + (event.key === "ArrowDown" ? 1 : -1) + buttons.length) % buttons.length;
      buttons.forEach(function (button, i) { button.classList.toggle("active", i === active); });
      buttons[active].scrollIntoView({ block: "nearest" });
    } else if (event.key === "Enter") {
      var at = active >= 0 ? active : enterTakesFirst && !node.hidden ? 0 : -1;
      if (at >= 0 && lines[at]) { event.preventDefault(); onChoose(lines[at]); }
    }
  }
  return { node: node, show: show, close: close, key: key };
}

/**
 * A search field that completes from [options], read when the list opens; typing filters them. What is typed stays a value: [onPick] gets what the field holds, at every change.
 */
function completer(placeholder, options, onPick) {
  var input = el("input", { type: "search", class: "field", placeholder: placeholder, "aria-label": placeholder, autocomplete: "off" });
  var menu = listMenu(function (line) { input.value = line.value; menu.close(); onPick(line.value); });
  function open() {
    var typed = input.value.trim().toLowerCase();
    menu.show(options().filter(function (o) { return !typed || o.value.toLowerCase().indexOf(typed) >= 0; }).slice(0, 60));
  }
  input.addEventListener("input", function () { onPick(input.value); open(); });
  input.addEventListener("focus", open);
  input.addEventListener("blur", menu.close);
  input.addEventListener("keydown", function (event) { menu.key(event, open); });
  return el("div", { class: "ac" }, [input, menu.node]);
}

/**
 * The reports by device model, as bars: one yellow bar per model, as high as the number of its reports still to handle, with "N of M" above it (N to handle, M in all). The model with the
 * most to handle comes first.
 */
function reportsByModel(rows, deviceOf) {
  var models = Object.create(null);
  rows.forEach(function (r) {
    var name = deviceOf(r) || "Unknown";
    var m = models[name] || (models[name] = { name: name, total: 0, waiting: 0 });
    m.total++;
    if (!r.handled) m.waiting++;
  });
  var list = Object.keys(models).map(function (k) { return models[k]; }).sort(function (a, b) { return b.waiting - a.waiting || b.total - a.total || a.name.localeCompare(b.name); });
  if (!list.length) return el("div");
  var box = el("div", { class: "panel rep-card" });
  var tallest = Math.max.apply(null, list.map(function (m) { return m.waiting; })) || 1;
  var room = 90;
  // The policy of the page refuses a style attribute written as text: the height goes through the style object.
  var sized = function (node, height) { node.style.height = height + "px"; return node; };
  // One bar by model: what is still to handle, written "10 of 27" (of all its reports).
  var chart = el("div", { class: "rep-chart", role: "img", "aria-label": L("Reports still to handle by device model", "Rapports à traiter par modèle d'appareil") });
  list.forEach(function (m) {
    var high = m.waiting ? Math.max(4, Math.round(m.waiting / tallest * room)) : 0;
    chart.appendChild(el("div", { class: "rep-col", title: m.name + ": " + m.waiting + L(" of ", " sur ") + m.total + L(" reports to handle", " rapports à traiter") }, [
      el("div", { class: "rep-nums" }, [el("span", { class: "todo-n", text: String(m.waiting) }), document.createTextNode(L(" of ", " sur ") + m.total)]),
      sized(el("div", { class: "rep-bar wait" }), high),
      el("div", { class: "rep-name", text: m.name }),
    ]));
  });
  box.appendChild(chart);
  return box;
}

/**
 * The page of all the reports and libraries. Every one is loaded (200 at a time), then filtered here: by game, by player and by device (each a field that completes from the values that
 * have a report, nothing else), and by age. A column of check boxes picks lines, and the bar above the table downloads or deletes what is picked.
 */
function showLatestReports() {
  state.current = null;
  state.view = "reports";
  var mine = ++reportsAsked;
  drawGames();
  var panel = document.getElementById("detail");
  panel.textContent = "";
  panel.appendChild(el("h2", { text: "Reports (" + (state.env === "prod" ? "production" : "test") + ")" }));
  var all = [];
  var filter = { game: "", player: "", device: "", age: "", kind: "" };
  var selected = {};
  var keyOf = function (r) { return r.kind + ":" + r.id; };
  var gameOf = function (r) {
    var g = allGames().filter(function (x) { return x.appid === r.appId; })[0];
    if (!g) { g = { appid: r.appId, name: "App " + r.appId, vr: false, installable: true, extra: true }; state.extra[r.appId] = g; resolveName(g); }
    return g;
  };
  var playerOf = function (r) { return r.label || r.voter; };
  var deviceOf = function (r) { return r.deviceName || r.model || r.codename || r.device; };
  var has = function (text, typed) { return !typed || String(text || "").toLowerCase().indexOf(typed.toLowerCase()) >= 0; };
  var visible = function () {
    var cutoff = filter.age ? new Date(Date.now() - Number(filter.age) * 86400000).toISOString().slice(0, 10) : "";
    return all.filter(function (r) {
      return has(gameOf(r).name, filter.game) && has(playerOf(r) + " " + r.voter, filter.player)
        && has([r.deviceName, r.model, r.codename, r.device].join(" "), filter.device) && (!cutoff || r.updated < cutoff) && (!filter.kind || r.kind === filter.kind);
    });
  };
  var picked = function () { return all.filter(function (r) { return selected[keyOf(r)]; }); };

  // Each field completes from what has a report: the games with their cover, the players with a Discord name first (with the mark of Discord), the devices.
  var pick = function (name) { return function (value) { filter[name] = value.trim(); selected = {}; drawTable(); }; };
  var gameOptions = function () {
    var seen = {};
    var games = [];
    all.forEach(function (r) { var g = gameOf(r); if (!seen[g.appid]) { seen[g.appid] = true; games.push(g); } });
    return games.sort(function (x, y) { return x.name.localeCompare(y.name); }).map(function (g) {
      return { value: g.name, mark: function () { return gameCover(g); } };
    });
  };
  var playerOptions = function () {
    var named = {};
    var plain = {};
    all.forEach(function (r) { if (r.label) named[r.label] = true; else plain[r.voter] = true; });
    var sorted = function (set) { return Object.keys(set).sort(function (x, y) { return x.localeCompare(y); }); };
    return sorted(named).map(function (name) { return { value: name, mark: function () { return el("span", { class: "ac-mark" }, [discordIcon(16)]); } }; })
      .concat(sorted(plain).map(function (hash) { return { value: hash, mark: null }; }));
  };
  var deviceOptions = function () {
    var seen = {};
    all.forEach(function (r) { var name = deviceOf(r); if (name) seen[name] = true; });
    return Object.keys(seen).sort(function (x, y) { return x.localeCompare(y); }).map(function (name) { return { value: name, mark: null }; });
  };
  var age = el("select", { class: "field", "aria-label": "Age", onchange: function (event) { filter.age = event.target.value; selected = {}; drawTable(); } }, [
    el("option", { value: "", text: "Any age" }), el("option", { value: "7", text: "Older than 1 week" }),
    el("option", { value: "14", text: "Older than 2 weeks" }), el("option", { value: "30", text: "Older than 1 month" }),
  ]);
  var kind = el("select", { class: "field", "aria-label": "Type", onchange: function (event) { filter.kind = event.target.value; selected = {}; drawTable(); } }, [
    el("option", { value: "", text: "All types" }), el("option", { value: "report", text: "Reports only" }), el("option", { value: "libraries", text: "Libraries only" }),
  ]);
  var count = el("span", { class: "count" });
  var filters = el("div", { class: "filters" }, [
    completer("Search a game", gameOptions, pick("game")), completer("Search a player", playerOptions, pick("player")), completer("Search a device", deviceOptions, pick("device")),
    kind, age, count,
  ]);
  var selbar = el("div", { class: "selbar" });
  var holder = el("div");
  var chartHolder = el("div");
  panel.appendChild(chartHolder);
  panel.appendChild(filters);
  panel.appendChild(selbar);
  panel.appendChild(holder);

  var downloadPicked = function () {
    // One download after the other: a browser asks once to allow several, and refuses a burst.
    picked().forEach(function (r, i) {
      setTimeout(function () {
        var link = el("a", { href: "/console/api/report?env=" + state.env + "&kind=" + r.kind + "&id=" + r.id, download: "gameport-" + (r.kind === "libraries" ? "libraries" : "report") + "-" + r.appId + "-" + r.id + ".zip" });
        document.body.appendChild(link);
        link.click();
        link.remove();
      }, i * 400);
    });
    // The relay handles each report it gives: the list is drawn again once the last one is taken.
    setTimeout(function () { selected = {}; loadWaiting(); fetchAll(); }, picked().length * 400 + 1500);
  };
  var removePicked = function () {
    var rows = picked();
    if (!rows.length || !confirmRemoval("Delete " + rows.length + " selected report(s) and libraries?")) return;
    rows.reduce(function (chain, r) { return chain.then(function () { return call("/console/api/report-remove", { id: r.id, kind: r.kind }); }); }, Promise.resolve())
      .then(function () { toast("Deleted " + rows.length); })
      .catch(function (e) { toast(e.message, true); })
      .then(function () { selected = {}; loadWaiting(); fetchAll(); });
  };
  var markPicked = function (handled) {
    var rows = picked().filter(function (r) { return handled ? !r.handled : !!r.handled; });
    if (!rows.length) { toast(handled ? "Already handled" : "Nothing to reopen"); return; }
    rows.reduce(function (chain, r) { return chain.then(function () { return call("/console/api/report-handled", { id: r.id, kind: r.kind, handled: handled }); }); }, Promise.resolve())
      .then(function () { toast(handled ? "Marked handled" : "Back to waiting"); })
      .catch(function (e) { toast(e.message, true); })
      .then(function () { loadWaiting(); fetchAll(); });
  };
  var drawBar = function () {
    var n = picked().length;
    selbar.textContent = "";
    selbar.appendChild(el("span", { class: "count", text: n + " selected" }));
    var buttons = [
      iconButton(ICON_DOWNLOAD, "Download selection", "fill", downloadPicked),
      iconButton(ICON_HANDLED, "Mark selection handled", "", function () { markPicked(true); }),
      iconButton(ICON_REOPEN, "Reopen selection", "", function () { markPicked(false); }),
      iconButton(ICON_TRASH, "Delete selection", "danger", removePicked),
    ];
    buttons.forEach(function (button) { button.disabled = !n; selbar.appendChild(button); });
  };
  var drawTable = function () {
    var rows = visible();
    count.textContent = "Showing " + rows.length + " of " + all.length;
    chartHolder.textContent = "";
    chartHolder.appendChild(reportsByModel(rows, deviceOf));
    holder.textContent = "";
    var selection = {
      keys: selected,
      toggle: function (key, on) { if (on) selected[key] = true; else delete selected[key]; drawBar(); },
      toggleAll: function (on) {
        rows.forEach(function (r) { if (on) selected[keyOf(r)] = true; else delete selected[keyOf(r)]; });
        Array.prototype.forEach.call(holder.querySelectorAll("input.row-check"), function (box) { box.checked = on; });
        drawBar();
      },
    };
    holder.appendChild(rows.length ? reportsTable(rows, true, fetchAll, false, selection) : el("p", { class: "muted", text: "No report." }));
    drawBar();
  };
  var fetchAll = function () {
    var list = [];
    var next = function (offset) {
      return call("/console/api/reports?env=" + state.env + "&limit=200&offset=" + offset).then(function (data) {
        list = list.concat(data.reports);
        return data.hasMore && data.reports.length ? next(list.length) : null;
      });
    };
    return next(0).then(function () {
      // Only the last request draws: a switch of environment, or a second click, must not add a second table.
      if (mine !== reportsAsked || state.view !== "reports") return;
      all = list;
      drawTable();
    }).catch(function (e) { toast(e.message, true); });
  };
  drawBar();
  fetchAll();
}


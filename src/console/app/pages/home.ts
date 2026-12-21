/** The sum of one field over the days of [list] from index [from] (included) to [to] (excluded), counted from the end when negative. */
function sumOf(list?: any, field?: any, from?: any, to?: any) {
  return list.slice(from, to).reduce(function (total?: any, row?: any) { return total + row[field]; }, 0);
}

/** A number with how it moved against the period before: "+4" or "-2" in the colour of the move, nothing when both are zero. */
function deltaNote(now?: any, before?: any, label?: any) {
  var tail = label ? " " + label : "";
  if (!now && !before) return el("span", { class: "muted", text: label || "–" });
  var diff = now - before;
  return el("span", { class: diff > 0 ? "up" : diff < 0 ? "down" : "muted", text: (diff > 0 ? "▲ +" : diff < 0 ? "▼ " : "= ") + diff + tail });
}

/** "1 answer", "2 answers". */
function answersText(n?: any) { return N(n, "answer", "answers", "réponse", "réponses"); }

/** The kind of device a console name stands for when the app did not say the model ("quest", "pico"): shown with a note, linked under its own name. */
function deviceShown(name?: any) { return /^[a-z]+$/.test(name) ? name.charAt(0).toUpperCase() + name.slice(1) + L(" (model not sent)", " (modèle non envoyé)") : name; }

/** The games the catalog says became installable on Android in [from, to) (days written YYYY-MM-DD; a missing bound is open). */
function newGamesBetween(from?: any, to?: any) {
  return state.games.filter(function (g?: any) { return g.androidSince && (!from || g.androidSince >= from) && (!to || g.androidSince < to); });
}

/**
 * A line chart of the number of games that work, work offline only and do not work, day by day, drawn from attributes only. A fourth line, dashed and purple, counts the games where at
 * least one player's last answer is "it works, but not the controls": not a kind of game, those games are also counted in one of the three others.
 */
var EVOLUTION_KEYS = ["works", "offline_only", "fails", "works_controls"];
function evolutionChart(series?: any) {
  var width = 640, height = 190, left = 30, right = 8, top = 8, bottom = 22;
  var max = 1;
  series.forEach(function (d?: any) { max = Math.max(max, d.works, d.offline_only, d.fails, d.works_controls || 0); });
  var svg = svgNode("svg", { viewBox: "0 0 " + width + " " + height, class: "evo", role: "img", "aria-label": L("Games that work or not, day by day, and those with a controls problem", "Jeux qui marchent ou non, jour par jour, et ceux avec un souci de commandes") });
  [0, 0.5, 1].forEach(function (f?: any) {
    var y = top + (1 - f) * (height - top - bottom);
    svg.appendChild(svgNode("line", { x1: String(left), x2: String(width - right), y1: String(y), y2: String(y), class: "axis" }));
    var label = svgNode("text", { x: "0", y: String(y + 3), class: "axis-text" });
    label.textContent = String(Math.round(max * f));
    svg.appendChild(label);
  });
  EVOLUTION_KEYS.forEach(function (key?: any) {
    var points = series.map(function (d?: any, i?: any) {
      var x = left + (series.length === 1 ? 0 : (i * (width - left - right)) / (series.length - 1));
      var y = top + (1 - (d[key] || 0) / max) * (height - top - bottom);
      return x.toFixed(1) + "," + y.toFixed(1);
    }).join(" ");
    svg.appendChild(svgNode("polyline", { points: points, class: "line-" + key, "stroke-linejoin": "round", "stroke-linecap": "round" }));
  });
  // One column per day, over the whole height: the pointer on it shows the day and the three counts in the popover, and a dot marks each line at that day.
  var step = series.length > 1 ? (width - left - right) / (series.length - 1) : width - left - right;
  var names = LANG === "fr" ? { works: "Marchent", offline_only: "Marchent hors ligne seulement", fails: "Ne marchent pas", works_controls: "Dont avec un souci de commandes" } : { works: "Work", offline_only: "Work offline only", fails: "Do not work", works_controls: "Of them, with a controls problem" };
  series.forEach(function (d?: any, i?: any) {
    var x = left + (series.length === 1 ? 0 : i * step);
    // The share is of the games counted that day (the three counts together).
    var dayTotal = d.works + d.offline_only + d.fails;
    var countLine = function (name?: any, count?: any, total?: any) { return name + " : " + count + " (" + (total ? Math.round((count / total) * 100) : 0) + (LANG === "fr" ? " %)" : "%)"); };
    var day = svgNode("g", { class: "evo-day", tabindex: "0", "data-tip-tones": ",works,offline_only,fails,works_controls", "data-tip": formatDay(d.day) + "\n" + countLine(names.works, d.works, dayTotal) + "\n" + countLine(names.offline_only, d.offline_only, dayTotal) + "\n" + countLine(names.fails, d.fails, dayTotal) + "\n" + countLine(names.works_controls, d.works_controls || 0, d.works) });
    var from = Math.max(left, x - step / 2), to = Math.min(width - right, x + step / 2);
    day.appendChild(svgNode("rect", { x: from.toFixed(1), y: String(top), width: Math.max(1, to - from).toFixed(1), height: String(height - top - bottom), class: "evo-hit" }));
    EVOLUTION_KEYS.forEach(function (key?: any) {
      var y = top + (1 - (d[key] || 0) / max) * (height - top - bottom);
      day.appendChild(svgNode("circle", { cx: x.toFixed(1), cy: y.toFixed(1), r: "3.5", class: "evo-dot dot-pt-" + key }));
    });
    svg.appendChild(day);
  });
  [0, series.length - 1].forEach(function (i?: any, n?: any) {
    var t = svgNode("text", { x: String(n ? width - right : left), y: String(height - 5), class: "axis-text", "text-anchor": n ? "end" : "start" });
    t.textContent = series[i] ? formatDay(series[i].day) : "";
    svg.appendChild(t);
  });
  return svg;
}

/** The alert of the home: the headsets that answered with a model code nobody has named yet, with what they are shown as meanwhile. */
function unnamedCard(list?: any) {
  var head = el("thead", {}, [el("tr", {}, ["Model", "Codename", "Shown as", "The headset says", "Players", "Answers"].map(function (h?: any) { return el("th", { text: h }); }))]);
  var body = el("tbody", {}, list.map(function (d?: any) {
    return el("tr", {}, [el("td", {}, [el("code", { text: d.model })]), el("td", {}, [el("code", { text: d.codename || "–" })]), el("td", {}, [deviceLink({ deviceName: d.shown }, d.shown)]), el("td", { text: d.declared || "–" }), el("td", { text: String(d.players) }), el("td", { text: String(d.answers) })]);
  }));
  return el("section", { class: "gcard home-alert" }, [
    el("h2", {}, [iconSvg(ICON_WARN, 18, "ico-warn"), document.createTextNode(L("Headsets without a real name (", "Casques sans vrai nom (") + list.length + ")")]),
    el("p", { class: "muted bars-sum", text: "Their model code is not in the list of headsets: the name shown is guessed from the codename, or is the raw code. A code leaves this card once it is named." }),
    el("div", { class: "scroll" }, [el("table", { class: "rank" }, [head, body])]),
  ]);
}

/** The home: what the last days look like, and how the games, the players, the versions and the devices stand. */
function showHome() {
  state.current = null;
  state.view = "home";
  state.playerId = null;
  var mine = ++homeAsked;
  drawGames();
  var panel = document.getElementById("detail");
  panel.textContent = "";
  var head = el("div", { class: "home-head" }, [el("h2", { text: L("Overview", "Vue d'ensemble") + " (" + (state.env === "prod" ? "production" : "test") + ")" })]);
  panel.appendChild(head);
  call("/console/api/home?env=" + state.env).then(function (data?: any) {
    if (mine !== homeAsked || state.view !== "home") return;
    var daily = data.daily;
    var n = daily.length;
    var day = function (back?: any) { return daily[n - 1 - back].day; };
    // The periods are the last days, not the calendar: today, the last 7 days and the last 31, each against the period of the same length just before it.
    var periods = [["Today", 1], ["7 days", 7], ["31 days", 31]];
    var count = function (field?: any, length?: any) {
      return [sumOf(daily, field, n - length, n), sumOf(daily, field, n - 2 * length, n - length)];
    };
    var fresh = function (length?: any) {
      return [newGamesBetween(daily[n - length].day, null).length, newGamesBetween(daily[n - 2 * length].day, daily[n - length].day).length];
    };
    var rows: any[] = [["Answers", function (len?: any) { return count("answers", len); }], ["New players", function (len?: any) { return count("newPlayers", len); }], ["Reports received", function (len?: any) { return count("reports", len); }], ["New games", fresh]];
    var hero = el("div", { class: "hero-stats" });
    var heroVersions = data.versions.filter(function (v?: any) { return versionParts(v.app); }).sort(function (x?: any, y?: any) { return byVersion(y.app, x.app); });
    var heroTotal = data.versions.reduce(function (t?: any, v?: any) { return t + v.players; }, 0);
    // The four tiles follow the period picked at the top (7 days, 14 days or a month), each against the period of the same length just before it.
    var periodPick = state.homePeriod || 7;
    var paintPeriod = function () {};
    var paintHero = function () {
      hero.textContent = "";
      var span = periodPick === 31 ? L("month", "mois") : periodPick + L(" days", " jours");
      var before = periodPick === 31 ? L("vs the month before", "par rapport au mois d'avant") : L("vs the " + periodPick + " days before", "par rapport aux " + periodPick + " jours d'avant");
      [["Answers", rows[0][1](periodPick)], ["New players", rows[1][1](periodPick)], ["New games", rows[3][1](periodPick)]].forEach(function (t?: any) {
        hero.appendChild(el("div", { class: "stat" }, [el("small", { text: t[0] }), el("span", { class: "stat-span", text: span }), el("b", { text: String(t[1][0]) }), deltaNote(t[1][0], t[1][1], before)]));
      });
      hero.appendChild(el("div", { class: "stat" }, [el("small", { text: "Reports to handle" }), el("span", { class: "stat-span", text: "now" }), el("b", { text: String(data.waiting) }), el("span", { class: "muted", text: rows[2][1](periodPick)[0] + (periodPick === 31 ? L(" received in the month", " reçus ce mois") : L(" received in the " + periodPick + " days", " reçus en " + periodPick + " jours")) })]));
      if (data.controllers && data.controllers.players) hero.appendChild(el("div", { class: "stat" }, [el("small", { text: "Controller feedback" }), el("span", { class: "stat-span", text: "all time" }), el("b", { text: String(data.controllers.players) }), el("div", { class: "muted", text: (data.controllers.players === 1 ? L("player", "joueur") : L("players", "joueurs")) + L(" on ", " sur ") + N(data.controllers.games, "game", "games", "jeu", "jeux") }), el("div", { class: "muted", text: L("Automatic mapping ", "Mapping automatique ") + data.controllers.auto + L(" · chosen ", " · choisi ") + data.controllers.chosen })]));
      if (heroVersions.length && heroTotal) hero.appendChild(el("div", { class: "stat" }, [el("small", { text: "On the newest version" }), el("span", { class: "stat-span", text: "last 31 days" }), el("b", { text: Math.round((heroVersions[0].players * 100) / heroTotal) + " %" }), el("span", { class: "muted", text: heroVersions[0].players + L(" of " + heroTotal + " players on ", " joueurs sur " + heroTotal + " sont sur ") + heroVersions[0].app })]));
    };
    var pick = el("div", { class: "seg-fine", role: "group", "aria-label": "Period" });
    [[7, "7 days"], [14, "14 days"], [31, "1 month"]].forEach(function (choice?: any) {
      pick.appendChild(el("button", { type: "button", text: choice[1], "aria-pressed": String(periodPick === choice[0]), onclick: function () {
        periodPick = choice[0];
        state.homePeriod = choice[0];
        Array.prototype.forEach.call(pick.children, function (b?: any, i?: any) { b.setAttribute("aria-pressed", String([7, 14, 31][i] === periodPick)); });
        paintHero();
        paintPeriod();
      } }));
    });
    head.appendChild(pick);
    // The test set can be given a copy of what production holds, to try the console on real figures. Only there, and it only adds.
    if (state.env === "test") head.appendChild(textButton(ICON_DOWNLOAD, "Copy the production data", "", function () {
      if (!window.confirm(L("Add to the test set a copy of everything production holds (votes, mappings, measures, messages, settings; not the reports). Nothing of the test set is removed.", "Ajouter au jeu de test une copie de tout ce que contient la production (votes, mappings, mesures, messages, réglages ; pas les rapports). Rien du test n'est supprimé."))) return;
      call("/console/api/copy-to-test", { env: "test" }).then(function (done?: any) {
        var total = Object.keys(done.added).reduce(function (n?: any, key?: any) { return n + done.added[key]; }, 0);
        toast(L(total + " lines added", total + " lignes ajoutées") + (done.skipped.length ? L(", not copied: ", ", non copiées : ") + done.skipped.join(", ") : ""));
        showHome();
      }).catch(function (e?: any) { toast(e.message, true); });
    }));
    paintHero();
    if (data.unnamed && data.unnamed.length) panel.appendChild(unnamedCard(data.unnamed));
    panel.appendChild(hero);

    var table = el("table", { class: "stat-table" }, [el("thead", {}, [el("tr", {}, [el("th", { text: "" })].concat(periods.map(function (p?: any) { return el("th", { text: p[0] }); })))])]);
    var body = el("tbody");
    rows.forEach(function (row?: any) {
      body.appendChild(el("tr", {}, [el("td", { text: row[0] })].concat(periods.map(function (p?: any) {
        var v = row[1](p[1]);
        return el("td", {}, [el("b", { text: String(v[0]) }), el("small", {}, [deltaNote(v[0], v[1], "")])]);
      }))));
    });
    table.appendChild(body);

    var grid = el("div", { class: "home-grid" });
    grid.appendChild(card("Activity", [table, el("p", { class: "muted bars-sum", text: "Arrows: change against the period of the same length just before." })]));

    // The new games of the period picked at the top, newest first, each a link to its page: the card is drawn again when the period changes.
    var newBody = el("div");
    var newTitle = el("h2");
    var paintNew = function () {
      var since = daily[n - periodPick].day;
      var newest = newGamesBetween(since, null).sort(function (a?: any, b?: any) { return a.androidSince < b.androidSince ? 1 : -1; });
      newTitle.textContent = L("New games (", "Nouveaux jeux (") + newest.length + (periodPick === 31 ? L(" in the month)", " en 1 mois)") : L(" in " + periodPick + " days)", " en " + periodPick + " jours)"));
      newBody.textContent = "";
      if (!newest.length) { newBody.appendChild(el("p", { class: "muted", text: "No new game in this period." })); return; }
      var list = el("ul", { class: "new-list" });
      newest.forEach(function (g?: any) { list.appendChild(el("li", {}, [gameLink(g.appid), el("small", { class: "muted", text: "  " + formatDay(g.androidSince) })])); });
      newBody.appendChild(el("div", { class: "scroll-list" }, [list]));
    };
    grid.appendChild(el("section", { class: "gcard" }, [newTitle, newBody]));
    paintNew();
    paintPeriod = paintNew;

    // The games that work or not, day by day: all devices, or one picked in the list.
    var evoHost = el("div");
    var legendHost = el("div");
    var chosenDevice = "";
    var paintEvolution = function () {
      var series = chosenDevice ? data.evolutionByDevice[chosenDevice] : data.evolution;
      var last = series[series.length - 1];
      var first = series[0];
      evoHost.textContent = "";
      evoHost.appendChild(evolutionChart(series));
      legendHost.textContent = "";
      legendHost.appendChild(el("div", { class: "legend" }, [["works", "Work"], ["offline_only", "Work offline only"], ["fails", "Do not work"], ["works_controls", L("With a controls problem", "Avec un souci de commandes")]].map(function (k?: any) {
        var dot = el("i"); dot.setAttribute("class", "dot-" + k[0]);
        return el("span", {}, [dot, document.createTextNode(W(k[1]) + " " + (last[k[0]] || 0) + " "), deltaNote(last[k[0]] || 0, first[k[0]] || 0, L("in 31 days", "en 31 jours"))]);
      })));
    };
    var pickKeys = Object.keys(data.evolutionByDevice);
    var pickKinds = pickKeys.filter(function (k?: any) { return k.indexOf("kind:") === 0; });
    var pickModels = pickKeys.filter(function (k?: any) { return k.indexOf("kind:") !== 0; });
    var kindWord = function (k?: any) { var w = k.slice(5); return w.charAt(0).toUpperCase() + w.slice(1) + L(" (all models)", " (tous modèles)"); };
    var deviceSelect = el("select", { class: "device-pick", "aria-label": "Device" }, [el("option", { value: "", text: "All devices" })]
      .concat(pickKinds.map(function (k?: any) { return el("option", { value: k, text: kindWord(k) }); }))
      .concat(pickModels.map(function (name?: any) { return el("option", { value: name, text: deviceShown(name) }); })));
    deviceSelect.addEventListener("change", function () { chosenDevice = deviceSelect.value; paintEvolution(); });
    grid.appendChild(el("section", { class: "gcard wide" }, [
      el("div", { class: "gcard-head" }, [el("h2", { text: "Games that work or not, day by day" }), deviceSelect]),
      evoHost, legendHost,
      el("p", { class: "muted bars-sum", text: "Each game counts once, as the answer most of its answers give (a tie counts as not working). Only games with at least one answer are counted." }),
      el("p", { class: "muted bars-sum", text: L("Dashed purple line: the games where at least one player's last answer is \"it works, but not the controls\". Such an answer counts as working, so those games are also in one of the three other lines.", "Ligne violette en pointillés : les jeux où la dernière réponse d'au moins un joueur est « marche, mais pas les contrôles ». Une telle réponse compte comme qui marche, ces jeux sont donc aussi dans une des trois autres lignes.") }),
    ]));
    paintEvolution();

    var players = el("table", { class: "rank" }, [el("thead", {}, [el("tr", {}, ["Player", "Games", "Work / not", "Answers", "Reports"].map(function (h?: any) { return el("th", { text: h }); }))])]);
    var pbody = el("tbody");
    data.topPlayers.forEach(function (p?: any) {
      var who = el("div", { class: "who" }, [playerLink(p.voter, p.label, true, true)]);
      if (p.devices && p.devices.length) who.appendChild(el("div", { class: "who-dev" }, p.devices.slice(0, 3).map(function (name?: any) { return deviceLink({ deviceName: name }, deviceShown(name)); })));
      var parts = answerParts(p);
      pbody.appendChild(el("tr", {}, [el("td", {}, [who]), el("td", { text: String(p.games) }), el("td", { class: "split" }, [stackBar(parts, p.games)]), el("td", { text: String(p.answers) }), el("td", { text: String(p.reports) })]));
    });
    players.appendChild(pbody);
    grid.appendChild(card("Top players", [el("small", { class: "muted", text: "By different games answered, with how their games split and the devices they use" }), data.topPlayers.length ? players : el("p", { class: "muted", text: "No player yet." })]));

    // The games that work best and the games that fail the most: a line per game with a bar of how its answers split, the counts inside it, and no table lines.
    var gameBars = function (title?: any, level?: any, items?: any) {
      var box = el("div", { class: "gb" }, [el("small", { class: "top-head " + level, text: title })]);
      if (!items.length) box.appendChild(el("p", { class: "muted", text: "Nothing yet." }));
      items.forEach(function (g?: any) {
        var parts = answerParts(g);
        box.appendChild(el("div", { class: "gb-row" }, [gameLink(g.appId), stackBar(parts, g.answers), el("small", { class: "muted", text: answersText(g.answers) })]));
      });
      return box;
    };
    grid.appendChild(card("Top games", [gameBars("Work best", "ok", data.topGames.working), gameBars("Fail the most", "bad", data.topGames.failing)]));
    grid.appendChild(smoothnessCard(mine));

    var vcard = el("section", { class: "gcard wide" });
    grid.appendChild(vcard);
    var drawVersions = function () {
    var vwindow = state.versionWindow || 31;
    var vlist = (data.versionsByWindow || {})[vwindow] || data.versions;
    // The players by version of GamePort: the share of the players seen lately on each, newest first. One colour: the length of the bar is the only thing to read.
    var real = vlist.filter(function (v?: any) { return versionParts(v.app); }).sort(function (x?: any, y?: any) { return byVersion(y.app, x.app); });
    var other = vlist.filter(function (v?: any) { return !versionParts(v.app); });
    var allPlayers = vlist.reduce(function (t?: any, v?: any) { return t + v.players; }, 0);
    var percent = function (n?: any) { return allPlayers ? Math.round((n * 100) / allPlayers) + " %" : "0 %"; };
    var versions = el("div", { class: "vchart" });
    var biggest = 1;
    vlist.forEach(function (v?: any) { biggest = Math.max(biggest, v.players); });
    var newestApp = real.length ? real[0].app : null;
    var versionRow = function (v?: any) {
      var svg = svgNode("svg", { class: "bar", viewBox: "0 0 100 12", preserveAspectRatio: "none", role: "img", "aria-hidden": "true" });
      svg.appendChild(svgNode("rect", { x: "0", y: "0", width: "100", height: "12", class: "bar-track" }));
      svg.appendChild(svgNode("rect", { x: "0", y: "0", width: String(Math.max((v.players * 100) / biggest, 2)), height: "12", class: "bar-fill bar-accent" }));
      var name = el("span", {}, [versionLink(v.app)]);
      if (v.app === newestApp) name.appendChild(el("span", { class: "tag-latest", text: "NEWEST" }));
      return el("div", { class: "vrow ver-only" }, [name, svg, el("b", { text: String(v.players) }), el("small", { class: "muted", text: percent(v.players) + L(" of players", " des joueurs") })]);
    };
    // Sorted by the number of players or by the version, each way: a click on the sort already in use flips it.
    var vsort = state.versionSort || { by: "players", dir: "desc" };
    var sortButtons = el("div", { class: "seg-fine", role: "group", "aria-label": "Sort" });
    var paintVersions = function () {
      state.versionSort = vsort;
      // A line that is not a version number (added by hand) always comes last, whatever the sort.
      var numbered = vlist.filter(function (v?: any) { return versionParts(v.app); }).sort(function (x?: any, y?: any) {
        var order = vsort.by === "players" ? x.players - y.players || byVersion(x.app, y.app) : byVersion(x.app, y.app);
        return vsort.dir === "desc" ? -order : order;
      });
      var rows = numbered.concat(vlist.filter(function (v?: any) { return !versionParts(v.app); }));
      versions.textContent = "";
      rows.forEach(function (v?: any) { versions.appendChild(versionRow(v)); });
      sortButtons.textContent = "";
      [["version", "Version"], ["players", "Players"]].forEach(function (choice?: any) {
        var on = vsort.by === choice[0];
        sortButtons.appendChild(el("button", { type: "button", "aria-pressed": String(on), title: (choice[1] === "Players" ? L("Sort by players", "Trier par nombre de joueurs") : L("Sort by version", "Trier par version")), text: W(choice[1]) + (on ? (vsort.dir === "desc" ? " ▼" : " ▲") : ""), onclick: function () {
          vsort = on ? { by: vsort.by, dir: vsort.dir === "desc" ? "asc" : "desc" } : { by: choice[0], dir: "desc" };
          paintVersions();
        } }));
      });
    };
    paintVersions();
    var headline = real.length ? el("p", { class: "headline" }, [el("b", { text: percent(real[0].players) }), document.createTextNode(L(" of the players are on the newest version seen (", " des joueurs sont sur la version la plus récente vue (") + real[0].app + ")")]) : null;
        var windowPick = el("div", { class: "seg-fine", role: "group", "aria-label": "Period" });
    [[7, "7 days"], [14, "14 days"], [31, "1 month"]].forEach(function (choice?: any) {
      windowPick.appendChild(el("button", { type: "button", text: choice[1], "aria-pressed": String(vwindow === choice[0]), onclick: function () { state.versionWindow = choice[0]; drawVersions(); } }));
    });
    vcard.textContent = "";
    vcard.appendChild(el("h2", { text: "Players by version of GamePort" }));
    vcard.appendChild(el("small", { class: "muted", text: L("Seen in the last " + vwindow + " days, by the version of their last answer. Click a version for everything it sent.", "Vus ces " + vwindow + " derniers jours, selon la version de leur dernière réponse. Cliquer sur une version pour tout ce qu'elle a envoyé.") }));
    vcard.appendChild(el("div", { class: "sort-row" }, [windowPick]));
    vcard.appendChild(vlist.length ? el("div", {}, [headline, el("div", { class: "sort-row" }, [sortButtons]), versions]) : el("p", { class: "muted", text: "No player seen." }));
    };
    drawVersions();

    // The updates: of the players seen in the period picked at the top (a player not seen since may have stopped using GamePort), who were already there before a release came out, the share
    // now on it or on a newer one, and the usual wait. Release versions only. The card is drawn again when the period changes.
    var adoptTitle = el("h2");
    var adoptBody = el("div");
    var paintAdopt = function () {
      var span = periodPick === 31 ? L("the last month", "le dernier mois") : L("the last " + periodPick + " days", "ces " + periodPick + " derniers jours");
      adoptTitle.textContent = L("Updates: players seen in ", "Mises à jour : joueurs vus ") + span;
      adoptBody.textContent = "";
      var releases = ((data.adoption || {})[periodPick] || []).filter(function (v?: any) { return v.app.indexOf("-alpha") === -1; }).slice(0, 8);
      var lead = releases.filter(function (v?: any) { return v.eligible > 0; })[0];
      adoptBody.appendChild(el("p", { class: "muted bars-sum", text: "For each version: the players active in this period who were already using an earlier one before it came out, and the share of them who have moved to it (or to a newer one)." }));
      if (lead) adoptBody.appendChild(el("p", { class: "headline" }, [el("b", { text: Math.round((lead.moved * 100) / lead.eligible) + " %" }), document.createTextNode(L(" of those players already updated to ", " de ces joueurs ont déjà mis à jour vers ") + lead.app + L(" (out ", " (sortie le ") + formatDay(lead.firstSeen) + ")")]));
      if (!releases.length) { adoptBody.appendChild(el("p", { class: "muted", text: "No release version yet." })); return; }
      var table = el("table", { class: "rank adopt" }, [el("thead", {}, [el("tr", {}, ["Version", "Out since", "Users of earlier versions", "Updated", "Usual wait"].map(function (h?: any) { return el("th", { text: h }); }))])]);
      var tbody = el("tbody");
      releases.forEach(function (v?: any) {
        var share = v.eligible ? Math.round((v.moved * 100) / v.eligible) : null;
        var bar = svgNode("svg", { class: "bar", viewBox: "0 0 100 12", preserveAspectRatio: "none", role: "img", "aria-hidden": "true" });
        bar.appendChild(svgNode("rect", { x: "0", y: "0", width: "100", height: "12", class: "bar-track" }));
        if (share) bar.appendChild(svgNode("rect", { x: "0", y: "0", width: String(Math.max(share, 2)), height: "12", class: "bar-fill bar-accent" }));
        var updated = share === null ? el("td", { class: "muted", text: "–", title: "No player seen in this period was there before this version" })
          : el("td", { class: "upd", title: L(v.moved + " of " + v.eligible + " players", v.moved + " joueurs sur " + v.eligible) }, [el("span", { class: "bar-box" }, [bar, el("span", { class: "bar-count", text: String(v.moved) })]), el("b", { text: share + " %" })]);
        var wait = v.medianDays === null ? el("td", { class: "muted", text: "–" }) : el("td", { text: v.medianDays === 0 ? "the same day" : N(v.medianDays, "day", "days", "jour", "jours") });
        tbody.appendChild(el("tr", {}, [el("td", {}, [versionLink(v.app)]), el("td", { text: formatDay(v.firstSeen) }), el("td", { text: String(v.eligible) }), updated, wait]));
      });
      table.appendChild(tbody);
      adoptBody.appendChild(el("div", { class: "scroll" }, [table]));
    };
    grid.appendChild(el("section", { class: "gcard wide" }, [adoptTitle, adoptBody]));
    paintAdopt();
    var paintNewGames = paintPeriod;
    paintPeriod = function () { paintNewGames(); paintAdopt(); };

    // The devices grouped by brand (Meta, Pico, the others), the brand with the most answers first and the biggest device first inside it.
    var devices = el("div");
    var brandOf = { quest: "Meta", pico: "Pico", phone: "Phones", tablet: "Tablets", other: "Other" };
    var brands = {};
    data.devices.forEach(function (d?: any) {
      var brand = brandOf[d.kind] || "Other";
      var group = brands[brand] || (brands[brand] = { brand: brand, answers: 0, items: [] });
      group.answers += d.answers;
      group.items.push(d);
    });
    Object.keys(brands).map(function (k?: any) { return brands[k]; }).sort(function (x?: any, y?: any) { return y.answers - x.answers; }).forEach(function (group?: any) {
      var section = el("div", { class: "dev-group" }, [el("small", { class: "dev-brand", text: group.brand })]);
      group.items.sort(function (x?: any, y?: any) { return y.answers - x.answers; }).forEach(function (d?: any) {
        var total = d.works + d.offline_only + d.fails;
        var okShare = total ? Math.round((d.works * 100) / total) : 0;
        var parts = [["seg-works", d.works, L("games work", d.works === 1 ? "jeu marche" : "jeux marchent")], ["seg-offline_only", d.offline_only, L("games work offline only", d.offline_only === 1 ? "jeu marche hors ligne seulement" : "jeux marchent hors ligne seulement")], ["seg-fails", d.fails, L("games do not work", d.fails === 1 ? "jeu ne marche pas" : "jeux ne marchent pas")]];
        // The games with at least one answer "it works, but not the controls" on this device: told apart in purple, they are also counted in the bar as what most of their answers say.
        var controls = d.works_controls || 0;
        var controlsText = controls ? L(controls + (controls === 1 ? " game" : " games") + " with a controls problem", controls + (controls === 1 ? " jeu" : " jeux") + " avec un souci de commandes") : "";
        section.appendChild(el("div", { class: "dev-row" }, [deviceLink({ deviceName: d.name }, deviceShown(d.name)), stackBar(parts, total), el("small", { class: "muted" }, [el("b", { class: okShare >= 80 ? "up" : okShare >= 60 ? "" : "down", text: okShare + L(" % work", " % marchent") }), controls ? el("span", { class: "t-works_controls", title: L("At least one player's last answer on this device is \"it works, but not the controls\". These games are also counted in the bar.", "La dernière réponse d'au moins un joueur sur cet appareil est « marche, mais pas les contrôles ». Ces jeux sont aussi comptés dans la barre."), text: " · " + controlsText }) : null, document.createTextNode(" · " + answersText(d.answers))])]));
      });
      devices.appendChild(section);
    });
    grid.appendChild(el("section", { class: "gcard wide" }, [el("h2", { text: "Games by device: work, work offline only, do not work" }), data.devices.length ? devices : el("p", { class: "muted", text: "No answer yet." })]));
    panel.appendChild(grid);

    var changes = el("div");
    changesGroup(changes, L("Changes this week between versions", "Changements de la semaine entre versions"), data.changes);
    panel.appendChild(changes);
  }).catch(function (e?: any) { toast(e.message, true); });
}

var playerAsked = 0;


/** A version of GamePort as numbers to sort by, or null when it is not one; a test build (0.9.2-alpha.3) comes before its release. */
function versionParts(text?: any) {
  var found = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})(?:-alpha\.(\d{1,5}))?$/.exec(text || "");
  return found ? [Number(found[1]), Number(found[2]), Number(found[3]), found[4] === undefined ? Infinity : Number(found[4])] : null;
}
function byVersion(a?: any, b?: any) {
  var x = versionParts(a), y = versionParts(b);
  if (!x || !y) return x ? -1 : y ? 1 : 0;
  for (var i = 0; i < 4; i++) if (x[i] !== y[i]) return x[i] < y[i] ? -1 : 1;
  return 0;
}

var THIN_VERSION = 5;
var TREND_POINTS = 10;

/**
 * One line per version of GamePort, oldest first: the answers as one bar ("it works, but not the controls" apart, in purple), the number of answers, and whether the share that does not
 * work went up or down since the version before. A version with few answers is dimmed and not compared.
 */
function versionChart(votes?: any) {
  var rows = {};
  votes.forEach(function (v?: any) {
    var row = rows[v.app] || (rows[v.app] = { app: v.app, works: 0, works_controls: 0, offline_only: 0, fails: 0 });
    var kind = answerKind(v);
    if (row[kind] !== undefined) row[kind]++;
  });
  var list = Object.keys(rows).map(function (k?: any) { return rows[k]; }).sort(function (a?: any, b?: any) { return byVersion(a.app, b.app); });
  var box = el("div", { class: "vchart" });
  var before = null;
  list.forEach(function (row?: any) {
    var total = row.works + row.works_controls + row.offline_only + row.fails;
    if (!total) return;
    var thin = total < THIN_VERSION;
    var share = (row.fails * 100) / total;
    var svg = svgNode("svg", { class: "bar", viewBox: "0 0 100 12", preserveAspectRatio: "none", role: "img", "aria-label": row.app + L(": " + row.works + " work, " + row.works_controls + " work with a controls problem, " + row.offline_only + " offline only, " + row.fails + " do not work", ": " + row.works + " marchent, " + row.works_controls + " marchent avec un souci de commandes, " + row.offline_only + " hors ligne seulement, " + row.fails + " ne marchent pas") });
    var x = 0;
    ["works", "works_controls", "offline_only", "fails"].forEach(function (key?: any) {
      if (!row[key]) return;
      var width = (row[key] * 100) / total;
      svg.appendChild(svgNode("rect", { x: String(x), y: "0", width: String(width), height: "12", class: "seg-" + key }));
      x += width;
    });
    var note = el("small", { class: "muted" });
    if (thin) note.textContent = "few answers";
    else {
      note.textContent = Math.round(share) + L(" % do not work", " % ne marchent pas");
      if (before !== null && Math.abs(share - before) >= TREND_POINTS) {
        note.appendChild(el("span", { class: share < before ? "trend-better" : "trend-worse", text: share < before ? L(" ▲ better", " ▲ mieux") : L(" ▼ worse", " ▼ moins bien"), title: L("Against the version before that has enough answers: ", "Par rapport à la version d'avant qui a assez de réponses : ") + Math.round(before) + " %" }));
      }
      before = share;
    }
    box.appendChild(el("div", { class: "vrow" + (thin ? " thin" : "") }, [versionLink(row.app), svg, el("b", { text: String(total) }), note]));
  });
  return box;
}

var WAS_NOW = { works: "Works", works_controls: "Works, with a controls problem", offline_only: "Offline only", fails: "Does not work" };
var GAME_NOTE = { same: "same game build", changed: "the game was updated too", unknown: "game build unknown" };

/** The moves of the players from a version of GamePort to a newer one, grouped by pair of versions: how many got worse, how many got better, and the games. */
function changesBlocks(panel?: any, changes?: any, version?: any) {
  if (version) {
    changesGroup(panel, L("Arrived on " + version + " from an older version", "Arrivés sur " + version + " depuis une version plus ancienne"), changes.filter(function (c?: any) { return c.to === version; }));
    changesGroup(panel, L("Went on from " + version + " to a newer version", "Partis de " + version + " vers une version plus récente"), changes.filter(function (c?: any) { return c.from === version; }));
  } else changesGroup(panel, L("Changes between versions of GamePort", "Changements entre versions de GamePort"), changes);
}
/** The release a version belongs to: a test build (0.9.5-alpha.22) is for a few testers, so what it brought is counted with the release that follows it (0.9.5). */
function releaseOf(app?: any) { return String(app).split("-alpha.")[0]; }

/** An answer in the marks and colours of the trails, before its version. */
function markedVersion(verdict?: any, version?: any) {
  return el("span", {}, [el("span", { class: "mk mk-" + verdict, text: MARKS[verdict] || "?" }), document.createTextNode(" " + version)]);
}

/**
 * A release underlined because test builds are counted in it. Its tooltip draws [lines] (each a list of nodes) under a short title; [lines] is asked when it is shown, so that
 * the marks are those of the page.
 */
function testedVersion(release?: any, lines?: any) {
  var title = L("Test builds of ", "Versions de test de la ") + release;
  var node = el("span", { class: "chg-tested", tabindex: "0", text: release, "data-tip": title, "aria-label": title });
  node.tipRich = function () {
    return el("div", { class: "tested-tip" }, [el("b", { text: title })].concat(lines().map(function (parts?: any) { return el("div", {}, parts); })));
  };
  return node;
}

/**
 * The release at one end of a group of changes. When test builds of it are counted there, it is underlined and its tooltip is their trail, as on a player's answers: the answer on the
 * build and, at the end the change arrived at, the one before it on another build of the release and the one then given on the release itself. The game is named only when the group
 * has several, which would otherwise not be told apart.
 */
function releaseLabel(release?: any, items?: any, end?: any) {
  var tested = items.filter(function (c?: any) { return c[end] !== release && releaseOf(c[end]) === release; });
  if (!tested.length) return el("span", { text: release });
  var several = items.some(function (c?: any) { return c.appId !== items[0].appId; });
  var short = function (app?: any) { return app === release ? release : app.slice(release.length + 1); };
  return testedVersion(release, function () {
    return tested.map(function (c?: any) {
      var steps = [markedVersion(end === "to" ? c.now : c.was, short(c[end]))];
      if (end === "to" && releaseOf(c.from) === release) steps.unshift(markedVersion(c.was, short(c.from)));
      if (end === "to" && c.stable) steps.push(markedVersion(c.stable, release));
      var parts = [];
      if (several) {
        var game = allGames().filter(function (g?: any) { return g.appid === c.appId; })[0];
        parts.push(el("span", { class: "muted", text: (game ? game.name : "App " + c.appId) + "  " }));
      }
      steps.forEach(function (step?: any, i?: any) {
        if (i) parts.push(document.createTextNode(" → "));
        parts.push(step);
      });
      return parts;
    });
  });
}

function changesGroup(panel?: any, title?: any, list?: any) {
  var rows = [];
  if (!list.length) rows.push(el("p", { class: "muted", text: "No player moved between these versions." }));
  var pairs = {};
  // By release: a move between two builds of the same release keeps only the release it brought, with nothing before it.
  list.forEach(function (c?: any) {
    var from = releaseOf(c.from), to = releaseOf(c.to);
    var key = (from === to ? "" : from) + "|" + to;
    (pairs[key] = pairs[key] || []).push(c);
  });
  Object.keys(pairs).sort(function (a?: any, b?: any) {
    var x = a.split("|"), y = b.split("|");
    return byVersion(y[1], x[1]) || byVersion(y[0] || y[1], x[0] || x[1]);
  }).forEach(function (key?: any) {
    var items = pairs[key];
    var worse = items.filter(function (c?: any) { return c.kind === "regression"; });
    var better = items.filter(function (c?: any) { return c.kind === "improvement"; });
    var from = key.split("|")[0], to = key.split("|")[1];
    var tags = el("div", {}, [el("span", { class: "chg-pair" }, [
      from ? releaseLabel(from, items, "from") : null, document.createTextNode(from ? " → " : "→ "), releaseLabel(to, items, "to"),
    ])]);
    if (worse.length) tags.appendChild(el("span", { class: "chg-tag worse", text: "▼ " + worse.length + L(" worse", " moins bien") + (worse.some(function (c?: any) { return c.game === "changed"; }) ? " (" + worse.filter(function (c?: any) { return c.game === "changed"; }).length + L(" with the game updated)", " avec le jeu mis à jour)") : "") }));
    if (better.length) tags.appendChild(el("span", { class: "chg-tag better", text: "▲ " + better.length + L(" better", " mieux") }));
    var chips = el("div", { class: "chips" });
    worse.concat(better).forEach(function (c?: any) {
      chips.appendChild(el("span", { class: "chg-chip " + (c.kind === "regression" ? "worse" : "better"), title: W(WAS_NOW[c.was]) + " → " + W(WAS_NOW[c.now]) + " (" + GAME_NOTE[c.game] + "), " + c.from + " → " + c.to }, [
        el("span", { class: c.kind === "regression" ? "arrow-worse" : "arrow-better", text: c.kind === "regression" ? "▼" : "▲" }), gameLink(c.appId),
        c.game === "changed" ? el("small", { class: "muted", text: "game updated" }) : null,
      ]));
    });
    rows.push(el("div", { class: "chg-group" }, [tags, chips]));
  });
  panel.appendChild(card(title + " (" + list.length + ")", rows));
}

/**
 * The games of a page of a version or of a device, one line each: the answer most of their answers give, and how those answers split (`works` without the answers "it works, but not
 * the controls", in their own purple column). [ids] are the apps, in the order to show.
 */
function gamesTable(ids?: any, perGame?: any, classOfGame?: any) {
  var table = el("table", {}, [el("thead", {}, [el("tr", {}, ["Verdict", "Game", "Work", L("Controls problem", "Souci de commandes"), "Work offline only", "Do not work", "Answers"].map(function (h?: any) { return el("th", h === "Verdict" ? { text: h, class: "icon-cell" } : { text: h }); }))])]);
  var body = el("tbody");
  ids.forEach(function (id?: any) {
    var c = perGame[id];
    body.appendChild(el("tr", { class: "v-" + classOfGame[id] }, [
      el("td", { class: "icon-cell" }, [answerPill({ verdict: classOfGame[id], offline: false })]), el("td", {}, [gameLink(Number(id))]),
      el("td", { class: c.works ? "up" : "muted", text: String(c.works) }), el("td", { class: c.works_controls ? "t-works_controls" : "muted", text: String(c.works_controls || 0) }), el("td", { class: c.offline_only ? "" : "muted", text: String(c.offline_only) }), el("td", { class: c.fails ? "down" : "muted", text: String(c.fails) }),
      el("td", { text: String(c.works + (c.works_controls || 0) + c.offline_only + c.fails) }),
    ]));
  });
  table.appendChild(body);
  return el("div", { class: "scroll" }, [table]);
}

var KIND_ORDER = ["quest", "pico", "samsung", "phone", "tablet", "other"];
var KIND_ALL = { quest: "All Quest", pico: "All Pico", samsung: "All Samsung", phone: "All phones", tablet: "All tablets", other: "All other devices" };


/**
 * A stacked bar with its numbers inside it: one block per answer that has games, as wide as its share, rounded at both ends (the box clips it). [parts] are [class, count, label];
 * With [onPick] each block is a button, called with its kind of answer, and the one of the kind [picked] is shown as pressed.
 * every block holds its number, and is never narrower than a digit needs (18 px), so a small block is a little wider than its exact share. The widths are set from script (a style attribute in the markup is not allowed by the page's policy).
 */
function stackBar(parts?: any, total?: any, onPick?: any, picked?: any) {
  var box = el("div", { class: "barstack", role: onPick ? "group" : "img", "aria-label": parts.filter(function (p?: any) { return p[1]; }).map(function (p?: any) { return p[1] + " " + W(p[2]); }).join(", ") });
  parts.forEach(function (part?: any) {
    if (!part[1]) return;
    var kind = part[0].replace(/^seg-/, "");
    var block = el(onPick ? "button" : "span", Object.assign({ class: "barstack-part " + part[0], title: part[1] + " " + W(part[2]), text: String(part[1]) },
      onPick ? { type: "button", "aria-pressed": String(picked === kind), onclick: function () { onPick(kind); } } : {}));
    block.style.flexGrow = String(part[1]);
    box.appendChild(block);
  });
  return box;
}

/** The blocks of [stackBar] for a count of answers, one per kind of answer, in the order they are always drawn in. A kind the count does not have draws nothing. */
function answerParts(count?: any) {
  return [
    ["seg-works", count.works, L("work", "marchent")],
    ["seg-works_controls", count.works_controls, L("work with a controls problem", "marchent avec un souci de commandes")],
    ["seg-offline_only", count.offline_only, L("work offline only", "marchent hors ligne seulement")],
    ["seg-fails", count.fails, L("do not work", "ne marchent pas")],
  ];
}

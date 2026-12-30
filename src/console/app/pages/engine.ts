var ENGINE_NAMES = { unity: "Unity", unreal: "Unreal", godot: "Godot", web: "Web" };

/** "unreal 5.8" as it is shown: "Unreal 5.8". */
function engineText(choice?: any) {
  var at = choice.indexOf(" ");
  var name = at < 0 ? choice : choice.slice(0, at);
  return (ENGINE_NAMES[name] || name) + (at < 0 ? "" : choice.slice(at));
}

/** The major version: the first two numbers ("6000.2.13f1" is 6000.2), empty when there are not two. */
function engineMajor(version?: any) {
  var m = String(version || "").match(/^\d+\.\d+/);
  return m ? m[0] : "";
}

/** Whether a game made with [engine] is one of [choice]: an engine ("unity"), or one of its major versions ("unity 6000.2"). */
function engineMatches(engine?: any, choice?: any) {
  return !!engine && (choice === engine.name || choice === engine.name + " " + engineMajor(engine.version));
}

/** What the filter offers: each engine that has a game, then its major versions, the newest first. */
function engineChoices(games?: any) {
  var majors: any = {};
  Object.keys(games).forEach(function (id?: any) {
    var own = majors[games[id].name] = majors[games[id].name] || {};
    var major = engineMajor(games[id].version);
    if (major) own[major] = true;
  });
  var all: any[] = [];
  Object.keys(ENGINE_NAMES).forEach(function (name?: any) {
    if (!majors[name]) return;
    all.push(name);
    Object.keys(majors[name]).sort(function (a?: any, b?: any) { return b.localeCompare(a, "en", { numeric: true }); }).forEach(function (major?: any) { all.push(name + " " + major); });
  });
  return all;
}

/** Whether the list is narrowed to an engine: a choice waits, and hides nothing, as long as the engines of the set are not known. */
function engineFilterOn() { return state.engine !== "all" && !!state.gameEngines; }

/** Reads what the list shows of the games of the set, their engine and Steam's online functions, and fills the filters. A choice is kept whatever comes back: it counts again as soon as they are known. */
function loadEngines() {
  var env = state.env;
  state.gameEngines = null;
  state.steamGames = null;
  document.getElementById("engine").hidden = true;
  document.getElementById("steam-only").hidden = true;
  return call("/console/api/engines?env=" + env).catch(function () { return { games: {} }; }).then(function (data?: any) {
    if (env !== state.env) return;
    // Offered as soon as the games are known, even when there is none: the filter then shows an empty list, and the button says 0.
    if (data.steamOnline) {
      state.steamGames = {};
      data.steamOnline.forEach(function (row?: any) { state.steamGames[row.appId] = row; });
      var only = document.getElementById("steam-only");
      only.textContent = L("Uses Steam online", "Utilise Steam en ligne") + " (" + data.steamOnline.length + ")";
      only.hidden = false;
    }
    var games = data.games || {};
    var choices = engineChoices(games);
    if (choices.length) {
      state.gameEngines = games;
      // A choice no game of this set has: it stays in the list, so it can be seen and changed.
      if (state.engine !== "all" && choices.indexOf(state.engine) < 0) choices.push(state.engine);
      var select = document.getElementById("engine");
      select.textContent = "";
      select.appendChild(el("option", { value: "all", text: "All engines" }));
      choices.forEach(function (choice?: any) { select.appendChild(el("option", { value: choice, text: (choice.indexOf(" ") < 0 ? "" : "\u00a0\u00a0") + engineText(choice) })); });
      select.hidden = false;
    }
    drawGames();
  });
}

var ICON_ENGINE = ["M12 3l8 4.5v9L12 21l-8-4.5v-9z", "M4 7.5l8 4.5 8-4.5", "M12 12v9"];

/** An engine and its version as they are shown: "Unreal 5.8.4", or "Unreal" when the version is not known. */
function engineFull(line?: any) { return engineText(line.name + (line.version ? " " + line.version : "")); }

/**
 * The history of the engine of a game as the points of a timeline, the newest first: {lines, confirmed, known}, one for each run of versions of the game with the same engine and version.
 * [lines] come the newest version first, those that name none last. What is not confirmed never cuts a run in two: it joins the one that says the same beside it, or has a point of its own.
 * A line that names no version of the game goes with the same engine, the nearest in time, else where its days put it: it changes nothing of what is said of the others.
 */
function engineRuns(lines?: any) {
  var runs: any[] = [];
  var named = lines.filter(function (line?: any) { return line.build; });
  var alike = function (a?: any, b?: any) { return !!a && !!b && engineFull(a) === engineFull(b); };
  var start = function (line?: any, at?: any) { var run = { lines: [line], confirmed: line.confirmed, known: !!line.build }; runs.splice(at, 0, run); return run; };
  var open: any = null; // The run of confirmed lines being filled.
  named.forEach(function (line?: any, i?: any) {
    if (line.confirmed) {
      if (open && alike(open.lines[0], line)) open.lines.push(line); else open = start(line, runs.length);
      return;
    }
    var next = named.slice(i + 1).filter(function (one?: any) { return one.confirmed; })[0];
    if (open && alike(open.lines[0], line)) { open.lines.push(line); return; }
    if (alike(next, line)) { open = start(line, runs.length); open.confirmed = true; return; }
    // Inside a run that goes on after it: just above that run.
    var at = open && alike(open.lines[0], next) ? runs.indexOf(open) : runs.length;
    var above = runs[at - 1];
    if (above && !above.confirmed && alike(above.lines[0], line)) above.lines.push(line); else start(line, at);
  });
  lines.filter(function (line?: any) { return !line.build; }).forEach(function (line?: any) {
    var away = function (run?: any) { var span = factSpan(run.lines); return Math.max(0, Date.parse(span.firstSeen) - Date.parse(line.lastSeen), Date.parse(line.firstSeen) - Date.parse(span.lastSeen)); };
    var same = runs.filter(function (run?: any) { return alike(run.lines[0], line) && (run.confirmed || !line.confirmed); }).sort(function (a?: any, b?: any) { return away(a) - away(b); })[0];
    if (same) { same.lines.push(line); return; }
    var older = runs.filter(function (run?: any) { return factSpan(run.lines).lastSeen < line.lastSeen; })[0];
    start(line, older ? runs.indexOf(older) : runs.length);
  });
  return runs;
}

/**
 * What is said of a point, from the confirmed ones that name a version of the game, the newest first: "back" when its engine and version were there before another one, "changed" for the
 * latest change, and for an earlier one only when it is another engine or major version. Every point is a change: saying it of all would say nothing. Empty for the others.
 */
function engineMark(runs?: any, run?: any) {
  var sure = runs.filter(function (one?: any) { return one.confirmed && one.known; });
  var at = sure.indexOf(run);
  if (at < 0 || at === sure.length - 1) return "";
  var now = run.lines[0];
  var before = sure[at + 1].lines[0];
  if (sure.slice(at + 2).some(function (one?: any) { return engineFull(one.lines[0]) === engineFull(now); })) return "back";
  return at === 0 || before.name !== now.name || engineMajor(before.version) !== engineMajor(now.version) ? "changed" : "";
}

/** The timeline of the engine of a game: a point for each engine and version, with the versions of the game it was seen in and its days. */
function engineHistory(lines?: any) {
  var runs = engineRuns(lines);
  return runs.map(function (run?: any) {
    var now = run.lines.some(function (line?: any) { return line.current; });
    var mark = engineMark(runs, run);
    // The days of a confirmed point are those of what confirms it.
    var sure = run.lines.filter(function (line?: any) { return line.confirmed || !run.confirmed; });
    var versions = factVersions(run.lines.map(function (line?: any) { return Object.assign({ unsure: !line.confirmed }, line); }), factDays(factSpan(sure)));
    return el("div", { class: "eng-point" + (now ? " is-now" : "") + (run.confirmed ? "" : " is-unsure") }, [
      el("div", { class: "eng-top" }, [
        el("div", { class: "eng-name" }, [
          el("span", { text: engineFull(run.lines[0]) }),
          mark ? el("span", { class: "eng-tag " + mark, text: mark === "back" ? L("Back", "De retour") : L("Changed", "Changé") }) : null,
          run.confirmed ? null : el("span", { class: "eng-tag", text: L("Not confirmed", "Non confirmé") }),
        ]),
        versions.when,
      ]),
      versions.chips,
    ]);
  });
}

/** The engine and version of the open game (the newest that is confirmed), on its image, with the history in a panel. Nothing when the engine is not known. */
function engineChip(lines?: any) {
  if (!lines || !lines.length) return null;
  var now = engineFull(lines.filter(function (line?: any) { return line.current; })[0] || lines[0]);
  return factChip({
    id: "game-engine", icon: iconSvg(ICON_ENGINE, 14, ""), text: now, label: L("Engine: ", "Moteur : ") + now + L(", history", ", historique"),
    title: L("Engine by game version", "Moteur par version du jeu"), rows: function () { return engineHistory(lines); },
  });
}
// End of the engines

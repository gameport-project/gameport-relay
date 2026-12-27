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

/** Reads the engines of the games of the set, and fills the filter. The choice is kept whatever comes back: it counts again as soon as the engines are known. */
function loadEngines() {
  var env = state.env;
  state.gameEngines = null;
  document.getElementById("engine").hidden = true;
  return call("/console/api/engines?env=" + env).catch(function () { return { games: {} }; }).then(function (data?: any) {
    if (env !== state.env) return;
    var games = data.games || {};
    var choices = engineChoices(games);
    if (!choices.length) { drawGames(); return; }
    state.gameEngines = games;
    // A choice no game of this set has: it stays in the list, so it can be seen and changed.
    if (state.engine !== "all" && choices.indexOf(state.engine) < 0) choices.push(state.engine);
    var select = document.getElementById("engine");
    select.textContent = "";
    select.appendChild(el("option", { value: "all", text: "All engines" }));
    choices.forEach(function (choice?: any) { select.appendChild(el("option", { value: choice, text: (choice.indexOf(" ") < 0 ? "" : "\u00a0\u00a0") + engineText(choice) })); });
    select.hidden = false;
    drawGames();
  });
}

var ICON_ENGINE = ["M12 3l8 4.5v9L12 21l-8-4.5v-9z", "M4 7.5l8 4.5 8-4.5", "M12 12v9"];

/** An engine and its version as they are shown: "Unreal 5.8.4", or "Unreal" when the version is not known. */
function engineFull(line?: any) { return engineText(line.name + (line.version ? " " + line.version : "")); }

/** Whether a line (the newest first) came with another engine or version than the build before it. Only between confirmed lines that name their build: nothing is said of the others. */
function engineChanged(lines?: any, i?: any) {
  if (!lines[i].build || !lines[i].confirmed) return false;
  var before = lines.slice(i + 1).filter(function (line?: any) { return line.build && line.confirmed; })[0];
  return !!before && engineFull(lines[i]) !== engineFull(before);
}

/** The history of the engine of a game: one line for each version of the game, the newest first, with the days it was seen and where it is known from. */
function engineHistory(lines?: any) {
  var from = { vote: L("answers", "réponses"), report: L("reports", "rapports"), "vote,report": L("answers and reports", "réponses et rapports") };
  return el("div", { class: "eng-list", tabindex: "-1" }, lines.map(function (line?: any, i?: any) {
    var days = line.firstSeen === line.lastSeen ? formatDay(line.lastSeen) : formatDay(line.firstSeen) + " → " + formatDay(line.lastSeen);
    return el("div", { class: "eng-row" + (line.current ? " is-now" : "") + (line.confirmed ? "" : " is-unsure") }, [
      el("b", { class: "eng-build" + (line.build ? "" : " is-unknown"), text: line.build || L("Not known", "Inconnue") }),
      el("div", { class: "eng-what" }, [
        el("div", { class: "eng-name" }, [
          el("span", { text: engineFull(line) }),
          engineChanged(lines, i) ? el("span", { class: "eng-tag changed", text: L("Changed", "Changé") }) : null,
          line.confirmed ? null : el("span", { class: "eng-tag", text: L("Not confirmed", "Non confirmé") }),
        ]),
        el("small", {}, [el("span", { text: days }), el("span", { class: "eng-dot", text: " · " }), el("span", { text: line.confirmed ? from[line.source] : L("one answer only", "une seule réponse") })]),
      ]),
    ]);
  }));
}

// The panel of the engine that is open: {chip, panel, list, pinned}. It is a child of the body, so the image cannot cut it. [pinned]: opened by a click, a tap or the keyboard, it stays until
// it is closed; opened by the pointer passing over, it goes with it.
var enginePanel = null;
var engineLeave = 0;

function engineClose(backToChip?: any) {
  clearTimeout(engineLeave);
  if (!enginePanel) return;
  var open = enginePanel;
  enginePanel = null;
  open.panel.remove();
  open.chip.setAttribute("aria-expanded", "false");
  if (backToChip) open.chip.focus();
}

/** Puts the panel under its chip, or above when there is more room there, inside the window whatever its width: what does not fit scrolls in the panel. */
function enginePlace() {
  if (!enginePanel) return;
  if (!enginePanel.chip.isConnected) { engineClose(); return; }
  var panel = enginePanel.panel;
  var anchor = enginePanel.chip.getBoundingClientRect();
  panel.style.maxHeight = "";
  var box = panel.getBoundingClientRect();
  var under = window.innerHeight - anchor.bottom - 16;
  var over = anchor.top - 16;
  var below = box.height <= under || under >= over;
  var height = Math.min(box.height, Math.max(120, below ? under : over));
  panel.style.maxHeight = height + "px";
  panel.style.left = Math.max(8, Math.min(anchor.left, window.innerWidth - box.width - 8)) + "px";
  panel.style.top = (below ? anchor.bottom + 8 : anchor.top - 8 - height) + "px";
}

function engineOpen(chip?: any, lines?: any, pinned?: any) {
  engineClose();
  var list = engineHistory(lines);
  var panel = el("div", { class: "eng-panel", role: "dialog", "aria-label": L("Engine by game version", "Moteur par version du jeu") }, [
    el("div", { class: "eng-head" }, [el("span", { text: L("Game version", "Version du jeu") }), el("span", { text: L("Engine", "Moteur") })]),
    list,
  ]);
  panel.addEventListener("mouseenter", function () { clearTimeout(engineLeave); });
  panel.addEventListener("mouseleave", engineLeft);
  document.body.appendChild(panel);
  enginePanel = { chip: chip, panel: panel, list: list, pinned: pinned };
  chip.setAttribute("aria-expanded", "true");
  enginePlace();
}

/** The pointer went away: a moment to go from the chip to the panel, then a panel that was not asked for with a click closes. */
function engineLeft() {
  clearTimeout(engineLeave);
  engineLeave = setTimeout(function () { if (enginePanel && !enginePanel.pinned) engineClose(); }, 180);
}

/** The engine and version of the open game (the newest that is confirmed), on its image, with the history in a panel. Nothing when the engine is not known. */
function engineChip(lines?: any) {
  engineClose();
  if (!lines || !lines.length) return null;
  var now = engineFull(lines.filter(function (line?: any) { return line.current; })[0] || lines[0]);
  var chip = el("button", { type: "button", class: "engine-chip", id: "game-engine", "aria-haspopup": "dialog", "aria-expanded": "false", "aria-label": L("Engine: ", "Moteur : ") + now + L(", history", ", historique") }, [iconSvg(ICON_ENGINE, 14, ""), el("span", { text: now })]);
  chip.addEventListener("pointerenter", function (event?: any) {
    if (event.pointerType !== "mouse") return;
    clearTimeout(engineLeave);
    if (!enginePanel) engineOpen(chip, lines, false);
  });
  chip.addEventListener("pointerleave", function (event?: any) { if (event.pointerType === "mouse") engineLeft(); });
  chip.addEventListener("click", function (event?: any) {
    if (enginePanel && enginePanel.pinned) { engineClose(); return; }
    if (enginePanel) enginePanel.pinned = true; else engineOpen(chip, lines, true);
    // From the keyboard, the focus goes into the list: the arrows scroll it, and Escape or Tab comes back to the chip.
    if (event.detail === 0) enginePanel.list.focus();
  });
  return chip;
}
document.addEventListener("pointerdown", function (event?: any) { if (enginePanel && !enginePanel.panel.contains(event.target) && !enginePanel.chip.contains(event.target)) engineClose(); });
document.addEventListener("keydown", function (event?: any) {
  if (!enginePanel) return;
  var inside = enginePanel.panel.contains(document.activeElement);
  if (event.key === "Escape") engineClose(inside);
  else if (event.key === "Tab" && inside) { event.preventDefault(); engineClose(true); }
});
window.addEventListener("resize", enginePlace);
window.addEventListener("scroll", function (event?: any) { if (enginePanel && !enginePanel.panel.contains(event.target)) enginePlace(); }, true);

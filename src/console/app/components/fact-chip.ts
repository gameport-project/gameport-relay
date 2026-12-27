// A fact on the image of a game, as a chip that opens a panel with the detail: the engine and its history, Steam's online functions.
// The panel that is open: {chip, panel, list, pinned}, one at a time. It is a child of the body, so the image cannot cut it. [pinned]: opened by a click, a tap or the keyboard, it stays
// until it is closed; opened by the pointer passing over, it goes with it.
var factPanel = null;
var factLeave = 0;

function factClose(backToChip?: any) {
  clearTimeout(factLeave);
  if (!factPanel) return;
  var open = factPanel;
  factPanel = null;
  open.panel.remove();
  open.chip.setAttribute("aria-expanded", "false");
  if (backToChip) open.chip.focus();
}

/** Puts the panel under its chip, or above when there is more room there, inside the window whatever its width: what does not fit scrolls in the panel. */
function factPlace() {
  if (!factPanel) return;
  if (!factPanel.chip.isConnected) { factClose(); return; }
  var panel = factPanel.panel;
  var anchor = factPanel.chip.getBoundingClientRect();
  var scrolled = factPanel.list.scrollTop;
  panel.style.maxHeight = "";
  var box = panel.getBoundingClientRect();
  var under = window.innerHeight - anchor.bottom - 16;
  var over = anchor.top - 16;
  var below = box.height <= under || under >= over;
  var height = Math.min(box.height, Math.max(120, below ? under : over));
  panel.style.maxHeight = height + "px";
  factPanel.list.scrollTop = scrolled;
  panel.style.left = Math.max(8, Math.min(anchor.left, window.innerWidth - box.width - 8)) + "px";
  panel.style.top = (below ? anchor.bottom + 8 : anchor.top - 8 - height) + "px";
}

function factOpen(chip?: any, fact?: any, pinned?: any) {
  factClose();
  var list = el("div", { class: "eng-list", tabindex: "-1" }, fact.rows());
  var panel = el("div", { class: "eng-panel", role: "dialog", "aria-label": fact.title }, [
    fact.heads ? el("div", { class: "eng-head" }, fact.heads.map(function (text?: any) { return el("span", { text: text }); })) : null,
    list,
    fact.note ? el("p", { class: "eng-note", text: fact.note }) : null,
  ]);
  panel.addEventListener("mouseenter", function () { clearTimeout(factLeave); });
  panel.addEventListener("mouseleave", factLeft);
  // Something was asked of it: it stays.
  panel.addEventListener("click", function () { if (factPanel && factPanel.panel === panel) factPanel.pinned = true; });
  document.body.appendChild(panel);
  factPanel = { chip: chip, panel: panel, list: list, pinned: pinned };
  chip.setAttribute("aria-expanded", "true");
  factPlace();
}

/** The pointer went away: a moment to go from the chip to the panel, then a panel that was not asked for with a click closes. */
function factLeft() {
  clearTimeout(factLeave);
  factLeave = setTimeout(function () { if (factPanel && !factPanel.pinned) factClose(); }, 180);
}

/** The days of a line of a panel: "4 Dec → 24 Dec 2026", with the year (or the month) once when it is the same. [year]: one that is not said again. */
function factDays(line?: any, year?: any) {
  var from = line.firstSeen;
  var to = line.lastSeen;
  var said = function (day?: any, bare?: any) { var text = formatDay(day); return bare ? text.replace(/ \d{4}$/, "") : text; };
  var end = said(to, year === to.slice(0, 4));
  if (from === to) return end;
  var start = said(from, from.slice(0, 4) === to.slice(0, 4) || year === from.slice(0, 4));
  return (from.slice(0, 7) === to.slice(0, 7) ? start.split(" ")[0] : start) + " → " + end;
}
/** Where a line is known from. */
function factSource(source?: any) { return { vote: L("answers", "réponses"), report: L("reports", "rapports"), "vote,report": L("answers and reports", "réponses et rapports") }[source]; }
/** The days of several lines together: {firstSeen, lastSeen}. */
function factSpan(lines?: any) {
  return {
    firstSeen: lines.map(function (line?: any) { return line.firstSeen; }).sort()[0],
    lastSeen: lines.map(function (line?: any) { return line.lastSeen; }).sort().slice(-1)[0],
  };
}

/** How many versions of the game are shown before "+N". */
var FACT_VERSIONS = 4;
/**
 * The versions of the game a fact was seen in, as small buttons: {chips, when}. Past the first ones, "+N" unfolds the others in place, and folds them back. [when] says [rest], or the days and
 * the source of the version under the pointer, focused or tapped. A line: {build (empty when not known), firstSeen, lastSeen, source, and unsure or current when it is}.
 */
function factVersions(lines?: any, rest?: any) {
  var when = el("small", { class: "fact-when" });
  var year = factSpan(lines).lastSeen.slice(0, 4);
  var held: any = null;
  var nameOf = function (line?: any) { return line.build || L("Not known", "Inconnue"); };
  var sourceOf = function (line?: any) { return line.unsure ? L("one answer only", "une seule réponse") : factSource(line.source); };
  var buttons = lines.map(function (line?: any) {
    var button = el("button", { type: "button", text: nameOf(line), "aria-label": [line.build || L("Game version not known", "Version du jeu inconnue"), factDays(line), sourceOf(line)].join(", ") });
    button.addEventListener("pointerenter", function (event?: any) { if (event.pointerType === "mouse") say(line); });
    button.addEventListener("pointerleave", function (event?: any) { if (event.pointerType === "mouse") say(held); });
    button.addEventListener("focus", function () { held = line; say(line); });
    button.addEventListener("click", function () { held = line; say(line); });
    button.addEventListener("blur", function () { held = null; say(null); });
    return button;
  });
  function say(line?: any) {
    when.textContent = "";
    when.setAttribute("class", "fact-when" + (line ? " is-one" : ""));
    if (line) when.appendChild(el("b", { text: nameOf(line) }));
    when.appendChild(el("span", { text: line ? " · " + factDays(line, year) + " · " + sourceOf(line) : rest }));
    buttons.forEach(function (button?: any, i?: any) {
      var own = lines[i];
      button.setAttribute("class", "fact-version" + (own.current ? " is-now" : "") + (own.unsure ? " is-unsure" : "") + (own.build ? "" : " is-unknown") + (own === line ? " is-shown" : ""));
    });
  }
  say(null);
  var others = buttons.slice(FACT_VERSIONS);
  var more = others.length ? el("button", { type: "button", class: "fact-version is-more" }) : null;
  function fold(folded?: any) {
    others.forEach(function (button?: any) { button.hidden = folded; });
    more.textContent = folded ? "+" + others.length : L("Fewer", "Réduire");
    more.setAttribute("aria-expanded", String(!folded));
    more.setAttribute("aria-label", folded ? L("Show " + others.length + " more game versions", "Afficher " + others.length + (others.length > 1 ? " autres versions du jeu" : " autre version du jeu")) : L("Show fewer game versions", "Afficher moins de versions du jeu"));
  }
  if (more) {
    fold(true);
    more.addEventListener("click", function () { fold(more.getAttribute("aria-expanded") === "true"); factPlace(); });
  }
  return { chips: el("div", { class: "fact-versions" }, buttons.concat(more)), when: when };
}

/** A chip and its panel. [fact]: {id, icon, text, label (what a screen reader says), title and heads (the panel, and its two columns when it has them), rows (makes its lines), note (a line under them)}. */
function factChip(fact?: any) {
  var chip = el("button", { type: "button", class: "engine-chip", id: fact.id, "aria-haspopup": "dialog", "aria-expanded": "false", "aria-label": fact.label }, [fact.icon, el("span", { text: fact.text })]);
  var mine = function () { return factPanel && factPanel.chip === chip; };
  chip.addEventListener("pointerenter", function (event?: any) {
    if (event.pointerType !== "mouse") return;
    // From one chip to the next, the panel changes at once; one that was asked for with a click stays.
    if (mine()) clearTimeout(factLeave);
    else if (!factPanel || !factPanel.pinned) factOpen(chip, fact, false);
  });
  chip.addEventListener("pointerleave", function (event?: any) { if (event.pointerType === "mouse") factLeft(); });
  chip.addEventListener("click", function (event?: any) {
    if (mine() && factPanel.pinned) { factClose(); return; }
    if (mine()) factPanel.pinned = true; else factOpen(chip, fact, true);
    // From the keyboard, the focus goes into the list: the arrows scroll it, and Escape or Tab comes back to the chip.
    if (event.detail === 0) factPanel.list.focus();
  });
  return chip;
}
document.addEventListener("pointerdown", function (event?: any) { if (factPanel && !factPanel.panel.contains(event.target) && !factPanel.chip.contains(event.target)) factClose(); });
document.addEventListener("keydown", function (event?: any) {
  if (!factPanel) return;
  var inside = factPanel.panel.contains(document.activeElement);
  if (event.key === "Escape") factClose(inside);
  else if (event.key === "Tab" && inside) {
    // Through the buttons of the panel, then back to the chip.
    var stops = [].slice.call(factPanel.panel.querySelectorAll("button")).filter(function (button?: any) { return !button.hidden; });
    var at = stops.indexOf(document.activeElement) + (event.shiftKey ? -1 : 1);
    if (at < 0 || at >= stops.length) { event.preventDefault(); factClose(true); }
  }
});
window.addEventListener("resize", factPlace);
window.addEventListener("scroll", function (event?: any) { if (factPanel && !factPanel.panel.contains(event.target)) factPlace(); }, true);

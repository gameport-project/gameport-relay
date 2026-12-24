/** What the device calls itself under the kind of device: its name when the list knows it, with the model, or the raw model and codename. Nothing for a vote that has none. */
function modelLine(v?: any) {
  if (!v.model && !v.codename) return document.createTextNode("");
  var raw = [v.model, v.codename].filter(Boolean).join(" / ");
  var box = el("div", { class: "dev", title: raw });
  if (v.deviceName) box.appendChild(el("div", { class: "dev-name" }, [deviceLink(v, v.deviceName)]));
  // With a name, the model is enough (the codename is in the tooltip); without one, everything the device said, one code per line.
  (v.deviceName ? [v.model || v.codename] : [v.model, v.codename].filter(Boolean)).forEach(function (code?: any) { box.appendChild(el("div", { class: "dev-code", text: code })); });
  return box;
}

/** A day written YYYY-MM-DD, shown the way the browser of whoever reads the console writes dates. Anything else is shown as it is. */
function formatDay(day?: any) {
  // A report keeps the minute it arrived (UTC): it is written in the hour of France, whatever the time zone of the reader.
  var stamp = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2}):\d{2}Z$/.exec(day || "");
  if (stamp) return new Date(stamp[1] + "T" + stamp[2] + ":00Z").toLocaleString(LANG === "fr" ? "fr-FR" : "en-GB", { timeZone: "Europe/Paris", year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
  var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day || "");
  if (!m) return day || "";
  var date = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return date.toLocaleDateString(LANG === "fr" ? "fr-FR" : "en-GB", { year: "numeric", month: "short", day: "numeric" });
}

/** When a vote arrived: the day and the hour (the relay keeps no finer time than the hour, UTC) in the time of whoever reads the console; the day alone for a vote from before it kept the hour. */
function whenText(v?: any) {
  var at = v.votedAt ? new Date(v.votedAt) : null;
  if (at && !isNaN(at.getTime())) return at.toLocaleString(undefined, { timeZone: "Europe/Paris", year: "numeric", month: "short", day: "numeric", hour: "2-digit" });
  return v.updated ? formatDay(v.updated) : "";
}

/** The codes of what a player ticked as going wrong with an answer. */
function issueCodes(v?: any) {
  return (v.issues || "").split(",").filter(Boolean);
}

/** What still goes wrong over several answers, as [code, count], the most ticked first. An answer set as fixed brings nothing. */
function issueTally(votes?: any) {
  var count = {};
  votes.forEach(function (v?: any) {
    if (!v.fixed) issueCodes(v).forEach(function (code?: any) { count[code] = (count[code] || 0) + 1; });
  });
  return Object.keys(count).sort(function (a?: any, b?: any) { return count[b] - count[a]; }).map(function (code?: any) { return [code, count[code]]; });
}

/** The problems as small red pills, each with its count when there is one. [counts] is a list of [code, count] or of codes. */
function issuePills(items?: any) {
  var list = el("div", { class: "issue-list" });
  items.forEach(function (item?: any) {
    var code = Array.isArray(item) ? item[0] : item;
    var pill = el("span", { class: "issue" }, [document.createTextNode(ISSUE_LABELS[code] || code)]);
    if (Array.isArray(item)) pill.appendChild(el("b", { text: String(item[1]) }));
    list.appendChild(pill);
  });
  return list;
}

/** How many problems, as one red pill: which ones and how many times each are in its popover. [items] is what [issueTally] gives. */
function issueCount(items?: any) {
  var total = items.reduce(function (sum?: any, item?: any) { return sum + item[1]; }, 0);
  var tip = items.map(function (item?: any) { return W(ISSUE_LABELS[item[0]] || item[0]) + L(": ", " : ") + item[1]; }).join("\n");
  return el("span", { class: "issue issue-count", tabindex: "0", "data-tip": tip, "aria-label": tip.split("\n").join(", "), text: N(total, "problem", "problems", "problème", "problèmes") });
}

function row(v?: any) {
  var g = state.current;
  var device = select(DEVICES, v.device);
  // A vote marked fixed counts, and shows, as "works".
  var answer = v.fixed ? "works" : v.verdict;
  var verdict = select(Object.keys(VERDICTS), answer, VERDICTS);
  var offline = el("input", { type: "checkbox" });
  offline.checked = v.offline;
  // The precise device, by the kind picked: the headsets of that brand for a Quest, a Pico or a Samsung, a search in the list of devices for the others.
  var picked = v.model || "";
  var modelBox = el("span", { class: "model-box" });
  var found = {};
  var refresh = function () { verdict.className = "ans-" + verdict.value; save.hidden = !dirty(); };
  var drawModel = function () {
    modelBox.textContent = "";
    var kind = device.value;
    var headsets = (state.deviceChoices || []).filter(function (c?: any) { return c.kind === kind; });
    if (kind === "quest" || kind === "pico" || kind === "samsung") {
      var labels = { "": "Not specified" };
      headsets.forEach(function (c?: any) { labels[c.model] = c.label; });
      // A model the player's app sent that is not in the list stays as it is, so saving another change never wipes it.
      if (picked && !(picked in labels)) labels[picked] = v.deviceName || picked;
      var menu = select(Object.keys(labels), picked, labels);
      menu.addEventListener("change", function () { picked = menu.value; refresh(); });
      modelBox.appendChild(menu);
    } else {
      var list = el("datalist", { id: "models-" + v.voter });
      var typed = el("input", { type: "text", list: "models-" + v.voter, placeholder: "Search a model", value: picked ? (v.deviceName || picked) : "" });
      typed.addEventListener("input", function () {
        var text = typed.value.trim();
        if (text === "") { picked = ""; refresh(); return; }
        if (found[text]) { picked = found[text]; refresh(); return; }
        if (text.length < 2) return;
        call("/console/api/models?q=" + encodeURIComponent(text)).then(function (data?: any) {
          list.textContent = "";
          found = {};
          data.models.forEach(function (m?: any) { var name = m.label + " (" + m.model + ")"; found[name] = m.model; list.appendChild(el("option", { value: name })); });
        }).catch(function () {});
      });
      modelBox.appendChild(typed);
      modelBox.appendChild(list);
    }
  };
  var dirty = function () { return device.value !== v.device || verdict.value !== answer || offline.checked !== v.offline || picked !== (v.model || ""); };
  var save = el("button", { type: "button", class: "btn", text: "Save", onclick: function () {
    if (!confirmWrite(L("Change a vote of ", "Modifier un vote de ") + g.name + L(": ", " : ") + v.device + ", " + W(VERDICTS[answer]) + L(" becomes ", " devient ") + device.value + ", " + W(VERDICTS[verdict.value]) + "." + (verdict.value === "works" && answer !== "works" ? L(" The problems ticked by the player are removed.", " Les problèmes cochés par le joueur sont retirés.") : ""))) return;
    var message: any = { appId: g.appid, voter: v.voter, device: device.value, verdict: verdict.value, offline: offline.checked };
    if (picked !== (v.model || "")) message.model = picked === "" ? null : picked;
    call("/console/api/change", message)
      .then(function () { toast("Saved"); loadVotes(); loadCounts(true).then(drawGames); }).catch(function (e?: any) { toast(e.message, true); });
  } });
  // The answer shows its colour, and Save only appears once something is changed.
  verdict.className = "ans-" + verdict.value;
  save.hidden = true;
  [verdict, offline].forEach(function (n?: any) { n.addEventListener("change", refresh); });
  // Another kind of device offers other models: the one picked goes when it does not belong to it.
  device.addEventListener("change", function () { picked = (v.model && device.value === v.device) ? v.model : ""; drawModel(); refresh(); });
  drawModel();

  var fixedBtn = el("button", { type: "button", class: "btn", text: v.fixed ? "Not fixed" : "Mark fixed", onclick: function () {
    if (v.fixed) {
      if (!confirmWrite(L("Count this vote as it was, not fixed: ", "Compter ce vote tel qu'il était, non corrigé : ") + g.name + ", " + v.device + ", " + W(VERDICTS[v.verdict]) + ".")) return;
      call("/console/api/change", { appId: g.appid, voter: v.voter, fixed: false }).then(function () { toast("Back to the answer given"); loadVotes(); loadCounts(true).then(drawGames); }).catch(function (e?: any) { toast(e.message, true); });
      return;
    }
    var where = window.prompt("Fixed in which version? (optional, for example 0.9.0)", "");
    if (where === null) return;
    where = where.trim();
    if (where && !/^[0-9A-Za-z._ -]{1,32}$/.test(where)) { toast("Letters, digits, dots, dashes and spaces only", true); return; }
    if (!confirmWrite(L("Mark as fixed, counted as works: ", "Marquer comme corrigé, compté comme marche : ") + g.name + ", " + v.device + ", " + W(VERDICTS[v.verdict]) + ".")) return;
    var message: any = { appId: g.appid, voter: v.voter, fixed: true };
    if (where) message.fixedIn = where;
    call("/console/api/change", message).then(function () { toast("Marked fixed"); loadVotes(); loadCounts(true).then(drawGames); }).catch(function (e?: any) { toast(e.message, true); });
  } });
  var del = el("button", { type: "button", class: "btn danger", text: "Delete", onclick: function () {
    if (!window.confirm((state.env === "prod" ? "PRODUCTION\n\n" : "") + L("Delete this vote?", "Supprimer ce vote ?") + "\n" + g.name + ", " + v.device + ", " + W(VERDICTS[v.verdict]) + ", " + v.updated)) return;
    call("/console/api/remove", { appId: g.appid, voter: v.voter }).then(function () { toast("Deleted"); loadVotes(); loadCounts(true).then(drawGames); }).catch(function (e?: any) { toast(e.message, true); });
  } });

  // The rare, destructive action goes behind a menu: "Mark fixed" is the one that is used.
  var more = el("details", { class: "more" }, [el("summary", { text: "…", title: "More" }), el("div", { class: "more-menu" }, [del])]);
  var codes = issueCodes(v);
  var state2 = v.fixed ? L("Fixed ", "Corrigé ") + formatDay(v.fixed) + (v.fixedIn ? L(" in ", " dans ") + v.fixedIn : "") + L(", was ", ", était ") + W(VERDICTS[v.verdict]) : "";

  // Changing a vote is rare too: its fields stay folded until "Edit" is pressed.
  var editor = el("div", { class: "vote-edit", hidden: "hidden" }, [
    el("label", {}, [document.createTextNode("Device "), device]), el("label", {}, [document.createTextNode("Model "), modelBox]), el("label", {}, [document.createTextNode("Answer "), verdict]),
    el("label", { class: "check" }, [offline, document.createTextNode(" Worked offline")]), save,
  ]);
  var edit = el("button", { type: "button", class: "btn", text: "Edit", onclick: function () { editor.hidden = !editor.hidden; } });

  // The title is what the device is: its name when the list knows it, the kind of device otherwise, the model and the codename in its tooltip.
  var title = v.deviceName || (v.model ? v.model : v.device);
  // What the title already says is not repeated: with a name, neither the kind of device nor the model; with a raw model as the title, the kind of device only.
  var details = [v.deviceName || title === v.device ? null : v.device, whenText(v) || null, v.game ? L("game ", "jeu ") + v.game : null, v.voter, v.offline ? "worked offline" : null, state2 || null].filter(Boolean);
  var kind = answerKind(v);
  return el("div", { class: "vote v-" + kind, title: kind === "works_controls" ? "Works, with a controls problem" : VERDICTS[answer] }, [
    el("div", { class: "vote-main" }, [
      el("div", { class: "vote-title" }, [deviceLink(v, title, deviceTip(v), true), v.trail
        // The answers one after the other next to the device (✗ 0.9.1 → ✓ 0.9.4-alpha.13), where the version of the vote alone is when it answered once.
        ? el("span", { class: "ver", title: "Every answer of this player for the game, oldest first" }, [document.createTextNode("- "), transitionMarks(v.trail)])
        : el("span", { class: "ver", title: "Version of GamePort that sent this vote: opens every answer of this version" }, [document.createTextNode("- "), versionLink(v.app)])]),
      codes.length ? issuePills(codes) : document.createTextNode(""),
      v.reportState ? el("div", { class: "report-state" }, [reportPill(v.reportState)]) : document.createTextNode(""),
      v.launch ? el("div", { class: "report-state" }, [launchPill(v.launch)]) : document.createTextNode(""),
      (v.perfSeconds || v.run) ? el("div", { class: "report-state" }, [perfPill(v)]) : document.createTextNode(""),
      trailLine(v),
      el("div", { class: "vote-meta" }, details.map(function (piece?: any, i?: any) {
        var part = piece === v.voter ? el("span", {}, [playerLink(v.voter, v.label), document.createTextNode(v.app === "admin" ? " (admin)" : "")]) : document.createTextNode(piece);
        return i ? el("span", {}, [document.createTextNode(" · "), part]) : part;
      })),
    ]),
    el("div", { class: "actions" }, [fixedBtn, edit, more]),
    editor,
  ]);
}

/** The answers of a player for the game, oldest first, as marks and versions of GamePort (✗ 0.8.2 → ✓ 0.9.0 → ✓ 0.9.3); opened, each one with its day. */
var MARKS = { works: "✓", works_controls: "✓", offline_only: "≈", fails: "✗" };
/**
 * The component of a transition: the marks of the answers in their colours (green for works, orange for offline only, red for does not work), each followed by the version of GamePort,
 * joined by arrows (✗ 0.9.1 → ✓ 0.9.4-alpha.13). [steps] are objects with a verdict and an app, oldest first; one step is just the answer and its version. The colour comes from a class:
 * the page's policy allows no style attribute. Used wherever an answer or a change of answer is shown.
 */
function transitionMarks(steps?: any) {
  var box = el("span", { class: "marks" });
  // The answers in a row of one release are one step, with the last of them: test builds count with the release that follows them, and the underlined version lists them.
  var groups = [];
  steps.forEach(function (t?: any) {
    var release = releaseOf(t.app);
    var last = groups[groups.length - 1];
    if (last && last.release === release) last.steps.push(t);
    else groups.push({ release: release, steps: [t] });
  });
  groups.forEach(function (g?: any, i?: any) {
    var t = g.steps[g.steps.length - 1];
    if (i) box.appendChild(document.createTextNode(" → "));
    box.appendChild(el("span", { class: "mk mk-" + answerKind(t), text: MARKS[t.verdict] || "?" }));
    box.appendChild(document.createTextNode(" "));
    box.appendChild(testedLabel(g));
  });
  return box;
}

/** The release of a step of a trail, underlined when test builds are counted in it: its tooltip is the trail of those builds, and of the release itself when it was answered on. */
function testedLabel(group?: any) {
  if (group.steps.every(function (t?: any) { return t.app === group.release; })) return el("span", { text: group.release });
  return testedVersion(group.release, function () {
    return group.steps.map(function (t?: any) { return [markedVersion(answerKind(t), t.app === group.release ? group.release : t.app.slice(group.release.length + 1))]; });
  });
}

/**
 * The list of the answers of a player for a game, each one with its day and what was ticked, to open. With [withMarks] the closed line is the transition itself (in a table, where
 * it has no place of its own); without, it only says "History", the transition being next to the name of the device. Nothing for an answer given once.
 */
function trailLine(v?: any, withMarks?: any) {
  if (!v.trail) return document.createTextNode("");
  var box = el("details", { class: "trail" });
  box.appendChild(el("summary", { title: "Every answer of this player for the game" }, [withMarks ? transitionMarks(v.trail) : document.createTextNode("History")]));
  v.trail.forEach(function (t?: any) {
    var ticked = t.issues ? " · " + t.issues.split(",").map(function (c?: any) { return ISSUE_LABELS[c] || c; }).join(", ") : "";
    // Only the mark and the answer are in the colour of the answer; the day, the version and what was ticked keep the colour of the text.
    box.appendChild(el("div", { class: "trail-line" }, [
      document.createTextNode(whenText(t) + " · "),
      el("span", { class: "mk mk-" + answerKind(t), text: (MARKS[t.verdict] || "?") + " " + W(VERDICTS[t.verdict]) }),
      document.createTextNode(" · GamePort " + t.app + (t.game ? " · build " + t.game : "") + ticked),
    ]));
  });
  return box;
}

/** What the history says of the game: how many players went from not working to working, and the turns of the kinds of device in view. */
function synthLine() {
  var s = state.synth;
  if (!s) return document.createTextNode("");
  var parts = [];
  if (s.moved) parts.push(N(s.moved, "player moved", "players moved", "joueur est passé", "joueurs sont passés") + L(" from not working to working", " de « ne marche pas » à « marche »"));
  Object.keys(s.turns || {}).forEach(function (d?: any) {
    if (state.device !== "all" && d !== state.device) return;
    var t = s.turns[d];
    var bits = [];
    if (t.fixedIn) bits.push(L("fixed in ", "corrigé dans ") + t.fixedIn + (t.stillIn ? L(", still works in ", ", marche encore dans ") + t.stillIn : ""));
    if (t.brokeIn) bits.push(L("broke in ", "cassé dans ") + t.brokeIn);
    if (bits.length) parts.push((state.device === "all" ? d + ": " : "") + bits.join(", "));
  });
  return parts.length ? el("p", { class: "synth", text: parts.join(" · ") }) : document.createTextNode("");
}

/** The menu of the status filter: one box per status, any number ticked; the closed box says what is ticked. */
var STATUS_CHOICES = [["works", "Works"], ["works_controls", "Works, controls problem"], ["offline_only", "Works offline only"], ["fails", "Does not work"]];

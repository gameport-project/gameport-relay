function perfPill(v?: any) {
  var run = v.run || {};
  // The image drawn as the mark and the tooltip tell it: a size that is not to be trusted is left out here too.
  var drawn = sizeOf(run, v.deviceName).drawn;
  if (!v.perfSeconds && !run.fpsMedian && !drawn) return document.createTextNode("");
  var held = v.perfSeconds ? Math.round(100 * v.perfHeld / v.perfSeconds) : null;
  var target = v.perfTarget || run.fpsTarget || 0;
  var share = lineRatio(v);
  var level = share === null ? "none" : perfLevel(share);
  var shown = run.fpsMedian ? shownFps(run, run.fpsMedian) + " fps" : held !== null ? held + " %" : "";
  var parts = [iconSvg(ICON_GAUGE, 22, "ico-perf-" + level), el("span", { class: "perf-fps", text: shown })];
  if (drawn) parts.push(el("span", { class: "perf-size", text: drawn.replace("x", "×") }));
  var driver = driverOf(v);
  if (driver) parts.push(el("span", { class: "perf-driver", text: driverName(driver) }));
  var summary = [shown, drawn ? drawn.replace("x", " x ") : "", driver ? driverName(driver) : "", share === null ? "" : share + " % " + (run.fpsMedian && target ? L("of the target", "de la cible") : L("of the time at target", "du temps à la cible"))].filter(Boolean).join(", ");
  var badge = el("span", { class: "perf-badge", tabindex: "0", "data-tip": summary, "aria-label": summary }, parts);
  badge.again = function () { return perfPill(v); };
  badge.tipRich = function () { return perfTip(v, run, share, held, target, level); };
  return badge;
}

/** What the player answered for the game the report is about: the colour says which answer, "no vote" when there is none. */
/** Which colour an answer is shown in: its verdict, or "works_controls" for a game that works with a problem of controls. Every place that colours one answer asks here. */
function answerKind(v?: any) {
  if (v.fixed) return "works";
  if (v.verdict === "works" && issueCodes(v).some(function (c?: any) { return /^(no_controls$|controls_)/.test(c); })) return "works_controls";
  return v.verdict || "none";
}

function answerPill(r?: any) {
  var key = answerKind(r);
  var text = key === "works_controls" ? "Works, with a controls problem" : r.verdict ? ANSWERS[r.verdict] + (r.verdict === "works" && r.offline ? L(" (offline mode)", " (mode hors ligne)") : "") : "No vote";
  // A large check (works), wave (works offline only) or cross (does not work) in the colour of the answer, the words in its tooltip, so the column stays narrow.
  return el("span", { class: "ico-tip", tabindex: "0", "data-tip": text, "aria-label": text }, [iconSvg(ANSWER_ICONS[key === "works_controls" ? "works" : key], 30, "ico-ans ico-ans-" + key)]);
}

/** The reports as a table. Each has what the player answered, whether it waits or was handled, a link that saves the zip and a button to mark it. A game name is shown when the reports are of several games. */
function reportsTable(reports?: any, withGame?: any, refresh?: any, hidePlayer?: any, selection?: any, population?: any) {
  var head = ["Answer"].concat(withGame ? ["Game"] : [], hidePlayer ? [] : ["Player"], ["Device", "GamePort", "Date", "Cause", "State", "Size", ""]);
  // How many of the loaded reports share each fingerprint: the same bug seen from several players.
  var sharing = {};
  (population || reports).forEach(function (r?: any) { if (r.fingerprint) sharing[r.fingerprint] = (sharing[r.fingerprint] || 0) + 1; });
  var headCells = head.map(function (h?: any) { return el("th", h === "Answer" ? { text: h, class: "icon-cell" } : { text: h }); });
  // With a [selection] (the page of all reports) a first column of check boxes, with no title, picks the lines the action bar acts on; the one in the head picks them all.
  if (selection) headCells.unshift(el("th", { class: "check-cell" }, [el("input", { type: "checkbox", "aria-label": "Select all", onchange: function (event?: any) { selection.toggleAll(event.target.checked); } })]));
  var table = el("table", {}, [el("thead", {}, [el("tr", {}, headCells)])]);
  var body = el("tbody");
  reports.forEach(function (r?: any) {
    var game = allGames().filter(function (g?: any) { return g.appid === r.appId; })[0];
    // With the games of several apps in the table, the name opens the page of the game in this console.
    var nameText = el("a", {
      class: "game-link", href: "/console/" + state.env + "/" + r.appId, text: game ? game.name : "App " + r.appId,
      onclick: function (event?: any) { event.preventDefault(); var g = game || { appid: r.appId, name: nameText.textContent, vr: false, installable: true, extra: true }; state.current = g; state.view = "game"; drawGames(); loadVotes(); },
    });
    var nameCell = withGame ? el("td", {}, [nameText]) : el("td", { text: game ? game.name : "App " + r.appId });
    var setName = function (text?: any) { if (withGame) nameText.textContent = text; else nameCell.textContent = text; };
    if (!game && withGame) {
      game = { appid: r.appId, name: "App " + r.appId, vr: false, installable: true, extra: true };
      state.extra[r.appId] = game;
      // The name comes from Steam a moment later: it is written in the cell, the table is not drawn again.
      resolveName(game).then(function () { setName(game.name); });
    }
    // A game whose name is still being asked: the cell is written when the answer comes.
    if (game && game.pending) game.pending.then(function () { setName(game.name); });
    // The three actions of a line are icons, the words are in their tooltip.
    var toggle = iconButton(r.handled ? ICON_REOPEN : ICON_HANDLED, r.handled ? "Reopen" : "Mark handled", "", function () {
      call("/console/api/report-handled", { id: r.id, kind: r.kind, handled: !r.handled })
        .then(function () { toast(r.handled ? "Back to waiting" : "Marked handled"); loadWaiting(); refresh(); }).catch(function (e?: any) { toast(e.message, true); });
    });
    // Taking the zip handles the report (the relay does it), so the line is drawn again a moment later.
    var download = el("a", { class: "btn icon fill", title: "Download", "aria-label": "Download", onclick: function () { setTimeout(function () { loadWaiting(); refresh(); }, 1500); }, href: "/console/api/report?env=" + state.env + "&kind=" + r.kind + "&id=" + r.id, download: "gameport-" + r.kind + "-" + r.appId + "-" + r.id + ".zip" }, [iconSvg(ICON_DOWNLOAD, 18, "")]);
    var remove = iconButton(ICON_TRASH, "Delete", "danger", function () {
      if (!confirmRemoval((r.kind === "files" ? L("Delete these game files", "Supprimer ces fichiers du jeu") : r.kind === "libraries" ? L("Delete this set of libraries", "Supprimer ces bibliothèques") : L("Delete this report", "Supprimer ce rapport")) + " (" + (game ? game.name : "App " + r.appId) + ", " + r.updated + ")?")) return;
      call("/console/api/report-remove", { id: r.id, kind: r.kind })
        .then(function () { toast("Deleted"); loadWaiting(); refresh(); }).catch(function (e?: any) { toast(e.message, true); });
    });
    // The analysis of a report: what its files say by themselves, and what the other answers of the game add. It opens under the line.
    var detail = el("tr", { class: "analysis-row", hidden: "" }, [el("td", { colspan: String(head.length + (selection ? 1 : 0)), class: "analysis-cell" })]);
    var analyse = r.kind !== "report" ? null : iconButton(ICON_ANALYSE, L("Analysis", "Analyse"), "", function () {
      if (!detail.hidden) { detail.hidden = true; return; }
      detail.hidden = false;
      var cell = detail.firstChild;
      cell.textContent = L("Reading the report…", "Lecture du rapport…");
      call("/console/api/report-analysis?env=" + state.env + "&id=" + r.id).then(function (data?: any) { cell.textContent = ""; cell.appendChild(analysisCard(data)); })
        .catch(function (e?: any) { cell.textContent = e.message; });
    });
    var message = iconButton(ICON_MESSAGE, L("Message to the player", "Message au joueur"), "", function () {
      requestDialog({ voter: r.voter, label: r.label || r.voter, games: [r.appId], appId: r.appId });
    });
    var cells = [el("td", { class: "icon-cell" }, [answerPill(r)])].concat(withGame ? [nameCell] : [], hidePlayer ? [] : [el("td", {}, [playerLink(r.voter, r.label, true)])], [
      el("td", {}, [document.createTextNode(r.device), modelLine(r)]), el("td", { text: r.app }), el("td", { text: formatDay(r.updated) }),
      el("td", {}, [r.handled ? el("span", { class: "muted", text: L("Handled ", "Traité ") + r.handled }) : el("span", { class: "todo", text: "To handle" })]),
      el("td", {}, [document.createTextNode(size(r.size)), r.kind === "libraries" ? el("div", {}, [el("span", { class: "chip", text: "Libraries" })]) : r.kind === "files" ? filesChip(r) : null]),
      el("td", {}, [el("div", { class: "actions" }, [analyse, message, download, toggle, remove].filter(Boolean))]),
    ]);
    if (selection) {
      var key = r.kind + ":" + r.id;
      var box = el("input", { type: "checkbox", class: "row-check", "aria-label": "Select", onchange: function (event?: any) { selection.toggle(key, event.target.checked); } });
      box.checked = !!selection.keys[key];
      cells.unshift(el("td", { class: "check-cell" }, [box]));
    }
    body.appendChild(el("tr", { class: r.handled ? "" : "waiting" }, cells));
    body.appendChild(detail);
  });
  table.appendChild(body);
  return el("div", { class: "scroll" }, [table]);
}

var reportsAsked = 0;

/** The files of a game in a sending: their number, and each name with its size in the tooltip. One or two are named in the line itself. */
function filesChip(r?: any) {
  var files = r.files || [];
  var named = files.map(function (f?: any) { return f.name + " (" + size(f.size) + ")"; });
  var word = files.length <= 2 ? files.map(function (f?: any) { return f.name.split("/").pop(); }).join(", ") : L(files.length + " game files", files.length + " fichiers du jeu");
  return el("div", {}, [el("span", { class: "chip", title: named.join("\n"), text: word })]);
}

/** The cause the analysis found when the report arrived, as a chip (in the colour of its known-cause status when the cause is known), and how many loaded reports share its fingerprint in the tooltip. */
function causeChip(r?: any, sharing?: any) {
  if (!r.finding) return el("span", { class: "muted", text: r.kind !== "report" ? "" : "-" });
  var known = r.known || null;
  var count = r.fingerprint ? sharing[r.fingerprint] || 1 : 1;
  var tip = (r.fingerprint ? r.fingerprint + "\n" : "") + L(count + " loaded report(s) with the same signature", count + " rapport(s) chargé(s) avec la même signature");
  return el("span", { class: "chip cause-chip" + (known ? " analysis-known " + known.replace(" ", "-") : ""), title: tip, text: r.finding.replace(/_/g, " ").toLowerCase() });
}

/** The small Discord mark, drawn from attributes only (the page's policy allows no style attribute). It stands before a name that is a Discord name. */
var DISCORD_PATH = "M20.317 4.3698a19.7913 19.7913 0 00-4.8851-1.5152.0741.0741 0 00-.0785.0371c-.211.3753-.4447.8648-.6083 1.2495-1.8447-.2762-3.68-.2762-5.4868 0-.1636-.3933-.4058-.8742-.6177-1.2495a.077.077 0 00-.0785-.037 19.7363 19.7363 0 00-4.8852 1.515.0699.0699 0 00-.0321.0277C.5334 9.0458-.319 13.5799.0992 18.0578a.0824.0824 0 00.0312.0561c2.0528 1.5076 4.0413 2.4228 5.9929 3.0294a.0777.0777 0 00.0842-.0276c.4616-.6304.8731-1.2952 1.226-1.9942a.076.076 0 00-.0416-.1057c-.6528-.2476-1.2743-.5495-1.8722-.8923a.077.077 0 01-.0076-.1277c.1258-.0943.2517-.1923.3718-.2914a.0743.0743 0 01.0776-.0105c3.9278 1.7933 8.18 1.7933 12.0614 0a.0739.0739 0 01.0785.0095c.1202.099.246.1981.3728.2924a.077.077 0 01-.0066.1276 12.2986 12.2986 0 01-1.873.8914.0766.0766 0 00-.0407.1067c.3604.698.7719 1.3628 1.225 1.9932a.076.076 0 00.0842.0286c1.961-.6067 3.9495-1.5219 6.0023-3.0294a.077.077 0 00.0313-.0552c.5004-5.177-.8382-9.6739-3.5485-13.6604a.061.061 0 00-.0312-.0286zM8.02 15.3312c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9555-2.4189 2.157-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.9555 2.4189-2.1569 2.4189zm7.9748 0c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9554-2.4189 2.1569-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.946 2.4189-2.1568 2.4189Z";
function discordIcon(size?: any) {
  var ns = "http://www.w3.org/2000/svg";
  var svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("width", String(size || 14));
  svg.setAttribute("height", String(size || 14));
  svg.setAttribute("class", "discord-icon");
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", "Discord name");
  var title = document.createElementNS(ns, "title");
  title.textContent = "Discord name";
  svg.appendChild(title);
  var path = document.createElementNS(ns, "path");
  path.setAttribute("fill", "currentColor");
  path.setAttribute("d", DISCORD_PATH);
  svg.appendChild(path);
  return svg;
}

/** A player as a link to everything they sent: the name given to them (a Discord name, say) when there is one, with the short hash beside it. */
function playerLink(hash?: any, label?: any, stacked?: any, nameOnly?: any) {
  var link = el("a", { class: label ? "player-link" : "player-link pii", href: "/console/" + state.env + "/player/" + hash, title: "Everything this player sent",
    onclick: function (event?: any) { event.preventDefault(); showPlayer(hash); } });
  link.appendChild(document.createTextNode(label || hash));
  if (!label) return link;
  // With [nameOnly] the name stands alone (the hash is still in the link's address).
  if (nameOnly) return el("span", {}, [discordIcon(), link]);
  // In a table the hash goes under the name, so the column stays narrow; in a line of text it follows the name. The mark says the name is a Discord name.
  return stacked ? el("div", { class: "player-cell" }, [el("span", {}, [discordIcon(), link]), el("small", { class: "muted pii", text: hash })]) : el("span", {}, [discordIcon(), link, el("small", { class: "muted pii", text: " " + hash })]);
}

/** The name of a game as a link that opens it in this console. A game that is not in the catalog is asked from Steam, and the link is written when the name comes. With [pill] it is drawn as a pill with a page icon. */
function gameLink(appId?: any, pill?: any) {
  var game = allGames().filter(function (g?: any) { return g.appid === appId; })[0];
  if (!game) {
    game = { appid: appId, name: "App " + appId, vr: false, installable: true, extra: true };
    state.extra[appId] = game;
    resolveName(game);
  }
  var name = el("span", { text: game.name });
  var link = el("a", { class: pill ? "pill page-pill" : "game-link", href: "/console/" + state.env + "/" + appId,
    onclick: function (event?: any) { event.preventDefault(); state.current = game; state.view = "game"; drawGames(); loadVotes(); } }, pill ? [gameportMark(16), name] : [name]);
  if (game.pending) game.pending.then(function () { name.textContent = game.name; });
  return link;
}

/** The version of GamePort as a link to every answer and report that came from it; a version that is not a number (an "admin" vote) stays plain text. */
function versionLink(version?: any) {
  if (!/^\d{1,3}\.\d{1,3}\.\d{1,3}(-alpha\.\d{1,5})?$/.test(version || "")) return document.createTextNode(version || "");
  return el("a", { class: "ver-link", href: "/console/" + state.env + "/version/" + version, text: version, title: L("Every answer and report of this version", "Toutes les réponses et tous les rapports de cette version"),
    onclick: function (event?: any) { event.preventDefault(); showGroup("version", version); } });
}

/** What the page of a device is named after: the name when the list knows the device, else its model, else the kind of device (the relay groups the same way). */
function deviceKey(v?: any) {
  return v.deviceName || v.model || v.device || "";
}

/** A device (a headset, say) as a link to every answer and report that came from it. [plain] draws it as the strong title of a vote rather than as a small link. */
function deviceLink(v?: any, text?: any, tip?: any, plain?: any) {
  var key = deviceKey(v);
  // The tooltip of a title is the popover of the page, one line per line of the text.
  var label = plain ? el("strong", tip ? { text: text, tabindex: "0", "data-tip": tip, "aria-label": tip.split("\n").join(", ") } : { text: text }) : document.createTextNode(text);
  if (!key || key.length > 80 || !/^[\w %.\-:]+$/.test(key)) return label;
  return el("a", { class: "ver-link", href: "/console/" + state.env + "/device/" + encodeURIComponent(key), title: tip ? "" : L("Every answer and report of ", "Toutes les réponses et tous les rapports de ") + key,
    onclick: function (event?: any) { event.preventDefault(); showGroup("device", key); } }, [label]);
}

/** How long, in words: "5 min 12 s", "1 h 3 min". */
function lengthText(seconds?: any) {
  if (seconds < 60) return seconds + " s";
  if (seconds < 3600) return Math.floor(seconds / 60) + " min" + (seconds % 60 ? " " + (seconds % 60) + " s" : "");
  return Math.floor(seconds / 3600) + " h" + (Math.floor(seconds % 3600 / 60) ? " " + Math.floor(seconds % 3600 / 60) + " min" : "");
}

/** What the vote knows of the device and the game, one line each, for the tooltip of the device's name: the model, the system, the versions, the patch, the space, the settings and the run. */
function deviceTip(v?: any) {
  var c = v.context || {};
  var lines = [];
  var raw = [v.model, v.codename].filter(Boolean).join(" / ");
  if (raw) lines.push(raw);
  var system = [c.os ? "Android " + c.os + (c.sdk ? " (SDK " + c.sdk + ")" : "") : (c.sdk ? "SDK " + c.sdk : ""), c.osBuild].filter(Boolean).join(" · ");
  if (system) lines.push(L("System: ", "Système : ") + system);
  var versions = ["GamePort " + v.app, v.game ? L("game ", "jeu ") + v.game : ""].filter(Boolean).join(" · ");
  if (versions) lines.push(versions);
  if (c.patch !== undefined) {
    var gen = Math.floor(c.patch / 1000), rev = c.patch % 1000;
    lines.push(L("Patch: generation ", "Patch : génération ") + gen + (rev ? " (" + L("revision ", "révision ") + rev + ")" : "") + (c.upToDate === true ? L(", up to date", ", à jour") : c.upToDate === false ? L(", older than GamePort", ", plus ancien que GamePort") : ""));
  }
  var space = [c.freeMb !== undefined ? L("free space ", "espace libre ") + memoryText(c.freeMb) : "", c.ramMb ? L("memory ", "mémoire ") + memoryText(c.ramMb) : ""].filter(Boolean).join(" · ");
  if (space) lines.push(space.charAt(0).toUpperCase() + space.slice(1));
  var changed = [c.hz ? c.hz + " Hz" : "", c.cpu !== undefined && c.cpu >= 0 ? "CPU " + c.cpu : "", c.gpu !== undefined && c.gpu >= 0 ? "GPU " + c.gpu : ""].filter(Boolean).join(", ");
  if (c.hz !== undefined || c.cpu !== undefined || c.gpu !== undefined) lines.push(L("Settings changed: ", "Réglages modifiés : ") + (changed || L("none", "aucun")));
  if (c.driver !== undefined) lines.push(L("Graphics driver: ", "Pilote graphique : ") + (c.driver === "device" ? L("the device's", "celui de l'appareil") : c.driver) + (c.driverVersion ? " " + c.driverVersion : "") + (c.driverAsked ? L(", chosen by the player ", ", choisi par le joueur ") + c.driverAsked : "") + (c.driverReverted ? L(", the game did not start with it", ", le jeu n'a pas démarré avec") : ""));
  if (c.options !== undefined) lines.push(L("Compatibility options: ", "Options de compatibilité : ") + optionsText(c.options));
  if (c.runSeconds) lines.push(L("Last run: ", "Dernière partie : ") + lengthText(c.runSeconds));
  if (v.launch) lines.push(L("Arguments: ", "Arguments : ") + (v.launch.args || L("none", "aucun")));
  if (v.offline) lines.push(L("Worked offline", "A marché hors ligne"));
  return lines.join("\n");
}

/**
 * The popover of an icon: a small dark box above it (below when there is no room), in place of the browser's tooltip. One box for the whole page, filled and placed when the pointer
 * or the focus comes to an element with a data-tip, one line per line of the text, each drawn in the language picked. Its place is set through the style object: the page's
 * policy allows no style attribute, but the properties of an element may be set from the script.
 */
var tipBox = null;
function tipShow(target?: any) {
  var text = target.getAttribute("data-tip");
  if (!text) return;
  if (!tipBox) { tipBox = el("div", { class: "tip", role: "tooltip" }); document.body.appendChild(tipBox); }
  // A tooltip may be laid out: the element carries a function that draws it (the performance badge does), and the text stays what is read aloud.
  tipBox.classList.toggle("rich", typeof target.tipRich === "function");
  if (typeof target.tipRich === "function") {
    tipBox.textContent = "";
    tipBox.appendChild(target.tipRich());
  } else {
  var tones = (target.getAttribute("data-tip-tones") || "").split(",");
  if (tones.length > 1 || tones[0]) {
    // A line may take the colour of its answer: data-tip-tones names one tone per line (empty for none), drawn by the classes tone-works, tone-offline_only and tone-fails.
    tipBox.textContent = "";
    text.split("\n").forEach(function (line?: any, i?: any) {
      var shown = LANG === "fr" ? trText(line) : line;
      var cut = shown.indexOf(" : ");
      // Only the name of the answer takes the colour, the figure after it stays plain.
      if (tones[i] && cut > 0) tipBox.appendChild(el("div", {}, [el("span", { class: "tone-" + tones[i], text: shown.slice(0, cut) }), document.createTextNode(shown.slice(cut))]));
      else tipBox.appendChild(el("div", { text: shown }));
    });
  } else {
    tipBox.textContent = text.split("\n").map(function (line?: any) { return LANG === "fr" ? trText(line) : line; }).join("\n");
  }
  }
  tipBox.style.left = "0px";
  tipBox.style.top = "0px";
  var anchor = target.getBoundingClientRect();
  var box = tipBox.getBoundingClientRect();
  var left = Math.min(Math.max(8, anchor.left + anchor.width / 2 - box.width / 2), window.innerWidth - box.width - 8);
  var top = anchor.top - box.height - 8;
  if (top < 8) top = anchor.bottom + 8;
  tipBox.style.left = left + "px";
  tipBox.style.top = top + "px";
  tipBox.className = "tip on";
}
function tipHide() { if (tipBox) tipBox.className = "tip"; }
function tipTarget(event?: any) { return event.target && event.target.closest ? event.target.closest("[data-tip]") : null; }
document.addEventListener("mouseover", function (event?: any) { var t = tipTarget(event); if (t) tipShow(t); });
document.addEventListener("mouseout", function (event?: any) { if (tipTarget(event)) tipHide(); });
document.addEventListener("focusin", function (event?: any) { var t = tipTarget(event); if (t) tipShow(t); });
document.addEventListener("focusout", function (event?: any) { if (tipTarget(event)) tipHide(); });
window.addEventListener("scroll", tipHide, true);

/** An icon drawn from paths (24 by 24, a line in the current colour); the page's policy allows no style attribute, so the colour comes from a class. */
function iconSvg(paths?: any, size?: any, cls?: any) {
  var svg = svgNode("svg", { viewBox: "0 0 24 24", width: String(size), height: String(size), "aria-hidden": "true", class: "ico " + cls });
  paths.forEach(function (d?: any) { svg.appendChild(svgNode("path", { d: d })); });
  return svg;
}
var ANSWER_ICONS = { works: ["M4 12.5l5 5L20 6.5"], offline_only: ["M3 9c3-3 6 3 9 0s6 3 9 0", "M3 15c3-3 6 3 9 0s6 3 9 0"], fails: ["M6 6l12 12", "M18 6L6 18"], none: ["M6 12h12"] };
var ICON_WARN = ["M12 3l10 18H2z", "M12 10v5", "M12 18h.01"];
var ICON_REPORT = ["M6 3h9l4 4v14H6z", "M15 3v4h4", "M9 12h6", "M9 16h4"];
var ICON_DOWNLOAD = ["M12 4v11", "M7 11l5 5 5-5", "M5 20h14"];
var ICON_TRASH = ["M4 7h16", "M9 7V4h6v3", "M6 7l1 13h10l1-13", "M10 11v6", "M14 11v6"];
var ICON_HANDLED = ["M4 12.5l5 5L20 6.5"];
var ICON_ANALYSE = ["M11 4a7 7 0 100 14 7 7 0 000-14z", "M21 21l-4.7-4.7", "M8.5 11h5", "M11 8.5v5"];
var ICON_REOPEN = ["M3 12a9 9 0 109-9", "M3 4v5h5"];
/** The GamePort "G", the same mark as the console header, small enough for a pill. */
function gameportMark(size?: any) {
  var svg = svgNode("svg", { viewBox: "0 0 512 512", width: String(size), height: String(size), "aria-hidden": "true", class: "ico gp-mark" });
  svg.appendChild(svgNode("rect", { width: "512", height: "512", rx: "112", fill: "#222932" }));
  svg.appendChild(svgNode("path", { d: "M348.2,173 A124,124 0 1 0 380,256 L272,256", fill: "none", stroke: "#F5F5F7", "stroke-width": "48", "stroke-linecap": "round", "stroke-linejoin": "round" }));
  svg.appendChild(svgNode("path", { d: "M194,214 L194,298 Q194,312 206,305 L272,263 Q282,256 272,249 L206,207 Q194,200 194,214 Z", fill: "#F5F5F7", stroke: "#F5F5F7", "stroke-width": "8", "stroke-linejoin": "round" }));
  return svg;
}
var ICON_DATABASE = ["M12 3c-3.9 0-7 1.3-7 3s3.1 3 7 3 7-1.3 7-3-3.1-3-7-3z", "M5 6v6c0 1.7 3.1 3 7 3s7-1.3 7-3V6", "M5 12v6c0 1.7 3.1 3 7 3s7-1.3 7-3v-6"];
var ICON_FILTER = ["M3 5h18l-7 8v6l-4-2v-4z"];
var ICON_PIN = ["M9 4h6l-1 6 3 3H7l3-3z", "M12 13v7"];
var ICON_PLUS = ["M12 5v14", "M5 12h14"];
var ICON_NONE = ["M12 3a9 9 0 100 18 9 9 0 000-18", "M5.6 5.6l12.8 12.8"];

/** An outlined button with an icon before its words. [kind] is a variant of the button ("danger") or empty. */
function textButton(paths?: any, label?: any, kind?: any, onclick?: any) {
  return el("button", { type: "button", class: "btn with-icon" + (kind ? " " + kind : ""), onclick: onclick }, [iconSvg(paths, 16, ""), el("span", { text: label })]);
}

/** A round button that holds an icon alone: its words are the tooltip and the label read aloud. [kind] is a variant of the button ("fill", "danger") or empty. */
function iconButton(paths?: any, label?: any, kind?: any, onclick?: any) {
  var button = el("button", { type: "button", class: "btn icon" + (kind ? " " + kind : ""), title: label, "aria-label": label, onclick: onclick });
  button.appendChild(iconSvg(paths, 18, ""));
  return button;
}

/** What the player ticked as going wrong, as one icon: the problems are in its tooltip, so the column stays narrow. */
function problemIcon(codes?: any) {
  var text = codes.map(function (c?: any) { return ISSUE_LABELS[c] || c; }).join("\n");
  return el("span", { class: "ico-tip", tabindex: "0", "data-tip": text, "aria-label": text.replace(/\n/g, ", ") }, [iconSvg(ICON_WARN, 22, "ico-warn")]);
}

/** What became of the report, as a large icon in the colour of its state (green when the relay has it), the state in its tooltip. */
function reportIcon(state?: any) {
  var info = REPORT_STATES[state];
  if (!info) return document.createTextNode("");
  return el("span", { class: "ico-tip", tabindex: "0", "data-tip": info[0] + "\n" + info[2], "aria-label": info[0] }, [iconSvg(ICON_REPORT, 30, "ico-report-" + state)]);
}

/** The mark of an answer set as fixed by the developer: a wrench on the answer, what it was and since when in its tooltip, so that no sentence widens the column. */
function fixedMark(v?: any) {
  var before = answerKind({ verdict: v.verdict, issues: v.issues });
  var was = { works: ["it worked", "ça marchait"], works_controls: ["it worked, but not the controls", "ça marchait, mais pas les contrôles"], offline_only: ["offline only", "hors ligne seulement"], fails: ["it did not work", "ça ne marchait pas"] }[before] || [v.verdict, v.verdict];
  var text = L("Fixed on " + formatDay(v.fixed) + ", before: " + was[0], "Corrigé le " + formatDay(v.fixed) + ", avant : " + was[1]);
  return el("span", { class: "fixed-mark", tabindex: "0", "data-tip": text, "aria-label": text, text: "\ud83d\udd27" });
}

/** The answers as a table, for the page of a player (the version of each), of a version (the player and the device of each) and of a device (the player and the version of each): the rest is the same. */
function answersTable(votes?: any, kind?: any, replaced?: any) {
  // The answers a player then gave again for the same game, by player and game: they unfold under the answer that counts, from an arrow at the end of its line.
  var older = {};
  (replaced || []).forEach(function (v?: any) { var key = v.appId + " " + v.voter; (older[key] = older[key] || []).push(v); });
  var folds = Object.keys(older).length > 0;
  var head = ["Answer", "Game"].concat(kind === "player" ? [] : ["Player"], kind === "device" ? [] : ["Device"], kind === "version" ? [] : ["GamePort"], ["Day", "Problems", "Report"], folds ? [""] : []);
  // On the page of a player the two last columns are icons, to keep the width: the header is the same icon, small, with its name in the tooltip.
  var table = el("table", {}, [el("thead", {}, [el("tr", {}, head.map(function (h?: any) {
    if (kind === "player" && h === "Problems") return el("th", { class: "icon-cell", "data-tip": h, "aria-label": h }, [iconSvg(ICON_WARN, 16, "ico-warn")]);
    if (kind === "player" && h === "Report") return el("th", { class: "icon-cell", "data-tip": h, "aria-label": h }, [iconSvg(ICON_REPORT, 16, "ico-report-none")]);
    return el("th", h === "Answer" ? { text: h, class: "icon-cell" } : { text: h });
  }))])]);
  var body = el("tbody");
  var lineOf = function (v?: any) {
    var codes = issueCodes(v);
    var shown = v.fixed ? { verdict: "works", offline: false } : v;
    return el("tr", v.replaced ? { class: "replaced" } : {}, [
      el("td", { class: "icon-cell answer-cell" }, [el("span", { class: "answer-mark" }, [answerPill(shown), v.fixed ? fixedMark(v) : null])]),
      el("td", {}, [gameLink(v.appId), kind === "version" && v.game ? el("div", {}, [el("small", { class: "muted", text: v.game })]) : null, v.replaced ? el("div", {}, [el("small", { class: "muted", text: "replaced by a later answer" })]) : null, v.launch ? el("div", {}, [launchPill(v.launch)]) : null]),
      kind === "player" ? null : el("td", {}, [playerLink(v.voter, v.label, true)]),
      kind === "device" ? null : el("td", {}, [document.createTextNode(v.device), modelLine(v)]),
      // On the page of a player, a game they answered more than once shows the transition (✗ 0.9.1 → ✓ 0.9.4-alpha.13) in place of the version of the last answer, which it ends with.
      kind === "version" ? null : el("td", {}, [kind === "player" && v.trail ? trailLine(v, true) : versionLink(v.app)]),
      el("td", { text: formatDay(v.updated) }),
      kind === "player" ? el("td", { class: "icon-cell" }, [codes.length ? problemIcon(codes) : null]) : el("td", {}, [codes.length ? issuePills(codes) : document.createTextNode("")]),
      kind === "player" ? el("td", { class: "icon-cell" }, [reportIcon(v.reportState)]) : el("td", {}, [reportPill(v.reportState)]),
    ]);
  };
  votes.forEach(function (v?: any) {
    var line = lineOf(v);
    body.appendChild(line);
    if (!folds) return;
    var past = older[v.appId + " " + v.voter];
    var cell = el("td", { class: "fold-cell" });
    line.appendChild(cell);
    if (!past) return;
    var rows = past.map(function (old?: any) {
      var row = lineOf(old);
      row.appendChild(el("td", {}));
      row.hidden = true;
      body.appendChild(row);
      return row;
    });
    var label = L("History (", "Historique (") + past.length + ")";
    var button = el("button", { type: "button", class: "fold", "aria-expanded": "false", "aria-label": label, title: label, onclick: function () {
      var open = button.getAttribute("aria-expanded") !== "true";
      button.setAttribute("aria-expanded", String(open));
      rows.forEach(function (row?: any) { row.hidden = !open; });
    } });
    var chevron = svgNode("svg", { viewBox: "0 0 24 24", width: "16", height: "16", fill: "none", stroke: "currentColor", "stroke-width": "2.5", "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true" });
    chevron.appendChild(svgNode("path", { d: "M9 6l6 6-6 6" }));
    button.appendChild(chevron);
    cell.appendChild(button);
  });
  table.appendChild(body);
  return el("div", { class: "scroll" }, [table]);
}

/** An element of an SVG, drawn from attributes only (the page's policy allows no style attribute). */
function svgNode(tag?: any, attrs?: any) {
  var node = document.createElementNS("http://www.w3.org/2000/svg", tag);
  Object.keys(attrs).forEach(function (name?: any) { node.setAttribute(name, attrs[name]); });
  return node;
}

/**
 * The answers as bars in the colours of the answers, each with its count and its share; each bar is a button: [onPick] is called with the answer it stands for (or null for the same
 * one again). "It works, but not the controls" has its purple bar when the count has the key `works_controls` (`works` then leaves those answers out).
 */
function answerBars(count?: any, picked?: any, onPick?: any) {
  var total = count.works + (count.works_controls || 0) + count.offline_only + count.fails;
  var box = el("div", { class: "bars" });
  var rows = [["works", "Works"], ["offline_only", "Works offline only"], ["fails", "Does not work"]];
  if (count.works_controls !== undefined) rows.splice(1, 0, ["works_controls", "Works, with a controls problem"]);
  rows.forEach(function (row?: any) {
    var n = count[row[0]] || 0;
    var share = total ? (n * 100) / total : 0;
    var svg = svgNode("svg", { class: "bar", viewBox: "0 0 100 12", preserveAspectRatio: "none", role: "img", "aria-hidden": "true" });
    svg.appendChild(svgNode("rect", { x: "0", y: "0", width: "100", height: "12", rx: "3", class: "bar-track" }));
    if (n) svg.appendChild(svgNode("rect", { x: "0", y: "0", width: String(Math.max(share, 1.5)), height: "12", rx: "3", class: "bar-fill bar-" + row[0] }));
    box.appendChild(el("button", Object.assign({ type: "button", class: "bar-row", "aria-pressed": String(picked === row[0]), title: n ? L("Show only: ", "Afficher seulement : ") + W(row[1]) : "",
      onclick: function () { onPick(picked === row[0] ? null : row[0]); } }, n ? {} : { disabled: "disabled" }), [el("span", { text: row[1] }), svg, el("b", { text: String(n) }), el("small", { class: "muted", text: total ? Math.round(share) + " %" : "" })]));
  });
  return box;
}



/** The findings of a report, most certain first, each with the lines that prove it, then what the other answers of the same game say. */
function analysisCard(data?: any) {
  var box = el("div", { class: "analysis" });
  var levels = { high: L("certain", "certain"), medium: L("likely", "probable"), low: L("possible", "possible"), info: L("limit", "limite") };
  (data.warnings || []).forEach(function (w?: any) { box.appendChild(el("p", { class: "analysis-warning", text: L("Reading problem: ", "Problème de lecture : ") + w })); });
  if (!data.findings.length) box.appendChild(el("p", { class: "muted", text: L("Nothing found by the rules: the files hold no known signature.", "Rien trouvé par les règles : les fichiers ne contiennent aucune signature connue.") }));
  data.findings.forEach(function (f?: any) {
    var head = el("div", { class: "analysis-head" }, [el("span", { class: "analysis-level " + f.confidence, text: levels[f.confidence] || f.confidence }), el("strong", { text: f.code.replace(/_/g, " ").toLowerCase() })]);
    if (f.known) head.appendChild(el("span", { class: "analysis-known " + f.known.status.replace(" ", "-"), title: f.known.note, text: L("known", "connu") + ": " + f.known.title + " (" + f.known.status + ")" }));
    var proof = el("ul", { class: "analysis-proof" }, f.evidence.map(function (line?: any) { return el("li", { text: line }); }));
    box.appendChild(el("div", { class: "analysis-item " + f.kind }, [head, proof, el("p", { class: "muted", text: f.todo })]));
  });
  if (data.cross && data.cross.notes.length) {
    box.appendChild(el("h4", { text: L("Other answers for this game", "Autres réponses pour ce jeu") + " (" + data.cross.counts.players + ", " + data.cross.counts.works + L(" work, ", " fonctionnent, ") + data.cross.counts.fails + L(" fail", " échouent") + ")" }));
    box.appendChild(el("ul", { class: "analysis-proof" }, data.cross.notes.map(function (n?: any) { return el("li", { text: n.text }); })));
  } else if (data.cross) {
    box.appendChild(el("p", { class: "muted", text: L("Not enough other answers for this game to compare (" + data.cross.counts.players + ").", "Pas assez d'autres réponses pour ce jeu pour comparer (" + data.cross.counts.players + ").") }));
  }
  return box;
}

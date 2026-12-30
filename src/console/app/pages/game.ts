/** Writes the price of an app after the text of a button: free, or what it costs and, on sale, the discount. */
function addPrice(link?: any, appId?: any, game?: any, skipFree?: any) {
  call("/console/api/price?id=" + appId).then(function (p?: any) {
    if (state.current !== game) return;
    var text = p.free ? (skipFree ? "" : "Free") : p.price ? (p.discount ? "-" + p.discount + "% " : "") + p.price : "";
    if (text) link.appendChild(document.createTextNode(" · " + text));
  }).catch(function () {});
}

/** The Steam logo, drawn as an element: no image to load, so nothing for the page's policy to refuse. */
function steamLogo() {
  var ns = "http://www.w3.org/2000/svg";
  var svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("width", "14");
  svg.setAttribute("height", "14");
  svg.setAttribute("aria-hidden", "true");
  var path = document.createElementNS(ns, "path");
  path.setAttribute("fill", "currentColor");
  path.setAttribute("d", "M11.979 0C5.678 0 .511 4.86.022 11.037l6.432 2.658c.545-.371 1.203-.59 1.912-.59.063 0 .125.004.188.006l2.861-4.142V8.91c0-2.495 2.028-4.524 4.524-4.524 2.494 0 4.524 2.031 4.524 4.527s-2.03 4.525-4.524 4.525h-.105l-4.076 2.911c0 .052.004.105.004.159 0 1.875-1.515 3.396-3.39 3.396-1.635 0-3.016-1.173-3.331-2.727L.436 15.27C1.862 20.307 6.486 24 11.979 24c6.627 0 11.999-5.373 11.999-12S18.605 0 11.979 0zM7.54 18.21l-1.473-.61c.262.543.714.999 1.314 1.25 1.297.539 2.793-.076 3.332-1.375.263-.63.264-1.319.005-1.949s-.75-1.121-1.377-1.383c-.624-.26-1.29-.249-1.878-.03l1.523.63c.956.4 1.409 1.5 1.009 2.455-.397.957-1.497 1.41-2.454 1.012H7.54zm11.415-9.303c0-1.662-1.353-3.015-3.015-3.015-1.665 0-3.015 1.353-3.015 3.015 0 1.665 1.35 3.015 3.015 3.015 1.663 0 3.015-1.35 3.015-3.015zm-5.273-.005c0-1.252 1.013-2.266 2.265-2.266 1.249 0 2.266 1.014 2.266 2.266 0 1.251-1.017 2.265-2.266 2.265-1.253 0-2.265-1.014-2.265-2.265z");
  svg.appendChild(path);
  return svg;
}

/** The SteamDB page of an app, as a pill with a small database icon. */
function steamdbLink(appId?: any, title?: any) {
  var link = el("a", { class: "pill steamdb", href: "https://steamdb.info/app/" + appId + "/", target: "_blank", rel: "noopener", title: title }, [iconSvg(ICON_DATABASE, 14, "")]);
  link.appendChild(document.createTextNode("SteamDB"));
  return link;
}

/** The store page of an app, as a pill with the Steam logo and, once Steam has answered, the price: free, or what it costs and, on sale, the discount. */
function steamLink(appId?: any, game?: any, skipFree?: any) {
  var link = el("a", { class: "pill steam", href: "https://store.steampowered.com/app/" + appId, target: "_blank", rel: "noopener" }, [steamLogo()]);
  link.appendChild(document.createTextNode("Steam"));
  addPrice(link, appId, game, skipFree);
  return link;
}

/** The prices of a game elsewhere than on Steam, as a pill with a price tag. */
function dlcompareLink(name?: any) {
  var link = el("a", { class: "pill dlcompare", href: "https://www.dlcompare.fr/search?q=" + encodeURIComponent(name), target: "_blank", rel: "noopener" }, [iconSvg(["M4 4h7l9 9-7 7-9-9z", "M8 8h.01"], 14, "")]);
  link.appendChild(document.createTextNode("DLCompare"));
  return link;
}

/** What each kind of app is called in the label of its row of links. */
var APP_KINDS = { demo: ["Demo", "Démo"], playtest: ["Playtest", "Playtest"], beta: ["Beta", "Bêta"], application: ["App", "Appli"] };

/**
 * A row of links about one app: [label] says which app it is, then its page in this console (unless it is the page open), its Steam page and its SteamDB page. Every app the page
 * speaks of (the game itself, its demos, the full game of a demo) is one such row, so the buttons never leave doubt about which app they are for. [game] is the page open: a price that
 * arrives after the user left is not written.
 */
function appRow(label?: any, appId?: any, game?: any, skipFree?: any, here?: any) {
  var row = el("div", { class: "link-row" }, [el("small", { class: "link-label", text: label })]);
  if (!here) row.appendChild(gameLink(appId, true));
  row.appendChild(steamLink(appId, game, skipFree));
  row.appendChild(steamdbLink(appId, "SteamDB"));
  // The search of DLCompare by the name of the game: its pages are numbered by the site itself, so the page of a game cannot be written from here.
  if (here && game && game.name) row.appendChild(dlcompareLink(game.name));
  return row;
}

/** What the list says of a game the catalog marks as gone: what is gone, or only that it is when the catalog does not say (it was marked before it kept the reason). */
function goneShort(g?: any) {
  return g.delistedReason === "store" ? L(" · store page removed", " · page retirée") : g.delistedReason === "android" ? L(" · Android removed", " · Android retiré") : L(" · removed", " · retiré");
}

/** The same on the page of the game, in full. */
function goneLong(g?: any) {
  return g.delistedReason === "store" ? (g.android === "ready" ? L(" · store page removed, Android version still on Steam", " · page de la boutique retirée, version Android toujours sur Steam") : L(" · store page removed", " · page de la boutique retirée"))
    : g.delistedReason === "android" ? L(" · Android version removed, store page still there", " · version Android retirée, page de la boutique toujours là")
    : g.delistedReason === "both" ? L(" · removed from Steam", " · retiré de Steam")
    : L(" · no longer fully available", " · plus entièrement disponible");
}

function drawDetail() {
  var g = state.current;
  var panel = document.getElementById("detail");
  factClose();
  panel.textContent = "";
  var hero = el("div", { class: "hero" }, [el("div", {}, [
    el("h2", { text: g.name }),
    // Beside what the game is: the engine it is made with and Steam's online functions it uses, facts and not links.
    el("div", { class: "hero-facts" }, [el("div", { class: "meta", text: (g.extra ? L("Not in the catalog", "Pas dans le catalogue") + (g.type ? " · " + g.type : "") : (g.vr ? "VR" : "Flat")) + " · App " + g.appid + (g.installable || g.extra ? "" : g.delisted ? goneLong(g) : L(" · not published yet", " · pas encore publié")) + (g.why ? L(" · name unknown: ", " · nom inconnu : ") + g.why : "") }), el("div", { class: "fact-chips" }, [engineChip(state.engines), steamOnlineChip((state.steamOnline || []).filter(function (r?: any) { return r.appId === g.appid; })[0])])]),
  ])]);
  // On the image: the button of the list "My games", and the history of the price (in euros, for the developer).
  hero.appendChild(mineButton(g.appid));
  drawPrice(hero, g.appid, g);
  // One row of links for each app the page speaks of: this one, its demos (apps of the catalog whose parent it is), and the full game of a demo or a playtest. "Free" says nothing of a demo or a playtest.
  var kind = APP_KINDS[g.type] || ["Game", "Jeu"];
  var links = el("div", { class: "related" }, [appRow(L(kind[0], kind[1]), g.appid, g, g.type === "demo" || g.type === "playtest", true)]);
  state.games.filter(function (d?: any) { return d.parent === g.appid && d.type === "demo"; }).forEach(function (d?: any) {
    links.appendChild(appRow(L("Demo", "Démo"), d.appid, g, true, false));
  });
  if (g.parent) links.appendChild(appRow(L("Full game", "Jeu complet"), g.parent, g, false, false));
  hero.querySelector("div").appendChild(links);
  // Set through the style object: a style attribute would be refused by the page's policy.
  if (g.banner || g.header) hero.style.backgroundImage = "url('" + (g.banner || g.header) + "')";
  panel.appendChild(hero);

  // The table by model and the list of answers under it: a click in the table narrows the list to a brand, a model, or one answer of either.
  var modelsBox = el("div");
  var votesBox = el("div", { class: "votes-box" });
  var paintVotes = function () {
    var pick = state.votePick && state.votePick.appId === g.appid ? state.votePick : null;
    var choose = function (next?: any) {
      state.votePick = next && !samePick(next, pick) ? Object.assign({ appId: g.appid }, next) : null;
      paintVotes();
      if (state.votePick) votesBox.scrollIntoView({ behavior: "smooth", block: "start" });
    };
    modelsBox.textContent = "";
    modelsBox.appendChild(modelsCard(state.votes, pick, choose));
    drawVoteList(votesBox, pick, choose);
  };
  panel.appendChild(el("div", { id: "game-advice" }));
  drawAdvice();
  panel.appendChild(modelsBox);
  panel.appendChild(el("div", { id: "controllers-card" }));
  drawControllers();
  panel.appendChild(launchCard(state.launches));

  panel.appendChild(el("div", { id: "incompat" }));
  drawIncompatible();
  panel.appendChild(el("div", { id: "game-notices" }));
  drawGameNotices();
  panel.appendChild(el("div", { id: "game-defaults" }));
  drawGameDefaults();

  var device = select(DEVICES, "quest");
  // The precise device, by the kind picked: the headsets of that brand for a Quest, a Pico or a Samsung, a search in the list of devices for the others (the same choices as when a vote is changed).
  var addModel = "";
  var addFound = {};
  var addModelBox = el("span", { class: "model-box" });
  var drawAddModel = function () {
    addModelBox.textContent = "";
    var kind = device.value;
    if (kind === "quest" || kind === "pico" || kind === "samsung") {
      var labels = { "": "Not specified" };
      (state.deviceChoices || []).filter(function (c?: any) { return c.kind === kind; }).forEach(function (c?: any) { labels[c.model] = c.label; });
      var menu = select(Object.keys(labels), addModel, labels);
      menu.addEventListener("change", function () { addModel = menu.value; });
      addModelBox.appendChild(menu);
    } else {
      var list = el("datalist", { id: "add-models" });
      var typed = el("input", { type: "text", list: "add-models", placeholder: "Search a model" });
      typed.addEventListener("input", function () {
        var text = typed.value.trim();
        if (text === "") { addModel = ""; return; }
        if (addFound[text]) { addModel = addFound[text]; return; }
        if (text.length < 2) return;
        call("/console/api/models?q=" + encodeURIComponent(text)).then(function (data?: any) {
          list.textContent = "";
          addFound = {};
          data.models.forEach(function (m?: any) { var name = m.label + " (" + m.model + ")"; addFound[name] = m.model; list.appendChild(el("option", { value: name })); });
        }).catch(function () {});
      });
      addModelBox.appendChild(typed);
      addModelBox.appendChild(list);
    }
  };
  device.addEventListener("change", function () { addModel = ""; drawAddModel(); });
  drawAddModel();
  var verdict = select(Object.keys(VERDICTS), "works", VERDICTS);
  var offline = el("input", { type: "checkbox", id: "add-offline" });
  var offlineLabel = el("label", { class: "muted" }, [offline, document.createTextNode(" tried offline")]);
  var version = el("input", { type: "text", class: "field wide", "aria-label": "GamePort version", placeholder: "GamePort version (empty: the newest release)", maxlength: "32" });
  // Filled in with the newest release, so a vote added by hand comes from it unless another is typed.
  loadNewestRelease().then(function (newest?: any) { if (newest && !version.value) version.value = newest; }).catch(function () {});
  // What went wrong, to tick (several) for a vote that says something did: a dropdown with a box for each.
  var pressed = {};
  var multiSummary = el("summary", { text: "Problems: none" });
  var multiMenu = el("div", { class: "multi-menu" });
  Object.keys(ISSUE_LABELS).forEach(function (code?: any) {
    var box = el("input", { type: "checkbox" });
    box.addEventListener("change", function () {
      pressed[code] = box.checked;
      var names = Object.keys(ISSUE_LABELS).filter(function (c?: any) { return pressed[c]; }).map(function (c?: any) { return ISSUE_LABELS[c]; });
      multiSummary.textContent = names.length ? L("Problems: ", "Problèmes : ") + names.length + " (" + names.map(W).join(", ") + ")" : L("Problems: none", "Problèmes : aucun");
    });
    multiMenu.appendChild(el("label", {}, [box, document.createTextNode(ISSUE_LABELS[code])]));
  });
  var ticks = el("details", { class: "multi" }, [multiSummary, multiMenu]);
  var showTicks = function () { ticks.hidden = verdict.value === "works"; };
  verdict.addEventListener("change", showTicks);
  showTicks();
  var add = el("button", { type: "button", class: "btn fill", text: "Add a vote", onclick: function () {
    var message: any = { appId: g.appid, device: device.value, verdict: verdict.value, offline: offline.checked };
    var typed = version.value.trim();
    if (typed && !/^[0-9A-Za-z._-]{1,32}$/.test(typed)) { toast("The version: letters, digits, dots, dashes only", true); return; }
    if (typed) message.app = typed;
    if (addModel) message.model = addModel;
    var ticked = Object.keys(ISSUE_LABELS).filter(function (code?: any) { return pressed[code]; });
    if (verdict.value !== "works" && ticked.length) message.issues = ticked;
    if (!confirmWrite(L("Add a vote: ", "Ajouter un vote : ") + g.name + ", " + device.value + (addModel ? " (" + addModel + ")" : "") + ", " + W(VERDICTS[verdict.value]) + ".")) return;
    call("/console/api/add", message).then(function () { toast("Vote added"); loadVotes(); loadCounts(true).then(drawGames); }).catch(function (e?: any) { toast(e.message, true); });
  } });
  // Folded: it is a testing tool, and an open form invites a vote nobody meant to add.
  panel.appendChild(el("details", { class: "incompat" }, [
    el("summary", { text: "New vote (to try the console)" }),
    el("div", { class: "add" }, [device, addModelBox, verdict, ticks, version, offlineLabel, add]),
  ]));

  var reports = el("div");
  call("/console/api/reports?env=" + state.env + "&appId=" + g.appid + "&limit=200").then(function (data?: any) {
    if (!data.reports.length) return;
    reports.appendChild(el("h2", { text: "Reports of this game" }));
    reports.appendChild(reportsTable(data.reports, false, drawDetail));
  }).catch(function () {});
  paintVotes();
  panel.appendChild(votesBox);
  panel.appendChild(el("div", { class: "gap" }, [reports]));
}

/** The answers for the game: those [pick] names, or else those of the kind of device the console is narrowed to. */
function drawVoteList(box?: any, pick?: any, choose?: any) {
  box.textContent = "";
  var shown = state.votes.filter(function (v?: any) { return pick ? pickHolds(pick, v) : state.device === "all" || v.device === state.device; });
  if (pick) {
    var answer = MODEL_ANSWER_LABELS[pick.kind];
    var what = [pick.name === null ? pick.device.charAt(0).toUpperCase() + pick.device.slice(1) : pick.name || W("Model not sent")].concat(answer ? [W(answer)] : []).join(" · ");
    box.appendChild(el("div", { class: "votes-pick" }, [
      el("span", { class: "chip", text: what + " · " + answersText(shown.length) }),
      textButton(ICON_REOPEN, "Show every answer", "", function () { choose(null); }),
    ]));
  } else if (shown.length) box.appendChild(synthLine());
  if (!shown.length) { box.appendChild(el("p", { class: "muted", text: state.votes.length ? "No vote for this game on this device." : "No vote for this game." })); return; }
  var list = el("div", { class: "votes" });
  shown.forEach(function (v?: any) { list.appendChild(row(v)); });
  box.appendChild(list);
}

var ISSUE_LABELS = { no_image: "Nothing shows", flat_window: "Flat window instead of VR", closes: "Closes by itself", stuck_loading: "Stuck on loading", no_controls: "Controls missing or wrong", controls_nothing: "Controls: nothing responds", controls_button: "Controls: a button does not work", controls_hands: "Controls: hands badly placed", no_sound: "No sound", no_online: "Cannot play online", slow: "Slow or stuttering", no_passthrough: "No passthrough", visual: "Wrong colors or broken image", other: "Something else" };


var MODEL_ANSWER_LABELS = { works: "Works", works_controls: "Works, with a controls problem", offline_only: "Works offline only", fails: "Does not work" };

/** What a line of the table by model holds an answer under: the name of its device, empty when nothing is known of it. */
function modelKey(v?: any) {
  return v.deviceName || v.model || "";
}

/** Whether [v] is one of the answers [pick] names: a brand ([pick.name] null) or one of its models, and one kind of answer when [pick.kind] is set. */
function pickHolds(pick?: any, v?: any) {
  return v.device === pick.device && (pick.name === null || modelKey(v) === pick.name) && (!pick.kind || answerKind(v) === pick.kind);
}

function samePick(a?: any, b?: any) {
  return !!a && !!b && a.device === b.device && a.name === b.name && (a.kind || null) === (b.kind || null);
}

/** What the devices behind [votes] said they are, one line each with how many: the model and the codename as they were sent, or the version of GamePort that sent none. */
function referencesTip(votes?: any) {
  var count = {};
  votes.forEach(function (v?: any) {
    var line = [v.model, v.codename].filter(Boolean).join(" / ") || L("No reference sent", "Aucune référence envoyée") + " · GamePort " + v.app;
    count[line] = (count[line] || 0) + 1;
  });
  return Object.keys(count).sort(function (a?: any, b?: any) { return count[b] - count[a]; }).map(function (line?: any) { return line + "  × " + count[line]; }).join("\n");
}

/**
 * How the game does on each brand and each of its models, the worst model first: the answers as one bar, and beside a model what still goes wrong there. [votes] holds the last answer of
 * each player. [choose] is called with what was clicked (the filter of a line, or one block of a bar), [pick] is what is chosen now.
 */
function modelsCard(votes?: any, pick?: any, choose?: any) {
  if (!votes.length) return el("div", { class: "overview" }, [el("span", { class: "chip", text: "No vote counted" })]);
  var card = el("div", { class: "overview models" });
  var line = function (device?: any, name?: any, own?: any, title?: any, last?: any) {
    var count: any = { works: 0, works_controls: 0, offline_only: 0, fails: 0 };
    own.forEach(function (v?: any) { count[answerKind(v)]++; });
    var working = Math.round(100 * (count.works + count.works_controls) / own.length);
    var tone = count.fails * 2 >= own.length ? "fails" : working < 75 ? "offline_only" : "works";
    var here = pick && pick.device === device && pick.name === name;
    var filter = iconButton(ICON_FILTER, "Show these answers", "", function () { choose({ device: device, name: name, kind: null }); });
    filter.setAttribute("aria-pressed", String(!!here && !pick.kind));
    return el("div", { class: "model-row" + (name === null ? " is-brand" : "") }, [
      el("div", { class: "model-name" }, [title, filter]),
      el("b", { class: "model-share t-" + tone, text: working + " %" }),
      stackBar(answerParts(count), own.length, function (kind?: any) { choose({ device: device, name: name, kind: kind }); }, here ? pick.kind : null),
      last,
    ]);
  };
  DEVICES.forEach(function (d?: any) {
    var own = votes.filter(function (v?: any) { return v.device === d; });
    if (!own.length) return;
    var byModel = {};
    own.forEach(function (v?: any) { (byModel[modelKey(v)] = byModel[modelKey(v)] || []).push(v); });
    var bad = function (name?: any) { return byModel[name].filter(function (v?: any) { return answerKind(v) === "fails"; }).length / byModel[name].length; };
    var names = Object.keys(byModel).sort(function (a?: any, b?: any) { return (a ? 0 : 1) - (b ? 0 : 1) || bad(b) - bad(a) || byModel[b].length - byModel[a].length; });
    var group = el("section", { class: "model-group" }, [line(d, null, own, el("h3", { text: d }), el("small", { class: "muted", text: N(own.length, "player", "players", "joueur", "joueurs") }))]);
    names.forEach(function (name?: any) {
      var list = byModel[name], tip = referencesTip(list), problems = issueTally(list);
      var title = name ? deviceLink(list[0], name, tip, true) : el("span", { class: "muted", text: "Model not sent", tabindex: "0", "data-tip": tip });
      group.appendChild(line(d, name, list, title, problems.length ? issueCount(problems) : el("span", { class: "muted model-none", text: "No problem" })));
    });
    card.appendChild(group);
  });
  return card;
}

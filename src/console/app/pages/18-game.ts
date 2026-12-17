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
  var ns = "http://www.w3.org/2000/svg";
  var svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("width", "14");
  svg.setAttribute("height", "14");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "2");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  var top = document.createElementNS(ns, "ellipse");
  top.setAttribute("cx", "12"); top.setAttribute("cy", "6"); top.setAttribute("rx", "7"); top.setAttribute("ry", "3");
  var middle = document.createElementNS(ns, "path");
  middle.setAttribute("d", "M5 6v6c0 1.7 3.1 3 7 3s7-1.3 7-3V6");
  var bottom = document.createElementNS(ns, "path");
  bottom.setAttribute("d", "M5 12v6c0 1.7 3.1 3 7 3s7-1.3 7-3v-6");
  svg.appendChild(top); svg.appendChild(middle); svg.appendChild(bottom);
  var link = el("a", { class: "pill", href: "https://steamdb.info/app/" + appId + "/", target: "_blank", rel: "noopener", title: title });
  link.appendChild(svg);
  link.appendChild(document.createTextNode("SteamDB"));
  return link;
}

function drawDetail() {
  var g = state.current;
  var panel = document.getElementById("detail");
  panel.textContent = "";
  var hero = el("div", { class: "hero" }, [el("div", {}, [
    el("h2", { text: g.name }),
    el("div", { class: "meta", text: (g.extra ? L("Not in the catalog", "Pas dans le catalogue") + (g.type ? " · " + g.type : "") : (g.vr ? "VR" : "Flat")) + " · App " + g.appid + (g.installable || g.extra ? "" : L(" · not published yet", " · pas encore publié")) + (g.why ? L(" · name unknown: ", " · nom inconnu : ") + g.why : "") }),
  ])]);
  // On the image: the button of the list "My games", and the history of the price (in euros, for the developer).
  hero.appendChild(mineButton(g.appid));
  drawPrice(hero, g.appid, g);
  // The demos of this game (apps of the catalog whose parent it is), or the game a demo belongs to: a link opens each in the console, another goes to Steam.
  var demos = state.games.filter(function (d?: any) { return d.parent === g.appid && d.type === "demo"; });
  var parentGame = g.parent ? state.games.filter(function (d?: any) { return d.appid === g.parent; })[0] : null;
  var links = el("div", { class: "related" });
  var steamLink = el("a", { class: "pill", href: "https://store.steampowered.com/app/" + g.appid, target: "_blank", rel: "noopener" });
  steamLink.appendChild(steamLogo());
  steamLink.appendChild(document.createTextNode("Steam"));
  links.appendChild(steamLink);
  // The price, as the store shows it, inside the button: free, or what it costs and, on sale, the discount. "Free" says nothing of a demo or a playtest.
  addPrice(steamLink, g.appid, g, g.type === "demo" || g.type === "playtest");
  links.appendChild(steamdbLink(g.appid, L("SteamDB: ", "SteamDB : ") + g.name));
  {
    demos.forEach(function (d?: any) {
      links.appendChild(el("a", { class: "pill", href: "/console/" + state.env + "/" + d.appid, text: L("Demo: ", "Démo : ") + d.name }));
      links.appendChild(el("a", { class: "pill", href: "https://store.steampowered.com/app/" + d.appid, target: "_blank", rel: "noopener", text: "Steam" }));
    });
    if (g.parent) {
      // The full game of a demo or a playtest, on Steam, with its price.
      var parentLink = el("a", { class: "pill", href: "https://store.steampowered.com/app/" + g.parent, target: "_blank", rel: "noopener", title: parentGame ? parentGame.name : "App " + g.parent });
      parentLink.appendChild(steamLogo());
      parentLink.appendChild(document.createTextNode("View game"));
      links.appendChild(parentLink);
      addPrice(parentLink, g.parent, g, false);
      links.appendChild(steamdbLink(g.parent, "SteamDB: the full game"));
    }
  }
  hero.querySelector("div").appendChild(links);
  // Set through the style object: a style attribute would be refused by the page's policy.
  if (g.banner || g.header) hero.style.backgroundImage = "url('" + (g.banner || g.header) + "')";
  panel.appendChild(hero);

  // One card per kind of device: the three answers, and under them what the players ticked as going wrong (the votes that still are a problem).
  var overview = el("div", { class: "overview" });
  var counted = state.votes.map(function (v?: any) { return Object.assign({}, v, { verdict: v.fixed ? "works" : v.verdict }); });
  DEVICES.forEach(function (d?: any) {
    var own = counted.filter(function (v?: any) { return v.device === d; });
    if (!own.length) return;
    var number = function (verdict?: any) { return own.filter(function (v?: any) { return v.verdict === verdict; }).length; };
    var counts = el("div", { class: "counts" });
    [["works", "Works"], ["offline_only", "Offline only"], ["fails", "Does not work"]].forEach(function (pair?: any) {
      var n = number(pair[0]);
      counts.appendChild(el("span", { class: "count" + (n ? "" : " zero") }, [el("span", { class: "dot d-" + pair[0] }), document.createTextNode(W(pair[1]) + " " + n)]));
    });
    var card = el("div", { class: "dev-card" }, [el("h3", { text: d }), counts]);
    var tally = {};
    state.votes.filter(function (v?: any) { return !v.fixed && v.device === d; }).forEach(function (v?: any) {
      (v.issues || "").split(",").filter(Boolean).forEach(function (code?: any) { tally[code] = (tally[code] || 0) + 1; });
    });
    var codes = Object.keys(tally).sort(function (a?: any, b?: any) { return tally[b] - tally[a]; });
    if (codes.length) {
      card.appendChild(el("div", { class: "issues-label", text: "Problems reported" }));
      card.appendChild(issuePills(codes.map(function (c?: any) { return [c, tally[c]]; })));
    }
    overview.appendChild(card);
  });
  if (!overview.childNodes.length) overview.appendChild(el("span", { class: "chip", text: "No vote counted" }));
  panel.appendChild(overview);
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
  // The precise device, by the kind picked: the headsets of that brand for a Quest or a Pico, a search in the list of devices for the others (the same choices as when a vote is changed).
  var addModel = "";
  var addFound = {};
  var addModelBox = el("span", { class: "model-box" });
  var drawAddModel = function () {
    addModelBox.textContent = "";
    var kind = device.value;
    if (kind === "quest" || kind === "pico") {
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
    call("/console/api/add", message).then(function () { toast("Vote added"); loadVotes(); loadCounts().then(drawGames); }).catch(function (e?: any) { toast(e.message, true); });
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
  var shown = state.votes.filter(function (v?: any) { return state.device === "all" || v.device === state.device; });
  if (!shown.length) { panel.appendChild(el("p", { class: "muted", text: state.votes.length ? "No vote for this game on this device." : "No vote for this game." })); panel.appendChild(reports); return; }
  panel.appendChild(synthLine());
  var list = el("div", { class: "votes" });
  shown.forEach(function (v?: any) { list.appendChild(row(v)); });
  panel.appendChild(list);
  panel.appendChild(el("div", { class: "gap" }, [reports]));
}

var ISSUE_LABELS = { no_image: "Nothing shows", flat_window: "Flat window instead of VR", closes: "Closes by itself", stuck_loading: "Stuck on loading", no_controls: "Controls missing or wrong", controls_nothing: "Controls: nothing responds", controls_button: "Controls: a button does not work", controls_hands: "Controls: hands badly placed", no_sound: "No sound", no_online: "Cannot play online", slow: "Slow or stuttering", no_passthrough: "No passthrough", visual: "Wrong colors or broken image", other: "Something else" };


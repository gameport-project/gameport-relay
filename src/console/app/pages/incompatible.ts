function textField(label?: any, value?: any, long?: any) {
  var input = el(long ? "textarea" : "input", { type: "text", "aria-label": label, placeholder: label, maxlength: long ? "400" : "80", rows: "2" });
  input.value = value || "";
  return input;
}

/**
 * One line of the incompatible list as a form: the reason, the devices it holds for, and save (or take off). [entry] is null for a new line. A game can have a line for
 * each reason, each limited to its own devices.
 */
function incompatibleForm(game?: any, entry?: any, labels?: any, ids?: any) {
  var reason = select(ids, entry ? entry.reason : ids[0], labels);
  var where = devicesField(entry ? entry.devices : []);
  var preview = el("div", { class: "muted reason-preview" });
  var showText = function () {
    var r = state.reasons.filter(function (x?: any) { return x.id === reason.value; })[0];
    preview.textContent = "";
    if (!r) return;
    // Each language on its own line, the title first: the two were run together in one paragraph.
    preview.appendChild(el("p", {}, [el("b", { text: "EN" }), document.createTextNode(r.title.en + ": " + r.text.en)]));
    preview.appendChild(el("p", {}, [el("b", { text: "FR" }), document.createTextNode(r.title.fr + " : " + r.text.fr)]));
  };
  reason.addEventListener("change", showText);
  showText();
  var save = el("button", { type: "button", class: "btn fill", text: entry ? "Change the reason" : "Mark as incompatible", onclick: function () {
    var message: any = { env: state.env, appId: game.appid, name: game.name, reason: reason.value, devices: where.value() };
    if (entry) message.was = entry.reason;
    if (!confirmWrite((entry ? L("Change the reason for ", "Changer la raison pour ") : L("Mark as incompatible: ", "Marquer comme incompatible : ")) + game.name + " (" + labels[reason.value] + L("). The app and the site show it at once.", "). L'app et le site l'affichent immédiatement."))) return;
    call("/console/api/incompatible-set", message).then(function () { toast("Saved"); loadIncompatible(); }).catch(function (e?: any) { toast(e.message, true); });
  } });
  var children = [reason, preview, el("small", { class: "muted", text: "Limited to these devices (none chosen: every device)" }), where.node, save];
  if (entry) {
    children.push(el("button", { type: "button", class: "btn danger", text: "Make compatible", onclick: function () {
      if (!confirmWrite(L("Take ", "Retirer ") + game.name + L(" off the incompatible list.", " de la liste des incompatibles."))) return;
      call("/console/api/incompatible-remove", { env: state.env, appId: game.appid, reason: entry.reason }).then(function () { toast("Taken off the list"); loadIncompatible(); }).catch(function (e?: any) { toast(e.message, true); });
    } }));
  }
  return el("div", { class: "add stack" }, children);
}

/** The block of the open game that says whether it is on the list of incompatible games: a line for each reason, chosen from the table of reasons, never typed. */
function drawIncompatible() {
  var g = state.current;
  var holder = document.getElementById("incompat");
  if (!holder) return;
  holder.textContent = "";
  var own = state.incompat[g.appid] || [];
  if (!state.reasons.length) {
    holder.appendChild(el("div", { class: "add stack" }, [el("strong", { text: "Compatibility" }), el("p", { class: "muted", text: "No reason yet: add one first, then a game can be marked as incompatible." }), el("button", { type: "button", class: "btn", text: "Add a reason", onclick: showReasons })]));
    return;
  }
  var labels = {};
  state.reasons.forEach(function (r?: any) { labels[r.id] = r.title[LANG] || r.title.en; });
  var ids = state.reasons.map(function (r?: any) { return r.id; });
  var children = [el("strong", { text: own.length ? "Incompatible: shown as such in the app and on the site" : "Compatibility" })];
  own.forEach(function (entry?: any) { children.push(incompatibleForm(g, entry, labels, ids)); });
  if (own.length) children.push(el("strong", { text: "Add another reason" }));
  children.push(incompatibleForm(g, null, labels, ids));
  // Folded: it is rarely used, and it pushed the votes down the page. The line says where the game stands.
  var summary = el("summary", { text: own.length ? L("Incompatible: ", "Incompatible : ") + own.map(function (e?: any) { return labels[e.reason] || e.reason; }).join(", ") : "Compatibility: not marked as incompatible" });
  var box = el("details", { class: "incompat" + (own.length ? " is-incompatible" : "") }, [summary, el("div", { class: "incompat-body" }, children)]);
  holder.appendChild(box);
}

/**
 * The devices an incompatible game is limited to: a box for each kind of device, and a field for model names (Quest 3, Pico 4), comma-separated. Nothing chosen means every
 * device. value() gives the names to send.
 */
function devicesField(initial?: any) {
  var HEADSETS = ["Meta Quest 1", "Meta Quest 2", "Meta Quest 3", "Meta Quest 3S", "Meta Quest Pro", "Pico 4", "Pico 4 Pro", "Pico 4 Enterprise", "Pico 4 Ultra", "Pico Space Pro", "Samsung Galaxy XR"];
  var KIND_LABEL = { quest: "Quest (all)", pico: "Pico (all)", samsung: "Samsung (all)", phone: "Phone (all)", tablet: "Tablet (all)", other: "Other (all)" };
  var items = (initial || []).map(function (t?: any) { return DEVICES.indexOf(t.toLowerCase()) >= 0 ? { token: t.toLowerCase(), label: KIND_LABEL[t.toLowerCase()] } : { token: t, label: t }; });
  var chips = el("span", { class: "dev-chips" });
  var input = el("input", { type: "text", class: "dev-input", "aria-label": "Add a brand or a model", placeholder: "Add a brand or a model", maxlength: "40", autocomplete: "off" });
  var menu = el("div", { class: "dev-menu", hidden: "hidden" });
  var box = el("div", { class: "dev-box" }, [chips, input, menu]);
  var asked = 0;
  var suggestions = [];

  function has(token?: any) { return items.some(function (i?: any) { return i.token.toLowerCase() === token.toLowerCase(); }); }
  function add(item?: any) {
    if (!item || !item.token || has(item.token)) return;
    items.push(item);
    input.value = "";
    drawChips();
    suggest();
  }
  function drawChips() {
    chips.textContent = "";
    items.forEach(function (item?: any, index?: any) {
      chips.appendChild(el("span", { class: "dev-chip" }, [
        el("span", { text: item.label }),
        el("button", { type: "button", class: "dev-x", "aria-label": "Remove", text: "×", onclick: function () { items.splice(index, 1); drawChips(); } }),
      ]));
    });
  }
  function drawMenu() {
    menu.textContent = "";
    suggestions.forEach(function (item?: any) {
      menu.appendChild(el("button", { type: "button", class: "dev-option" + (item.group ? " is-group" : ""), text: item.label, onmousedown: function (event?: any) { event.preventDefault(); add(item); } }));
    });
    var typed = input.value.trim();
    if (!suggestions.length) menu.appendChild(el("p", { class: "muted dev-none", text: typed ? "No match: Enter adds what is typed." : "Nothing to suggest." }));
    menu.hidden = false;
  }
  function suggest() {
    var text = input.value.trim().toLowerCase();
    var local = [];
    DEVICES.forEach(function (k?: any) { if (!text || k.indexOf(text) >= 0 || KIND_LABEL[k].toLowerCase().indexOf(text) >= 0) local.push({ token: k, label: KIND_LABEL[k], group: true }); });
    HEADSETS.forEach(function (h?: any) { if (!text || h.toLowerCase().indexOf(text) >= 0) local.push({ token: h, label: h }); });
    suggestions = local.filter(function (i?: any) { return !has(i.token); });
    drawMenu();
    if (text.length < 2) return;
    var mine = ++asked;
    call("/console/api/models?q=" + encodeURIComponent(text)).then(function (data?: any) {
      if (mine !== asked) return;
      var seen = suggestions.map(function (i?: any) { return i.label.toLowerCase(); });
      (data.models || []).forEach(function (m?: any) {
        // A headset goes by its name (Meta Quest 3, Pico 4, Samsung Galaxy XR), another device by the code it calls itself.
        var headset = /^(Meta Quest|Pico|Samsung Galaxy XR)/.test(m.label);
        var item = headset ? { token: m.label, label: m.label } : { token: m.model, label: m.label + " (" + m.model + ")" };
        if (!has(item.token) && seen.indexOf(item.label.toLowerCase()) < 0) { seen.push(item.label.toLowerCase()); suggestions.push(item); }
      });
      drawMenu();
    }).catch(function () { /* the local suggestions stay */ });
  }
  input.addEventListener("focus", suggest);
  input.addEventListener("input", suggest);
  input.addEventListener("blur", function () { menu.hidden = true; });
  input.addEventListener("keydown", function (event?: any) {
    if (event.key === "Enter") {
      event.preventDefault();
      var typed = input.value.trim();
      if (suggestions.length && typed) add(suggestions[0]);
      else if (typed && /^[A-Za-z0-9][A-Za-z0-9 .+-]*$/.test(typed)) add({ token: typed, label: typed });
    } else if (event.key === "Backspace" && !input.value && items.length) { items.pop(); drawChips(); }
    else if (event.key === "Escape") menu.hidden = true;
  });
  drawChips();
  return {
    node: box,
    value: function () { return items.map(function (i?: any) { return i.token; }); },
  };
}

/**
 * A field to choose several games: what is typed filters the catalog by name (or by app id) in a menu, a click adds a game as a chip in the box and the menu stays open for the next one.
 * value() gives the games chosen; [onChange] is told at each change. The same box as the one for devices.
 */
function gamesField(onChange?: any) {
  var items = [];
  var chips = el("span", { class: "dev-chips" });
  var input = el("input", { type: "text", class: "dev-input", "aria-label": "Add a game", placeholder: "Add a game: type its name", maxlength: "60", autocomplete: "off" });
  var menu = listMenu(function (line?: any) { add(line.game); }, true);
  var box = el("div", { class: "dev-box games-box" }, [chips, input, menu.node]);

  function has(game?: any) { return items.some(function (i?: any) { return i.appid === game.appid; }); }
  function changed() { if (onChange) onChange(); }
  function add(game?: any) {
    if (!game || has(game)) return;
    items.push(game);
    input.value = "";
    drawChips();
    suggest();
    changed();
    input.focus();
  }
  function drawChips() {
    chips.textContent = "";
    items.forEach(function (game?: any, index?: any) {
      chips.appendChild(el("span", { class: "dev-chip" }, [
        el("span", { text: game.name }),
        el("button", { type: "button", class: "dev-x", "aria-label": "Remove", text: "×", onclick: function () { items.splice(index, 1); drawChips(); suggest(); changed(); } }),
      ]));
    });
  }
  function suggest() {
    var text = input.value.trim().toLowerCase();
    var all = allGames();
    var matches = all.filter(function (g?: any) { return !has(g) && (!text || g.name.toLowerCase().indexOf(text) >= 0 || String(g.appid) === text); }).slice(0, 40);
    // A number the catalog does not know can still be added as it is.
    if (/^[0-9]{3,10}$/.test(text) && !has({ appid: Number(text) }) && !all.some(function (g?: any) { return String(g.appid) === text; })) matches.unshift({ appid: Number(text), name: "App " + text });
    menu.show(matches.map(function (game?: any) { return { value: game.name, game: game, mark: function () { return gameCover(game); } }; }), "No game found.");
  }
  input.addEventListener("focus", suggest);
  input.addEventListener("input", suggest);
  input.addEventListener("blur", menu.close);
  input.addEventListener("keydown", function (event?: any) {
    if (event.key === "Backspace" && !input.value && items.length) { items.pop(); drawChips(); suggest(); changed(); }
    else { if (event.key === "Enter") event.preventDefault(); menu.key(event, suggest); }
  });
  drawChips();
  return { node: box, value: function () { return items.slice(); } };
}

/** The devices of a game in a few words, or nothing when it is incompatible everywhere. */
function devicesText(devices?: any) {
  return devices && devices.length ? L("Only on: ", "Seulement sur : ") + devices.join(", ") : "";
}

/** Opens a game of the list on its own page. */
function openGame(appId?: any) {
  var found = allGames().filter(function (g?: any) { return g.appid === appId; })[0];
  if (!found) { found = { appid: appId, name: "App " + appId, vr: false, installable: true, extra: true }; state.extra[appId] = found; resolveName(found); }
  state.current = found; state.view = "game"; drawGames(); loadVotes();
}

/** The page of the incompatible games: the games by reason, a game moved to another reason or taken off in place, and a game added to a reason without opening its page. */
/**
 * The bar above a list of folds: a filter that narrows the lines (by what each carries in data-find) and opens the groups that still have one, and two buttons that open or close
 * every fold. It is put in [panel] where it is called; [ready]() is called once the list is drawn, to apply what is typed.
 */
function listTools(panel?: any, placeholder?: any) {
  var filter = el("input", { type: "search", class: "list-filter", placeholder: placeholder, "aria-label": placeholder });
  function setAll(open?: any) { Array.prototype.forEach.call(panel.querySelectorAll("details.fold"), function (d?: any) { d.open = open; }); }
  panel.appendChild(el("div", { class: "list-tools" }, [
    filter,
    el("button", { type: "button", class: "btn", text: "Expand all", onclick: function () { setAll(true); } }),
    el("button", { type: "button", class: "btn", text: "Collapse all", onclick: function () { setAll(false); } }),
  ]));
  function apply() {
    var text = filter.value.trim().toLowerCase();
    Array.prototype.forEach.call(panel.querySelectorAll("[data-find]"), function (line?: any) {
      line.hidden = !!text && (line.getAttribute("data-find") || "").indexOf(text) < 0;
    });
    // A group with no line left is hidden, and a group that still has one is opened so the match is seen.
    Array.prototype.forEach.call(panel.querySelectorAll("details.fold:not([data-find])"), function (group?: any) {
      var inside = group.querySelectorAll("[data-find]");
      if (!inside.length) return;
      var visible = Array.prototype.filter.call(inside, function (line?: any) { return !line.hidden; }).length;
      group.hidden = !!text && visible === 0;
      if (text && visible) group.open = true;
    });
  }
  filter.addEventListener("input", apply);
  return { ready: apply };
}

/** The two tabs of the incompatibility page: the games on the list, and the reasons they name. */
function incompatTabs(active?: any) {
  function tab(key?: any, text?: any, show?: any) { return el("button", { type: "button", class: "tab", role: "tab", "aria-selected": String(active === key), text: text, onclick: show }); }
  return el("div", { class: "tabs", role: "tablist" }, [tab("games", "Incompatible games", showIncompatible), tab("reasons", "Incompatibility reasons", showReasons)]);
}

function showIncompatible() {
  state.current = null;
  state.view = "incompatible";
  drawGames();
  drawIncompatibleList();
}

function drawIncompatibleList() {
  var panel = document.getElementById("detail");
  panel.textContent = "";
  panel.appendChild(incompatTabs("games"));
  panel.appendChild(el("h2", { text: L("Incompatible games", "Jeux incompatibles") + " (" + (state.env === "prod" ? "production" : "test") + ")" }));
  if (!state.reasons.length) {
    panel.appendChild(el("div", { class: "add stack" }, [el("p", { class: "muted", text: "No reason yet: add one first, then a game can be marked as incompatible." }), el("button", { type: "button", class: "btn", text: "Add a reason", onclick: showReasons })]));
    return;
  }
  var title = function (r?: any) { return r.title[LANG] || r.title.en; };
  var labels = {};
  state.reasons.forEach(function (r?: any) { labels[r.id] = title(r); });
  var ids = state.reasons.map(function (r?: any) { return r.id; });

  // Adding: games chosen in a dropdown by their name, then the reason and the devices. Every game chosen is marked in one go.
  var reason = select(ids, ids[0], labels);
  var where = devicesField([]);
  var mark = el("button", { type: "button", class: "btn fill", text: "Mark as incompatible" });
  var chosen = gamesField(function () {
    var count = chosen.value().length;
    mark.textContent = count > 1 ? L("Mark " + count + " games as incompatible", "Marquer " + count + " jeux comme incompatibles") : "Mark as incompatible";
  });
  mark.addEventListener("click", function () {
    var picked = chosen.value();
    if (!picked.length) { toast("Choose a game first.", true); return; }
    var devices = where.value();
    if (!confirmWrite(L("Mark as incompatible: ", "Marquer comme incompatible : ") + picked.map(function (g?: any) { return g.name; }).join(", ") + " (" + labels[reason.value] + L("). The app and the site show it at once.", "). L'app et le site l'affichent immédiatement."))) return;
    picked.reduce(function (chain?: any, game?: any) {
      return chain.then(function () { return call("/console/api/incompatible-set", { env: state.env, appId: game.appid, name: game.name, reason: reason.value, devices: devices }); });
    }, Promise.resolve()).then(function () { toast("Saved"); loadIncompatible(); }).catch(function (e?: any) { toast(e.message, true); loadIncompatible(); });
  });
  panel.appendChild(el("div", { class: "add stack" }, [el("strong", { text: "Add games to a reason" }), chosen.node, reason, el("small", { class: "muted", text: "Limited to these devices (none chosen: every device)" }), where.node, mark]));

  // The list, by reason: each reason folds, each game is one line that opens to its form. A filter narrows the lines, and the folds can be opened or closed at once.
  state.folds = state.folds || {};
  var tools = listTools(panel, "Filter the list by game name or app id");
  var any = false;
  state.reasons.forEach(function (r?: any) {
    var games = [].concat.apply([], Object.keys(state.incompat).map(function (id?: any) { return state.incompat[id]; })).filter(function (g?: any) { return g.reason === r.id; }).sort(function (a?: any, b?: any) { return a.name.localeCompare(b.name); });
    any = any || games.length > 0;
    var key = "reason:" + r.id;
    var box = el("details", { class: "reason fold" }, [
      el("summary", {}, [el("strong", { text: title(r) }), el("span", { class: "chip", text: N(games.length, "game", "games", "jeu", "jeux") }), r.kind === "warns" ? el("span", { class: "chip", text: "Warns only" }) : null]),
    ]);
    box.open = state.folds[key] === undefined ? games.length > 0 && games.length <= 6 : state.folds[key];
    box.addEventListener("toggle", function () { state.folds[key] = box.open; });
    var rows = games.length ? games.map(function (g?: any) {
      var move = select(ids, g.reason, labels);
      var where = devicesField(g.devices);
      var open = el("a", { href: "/console/" + state.env + "/" + g.appId, class: "game-link", text: g.name, onclick: function (event?: any) { event.preventDefault(); event.stopPropagation(); openGame(g.appId); } });
      var save = el("button", { type: "button", class: "btn fill", text: "Save", onclick: function () {
        if (!confirmWrite(L("Change the reason for ", "Changer la raison pour ") + g.name + " (" + labels[move.value] + L("). The app and the site show it at once.", "). L'app et le site l'affichent immédiatement."))) return;
        call("/console/api/incompatible-set", { env: state.env, appId: g.appId, name: g.name, reason: move.value, devices: where.value(), was: g.reason }).then(function () { toast("Saved"); loadIncompatible(); }).catch(function (e?: any) { toast(e.message, true); });
      } });
      var off = el("button", { type: "button", class: "btn danger", text: "Make compatible", onclick: function () {
        if (!confirmWrite(L("Take ", "Retirer ") + g.name + L(" off the incompatible list.", " de la liste des incompatibles."))) return;
        call("/console/api/incompatible-remove", { env: state.env, appId: g.appId, reason: g.reason }).then(function () { toast("Taken off the list"); loadIncompatible(); }).catch(function (e?: any) { toast(e.message, true); });
      } });
      var row = el("details", { class: "entry fold" }, [
        el("summary", { class: "entry-sum" }, [el("b", {}, [open]), el("span", { class: "muted", text: String(g.appId) }), el("span", { class: "chip", text: g.devices.length ? g.devices.join(", ") : "All devices" })]),
        el("div", { class: "entry-controls" }, [move, where.node, el("span", { class: "spacer" }), save, off]),
      ]);
      row.setAttribute("data-find", (g.name + " " + g.appId).toLowerCase());
      return row;
    }) : [el("p", { class: "muted", text: "None yet" })];
    rows.forEach(function (row?: any) { box.appendChild(row); });
    panel.appendChild(box);
  });
  tools.ready();
  if (!any) panel.appendChild(el("p", { class: "muted", text: "No game is marked as incompatible." }));
}


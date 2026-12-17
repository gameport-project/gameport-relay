/** The messages shown on the page of a game, apart from its compatibility: a form to add one and the list of those that exist, each line editable. */
function showNotices() {
  state.current = null;
  state.view = "notices";
  drawGames();
  loadNotices();
}

/** Reads the messages of the set again, and draws them where they are open: their page, or the block of the open game. */
function loadNotices() {
  return call("/console/api/notices?env=" + state.env).then(function (data?: any) {
    state.notices = data.notices;
    state.noticesMissing = !!data.missingTable;
  }).catch(function (e?: any) {
    state.notices = [];
    state.noticesMissing = false;
    toast(e.message, true);
  }).then(function () {
    if (state.view === "notices") drawNotices();
    else if (state.current && state.view === "game") drawGameNotices();
  });
}

/** The fields of one message: its identifier, tone, title and text in each language and the devices it holds for, each with its label. [initial] is the message to change, none for a new one. */
function noticeFields(initial?: any) {
  var n = initial || { id: "", tone: "warning", title: { en: "", fr: "" }, text: { en: "", fr: "" }, devices: [] };
  function labelled(caption?: any, control?: any) { return el("label", { class: "notice-field" }, [el("span", { class: "muted", text: caption }), control]); }
  var id = el("input", { type: "text", maxlength: "40", placeholder: "post-processing", value: n.id });
  var tone = select(["warning", "info"], n.tone, { warning: "Warning: in orange, something to do or to know first", info: "Information: said without alarm" });
  var titleFr = el("input", { type: "text", maxlength: "80", value: n.title.fr });
  var titleEn = el("input", { type: "text", maxlength: "80", value: n.title.en });
  var textFr = el("textarea", { rows: "4", maxlength: "400", text: n.text.fr });
  var textEn = el("textarea", { rows: "4", maxlength: "400", text: n.text.en });
  var where = devicesField(n.devices);
  return {
    node: el("div", { class: "notice-fields" }, [
      el("div", { class: "notice-grid" }, [labelled("Identifier (lowercase letters, digits, hyphens)", id), labelled("Tone", tone)]),
      el("div", { class: "notice-grid" }, [labelled("Title (français)", titleFr), labelled("Title (English)", titleEn)]),
      el("div", { class: "notice-grid" }, [labelled("Text (français), starts with a lowercase letter", textFr), labelled("Text (English), starts with a lowercase letter", textEn)]),
      labelled("Limited to these devices (none chosen: every device)", where.node),
    ]),
    value: function () {
      return { id: id.value.trim(), tone: tone.value, title: { fr: titleFr.value.trim(), en: titleEn.value.trim() }, text: { fr: textFr.value.trim(), en: textEn.value.trim() }, devices: where.value() };
    },
  };
}

/** The confirmation before a write in [env], which may not be the set that is shown (a message sent to the other one). */
function confirmWriteIn(env?: any, text?: any) {
  return window.confirm((env === "prod" ? "PRODUCTION\n\n" : "") + text + "\n\nThis cannot be undone.");
}

/** Saves a message for a game in [env]; [was] is the identifier it had before when it changes. */
function saveNotice(env?: any, appId?: any, name?: any, message?: any, was?: any) {
  return call("/console/api/notice-set", Object.assign({ env: env, appId: appId, name: name }, message, was ? { was: was } : {}));
}

/** One message of a game, folded to a line (game, identifier, tone, title) that opens to its form: save, send to the other set as it is typed now, remove. */
function noticeRow(n?: any, withGame?: any) {
  var other = state.env === "prod" ? "test" : "prod";
  var otherName = other === "prod" ? "production" : "test";
  var fields = noticeFields(n);
  // Other games the same message is given to, chosen like when it is created.
  var others = gamesField(function () {});
  function more() { return others.value().filter(function (g?: any) { return g.appid !== n.appId; }); }
  function also(games?: any) { return games.length ? " Also add it to " + games.map(function (g?: any) { return g.name; }).join(", ") + "." : ""; }
  function saveOthers(env?: any, games?: any, message?: any) {
    return games.reduce(function (chain?: any, g?: any) { return chain.then(function () { return saveNotice(env, g.appid, g.name, message); }); }, Promise.resolve());
  }
  var save = el("button", { type: "button", class: "btn fill", text: "Save", onclick: function () {
    var message = fields.value();
    var games = more();
    if (!confirmWrite("Change the message " + n.id + " of " + n.name + "." + also(games) + " The app shows it at once.")) return;
    saveNotice(state.env, n.appId, n.name, message, n.id).then(function () { return saveOthers(state.env, games, message); })
      .then(function () { toast("Saved"); loadNotices(); }).catch(function (e?: any) { toast(e.message, true); loadNotices(); });
  } });
  // The same message, as it is typed now, in the other set: the words are not typed twice.
  var send = el("button", { type: "button", class: "btn", text: L("Send to ", "Envoyer vers ") + otherName, onclick: function () {
    var message = fields.value();
    var games = more();
    if (!confirmWriteIn(other, "Put the message " + message.id + " of " + n.name + " in " + otherName + " as it is now." + also(games) + " The app shows it at once.")) return;
    saveNotice(other, n.appId, n.name, message).then(function () { return saveOthers(other, games, message); })
      .then(function () { toast(L("Sent to ", "Envoyé vers ") + otherName); }).catch(function (e?: any) { toast(e.message, true); });
  } });
  var off = el("button", { type: "button", class: "btn danger", text: "Remove", onclick: function () {
    if (!confirmWrite("Take the message " + n.id + " off " + n.name + ".")) return;
    call("/console/api/notice-remove", { env: state.env, appId: n.appId, id: n.id }).then(function () { toast("Removed"); loadNotices(); }).catch(function (e?: any) { toast(e.message, true); });
  } });
  var summary = [];
  if (withGame) summary.push(el("b", {}, [el("a", { href: "/console/" + state.env + "/" + n.appId, class: "game-link", text: n.name, onclick: function (event?: any) { event.preventDefault(); event.stopPropagation(); openGame(n.appId); } })]));
  summary.push(el("span", { class: "chip", text: n.id }));
  summary.push(el("span", { class: "chip tone-" + n.tone, text: n.tone === "info" ? "Information" : "Warning" }));
  summary.push(el("span", { class: "muted", text: n.title[LANG] || n.title.en }));
  summary.push(el("span", { class: "spacer" }));
  summary.push(el("span", { class: "muted", text: n.updated }));
  var key = "notice:" + n.appId + ":" + n.id;
  state.folds = state.folds || {};
  var box = el("details", { class: "entry fold" }, [
    el("summary", { class: "entry-sum" }, summary),
    // The games first, as in the creation of a message.
    el("div", { class: "notice-field" }, [el("span", { class: "muted", text: "Also give this message to these games" }), others.node]),
    fields.node,
    el("div", { class: "entry-controls" }, [el("span", { class: "spacer" }), save, send, off]),
  ]);
  box.open = !!state.folds[key];
  box.addEventListener("toggle", function () { state.folds[key] = box.open; });
  box.setAttribute("data-find", (n.name + " " + n.appId + " " + n.id + " " + (n.title.fr || "") + " " + (n.title.en || "")).toLowerCase());
  return box;
}

/** The buttons that add the message typed in [fresh] to the games [getGames] gives: in the set that is shown, or in both. */
function noticeAdder(fresh?: any, getGames?: any) {
  function addTo(envs?: any) {
    var picked = getGames();
    if (!picked.length) { toast("Choose a game first.", true); return; }
    var message = fresh.value();
    var where = envs.map(function (e?: any) { return e === "prod" ? "production" : "test"; }).join(" and ");
    if (!confirmWriteIn(envs.indexOf("prod") >= 0 ? "prod" : "test", "Add the message " + message.id + " to " + picked.map(function (g?: any) { return g.name; }).join(", ") + " in " + where + ". The app shows it at once.")) return;
    var jobs = [];
    envs.forEach(function (e?: any) { picked.forEach(function (game?: any) { jobs.push({ env: e, game: game }); }); });
    jobs.reduce(function (chain?: any, job?: any) { return chain.then(function () { return saveNotice(job.env, job.game.appid, job.game.name, message); }); }, Promise.resolve())
      .then(function () { toast("Saved"); loadNotices(); }).catch(function (e?: any) { toast(e.message, true); loadNotices(); });
  }
  var add = el("button", { type: "button", class: "btn fill", text: "Add the message", onclick: function () { addTo([state.env]); } });
  var both = el("button", { type: "button", class: "btn", text: "Add to both sets", onclick: function () { addTo(["test", "prod"]); } });
  return el("div", { class: "entry-controls" }, [add, both]);
}

/** A button "New message" that shows the form made of [children] under it, and puts it away again. */
function newMessage(children?: any) {
  var form = el("div", { class: "stack new-message", hidden: "" }, children);
  var open = textButton(ICON_PLUS, "New message", "", function () { form.hidden = !form.hidden; });
  return el("div", { class: "new-message-block" }, [open, form]);
}

function drawNotices() {
  var panel = document.getElementById("detail");
  panel.textContent = "";
  panel.appendChild(el("h2", { text: L("Messages on a game", "Messages sur un jeu") + " (" + (state.env === "prod" ? "production" : "test") + ")" }));
  panel.appendChild(el("p", { class: "muted", text: "A message is shown on the page of the game and when it is started, until the player presses Understood. It never marks the game as incompatible. Changing the identifier shows the message again to everyone, changing only its words does not." }));
  if (state.noticesMissing) {
    panel.appendChild(el("p", { class: "muted", text: "The database has no table for these messages yet: run migration 0030_game_notices.sql." }));
    return;
  }
  // Adding: the games chosen by their name, then the message. Every game chosen gets the same message, here or here and in the other set.
  var fresh = noticeFields(null);
  var chosen = gamesField(function () {});
  var any = !!(state.notices && state.notices.length);
  panel.appendChild(newMessage([chosen.node, fresh.node, noticeAdder(fresh, function () { return chosen.value(); })]));
  if (!any) {
    panel.appendChild(el("p", { class: "muted", text: "No message yet." }));
    return;
  }
  var tools = listTools(panel, "Filter the messages by game, identifier or title");
  var list = el("div", { class: "reason" }, []);
  state.notices.forEach(function (n?: any) { list.appendChild(noticeRow(n, true)); });
  panel.appendChild(list);
  tools.ready();
}

/** The messages of the open game, in a folded block like the compatibility one: the line says where the game stands, then its messages and a form to add one. */
function drawGameNotices() {
  var g = state.current;
  var holder = document.getElementById("game-notices");
  if (!holder || !g) return;
  var before = holder.querySelector("details");
  var wasOpen = !!before && before.open;
  holder.textContent = "";
  if (state.noticesMissing) return;
  var own = (state.notices || []).filter(function (n?: any) { return n.appId === g.appid; });
  var fresh = noticeFields(null);
  var children = [];
  own.forEach(function (n?: any) { children.push(noticeRow(n, false)); });
  children.push(newMessage([fresh.node, noticeAdder(fresh, function () { return [{ appid: g.appid, name: g.name }]; })]));
  var summary = el("summary", { text: own.length ? L("Messages: ", "Messages : ") + own.map(function (n?: any) { return n.id; }).join(", ") : "Messages: none" });
  var box = el("details", { class: "incompat" + (own.length ? " has-content" : "") }, [summary, el("div", { class: "incompat-body" }, children)]);
  box.open = wasOpen;
  holder.appendChild(box);
}


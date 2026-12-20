// The messages of the developer to one player ("Please test version alpha 25"): written from a dialog, listed on the player's page with their state. The player's app shows them and
// the player's next answer or report closes them. The text is plain text: it is only ever written into the page as text.
var ICON_MESSAGE = ["M4 5h16v11H9l-5 4z", "M8 9h8", "M8 12h5"];
var ICON_CLOSE = ["M6 6l12 12", "M18 6L6 18"];
var ICON_SEND = ["M4 12l16-8-6 16-3-7z"];
/** The longest a message is, and the lengths of time it can wait: the same as the relay accepts. */
var REQUEST_MAX = 200;
var REQUEST_DAYS_CHOICES = [3, 7, 14];

/** The name of a game for a list: its name when the console knows it, else its number. */
function gameNameOf(appId?: any) {
  var game = allGames().filter(function (g?: any) { return g.appid === appId; })[0];
  return game ? game.name : "App " + appId;
}

/**
 * The small window to write a message to a player. [options.voter] is the player (the short hash shown everywhere), [options.games] the numbers of the games it may be about (one is fixed,
 * several make a choice), [options.label] the name the player is shown with. [options.onSent] runs once the message is saved.
 */
function requestDialog(options?: any) {
  var dialog: any = el("dialog", { class: "req-dialog", "aria-label": L("Message to the player", "Message au joueur") });
  var close = function () { dialog.close(); dialog.remove(); };
  var games = options.games || [];
  var game: any = games.length > 1
    ? el("select", { "aria-label": L("Game", "Jeu") }, games.map(function (id?: any) { return el("option", { value: String(id), text: gameNameOf(id) }); }))
    : el("p", { class: "req-game", text: games.length ? gameNameOf(games[0]) : "" });
  if (games.length > 1 && options.appId) game.value = String(options.appId);
  var text: any = el("textarea", { rows: "3", maxlength: String(REQUEST_MAX), "aria-label": L("Message", "Message"), placeholder: L("For example: Please test version alpha 25", "Par exemple : Merci de tester la version alpha 25") });
  var counter = el("span", { class: "muted", text: "0/" + REQUEST_MAX });
  text.addEventListener("input", function () { counter.textContent = text.value.length + "/" + REQUEST_MAX; });
  var days: any = el("select", { "aria-label": L("Stays for", "Reste affiché") }, REQUEST_DAYS_CHOICES.map(function (d?: any) {
    return el("option", { value: String(d), text: L(d + " days", d + " jours") });
  }));
  days.value = "7";
  var send: any = textButton(ICON_SEND, L("Send", "Envoyer"), "fill", function () {
    var typed = text.value.trim();
    var appId = games.length > 1 ? Number(game.value) : games[0];
    if (!typed) { toast(L("Write a message first", "Écrire un message d'abord"), true); return; }
    if (!confirmWrite(L("Send this message to the player " + options.voter + " for " + gameNameOf(appId) + "?", "Envoyer ce message au joueur " + options.voter + " pour " + gameNameOf(appId) + " ?"))) return;
    send.disabled = true;
    call("/console/api/request-create", { voter: options.voter, appId: appId, text: typed, days: Number(days.value) })
      .then(function () { toast(L("Message sent", "Message envoyé")); close(); if (options.onSent) options.onSent(); })
      .catch(function (e?: any) { send.disabled = false; toast(e.message === "too many waiting" ? L("Three messages already wait for this player and game", "Trois messages attendent déjà pour ce joueur et ce jeu") : e.message, true); });
  });
  dialog.appendChild(el("h3", { text: L("Message to the player", "Message au joueur") + " " + (options.label || options.voter) }));
  dialog.appendChild(el("p", { class: "muted", text: L("Shown in the player's app. Plain text. The player's next answer or report for this game closes it.", "Affiché dans l'app du joueur. Texte simple. La prochaine réponse ou le prochain rapport du joueur pour ce jeu le ferme.") }));
  dialog.appendChild(el("label", { class: "notice-field" }, [el("span", { text: L("Game", "Jeu") }), game]));
  dialog.appendChild(el("label", { class: "notice-field" }, [el("span", { text: L("Message", "Message") }), text, counter]));
  dialog.appendChild(el("label", { class: "notice-field" }, [el("span", { text: L("Stays for", "Reste affiché") }), days]));
  dialog.appendChild(el("div", { class: "actions req-actions" }, [send, textButton(ICON_CLOSE, L("Cancel", "Annuler"), "", close)]));
  dialog.addEventListener("cancel", function () { dialog.remove(); });
  document.body.appendChild(dialog);
  dialog.showModal();
  text.focus();
}

/** The states a message goes through, as words. */
function requestStateWord(state?: any) {
  return { pending: L("Waiting", "En attente"), answered: L("Answered", "Répondu"), declined: L("Declined", "Refusé"), expired: L("Expired", "Expiré") }[state] || state;
}

/** The list of the messages sent to one player, with the state of each and a button to take back the ones that still wait. Drawn into [box]. */
function showRequests(box?: any, hash?: any) {
  call("/console/api/requests?env=" + state.env + "&voter=" + hash).then(function (data?: any) {
    box.textContent = "";
    if (data.missingTable) { box.appendChild(el("p", { class: "muted", text: L("Messages need migration 0042 on this database.", "Les messages demandent la migration 0042 sur cette base.") })); return; }
    if (!data.requests.length) { box.appendChild(el("p", { class: "muted", text: L("No message sent to this player.", "Aucun message envoyé à ce joueur.") })); return; }
    var table = el("table", {}, [el("thead", {}, [el("tr", {}, [L("Game", "Jeu"), L("Message", "Message"), L("Sent", "Envoyé"), L("Until", "Jusqu'au"), L("State", "État"), ""].map(function (h?: any) { return el("th", { text: h }); }))])]);
    var body = el("tbody");
    data.requests.forEach(function (r?: any) {
      var cancel = r.state === "pending" ? iconButton(ICON_CLOSE, L("Take back", "Retirer"), "danger", function () {
        if (!confirmWrite(L("Take back this message?", "Retirer ce message ?"))) return;
        call("/console/api/request-cancel", { id: r.id }).then(function () { toast(L("Message taken back", "Message retiré")); showRequests(box, hash); }).catch(function (e?: any) { toast(e.message, true); });
      }) : null;
      body.appendChild(el("tr", {}, [
        el("td", { text: gameNameOf(r.appId) }), el("td", { class: "req-text", text: r.text }), el("td", { text: formatDay(r.created.slice(0, 10)) }), el("td", { text: formatDay(r.expires.slice(0, 10)) }),
        el("td", {}, [el("span", { class: "chip req-" + r.state, text: requestStateWord(r.state) })]), el("td", {}, cancel ? [cancel] : []),
      ]));
    });
    table.appendChild(body);
    box.appendChild(el("div", { class: "scroll" }, [table]));
  }).catch(function (e?: any) { box.textContent = e.message; });
}

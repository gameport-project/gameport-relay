/** Everything one player sent: the name given to them, their answers on every game, and their reports. */
function showPlayer(hash?: any) {
  state.current = null;
  state.view = "player";
  state.playerId = hash;
  var mine = ++playerAsked;
  drawGames();
  var panel = document.getElementById("detail");
  panel.textContent = "";
  var heading = el("h2", {}, [document.createTextNode("Player "), el("span", { class: "pii", text: hash })]);
  panel.appendChild(heading);
  call("/console/api/player?env=" + state.env + "&voter=" + hash).then(function (data?: any) {
    // Only the last request draws: a second click, or a switch of environment, must not add a second page.
    if (mine !== playerAsked || state.view !== "player") return;
    if (data.label) {
      heading.textContent = "";
      heading.appendChild(discordIcon(18));
      heading.appendChild(document.createTextNode(data.label));
      heading.appendChild(document.createTextNode(" "));
      heading.appendChild(el("small", { class: "muted pii", text: hash }));
    }
    var name = el("input", { type: "text", class: "field", maxlength: "40", value: data.label || "", placeholder: "Name of this player (a Discord name, for example)", "aria-label": "Name of this player" });
    var save = el("button", { type: "button", class: "btn fill", text: "Save the name", onclick: function () {
      var typed = name.value.trim();
      call("/console/api/player-label", { voter: hash, label: typed }).then(function () { toast(typed ? "Name saved" : "Name removed"); loadWaiting(); showPlayer(hash); }).catch(function (e?: any) { toast(e.message, true); });
    } });
    panel.appendChild(el("div", { class: "player-edit" }, [name, save]));
    panel.appendChild(el("p", { class: "muted", text: "The name stays in the relay's database and in this console. The app and the site never see it." }));

    panel.appendChild(el("h2", { text: L("Answers (", "Réponses (") + data.votes.length + ")" }));
    panel.appendChild(data.votes.length ? answersTable(data.votes, "player") : el("p", { class: "muted", text: "No answer from this player." }));

    panel.appendChild(el("h2", { text: L("Reports (", "Rapports (") + data.reports.length + ")" }));
    panel.appendChild(data.reports.length ? reportsTable(data.reports, true, function () { showPlayer(hash); }, true) : el("p", { class: "muted", text: "No report from this player." }));
  }).catch(function (e?: any) { toast(e.message, true); });
}


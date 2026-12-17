/** The players the developer can name, one row each: the name (a link to everything the player sent), the devices, the games answered and how they split. */
function showPlayers() {
  state.current = null;
  state.view = "players";
  drawGames();
  var panel = document.getElementById("detail");
  panel.textContent = "";
  panel.appendChild(el("h2", { text: L("Players", "Joueurs") + " (" + (state.env === "prod" ? "production" : "test") + ")" }));
  panel.appendChild(el("p", { class: "muted", text: "The players with a name: the one you gave them, or the Discord name they typed. A name opens everything the player sent." }));
  var filter = el("input", { class: "field", type: "search", placeholder: "Filter by name", "aria-label": "Filter by name" });
  panel.appendChild(el("div", { class: "player-edit" }, [filter]));
  var host = el("div");
  panel.appendChild(host);
  call("/console/api/players?env=" + state.env).then(function (data?: any) {
    if (state.view !== "players") return;
    var paint = function () {
      var wanted = filter.value.trim().toLowerCase();
      var shown = data.players.filter(function (p?: any) { return !wanted || p.label.toLowerCase().indexOf(wanted) >= 0; });
      host.textContent = "";
      if (!shown.length) { host.appendChild(el("p", { class: "muted", text: data.players.length ? "No player matches." : "No player with a name yet." })); return; }
      var table = el("table", { class: "rank" }, [el("thead", {}, [el("tr", {}, ["Player", "Games", "Work / not", "Answers", "Reports"].map(function (h?: any) { return el("th", { text: h }); }))])]);
      var body = el("tbody");
      shown.forEach(function (p?: any) {
        var who = el("div", { class: "who" }, [playerLink(p.voter, p.label, true, true)]);
        if (p.devices && p.devices.length) who.appendChild(el("div", { class: "who-dev" }, p.devices.slice(0, 3).map(function (name?: any) { return deviceLink({ deviceName: name }, deviceShown(name)); })));
        var parts = [["seg-works", p.works, L("work", "marchent")], ["seg-offline_only", p.offline_only, L("work offline only", "marchent hors ligne seulement")], ["seg-fails", p.fails, L("do not work", "ne marchent pas")]];
        body.appendChild(el("tr", {}, [el("td", {}, [who]), el("td", { text: String(p.games) }), el("td", { class: "split" }, [stackBar(parts, p.games)]), el("td", { text: String(p.answers) }), el("td", { text: String(p.reports) })]));
      });
      table.appendChild(body);
      host.appendChild(table);
      host.appendChild(el("p", { class: "muted", text: N(shown.length, "player", "players", "joueur", "joueurs") }));
    };
    filter.addEventListener("input", paint);
    paint();
  }).catch(function (e?: any) { toast(e.message, true); });
}


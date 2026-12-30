/** The community ports, apart from the games: each port someone answered about, and on its page every answer. */
function showPorts() {
  state.current = null;
  state.view = "ports";
  drawGames();
  var panel = document.getElementById("detail");
  panel.textContent = "";
  panel.appendChild(el("h2", { text: "Ports (" + (state.env === "prod" ? "production" : "test") + ")" }));
  panel.appendChild(el("p", { class: "muted", text: L("What players say of the community ports. None of it is counted with the games.", "Ce que les joueurs disent des ports de la communauté. Rien n'est compté avec les jeux.") }));
  var host = el("div");
  panel.appendChild(host);
  var env = state.env;
  call("/console/api/ports?env=" + env).then(function (data?: any) {
    if (state.view !== "ports" || env !== state.env) return;
    if (!data.ports.length) { host.appendChild(el("p", { class: "muted", text: L("No vote yet.", "Aucun vote pour l'instant.") })); return; }
    var body = el("tbody");
    data.ports.forEach(function (p?: any) {
      var open = el("button", { type: "button", class: "btn chip", text: p.id, onclick: function () { showPort(p.id); } });
      body.appendChild(el("tr", {}, [el("td", {}, [open]), el("td", { text: String(p.works) }), el("td", { text: String(p.fails) }), el("td", { text: p.last })]));
    });
    host.appendChild(el("table", { class: "rank" }, [el("thead", {}, [el("tr", {}, ["Port", L("Works", "Marche"), L("Does not work", "Ne marche pas"), L("Last vote", "Dernier vote")].map(function (h?: any) { return el("th", { text: h }); }))]), body]));
  }).catch(function (e?: any) { toast(e.message, true); });
}

function showPort(id?: any) {
  state.current = null;
  state.view = "port";
  state.portId = id;
  drawGames();
  var panel = document.getElementById("detail");
  panel.textContent = "";
  panel.appendChild(el("h2", { text: "Port " + id + " (" + (state.env === "prod" ? "production" : "test") + ")" }));
  panel.appendChild(el("button", { type: "button", class: "btn chip", text: L("All ports", "Tous les ports"), onclick: showPorts }));
  var host = el("div");
  panel.appendChild(host);
  var env = state.env;
  call("/console/api/port?env=" + env + "&id=" + encodeURIComponent(id)).then(function (data?: any) {
    if (state.view !== "port" || state.portId !== id || env !== state.env) return;
    if (!data.lines.length) { host.appendChild(el("p", { class: "muted", text: L("No vote yet.", "Aucun vote pour l'instant.") })); return; }
    var body = el("tbody");
    data.lines.forEach(function (line?: any) {
      var answer = line.verdict === "works" ? L("Works", "Marche") : L("Does not work", "Ne marche pas");
      var cells = [line.day, answer, line.version || "-", line.name || line.device, line.app].map(function (text?: any) { return el("td", { text: text }); });
      var remove = iconButton(ICON_TRASH, "Delete", "danger", function () {
        if (!confirmRemoval(L("Delete this vote?", "Supprimer ce vote ?") + "\n" + id + ", " + (line.name || line.device) + ", " + answer + ", " + line.day)) return;
        call("/console/api/port-remove", { id: id, voter: line.voter }).then(function () { toast("Deleted"); if (state.view === "port" && state.portId === id) showPort(id); }).catch(function (e?: any) { toast(e.message, true); });
      });
      body.appendChild(el("tr", {}, cells.concat([el("td", {}, [remove])])));
    });
    host.appendChild(el("table", { class: "rank" }, [el("thead", {}, [el("tr", {}, [L("Day", "Jour"), L("Answer", "Réponse"), L("Port version", "Version du port"), L("Device", "Appareil"), "GamePort", ""].map(function (h?: any) { return el("th", { text: h }); }))]), body]));
  }).catch(function (e?: any) { toast(e.message, true); });
}

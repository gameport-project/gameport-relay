/** What the answers say of Steam's own online functions in a game: "Steam lobbies: 3 players", for each one with at least one yes. */
function steamOnlineWords(row?: any) {
  return [["lobby", L("Steam lobbies", "Salons Steam")], ["sockets", L("Steam network", "Réseau Steam")], ["p2p", L("Old Steam network", "Ancien réseau Steam")]]
    .filter(function (one?: any) { return row[one[0]] > 0; })
    .map(function (one?: any) { return one[1] + L(": ", " : ") + row[one[0]] + (row[one[0]] > 1 ? L(" players", " joueurs") : L(" player", " joueur")); });
}

/** The line of the open game, nothing when no answer says a yes. */
function steamOnlineLine(appId?: any) {
  var row = (state.steamOnline || []).filter(function (r?: any) { return r.appId === appId; })[0];
  if (!row) return document.createTextNode("");
  return el("p", { class: "muted", id: "steam-online", text: steamOnlineWords(row).join(", "), title: L("Seen in at least one run. A function that is not named may be used too.", "Vu dans au moins une partie. Une fonction qui n'est pas nommée peut aussi être utilisée.") });
}

/** The card of the home: the games with at least one yes, one line for each. */
function steamOnlineCard(list?: any) {
  return el("section", { class: "gcard" }, [
    el("h2", { text: L("Steam online functions (", "Fonctions en ligne de Steam (") + list.length + ")", title: L("Seen in at least one run. A game that is not named may use them too.", "Vu dans au moins une partie. Un jeu qui n'est pas nommé peut aussi s'en servir.") }),
    el("div", { class: "scroll-list" }, list.map(function (row?: any) {
      return el("div", { class: "tgl-row" }, [el("span", {}, [gameLink(row.appId), el("small", { class: "muted", text: steamOnlineWords(row).join(", ") })])]);
    })),
  ]);
}

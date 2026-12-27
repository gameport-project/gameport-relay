/** Steam's own online functions a game was seen using, with at least one player for each: its name, the name alone in a line that already says Steam, and what it is. */
function steamOnlineSeen(row?: any) {
  return [
    { code: "lobby", name: L("Steam lobbies", "Salons Steam"), short: L("Lobbies", "Salons"), what: L("Players find each other in a Steam lobby.", "Les joueurs se retrouvent dans un salon Steam.") },
    { code: "sockets", name: L("Steam network", "Réseau Steam"), short: L("Network", "Réseau"), what: L("The game goes through Steam to link the players.", "Le jeu passe par Steam pour relier les joueurs.") },
    { code: "p2p", name: L("Old Steam network", "Ancien réseau Steam"), short: L("Old network", "Ancien réseau"), what: L("The same, with Steam's first system.", "La même chose, avec le premier système de Steam.") },
  ].filter(function (one?: any) { return row && row[one.code] > 0; }).map(function (one?: any) { return Object.assign(one, { players: row[one.code] }); });
}
function steamPlayers(n?: any) { return n + (n > 1 ? L(" players", " joueurs") : L(" player", " joueur")); }

/** Whether the list is narrowed to the games seen using Steam online: the choice waits, and hides nothing, as long as they are not known. */
function steamFilterOn() { return state.steamOnly && !!state.steamGames; }

/** The chip on the image of the open game: the function when there is one, "Steam online" for several, each one explained in the panel. Nothing when none was seen. */
function steamOnlineChip(row?: any) {
  var seen = steamOnlineSeen(row);
  if (!seen.length) return null;
  var text = seen.length > 1 ? L("Steam online", "Steam en ligne") : seen[0].name;
  return factChip({
    id: "steam-online", icon: steamLogo(), text: text, label: text + L(", detail", ", détail"), title: L("Steam's online functions in this game", "Fonctions en ligne de Steam dans ce jeu"),
    heads: [L("Function", "Fonction"), L("What it does", "À quoi elle sert")], note: L("Another function may be used too, without having been seen.", "Une autre fonction peut aussi être utilisée, sans avoir été vue."),
    rows: function () {
      return seen.map(function (one?: any) {
        var lines = (row.builds || {})[one.code] || [];
        var sources = ["vote", "report"].filter(function (source?: any) { return lines.some(function (line?: any) { return line.source.indexOf(source) >= 0; }); }).join(",");
        var versions = lines.length ? factVersions(lines, factDays(factSpan(lines)) + " · " + factSource(sources)) : null;
        return el("div", { class: "eng-row" }, [
          el("div", { class: "eng-build" }, [document.createTextNode(one.short), el("small", { text: steamPlayers(one.players) })]),
          el("div", { class: "eng-what" }, [document.createTextNode(one.what)].concat(versions ? [versions.when, versions.chips] : [])),
        ]);
      });
    },
  });
}

/** The quiet mark in the list of games, at the end of the line under the name. */
function steamOnlineMark(appId?: any) {
  var seen = steamOnlineSeen((state.steamGames || {})[appId]);
  return seen.length ? el("span", { class: "so-mark", title: seen.map(function (one?: any) { return one.name; }).join(", ") }, [steamLogo()]) : null;
}

/** The card of the home: the games with at least one yes, one line for each, with their engine once it is known. */
function steamOnlineCard(list?: any) {
  return el("section", { class: "gcard" }, [
    el("h2", { text: L("Steam online functions (", "Fonctions en ligne de Steam (") + list.length + ")", title: L("Seen in at least one run. A game that is not named may use them too.", "Vu dans au moins une partie. Un jeu qui n'est pas nommé peut aussi s'en servir.") }),
    el("div", { class: "scroll-list" }, list.map(function (row?: any) {
      var head = el("div", { class: "so-head" }, [gameLink(row.appId)]);
      var game = allGames().filter(function (g?: any) { return g.appid === row.appId; })[0];
      var facts = el("div", { class: "so-facts" }, steamOnlineSeen(row).map(function (one?: any) {
        return el("span", { class: "engine-chip still" }, [steamLogo(), el("span", { text: one.short }), el("b", { text: steamPlayers(one.players) })]);
      }));
      state.enginesRead.then(function () {
        var engine = (state.gameEngines || {})[row.appId];
        if (engine) head.appendChild(el("span", { class: "engine-chip still" }, [iconSvg(ICON_ENGINE, 13, ""), el("span", { text: engineFull(engine) })]));
      });
      return el("div", { class: "so-row" }, [game && game.cover ? el("img", { src: game.cover, alt: "", loading: "lazy" }) : el("span", { class: "so-none" }), el("div", {}, [head, facts])]);
    })),
  ]);
}

/** What a device page is called: the name, or "All Quest" for the page of a whole kind. */
function deviceTitle(value?: any) {
  return value.indexOf("kind:") === 0 ? (KIND_ALL[value.slice(5)] || L("All ", "Tous les ") + value.slice(5)) : deviceShown(value);
}

/**
 * The list that stands for the title of a device page: all the devices of a kind, or one model at a time, grouped by brand. Choosing another opens its page. [choices] are the kinds and
 * the devices the relay knows in this set; the one shown is kept in the list even if the relay does not name it.
 */
function devicePicker(current?: any, choices?: any) {
  var select = el("select", { class: "device-title", "aria-label": "Device" });
  var listed = {};
  var brandOf = { quest: "Meta", pico: "Pico", phone: "Phones", tablet: "Tablets", other: "Other" };
  KIND_ORDER.filter(function (k?: any) { return choices.kinds.indexOf(k) !== -1; }).forEach(function (kind?: any) {
    var group = el("optgroup", { label: brandOf[kind] }, [el("option", { value: "kind:" + kind, text: KIND_ALL[kind] })]);
    listed["kind:" + kind] = true;
    choices.devices.filter(function (d?: any) { return d.kind === kind; }).sort(function (x?: any, y?: any) { return x.name < y.name ? -1 : 1; }).forEach(function (d?: any) {
      listed[d.name] = true;
      group.appendChild(el("option", { value: d.name, text: deviceShown(d.name) }));
    });
    select.appendChild(group);
  });
  if (!listed[current]) select.insertBefore(el("option", { value: current, text: deviceTitle(current) }), select.firstChild);
  select.value = current;
  select.addEventListener("change", function () { showGroup("device", select.value); });
  return select;
}

var groupAsked = 0;

/** A card with a title: the page of a version, of a device and the home are made of them. */
function card(title?: any, children?: any) {
  return el("section", { class: "gcard" }, (title ? [el("h2", { text: title })] : []).concat(children));
}

/** Every answer and every report of one version of GamePort, or of one device: the page of a player, for what many players have in common. */
function showGroup(kind?: any, value?: any) {
  state.current = null;
  state.view = "group";
  state.groupKind = kind;
  state.groupValue = value;
  state.playerId = null;
  var mine = ++groupAsked;
  drawGames();
  var panel = document.getElementById("detail");
  panel.textContent = "";
  var heading = el("h2", { text: kind === "version" ? "GamePort " + value : deviceTitle(value) });
  panel.appendChild(heading);
  call("/console/api/" + kind + "?env=" + state.env + "&" + (kind === "version" ? "app" : "name") + "=" + encodeURIComponent(value)).then(function (data?: any) {
    // Only the last request draws, as for a player.
    if (mine !== groupAsked || state.view !== "group") return;
    // For a device the title becomes a list to go to another device, or to a whole kind of device.
    if (kind === "device" && data.choices) { heading.textContent = ""; heading.appendChild(devicePicker(value, data.choices)); }
    var wholeKind = kind === "device" && value.indexOf("kind:") === 0;
    var body = el("div");
    panel.appendChild(body);
    var mode = "answers";
    var picked = null;
    var paint = function () {
      body.textContent = "";
      // What each answer is, and what each game is (the answer most of its answers give): the two ways to count. An answer "it works, but not the controls" is its own kind of answer
      // (works_controls, `works` leaves it out), but not a kind of game: it counts as working for the answer most answers give, and the games that have one are told under the bars.
      var perGame = {};
      data.votes.forEach(function (v?: any) { var c = perGame[v.appId] || (perGame[v.appId] = { works: 0, works_controls: 0, offline_only: 0, fails: 0 }); var k = answerKind(v); if (c[k] !== undefined) c[k]++; });
      var classOfGame = {};
      Object.keys(perGame).forEach(function (id?: any) { var c = perGame[id]; classOfGame[id] = majority({ works: c.works + c.works_controls, offline_only: c.offline_only, fails: c.fails }); });
      var classOf = function (v?: any) { return mode === "games" ? classOfGame[v.appId] : answerKind(v); };
      var count: any = mode === "games" ? { works: 0, offline_only: 0, fails: 0 } : { works: 0, works_controls: 0, offline_only: 0, fails: 0 };
      var players = {};
      if (mode === "games") Object.keys(classOfGame).forEach(function (id?: any) { count[classOfGame[id]]++; });
      data.votes.forEach(function (v?: any) { if (mode === "answers" && count[classOf(v)] !== undefined) count[classOf(v)]++; players[v.voter] = true; });
      var gamesWithControls = Object.keys(perGame).filter(function (id?: any) { return perGame[id].works_controls > 0; }).length;
      var many = Object.keys(players).length;
      var gamesCount = Object.keys(perGame).length;
      var seg = el("div", { class: "seg", role: "group", "aria-label": "What is counted" }, [
        el("button", { type: "button", text: "Answers", "aria-pressed": String(mode === "answers"), title: "Each player counts once per game, with the last answer they gave", onclick: function () { mode = "answers"; picked = null; paint(); } }),
        el("button", { type: "button", text: "Different games", "aria-pressed": String(mode === "games"), title: "Each game counts once, as the answer most of its answers give", onclick: function () { mode = "games"; picked = null; paint(); } }),
      ]);
      var sum = mode === "games" ? N(gamesCount, "different game", "different games", "jeu différent", "jeux différents") + " · " + N(data.votes.length, "answer", "answers", "réponse", "réponses") : N(data.votes.length, "answer", "answers", "réponse", "réponses") + L(" from ", " de ") + N(many, "player", "players", "joueur", "joueurs") + " · " + N(gamesCount, "game", "games", "jeu", "jeux");
      body.appendChild(card("", [
        el("div", { class: "gcard-head" }, [el("h2", { text: "Does it work?" }), seg]),
        answerBars(count, picked, function (answer?: any) { picked = answer; paint(); }),
        el("p", { class: "muted bars-sum", text: sum }),
        mode === "games" && gamesWithControls ? el("p", { class: "muted bars-sum t-works_controls", text: L(gamesWithControls + (gamesWithControls === 1 ? " of these games has" : " of these games have") + " at least one answer \"it works, but not the controls\", counted above as working.", gamesWithControls + (gamesWithControls === 1 ? " de ces jeux a" : " de ces jeux ont") + " au moins une réponse « marche, mais pas les contrôles », comptée plus haut comme qui marche.") }) : null,
      ]));
      // The answers that work bring nothing here, except "it works, but not the controls" and what it says of the controls.
      var ticked = issueTally(data.votes.filter(function (v?: any) { return answerKind(v) !== "works"; }));
      if (ticked.length) body.appendChild(card("What goes wrong", [issuePills(ticked)]));
      // The move from one version to the next, version by version, for the page of a device.
      if (kind === "device" && data.votes.length) body.appendChild(card("By version of GamePort", [versionChart(data.votes)]));
      var changes = el("div");
      changesBlocks(changes, data.changes || [], kind === "version" ? value : null);
      body.appendChild(changes);
      // Counting answers, the table lists the answers; counting different games, it lists the games (one line each, with how their answers split), so a game that mostly works never shows up
      // with a "does not work" line of its own under "works".
      var shown = picked ? data.votes.filter(function (v?: any) { return classOf(v) === picked; }) : data.votes;
      // The answers a player then gave again on the same version: not in the counts, folded under the answer that counts.
      var replaced = data.replaced || [];
      var shownGames = Object.keys(perGame).filter(function (id?: any) { return !picked || classOfGame[id] === picked; }).sort(function (x?: any, y?: any) {
        var a = perGame[x], b = perGame[y];
        return (b.works + b.works_controls + b.offline_only + b.fails) - (a.works + a.works_controls + a.offline_only + a.fails);
      });
      var list = [el("h2", { text: (mode === "games" ? L("Games (", "Jeux (") + shownGames.length : L("Answers (", "Réponses (") + shown.length) + ")" })];
      if (picked) list.push(el("p", { class: "filter-note" }, [document.createTextNode((mode === "games" ? L("Only the games that ", "Seulement les jeux qui ") : L("Only the answers that ", "Seulement les réponses qui ")) + { works: L("work", "marchent"), works_controls: L("work, but not the controls", "marchent, mais pas les contrôles"), offline_only: L("work offline only", "marchent hors ligne seulement"), fails: L("do not work", "ne marchent pas") }[picked]), el("button", { type: "button", text: "Show all", onclick: function () { picked = null; paint(); } })]));
      if (mode === "games") list.push(shownGames.length ? gamesTable(shownGames, perGame, classOfGame) : el("p", { class: "muted", text: "No game here." }));
      else list.push(shown.length ? answersTable(shown, wholeKind ? "all" : kind, replaced) : el("p", { class: "muted", text: "No answer here." }));
      body.appendChild(el("div", { class: "answers-block" }, list));
      body.appendChild(el("h2", { text: L("Reports (", "Rapports (") + data.reports.length + ")" }));
      body.appendChild(data.reports.length ? reportsTable(data.reports, true, function () { showGroup(kind, value); }, false) : el("p", { class: "muted", text: "No report here." }));
    };
    paint();
  }).catch(function (e?: any) { toast(e.message, true); });
}

var homeAsked = 0;


function loadIncompatible() {
  return call("/console/api/incompatible?env=" + state.env).then(function (data?: any) {
    state.incompat = {};
    // A game has a line for each reason, each with its own devices.
    data.games.forEach(function (g?: any) { (state.incompat[g.appId] = state.incompat[g.appId] || []).push(g); });
    state.reasons = data.reasons;
    drawGames();
    if (state.view === "reasons") drawReasons();
    else if (state.view === "incompatible") drawIncompatibleList();
    else if (state.current && state.view === "game") drawIncompatible();
  }).catch(function () { state.incompat = {}; state.reasons = []; });
}

/** What the developer tells the app about each game, for this set: read again after each change, and drawn where it is open. */
function loadDefaults() {
  // The workarounds are read apart: a database without their tables still shows the other settings.
  var env = state.env;
  var workarounds = call("/console/api/workarounds?env=" + env).catch(function () { return { workarounds: [], games: [] }; });
  return Promise.all([call("/console/api/game-defaults?env=" + env), workarounds]).then(function (answers?: any) {
    if (env !== state.env) return;
    var data = answers[0];
    state.workarounds = answers[1].workarounds;
    state.workaroundGames = answers[1].games;
    state.defaultRows = data.games;
    state.defaults = {};
    data.games.forEach(function (row?: any) { (state.defaults[row.appId] = state.defaults[row.appId] || {})[row.setting] = row.value; });
    if (state.view === "defaults") drawDefaults();
    else if (state.current && state.view === "game") { drawGameDefaults(); drawControllers(); drawAdvice(); }
  }).catch(function () { if (env !== state.env) return; state.defaults = {}; state.defaultRows = []; });
}

/** The arguments of a game as they are shown: the line itself, or the words for none, for a text the player typed (never sent) and for what is not known. */
function launchText(args?: any) {
  return args === null || args === undefined ? "unknown" : args === "" ? "no argument" : args === "custom" ? "custom arguments" : args;
}

var LAUNCH_SOURCES = { player: "Chosen by the player", list: "From GamePort's list", steam: "From Steam's launch options", none: "No argument was given" };

/** The arguments a vote was cast with, as a short pill, where they came from in its tooltip. Nothing for a vote that does not say. */
function launchPill(launch?: any) {
  return launch ? el("span", { class: "pill launch", text: launchText(launch.args), title: LAUNCH_SOURCES[launch.source] || "" }) : document.createTextNode("");
}

/**
 * The answers of the open game by the arguments they were given with, for the device picked: how many work, work but not the controls (a player's current answer only: the older lines
 * of the arguments do not say it), work offline only and do not work. Nothing when no answer ever said its arguments.
 */
function launchCard(entries?: any) {
  var rows = {};
  (entries || []).forEach(function (e?: any) {
    if (state.device !== "all" && e.device !== state.device) return;
    var key = JSON.stringify(e.args);
    var row = rows[key] || (rows[key] = { args: e.args, works: 0, works_controls: 0, offline_only: 0, fails: 0 });
    if (row[e.verdict] !== undefined) row[e.verdict]++;
  });
  var total = function (r?: any) { return r.works + r.works_controls + r.offline_only + r.fails; };
    // @ts-ignore two booleans are subtracted to put the line without arguments last
  var list = Object.keys(rows).map(function (k?: any) { return rows[k]; }).sort(function (a?: any, b?: any) { return (a.args === null) - (b.args === null) || total(b) - total(a); });
  if (!list.some(function (r?: any) { return r.args !== null; })) return document.createTextNode("");
  var table = el("table", {}, [el("thead", {}, [el("tr", {}, ["Arguments", "Works", L("Controls problem", "Souci de commandes"), "Offline only", "Does not work"].map(function (h?: any) { return el("th", { text: h }); }))])]);
  var body = el("tbody");
  list.forEach(function (r?: any) {
    body.appendChild(el("tr", {}, [el("td", {}, [el("span", { class: "pill launch", text: launchText(r.args) })])].concat(["works", "works_controls", "offline_only", "fails"].map(function (verdict?: any) {
      return el("td", {}, [el("span", { class: "count" + (r[verdict] ? "" : " zero") }, [el("span", { class: "dot d-" + verdict }), document.createTextNode(String(r[verdict]))])]);
    }))));
  });
  table.appendChild(body);
  return card("Launch arguments", [el("p", { class: "muted", text: "A player counts once for each set of arguments they answered with." }), el("div", { class: "scroll" }, [table])]);
}

/** The field of the arguments the app is told to start the open game with: a text, "no argument at all", or nothing (taken away). */
function launchDefault(g?: any) {
  var value = (state.defaults[g.appid] || {}).launch_args;
  var input = el("input", { type: "text", class: "field", "aria-label": "Launch arguments", placeholder: "-vrmode oculus", maxlength: "120", autocomplete: "off", spellcheck: "false" });
  input.value = value || "";
  var write = function (wanted?: any, question?: any) {
    if (!confirmWrite(question + L(". The app reads it again within a day, or after an update of GamePort.", ". L'app le relit sous un jour, ou après une mise à jour de GamePort."))) return;
    call("/console/api/game-default-set", { appId: g.appid, setting: "launch_args", value: wanted }).then(function () { toast(wanted === null ? "Removed" : "Saved"); loadDefaults(); }).catch(function (e?: any) { toast(e.message, true); });
  };
  var save = textButton(ICON_HANDLED, "Save", "", function () {
    var typed = input.value.trim();
    if (!typed) { toast("Type arguments, or use No argument.", true); return; }
    write(typed, L("Give ", "Donner à ") + g.name + L(" these launch arguments: ", " ces arguments de lancement : ") + typed);
  });
  var none = textButton(ICON_NONE, "No argument", "", function () { write("", L("Start ", "Lancer ") + g.name + L(" with no argument at all", " sans aucun argument")); });
  var remove = value === undefined ? null : textButton(ICON_TRASH, "Remove", "danger", function () { write(null, L("Remove the launch arguments of ", "Retirer les arguments de lancement de ") + g.name); });
  return el("div", { class: "launch-default" }, [
    el("div", { class: "tgl-row" }, [el("span", {}, [document.createTextNode("Launch arguments"), el("small", { class: "muted", text: "Only for VR games on headsets, unless the player chose otherwise" })]), value === undefined ? null : el("span", { class: "pill launch", text: launchText(value) })]),
    el("div", { class: "launch-edit" }, [input, save, none, remove]),
  ]);
}

/** The files of the open game the app asks the players for: it ticks them in the list it offers with a report. */
function wantedFiles(g?: any) {
  var value = (state.defaults[g.appid] || {}).wanted_files;
  var input = el("input", { type: "text", class: "field", "aria-label": L("Wanted files", "Fichiers demandés"), placeholder: "libUnreal.so, classes.dex", maxlength: "400", autocomplete: "off", spellcheck: "false" });
  input.value = value ? value.split(",").join(", ") : "";
  var write = function (wanted?: any, question?: any) {
    if (!confirmWrite(question + L(". The app reads it again within a day, or after an update of GamePort.", ". L'app le relit sous un jour, ou après une mise à jour de GamePort."))) return;
    call("/console/api/game-default-set", { appId: g.appid, setting: "wanted_files", value: wanted }).then(function () { toast(wanted === null ? "Removed" : "Saved"); loadDefaults(); }).catch(function (e?: any) { toast(e.message, true); });
  };
  var save = textButton(ICON_HANDLED, "Save", "", function () {
    var typed = input.value.split(",").map(function (name?: any) { return name.trim(); }).filter(Boolean).join(",");
    if (!typed) { toast(L("Type the names of files.", "Écrire des noms de fichiers."), true); return; }
    write(typed, L("Ask the players of ", "Demander aux joueurs de ") + g.name + L(" for: ", " : ") + typed);
  });
  var remove = value === undefined ? null : textButton(ICON_TRASH, "Remove", "danger", function () { write(null, L("Ask for no file of ", "Ne plus demander de fichier de ") + g.name); });
  return el("div", { class: "launch-default" }, [
    el("div", { class: "tgl-row" }, [el("span", {}, [document.createTextNode(L("Wanted files", "Fichiers demandés")), el("small", { class: "muted", text: L("Ticked beforehand in the list a player is offered with a report, separated by commas", "Cochés d'avance dans la liste proposée au joueur avec un rapport, séparés par des virgules") })]), value === undefined ? null : el("span", { class: "pill launch", text: input.value })]),
    el("div", { class: "launch-edit" }, [input, save, remove]),
  ]);
}

/** The drivers the app carries (GpuDrivers in the app): a new one is added here with it. */
var DRIVERS = [["device", "System driver", "Pilote système"], ["turnip-26.3.0-r9", "Turnip 26.3.0 R9", "Turnip 26.3.0 R9"], ["dd-turnip-1.4.0", "DD-Turnip 1.4.0", "DD-Turnip 1.4.0"], ["dd-turnip-1.8.0", "DD-Turnip 1.8.0", "DD-Turnip 1.8.0"], ["turnip-purple-t26", "Turnip Purple T26", "Turnip Purple T26"]];
/** Where a rule can be given: a family of headsets, or one model, which comes before its family. */
var DRIVER_SCOPES = [["meta", "All Quest", "Tous les Quest"], ["Quest 3", "Quest 3", "Quest 3"], ["Quest 3S", "Quest 3S", "Quest 3S"], ["pico", "All Pico", "Tous les Pico"], ["A9210", "Pico 4 Ultra", "Pico 4 Ultra"], ["openxr", "Other headsets", "Autres casques"]];

/** The graphics driver Automatic gives the open game: pick a driver, light up the headsets that take it, save. */
function driverRules(g?: any) {
  var value = (state.defaults[g.appid] || {}).gpu_driver;
  var rules: any = {};
  (value ? value.split(";") : []).forEach(function (rule?: any) { var parts = rule.split("="); rules[parts[0]] = parts[1]; });
  var driverName = function (id?: any) { var found = DRIVERS.filter(function (d?: any) { return d[0] === id; })[0]; return found ? L(found[1], found[2]) : id; };
  var scopeName = function (key?: any) { var found = DRIVER_SCOPES.filter(function (s?: any) { return s[0] === key; })[0]; return found ? L(found[1], found[2]) : key; };
  var list = el("select", { class: "field", "aria-label": L("Graphics driver", "Pilote graphique") }, DRIVERS.map(function (d?: any) { return el("option", { value: d[0], text: L(d[1], d[2]) }); }));
  var used = Object.keys(rules).map(function (key?: any) { return rules[key]; });
  // A driver without a line yet comes first, so that the next rule is one click closer.
  list.value = DRIVERS.filter(function (d?: any) { return used.indexOf(d[0]) < 0 && d[0] !== "device"; }).map(function (d?: any) { return d[0]; })[0] || DRIVERS[1][0];
  var chips = DRIVER_SCOPES.map(function (scope?: any) {
    var chip = el("button", { type: "button", text: L(scope[1], scope[2]) });
    chip.addEventListener("click", function () { chip.setAttribute("aria-pressed", chip.getAttribute("aria-pressed") === "true" ? "false" : "true"); });
    return chip;
  });
  var light = function () { chips.forEach(function (chip?: any, i?: any) { chip.setAttribute("aria-pressed", rules[DRIVER_SCOPES[i][0]] === list.value ? "true" : "false"); }); };
  list.addEventListener("change", light);
  light();
  var bar = el("div", { class: "seg" }, chips);
  bar.style.flexWrap = "wrap";
  var write = function (next?: any) {
    var wanted = Object.keys(next).map(function (key?: any) { return key + "=" + next[key]; }).join(";") || null;
    var after = Object.keys(next).map(function (key?: any) { return scopeName(key) + " → " + driverName(next[key]); }).join(", ") || L("no rule", "aucune règle");
    if (!confirmWrite(L("Graphics driver of ", "Pilote graphique de ") + g.name + L(": ", " : ") + after + L(". The app reads it again within a day, or after an update of GamePort.", ". L'app le relit sous un jour, ou après une mise à jour de GamePort."))) return;
    call("/console/api/game-default-set", { appId: g.appid, setting: "gpu_driver", value: wanted }).then(function () { toast("Saved"); loadDefaults(); }).catch(function (e?: any) { toast(e.message, true); });
  };
  var save = textButton(ICON_HANDLED, "Save", "", function () {
    var next = Object.assign({}, rules);
    DRIVER_SCOPES.forEach(function (scope?: any, i?: any) {
      if (chips[i].getAttribute("aria-pressed") === "true") next[scope[0]] = list.value;
      else if (next[scope[0]] === list.value) delete next[scope[0]];
    });
    write(next);
  });
  // One line by driver already given, each with its own headsets: saving another driver adds a line, it replaces none.
  var lines = DRIVERS.filter(function (d?: any) { return Object.keys(rules).some(function (key?: any) { return rules[key] === d[0]; }); }).map(function (d?: any) {
    var keys = Object.keys(rules).filter(function (key?: any) { return rules[key] === d[0]; });
    var remove = textButton(ICON_TRASH, "Remove", "danger", function () {
      var next = Object.assign({}, rules);
      keys.forEach(function (key?: any) { delete next[key]; });
      write(next);
    });
    return el("div", { class: "tgl-row" }, [el("span", { text: driverName(d[0]) + " : " + keys.map(scopeName).join(", ") }), remove]);
  });
  return el("div", { class: "launch-default" }, [
    el("div", { class: "tgl-row" }, [el("span", {}, [document.createTextNode(L("Graphics driver", "Pilote graphique")), el("small", { class: "muted", text: L("Given by the app on Automatic. One line by driver: pick a driver, light up its headsets, save, then the next one", "Donné par l'app en Automatique. Une ligne par pilote : choisir un pilote, allumer ses casques, enregistrer, puis le suivant") })])]),
  ].concat(lines, [el("div", { class: "launch-edit" }, [list, save]), bar]));
}

/** What pausing Valve's own Steam client does, said before it is done. */
function pauseWords(wanted?: any, where?: any) {
  return (wanted ? L("Pause the official Steam client for ", "Mettre en pause le client Steam officiel pour ") : L("Lift the pause of the official Steam client for ", "Lever la pause du client Steam officiel pour ")) + where + L(". The app reads it again within a day, or after an update of GamePort.", ". L'app le relit sous un jour, ou après une mise à jour de GamePort.");
}

/** The switch that pauses Valve's own Steam client, for one game or for every game (0). It can only turn off: without the pause, each player's own choice applies. */
function clientPause(appId?: any, where?: any) {
  var paused = (state.defaults[appId] || {}).official_client === "off";
  var toggle = el("input", { type: "checkbox", class: "tgl", role: "switch", "aria-label": L("Official Steam client paused", "Client Steam officiel en pause") });
  toggle.checked = paused;
  toggle.addEventListener("change", function () {
    var wanted = toggle.checked;
    if (!confirmWrite(pauseWords(wanted, where))) { toggle.checked = !wanted; return; }
    toggle.disabled = true;
    call("/console/api/game-default-set", { appId: appId, setting: "official_client", value: wanted ? "off" : null }).then(function () { toast("Saved"); loadDefaults(); }).catch(function (e?: any) { toggle.checked = !wanted; toggle.disabled = false; toast(e.message, true); });
  });
  var everywhere = appId !== 0 && (state.defaults[0] || {}).official_client === "off";
  return el("label", { class: "tgl-row" }, [el("span", {}, [
    document.createTextNode(appId === 0 ? L("Pause the official Steam client for every game", "Mettre en pause le client Steam officiel pour tous les jeux") : L("Pause the official Steam client", "Mettre en pause le client Steam officiel")),
    el("small", { class: "muted", text: everywhere ? L("Already paused for every game", "Déjà en pause pour tous les jeux") : L("Only turns it off. Without the pause, the choice of each player applies", "Ne fait que le désactiver. Sans la pause, le choix de chaque joueur s'applique") }),
  ]), toggle]);
}

var CLIENT_REASONS = {
  download_failed: ["Download failed", "Téléchargement impossible"], refused: ["Refused by Steam", "Refusé par Steam"], no_answer: ["No answer in time", "Pas de réponse à temps"],
  not_started: ["Could not start", "N'a pas pu démarrer"], ended_early: ["Game ended right after (uncertain)", "Jeu terminé juste après (incertain)"],
};

/** The official Steam client: the pause for every game, and the runs of the last days where it did not connect. Read when the page opens only. */
function officialClientBlock() {
  var holder = el("div", {}, [el("p", { class: "muted", text: L("Reading…", "Lecture…") })]);
  var env = state.env;
  call("/console/api/official-client?env=" + env).then(function (data?: any) {
    if (env !== state.env) return;
    holder.textContent = "";
    if (!data.failures.length) { holder.appendChild(el("p", { class: "muted", text: L("No failure in the last ", "Aucun échec sur les ") + data.days + L(" days.", " derniers jours.") })); return; }
    var table = el("table", {}, [el("thead", {}, [el("tr", {}, [L("Day", "Jour"), L("Game", "Jeu"), L("Reason", "Raison"), L("Devices", "Appareils"), "GamePort", L("Client build", "Version du client")].map(function (h?: any) { return el("th", { text: h }); }))])]);
    var body = el("tbody");
    data.failures.forEach(function (row?: any) {
      var words = CLIENT_REASONS[row.reason];
      body.appendChild(el("tr", {}, [el("td", { text: formatDay(row.day) }), el("td", {}, [gameLink(row.appId)]), el("td", { text: (words ? L(words[0], words[1]) : row.reason) + (row.result ? " (" + row.result + ")" : "") }), el("td", { text: row.n + " (" + String(row.devices || "").split(",").join(", ") + ")" }), el("td", { text: String(row.apps || "").split(",").join(", ") }), el("td", { text: row.build })]));
    });
    table.appendChild(body);
    holder.appendChild(el("div", { class: "scroll" }, [table]));
  }).catch(function (e?: any) { holder.textContent = ""; holder.appendChild(el("p", { class: "muted", text: e.message })); });
  return el("div", {}, [
    el("h3", { text: L("Official Steam client", "Client Steam officiel") }),
    clientPause(0, L("every game", "tous les jeux")),
    el("p", { class: "muted", text: L("Runs where it did not connect while the device was online and GamePort was connected to Steam. One line for a device, a game and a day.", "Lancements où il ne s'est pas connecté alors que l'appareil était en ligne et GamePort connecté à Steam. Une ligne par appareil, par jeu et par jour.") }),
    holder,
  ]);
}

/** The controls the app can be told to give a game where the player left them on automatic, as the words the setting takes. */
var CONTROL_WORDS = { frame: "Steam Frame", touch: "Quest" };

/** The choice of the controls of the open game: automatic (nothing is told), or one of the words. */
function controlsDefault(g?: any) {
  var value = (state.defaults[g.appid] || {}).controls || "";
  var labels = Object.assign({ "": "Automatic" }, CONTROL_WORDS);
  var choice = select(Object.keys(labels), value, labels);
  choice.className = "field";
  choice.setAttribute("aria-label", "Controls");
  choice.addEventListener("change", function () {
    var wanted = choice.value;
    if (!confirmWrite("Controls of " + g.name + ": " + labels[wanted] + ". The app reads it again within a day, or after an update of GamePort.")) { choice.value = value; return; }
    choice.disabled = true;
    call("/console/api/game-default-set", { appId: g.appid, setting: "controls", value: wanted || null }).then(function () { toast("Saved"); loadDefaults(); }).catch(function (e?: any) { choice.value = value; choice.disabled = false; toast(e.message, true); });
  });
  return el("label", { class: "tgl-row" }, [el("span", {}, [document.createTextNode("Controls"), el("small", { class: "muted", text: "Given by the app, unless the player chose otherwise" })]), choice]);
}

/** Names the mapping the app gives a game on one family of device, or takes it away. The app gives that family the Steam Frame's controls with it, as mappings only exist there. */
function writeMapping(appId?: any, name?: any, family?: any, value?: any, words?: any) {
  var device = family === "quest" ? "Quest" : "Pico";
  var also = value ? L(" On " + device + ", the game is also given the Steam Frame's controls.", " Sur " + device + ", le jeu reçoit aussi les contrôles Steam Frame.") : "";
  if (!confirmWrite(L("Default mapping of ", "Mapping par défaut de ") + name + " (" + device + ") : " + words + "." + also)) return Promise.resolve(false);
  return call("/console/api/game-default-set", { appId: appId, setting: "mapping_" + family, value: value }).then(function () { toast("Saved"); loadDefaults(); return true; }).catch(function (e?: any) { toast(e.message, true); return false; });
}

/** The choice of the default mapping of the open game for one family: none, a ready-made preset, or the one of the players named from the list of mappings. */
function mappingDefault(g?: any, family?: any) {
  var value = (state.defaults[g.appid] || {})["mapping_" + family] || "";
  var labels = { "": "Automatic", faces: PRESET_NAMES.faces, dpad_vertical: PRESET_NAMES.dpad_vertical, dpad_horizontal: PRESET_NAMES.dpad_horizontal };
  if (value && !labels[value]) labels[value] = "A mapping of the players";
  var choice = select(Object.keys(labels), value, labels);
  choice.className = "field";
  choice.addEventListener("change", function () {
    writeMapping(g.appid, g.name, family, choice.value || null, labels[choice.value]).then(function (done?: any) { if (!done) choice.value = value; });
  });
  var title = family === "quest" ? "Default mapping on Quest" : "Default mapping on Pico";
  return el("label", { class: "tgl-row" }, [el("span", {}, [el("span", { text: title }), el("small", { class: "muted", text: "Given by the app, unless the player chose otherwise" })]), choice]);
}

/** The block of the open game that says what the app is told about it: that the game declares the headset's passthrough, the controls to give it and the arguments to start it with. The app applies them where the player did not choose. */
function drawGameDefaults() {
  var g = state.current;
  var holder = document.getElementById("game-defaults");
  if (!holder) return;
  var before = holder.querySelector("details");
  var wasOpen = !!before && before.open;
  holder.textContent = "";
  var on = (state.defaults[g.appid] || {}).passthrough === "on";
  // A switch at the right of its name: on, the app declares the passthrough for this game; a change is asked for in production and written at once.
  var toggle = el("input", { type: "checkbox", class: "tgl", role: "switch", "aria-label": "Passthrough" });
  toggle.checked = on;
  toggle.addEventListener("change", function () {
    var wanted = toggle.checked;
    if (!confirmWrite((wanted ? L("Declare the passthrough for ", "Déclarer le passthrough pour ") : L("Stop declaring the passthrough for ", "Arrêter de déclarer le passthrough pour ")) + g.name + L(". The app reads it again within a day, or after an update of GamePort.", ". L'app le relit sous un jour, ou après une mise à jour de GamePort."))) { toggle.checked = !wanted; return; }
    toggle.disabled = true;
    call("/console/api/game-default-set", { appId: g.appid, setting: "passthrough", value: wanted ? "on" : null }).then(function () { toast("Saved"); loadDefaults(); }).catch(function (e?: any) { toggle.checked = !wanted; toggle.disabled = false; toast(e.message, true); });
  });
  // Folded like the blocks around it, with the line saying where the game stands; it stays open after a change, so the result is seen.
  var mine = state.defaults[g.appid] || {};
  var told = [on ? "passthrough declared" : null, state.workaroundGames.some(function (w?: any) { return w.appId === g.appid; }) ? "workarounds" : null, mine.official_client ? L("official Steam client paused", "client Steam officiel en pause") : null, mine.controls ? "controls" : null, mine.mapping_quest ? "Default mapping on Quest" : null, mine.mapping_pico ? "Default mapping on Pico" : null, mine.launch_args === undefined ? null : "launch arguments", mine.gpu_driver ? L("graphics driver", "pilote graphique") : null].filter(Boolean);
  var box = el("details", { class: "incompat" + (told.length ? " has-content" : "") }, [
    // Each word is its own node, so each is translated whatever the others are.
    el("summary", {}, [el("span", { text: "Settings sent to the app:" })].concat((told.length ? told : ["none"]).map(function (word?: any) { return el("span", { class: "chip", text: word }); }))),
    el("div", { class: "add stack" }, [
      el("label", { class: "tgl-row" }, [el("span", {}, [document.createTextNode("Passthrough"), el("small", { class: "muted", text: "Declared by the app, unless the player chose otherwise" })]), toggle]),
      workaroundSwitches(g),
      controlsDefault(g),
      mappingDefault(g, "quest"),
      mappingDefault(g, "pico"),
      launchDefault(g),
      wantedFiles(g),
      driverRules(g),
      clientPause(g.appid, g.name),
    ]),
  ]);
  box.open = wasOpen;
  holder.appendChild(box);
}

function showDefaults() {
  state.current = null;
  state.view = "defaults";
  drawGames();
  drawDefaults();
}

/** For the open game, one row for each workaround described, laid out like the other settings: its words, and a switch for each family of device. */
function workaroundSwitches(g?: any) {
  return el("div", {}, state.workarounds.map(function (w?: any) {
    var switches = ["meta", "pico"].map(function (family?: any) {
      var name = family === "meta" ? "Quest" : "Pico";
      var was = state.workaroundGames.some(function (r?: any) { return r.appId === g.appid && r.id === w.id && r.family === family; });
      var input = el("input", { type: "checkbox", class: "tgl", role: "switch", "aria-label": w.name_en + ", " + name });
      input.checked = was;
      input.addEventListener("change", function () {
        var wanted = input.checked;
        if (!confirmWrite((wanted ? L("Turn on: ", "Activer : ") : L("Turn off: ", "Désactiver : ")) + w.name_en + " (" + name + "), " + g.name + L(". The app reads it again within a day, or after an update of GamePort.", ". L'app le relit sous un jour, ou après une mise à jour de GamePort."))) { input.checked = !wanted; return; }
        input.disabled = true;
        call("/console/api/game-workaround-set", { appId: g.appid, id: w.id, family: family, on: wanted }).then(function () { toast("Saved"); loadDefaults(); }).catch(function (e?: any) { input.checked = !wanted; input.disabled = false; toast(e.message, true); });
      });
      return el("label", {}, [el("span", { text: name }), input]);
    });
    return el("div", { class: "tgl-row" }, [el("span", {}, [document.createTextNode(w.name_en), el("small", { class: "muted", text: w.text_en })]), el("span", { class: "families" }, switches)]);
  }));
}

/** The workarounds that are described, each to change or remove, and the form that adds one. */
function workaroundList() {
  var fields = [["id", "Identifier (the one the app knows)", false], ["name_en", "Name in English", false], ["name_fr", "Name in French", false], ["text_en", "Text in English", true], ["text_fr", "Text in French", true]];
  var inputs: any = {};
  var form = el("div", { class: "add stack" }, fields.map(function (f?: any) { inputs[f[0]] = textField(f[1], "", f[2]); return inputs[f[0]]; }).concat([textButton(ICON_PIN, "Save", "", function () {
    var message: any = {};
    fields.forEach(function (f?: any) { message[f[0]] = inputs[f[0]].value.trim(); });
    if (!confirmWrite(L("Save the workaround ", "Enregistrer le contournement ") + message.id + ".")) return;
    call("/console/api/workaround-save", message).then(function () { toast("Saved"); loadDefaults(); }).catch(function (e?: any) { toast(e.message, true); });
  })]));
  var rows = state.workarounds.map(function (w?: any) {
    var games = state.workaroundGames.filter(function (r?: any) { return r.id === w.id; });
    var edit = textButton(ICON_PIN, "Change", "", function () { fields.forEach(function (f?: any) { inputs[f[0]].value = w[f[0]]; }); inputs.name_en.focus(); });
    var remove = textButton(ICON_TRASH, "Remove", "danger", function () {
      if (!confirmWrite(L("Remove the workaround ", "Supprimer le contournement ") + w.id + L(" and switch it off for every game.", " et le désactiver pour tous les jeux."))) return;
      call("/console/api/workaround-remove", { id: w.id }).then(function () { toast("Removed"); loadDefaults(); }).catch(function (e?: any) { toast(e.message, true); });
    });
    var where = games.map(function (r?: any) { return el("span", { class: "where" }, [gameLink(r.appId), el("span", { class: "chip", text: r.family === "meta" ? "Quest" : "Pico" })]); });
    return el("div", { class: "tgl-row" }, [
      el("span", {}, [document.createTextNode(w.name_en), el("small", { class: "muted", text: w.id }), el("span", { class: "families" }, where)]),
      el("span", { class: "families" }, [edit, remove]),
    ]);
  });
  return el("div", {}, [el("h3", { text: "Workarounds" })].concat(rows.length ? rows : [el("p", { class: "muted", text: "No workaround is described." })], [el("h3", { text: "Add or change a workaround" }), form]));
}

/** The list of what the app is told, game by game, to look at it and to take a setting away. */
function drawDefaults() {
  var panel = document.getElementById("detail");
  panel.textContent = "";
  panel.appendChild(el("h2", { text: L("Game settings", "Réglages des jeux") + " (" + (state.env === "prod" ? "production" : "test") + ")" }));
  panel.appendChild(el("p", { class: "muted", text: "What the app is told about each game. It reads this again within a day, or after an update of GamePort, and applies it where the player left the choice on automatic. A game is added from its own page." }));
  panel.appendChild(officialClientBlock());
  panel.appendChild(workaroundList());
  if (!state.defaultRows.length) {
    panel.appendChild(el("p", { class: "muted", text: "No game has a setting." }));
    return;
  }
  var table = el("table", {}, [el("thead", {}, [el("tr", {}, ["Game", "Setting", "Since", ""].map(function (h?: any) { return el("th", { text: h }); }))])]);
  var body = el("tbody");
  state.defaultRows.forEach(function (row?: any) {
    var remove = textButton(ICON_TRASH, "Remove", "danger", function () {
      if (!confirmWrite(L("Remove the " + row.setting + " setting of app " + row.appId + ".", "Retirer le réglage " + row.setting + " de l'app " + row.appId + "."))) return;
      call("/console/api/game-default-set", { appId: row.appId, setting: row.setting, value: null }).then(function () { toast("Removed"); loadDefaults(); }).catch(function (e?: any) { toast(e.message, true); });
    });
    body.appendChild(el("tr", {}, [el("td", {}, [row.appId === 0 ? el("span", { text: L("Every game", "Tous les jeux") }) : gameLink(row.appId)]), row.setting === "official_client" ? el("td", { text: L("Official Steam client paused", "Client Steam officiel en pause") }) : row.setting === "launch_args" ? el("td", {}, [el("span", { text: "Launch arguments" }), document.createTextNode(" "), el("span", { class: "pill launch", text: launchText(row.value) })]) : row.setting === "controls" ? el("td", {}, [el("span", { text: "Controls" }), document.createTextNode(" "), el("span", { class: "chip", text: CONTROL_WORDS[row.value] || row.value })]) : row.setting === "mapping_quest" || row.setting === "mapping_pico" ? el("td", {}, [el("span", { text: row.setting === "mapping_quest" ? "Default mapping on Quest" : "Default mapping on Pico" }), document.createTextNode(" "), el("span", { class: "chip", text: PRESET_NAMES[row.value] || "A mapping of the players" })]) : el("td", { text: row.setting === "passthrough" ? "Passthrough declared" : row.setting + ": " + row.value }), el("td", { text: formatDay(row.updated) }), el("td", {}, [remove])]));
  });
  table.appendChild(body);
  panel.appendChild(el("div", { class: "scroll" }, [table]));
}


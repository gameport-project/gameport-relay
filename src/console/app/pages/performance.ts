/** A text in the language of the page: the English one, or the French one when the console is read in French. */

/** A size in megabytes, in gigabytes from one of them (3.1 GB), as the figures of a memory are read. */
function memoryText(mb?: any) { return mb >= 1024 ? (Math.round(mb / 102.4) / 10) + " " + L("GB", "Go") : mb + " " + L("MB", "Mo"); }

/** One line of the laid-out tooltip: an icon in a colour, a small name, and the values after it (each a bold figure or a muted word). */
function perfRow(paths?: any, tone?: any, name?: any, values?: any) {
  return el("div", { class: "ptip-row" }, [
    iconSvg(paths, 20, tone),
    el("div", {}, [el("div", { class: "ptip-label", text: name }), el("div", { class: "ptip-value" }, pairUp(values))]),
  ]);
}
/** Keeps each bold figure with the word that follows it, so a figure never ends up next to the wrong word when the tooltip wraps. Only that one word: the rest wraps on its own. */
function pairUp(values?: any) {
  var groups = [];
  values.forEach(function (node?: any) {
    var last = groups[groups.length - 1];
    if (node.tagName === "SPAN" && !node.className && last && last.length === 1 && last[0].tagName === "B") last.push(node);
    else groups.push([node]);
  });
  return groups.map(function (nodes?: any) { return el("span", { class: "ptip-pair" }, nodes); });
}
// The versions of the builds answered before the app sent the version itself: a Pico's as players' reports paired them, a Quest's as the unofficial firmware archive of cocaine.trade lists them.
var OS_BUILDS = { "smartcm.1725898221": "5.9.9.0", "smartcm.1725912062": "5.9.9.0", "smartcm.1761755159": "5.13.7", "smartcm.1788350898": "5.13.8", "1786140970": "5.15.7", "3814840024700610": "2.7", "3814840036500610": "2.7", "4183210011300610": "2.10", "4183210015200610": "2.10", "4183210021300610": "2.10", "49845030443200410": "50", "52242990035800150": "2.7", "52345320035400520": "2.6", "52371960014100150": "2.10", "52371960014500150": "2.10", "52641960034500520": "2.9", "53145330016600520": "2.10", "53145330025800520": "2.10", "53145330026600520": "2.10", "53145330033300520": "2.10" };
var OS_NAMES = { quest: "Horizon OS", pico: "PICO OS" };

/** The system of an answer: its version, as sent or as known for the build sent, after the name the device's family gives it; else the build. */
function systemText(osBuild?: any, family?: any) {
  var version = OS_BUILDS[osBuild] || (/^\d{1,3}\./.test(osBuild) ? osBuild : "");
  return version ? (OS_NAMES[family] || "OS") + " " + version : "OS build " + osBuild;
}
function strong(text?: any) { return el("b", { text: text }); }
function muted(text?: any) { return el("span", { text: text }); }

/** A signed share, from a ratio: "+ 8 %", "- 10 %". */
function signedPercent(ratio?: any) {
  var delta = Math.round(100 * ratio - 100);
  return (delta > 0 ? "+ " : "- ") + Math.abs(delta) + " %";
}

/** One step of the stack of the image: who decided it, and what they did (green when the image stays as it was, orange when it is another size, no colour when that is not known), with [note] in small under it. */
function imageStep(who?: any, what?: any, changed?: any, note?: any) {
  var said = el("b", { class: changed === null ? "" : changed ? "st-up" : "st-ok", text: what });
  return el("div", { class: "ptip-step" }, [el("span", { text: who }), note ? el("div", { class: "ptip-said" }, [said, el("small", { text: note })]) : said]);
}

/**
 * The size a player chose, as a step, read from what [readSize] says of the run: the share of the screen of the device, which is the figure of the app, or the size in pixels when that share is not
 * known, and in small what the size given is of the one the system advises. A figure that is not known is not made up: a run that does not carry the size given says so.
 */
function chosenStep(size?: any) {
  var what = size.chosen ? size.chosen + L(" % of the screen", " % de l'écran") : size.given ? pixelsText(size.given) : L("size not known", "taille inconnue");
  var note = !size.given ? (size.chosen ? L("size given not known", "taille donnée inconnue") : "") : size.advised ? size.advised + L(" % of the advised size", " % de la taille conseillée") : "";
  return imageStep(L("Player", "Joueur"), L("chosen: ", "choisi : ") + what, size.given ? size.mode !== "default" : null, note);
}
/** A size kept as "3664x3840", as it is read. */
function pixelsText(size?: any) { return size.replace("x", " × "); }
// The drivers the app carries (GpuDrivers in the app): a new one is added here with it. One the console does not know yet keeps its id.
var DRIVERS = [["device", "System driver", "Pilote système"], ["turnip-26.3.0-r9", "Turnip 26.3.0 R9", "Turnip 26.3.0 R9"], ["dd-turnip-1.4.0", "DD-Turnip 1.4.0", "DD-Turnip 1.4.0"], ["dd-turnip-1.8.0", "DD-Turnip 1.8.0", "DD-Turnip 1.8.0"], ["turnip-purple-t26", "Turnip Purple T26", "Turnip Purple T26"]];
function driverName(id?: any) { var found = DRIVERS.filter(function (d?: any) { return d[0] === id; })[0]; return found ? L(found[1], found[2]) : id; }
// The graphics driver of a line of measures: what the run says, else what was said with the vote. Empty when neither does.
function driverOf(line?: any) { return (line.run && line.run.driver) || (line.context && line.context.driver) || ""; }

/**
 * The image of a run, as a stack read from the top: the size the device gives a game by default, what the optimizer or the system did to it, what the player chose, what the game added itself,
 * and under the line what the game finally showed. A step the run does not tell is left out. The player's choice is told as GamePort made it (the size it gave the game), so it is never
 * mistaken for what the developer decided: the game's own part is its image over the size it was given, and is left out when a size was chosen and the run does not say which one was given, or when the image measured is not one to trust (see [readDrawn]).
 */
function perfImageRow(run?: any, v?: any) {
  var size = sizeOf(run, v.deviceName);
  var recW = run.recommendedW || 0;
  var custom = run.sizeMode === "custom" || size.mode === "custom";
  var steps = [];
  if (recW) {
    var base = size.ref || { w: run.recommendedW, h: run.recommendedH };
    steps.push(el("div", { class: "ptip-step" }, [el("span", { text: L("Device", "Appareil") }), el("b", { text: base.w + " × " + base.h })]));
    if (size.ref && Math.abs(recW / size.ref.w - 1) >= 0.03) steps.push(imageStep(size.mode === "optimizer" ? L("Optimizer (QGO)", "Optimiseur (QGO)") : L("System", "Système"), signedPercent(recW / size.ref.w), true));
    else if (size.mode === "unverified") steps.push(imageStep(L("Optimizer (QGO)", "Optimiseur (QGO)"), L("effect unknown", "effet inconnu"), true));
  }
  if (custom) steps.push(chosenStep(size));
  else if (recW) steps.push(imageStep(L("Player", "Joueur"), L("unchanged", "inchangé"), false));
  // The game's own multiplier: its image over the size it was given, or over the one advised when it was given none.
  if (size.times) steps.push(size.asGiven ? imageStep(L("Game", "Jeu"), L("nothing added", "rien ajouté"), false)
    : imageStep(L("Game", "Jeu"), signedPercent(size.times), true, "× " + size.times.toFixed(2).replace(".", L(".", ",")) + (size.given ? L(" the size given", " la taille donnée") : L(" the advised size", " la taille conseillée"))));
  var chips = [];
  var chip = function (text?: any, paths?: any, tone?: any) { chips.push(el("span", { class: "ptip-chip " + tone }, [iconSvg(paths, 14, tone), el("span", { text: text })])); };
  if (size.mode === "custom") chip(size.given ? L("Resolution changed by the player", "Résolution modifiée par le joueur") : L("Resolution chosen by the player", "Résolution choisie par le joueur"), ICON_SIZE, "t-size");
  else if (size.mode === "optimizer") chip(L("Resolution changed by the optimizer", "Résolution modifiée par l'optimiseur"), ICON_SIZE, "t-size");
  else if (size.mode === "unverified") chip(L("Optimizer (QGO) active, effect on the resolution unknown", "Optimiseur (QGO) actif, effet sur la résolution inconnu"), ICON_SIZE, "t-size");
  if (size.optimizerActive) chip(L("Optimizer (QGO) active", "Optimiseur (QGO) actif"), ICON_SIZE, "t-size");
  if (run.sharpening) chip(sharpeningText(run.sharpening, run.sharpenArea), ICON_SHARP, "t-sharp");
  var body = [el("div", { class: "ptip-label", text: L("Image", "Image") }), el("div", { class: "ptip-value" }, size.drawn ? [strong(pixelsText(size.drawn)), muted(L("shown by the game", "affichée par le jeu") + (size.drawnShare && !(size.chosen && size.asGiven) ? ", " + size.drawnShare + L(" % of the screen", " % de l'écran") : ""))] : [muted(L("size shown not known", "taille affichée inconnue"))])];
  if (steps.length) body.push(el("div", { class: "ptip-steps" }, steps));
  if (chips.length) body.push(el("div", { class: "ptip-chips" }, chips));
  return el("div", { class: "ptip-row" }, [iconSvg(ICON_SIZE, 20, "t-size"), el("div", {}, body)]);
}

/**
 * The tooltip of the performance badge, laid out: the frame rate and how near it was to the one asked for on top (colour, chip and bar), the slowest tenth and the time spent at the rate under
 * it, then one line each for the image, the memory, the time and the device. [ratio] is the share of the rate asked for, [held] the share of seconds that held it.
 */
function perfTip(v?: any, run?: any, ratio?: any, held?: any, target?: any, level?: any) {
  var fromRate = !!(run.fpsMedian && target);
  var head = [iconSvg(ICON_GAUGE, 30, "ico-perf-" + level)];
  var main = [];
  if (run.fpsMedian) {
    main.push(el("div", { class: "ptip-big ico-perf-" + level, text: shownFps(run, run.fpsMedian) + " fps" }));
    if (target) main.push(el("div", { class: "ptip-sub", text: L("of ", "sur ") + target + L(" asked", " demandés") }));
    if (run.spaceWarp === 1) main.push(el("div", { class: "ptip-sub", text: "Space Warp : " + L("the game hands over ", "le jeu fournit ") + run.fpsMedian + L(" frames, the system makes the others", " images, le système fait les autres") }));
  } else if (ratio !== null) {
    main.push(el("div", { class: "ptip-big ico-perf-" + level, text: ratio + " %" }));
  }
  head.push(el("div", { class: "ptip-grow" }, main));
  if (ratio !== null) head.push(el("span", { class: "ptip-chip ico-perf-" + level, text: ratio + " % " + (fromRate ? L("of the target", "de la cible") : L("of the time at target", "du temps à la cible")) }));
  var parts = [el("div", { class: "ptip-head" }, head)];
  if (ratio !== null) {
    var fill = el("div", { class: "ptip-fill " + level });
    fill.style.width = Math.max(2, ratio) + "%";
    var under = [el("div", { class: "ptip-bar" }, [fill])];
    if (fromRate && run.fpsLow) under.push(el("div", { class: "ptip-low" }, [document.createTextNode(L("slowest 10 %: ", "10 % les plus lents : ")), strong(shownFps(run, run.fpsLow) + " fps")]));
    if (held !== null) {
      under.push(el("div", { class: "ptip-sub", text: fromRate
        ? L("Time at target: ", "Temps à la cible : ") + held + " % (" + v.perfHeld + L(" s of ", " s sur ") + v.perfSeconds + ")"
        : v.perfHeld + L(" of ", " sur ") + v.perfSeconds + L(" measured seconds held ", " secondes mesurées tenaient ") + v.perfTarget + " fps" }));
    }
    parts.push(el("div", {}, under));
  }
  var rows = [];
  if (run.drawnW) {
    rows.push(perfImageRow(run, v));
  } else if (run.sharpening) rows.push(perfRow(ICON_SHARP, "t-sharp", L("Image", "Image"), [strong(sharpeningText(run.sharpening, run.sharpenArea))]));
  if (run.peakMb || run.minFreeMb) {
    var memory = [];
    if (run.peakMb) memory.push(strong(memoryText(run.peakMb)), muted(L("peak", "pic")));
    if (run.minFreeMb) memory.push(strong(memoryText(run.minFreeMb)), muted(L("least free", "libre au plus bas")));
    rows.push(perfRow(ICON_CHIP, "t-mem", L("Memory", "Mémoire"), memory));
  }
  var time = [];
  if (run.startupS !== undefined) time.push(strong(run.startupS + " s"), muted(L("to the first frame", "avant la première image")));
  if (run.slowestStretch) time.push(strong(run.slowestStretch + " s"), muted(L("longest slow stretch", "plus long passage lent")));
  var minutes = Math.round((run.runSeconds || v.perfSeconds || 0) / 60);
  if (minutes) time.push(strong(minutes + " min"), muted(L("counted", "comptées")));
  if (time.length) rows.push(perfRow(ICON_CLOCK, "t-time", L("Time", "Durée"), time));
  var device = [];
  if (run.soc) device.push(strong(run.soc));
  if (run.ramMb) device.push(muted(Math.round(run.ramMb / 1024) + " " + L("GB RAM", "Go de RAM")));
  if (run.osBuild) device.push(muted(systemText(run.osBuild, v.device)));
  if (driverOf(v)) device.push(muted(driverName(driverOf(v)) + (run.driverVersion ? " " + run.driverVersion : "")));
  if (device.length) rows.push(perfRow(ICON_HEADSET, "t-device", L("Device", "Appareil"), device));
  if (rows.length) parts.push(el("div", { class: "ptip-rows" }, rows));
  return el("div", { class: "ptip" }, parts);
}

/** The sharpening a player had asked for a game, in words. */
function sharpeningText(value?: any, area?: any) {
  var words = { off: L("off", "désactivée"), on: L("on", "activée"), low: L("low", "faible"), medium: L("medium", "moyenne"), high: L("high", "élevée"), stopped: L("stopped automatically", "coupée automatiquement") };
  return L("Sharpening ", "Netteté ") + (words[value] || value) + (area ? L(", area ", ", zone ") + area + " %" : "");
}

/**
 * How the game ran for the player who sent it, as one badge: a gauge icon in the colour of how near the frame rate asked for it was (green from 95 %, orange from 80 %), the frame rate and the size of the image
 * next to it. The tooltip lays out everything measured (see [perfTip]). Nothing when the player sent neither.
 */
/**
 * The measures of every game, put together only when they can be compared: a combination is one headset, one frame rate to hold and one setting of the image (default, a percentage of the
 * screen chosen and the size it gave, forced by an optimizer, or not said). Each game has its combinations, and [main] is the one it is ranked by: the default image with the most players, none when it was
 * only measured with another setting. [device] keeps one headset only ("" for all).
 */
function perfGames(lines?: any, device?: any, all?: any) {
  perfRefs = perfReferences(all || lines, perfFile);
  var games = {};
  lines.forEach(function (line?: any) {
    if (!perfMatches(device, line)) return;
    var run = line.run || {};
    var size = sizeOf(run, line.deviceName);
    var mode = size.mode;
    var percent = size.percent;
    var game = games[line.appId] || (games[line.appId] = { appId: line.appId, combos: {}, latest: line.updated });
    if (line.updated > game.latest) game.latest = line.updated;
    // A sharpened game is not compared with one that is not.
    var sharp = run.sharpening && run.sharpening !== "off" ? run.sharpening : "";
    var area = sharp ? run.sharpenArea || 0 : 0;
    // Nor is another graphics driver: the device's own and a run that did not say are read together.
    var driver = driverOf(line);
    var other = driver === "device" ? "" : driver;
    var key = [line.deviceName, line.perfTarget, mode, percent, size.pixels, size.way, sharp, area, other].join("|");
    var combo = game.combos[key] || (game.combos[key] = { device: line.deviceName, target: line.perfTarget, mode: mode, percent: percent, size: size, sharp: sharp, area: area, driver: other, deviceDriver: false, players: 0, seconds: 0, held: 0, ratios: [], fps: [], lows: [], sizes: [], last: line });
    combo.sizes.push(size);
    if (driver === "device") combo.deviceDriver = true;
    combo.players++;
    combo.ratios.push(lineRatio(line));
    if (run.fpsMedian) combo.fps.push(shownFps(run, run.fpsMedian));
    if (run.fpsLow) combo.lows.push(shownFps(run, run.fpsLow));
    combo.seconds += line.perfSeconds;
    combo.held += line.perfHeld;
    if (line.updated >= combo.last.updated) combo.last = line;
  });
  return Object.keys(games).map(function (id?: any) {
    var game = games[id];
    // A combination is read by the median of its players' shares of the rate asked for, the figures it shows are the medians of their runs, and the share of seconds is kept for the tooltip.
    var combos = Object.keys(game.combos).map(function (key?: any) {
      var c = game.combos[key];
      c.share = Math.round(median(c.ratios));
      c.fpsMedian = c.fps.length ? Math.round(median(c.fps)) : 0;
      c.fpsLow = c.lows.length ? Math.round(median(c.lows)) : 0;
      return c;
    });
    combos.sort(function (a?: any, b?: any) { return (a.mode === "default" ? 0 : 1) - (b.mode === "default" ? 0 : 1) || (a.sharp ? 1 : 0) - (b.sharp ? 1 : 0) || (a.driver ? 1 : 0) - (b.driver ? 1 : 0) || b.players - a.players || b.seconds - a.seconds; });
    var main = combos[0].mode === "default" ? combos[0] : null;
    var out: any = { appId: game.appId, combos: combos, latest: game.latest, main: main, changed: !main };
    // The game is read over every player measured with the same image setting as the main combination, whatever their headset and frame rate: each is brought back to his own rate asked for first.
    // A game measured only with a changed resolution is read over all its players, and marked [changed]: it is shown, but kept out of the ranking of the games with the image as it comes.
    var same = main ? combos.filter(function (c?: any) { return c.mode === "default" && c.sharp === main.sharp && c.area === main.area && c.driver === main.driver; }) : combos;
    var ratios = [];
    out.players = 0; out.devices = []; out.targets = [];
    same.forEach(function (c?: any) {
      ratios = ratios.concat(c.ratios);
      out.players += c.players;
      if (out.devices.indexOf(c.device) < 0) out.devices.push(c.device);
      if (out.targets.indexOf(c.target) < 0) out.targets.push(c.target);
    });
    // The frame rates the game was measured at, each with the median and the slowest tenth of the runs made at it, whatever the headset.
    var rates = {};
    same.forEach(function (c?: any) {
      var r = rates[c.target] || (rates[c.target] = { target: c.target, fps: [], lows: [] });
      r.fps = r.fps.concat(c.fps);
      r.lows = r.lows.concat(c.lows);
    });
    out.byTarget = Object.keys(rates).map(function (k?: any) { return rates[k]; }).sort(function (a?: any, b?: any) { return a.target - b.target; }).map(function (r?: any) {
      return { target: r.target, fpsMedian: r.fps.length ? Math.round(median(r.fps)) : 0, fpsLow: r.lows.length ? Math.round(median(r.lows)) : 0 };
    });
    out.ratios = ratios;
    out.share = Math.round(median(ratios));
    out.low = Math.min.apply(null, ratios);
    out.high = Math.max.apply(null, ratios);
    out.single = same.length === 1 ? same[0] : null;
    return out;
  });
}

/** The settings of a combination in words, all of them. */
function perfSetting(c?: any) {
  var drawn = perfDrawn(c);
  return perfResolution(c.size) + (drawn ? L(", shown by the game at ", ", affichée par le jeu à ") + drawn.text + (drawn.share ? L(" of the screen", " de l'écran") : "") + (drawn.runs < c.sizes.length ? L(" (measured on ", " (mesurée sur ") + drawn.runs + L(" of ", " des ") + c.sizes.length + L(" runs)", " parties)") : "") : "") + (c.sharp ? " · " + sharpeningText(c.sharp, c.area) : "") + (c.driver || c.deviceDriver ? " · " + driverName(c.driver || "device") : "");
}

/**
 * The image the game drew in the runs of a combination, when it is worth a word beside the setting: { text, share, runs }, a share of the screen ([share]), or pixels where the choice itself is
 * told in pixels, from the lowest to the highest when the runs differ by more than 3 %, and how many runs were measured. Null when nothing was measured, or when it is the size chosen.
 */
function perfDrawn(c?: any) {
  var custom = c.size.mode === "custom";
  var share = !custom || c.size.percent > 0;
  var known = c.sizes.filter(function (s?: any) { return s.drawn && (!share || s.drawnShare); });
  if (!known.length) return null;
  if (custom && known.every(function (s?: any) { return s.given ? s.asGiven : Math.abs(s.drawnShare / c.size.percent - 1) <= 0.03; })) return null;
  known.sort(function (a?: any, b?: any) { return a.drawnShare - b.drawnShare; });
  if (!share) {
    var sizes = known.map(function (s?: any) { return pixelsText(s.drawn); }).filter(function (t?: any, i?: any, all?: any) { return all.indexOf(t) === i; });
    return { text: sizes.join(", "), share: false, runs: known.length };
  }
  var low = known[0].drawnShare, high = known[known.length - 1].drawnShare;
  return { text: (high / low <= 1.03 ? Math.round(median(known.map(function (s?: any) { return s.drawnShare; }))) : low + "–" + high) + " %", share: true, runs: known.length };
}

/** How the image of a run was set ([size], as [readSize] says it), in words: what the marks of the list say in short. */
function perfResolution(size?: any) {
  var at = L("Resolution at ", "Résolution à ");
  var way = size.way === 1 ? L(", larger than the default", ", plus grande que par défaut") : size.way === -1 ? L(", smaller than the default", ", plus petite que par défaut") : "";
  if (size.mode === "default") return L("Resolution unchanged", "Résolution inchangée");
  if (size.mode === "custom" && !size.given) return size.percent ? L("Resolution chosen at ", "Résolution choisie à ") + size.percent + L(" % of the screen (player), size given not known", " % de l'écran (joueur), taille donnée inconnue") : L("Resolution chosen by the player, size not known", "Résolution choisie par le joueur, taille inconnue");
  if (size.mode === "custom") return at + (size.percent ? size.percent + L(" % of the screen", " % de l'écran") : pixelsText(size.given)) + L(" (player)", " (joueur)") + way;
  if (size.mode === "optimizer") return at + size.percent + L(" % of the default size (optimizer)", " % de la taille par défaut (optimiseur)") + way;
  if (size.mode === "modified") return at + size.percent + L(" % of the default size (system)", " % de la taille par défaut (système)") + way;
  if (size.mode === "unverified") return L("Resolution unknown under an optimizer", "Résolution inconnue sous optimiseur");
  return L("Resolution setting unknown", "Réglage de résolution inconnu");
}

/** One setting as a mark: its icon in its colour, a short text, [more] after it (on a line of its own where there is no room), and the exact words in the tooltip and for a screen reader. */
function perfMark(paths?: any, tone?: any, text?: any, words?: any, more?: any) {
  return el("span", { class: "perf-mark " + tone, tabindex: "0", role: "img", "data-tip": words, "aria-label": words }, [iconSvg(paths, 16, ""), el("span", { class: "perf-mark-text" }, [el("span", { text: text + (more ? "," : "") }), more ? el("span", { text: more }) : null])]);
}

/**
 * The size of the image as a mark: grey when unchanged or not known, else blue, with an arrow for a larger or a smaller image than the default one, and the figure. What
 * the game drew follows when it is another size than the one chosen: "chosen 200 %, shown 190 %", both shares of the screen. [c] is a combination.
 */
function perfSizeMark(c?: any) {
  var size = c.size;
  var drawn = perfDrawn(c);
  var shown = drawn ? L("shown ", size.mode === "default" ? "affichée " : "affiché ") + drawn.text : "";
  if (drawn && drawn.share && size.mode !== "custom") shown += L(" of the screen", " de l'écran");
  var arrow = size.way === 1 ? "↑ " : size.way === -1 ? "↓ " : size.way === 0 ? "= " : "";
  var words = perfSetting({ size: size, sizes: c.sizes });
  if (size.mode === "default") return perfMark(ICON_SIZE, "m-same", L("Unchanged", "Inchangée"), words, shown);
  if (size.mode === "custom") {
    var text = drawn && size.percent ? L("chosen ", "choisi ") + size.percent + " %" : size.percent ? size.percent + L(" % of the screen", " % de l'écran") : size.given ? pixelsText(size.given) : L("Chosen", "Choisie");
    return perfMark(ICON_SIZE, size.given ? "m-size" : "m-same", arrow + text + (size.given ? "" : " ?"), words, shown);
  }
  if (size.mode === "optimizer") return perfMark(ICON_SIZE, "m-size", arrow + size.percent + L(" % optimizer", " % optimiseur"), words, shown);
  if (size.mode === "modified") return perfMark(ICON_SIZE, "m-size", arrow + size.percent + L(" % system", " % système"), words, shown);
  return perfMark(ICON_SIZE, "m-same", (size.mode === "unverified" ? L("Optimizer ?", "Optimiseur ?") : "?"), words, shown);
}

/** The settings of a combination as marks: the size of the image, and the sharpening when there was some. */
function perfMarks(c?: any) {
  return el("span", { class: "perf-marks" }, [perfSizeMark(c), c.sharp ? perfMark(ICON_SHARP, "m-sharp", sharpeningText(c.sharp), sharpeningText(c.sharp, c.area)) : null,
    c.driver || c.deviceDriver ? perfMark(ICON_CHIP, c.driver ? "m-driver" : "m-same", driverName(c.driver || "device"), L("Graphics driver: ", "Pilote graphique : ") + driverName(c.driver || "device")) : null]);
}

/** The colour of a share of the frame rate asked for, as the app colours it: green (an experience with nothing to notice) from 95 %, orange from 80 %, red under. */
function perfLevel(share?: any) { return share >= 95 ? "good" : share >= 80 ? "ok" : "bad"; }

/** The share of the frame rate asked for that a run reached, from 0 to 100: its median over the rate asked for, else (no median sent) the share of seconds that held the rate. Null when neither is known. */
/** A frame rate of a run as the screen showed it: a game with space warp hands over half of the frames, the system makes the others. */
function shownFps(run?: any, value?: any) { return run && run.spaceWarp === 1 ? value * 2 : value; }

function lineRatio(line?: any) {
  var run = line.run || {};
  var target = line.perfTarget || run.fpsTarget || 0;
  if (run.fpsMedian && target) return Math.min(100, Math.round(100 * shownFps(run, run.fpsMedian) / target));
  return line.perfSeconds ? Math.round(100 * line.perfHeld / line.perfSeconds) : null;
}

function median(values?: any) {
  var sorted = values.slice().sort(function (a?: any, b?: any) { return a - b; });
  var mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/** A figure with a lighter line under it, to sit in a column of its own. */
function perfMid(text?: any, sub?: any) {
  return el("span", { class: "perf-mid" }, text ? [el("b", { text: text }), sub ? el("small", { text: sub }) : null] : []);
}

/** The slowest tenth of a run or of a combination, in words. */
function lowText(fps?: any) { return fps ? L("slowest 10 %: ", "10 % les plus lents : ") + fps + " fps" : ""; }

/**
 * The frame rate column of a game: at one rate, its figure with the slowest tenth under it; at several rates (headsets that do not run at the same one), a smaller line for each, so that no rate
 * is averaged into another. A game with no median sent shows how far apart its players are, if they are.
 */
function perfRates(g?: any) {
  var known = g.byTarget.filter(function (r?: any) { return r.fpsMedian; });
  if (known.length > 1) {
    return el("span", { class: "perf-mid perf-mid-multi" }, known.map(function (r?: any) {
      return el("span", {}, [strong(r.fpsMedian + " / " + r.target + " fps"), el("small", { text: r.fpsLow ? " · " + L("slowest 10 %: ", "10 % lents : ") + r.fpsLow + " fps" : "" })]);
    }));
  }
  if (known.length === 1) return perfMid(known[0].fpsMedian + " / " + known[0].target + " fps", lowText(known[0].fpsLow));
  return perfMid(g.low < g.high ? L("from ", "de ") + g.low + " % " + L("to ", "à ") + g.high + " %" : "", "");
}

/**
 * The image a device asks for when nothing touches it, by the name of the device: the size the system recommends to the games, read from the runs sent with the image as it comes (the most
 * common one of each device, with how many runs say it), and the ones the file device_resolutions.json gives, which win. A tool such as QGO changes the size the system recommends, so a run
 * is compared to this reference, never to its own recommendation.
 */
var perfRefs = {};
var perfFile = {};
function perfReferences(lines?: any, file?: any) {
  var counts = {};
  lines.forEach(function (l?: any) {
    var r = l.run;
    if (!r || r.sizeMode !== "default" || !r.recommendedW || !r.recommendedH) return;
    var sizes = counts[l.deviceName] || (counts[l.deviceName] = {});
    var key = r.recommendedW + "x" + r.recommendedH;
    sizes[key] = (sizes[key] || 0) + 1;
  });
  var refs = {};
  Object.keys(counts).forEach(function (name?: any) {
    var sizes = counts[name];
    var total = 0, best = "";
    Object.keys(sizes).forEach(function (key?: any) { total += sizes[key]; if (!best || sizes[key] > sizes[best]) best = key; });
    var wh = best.split("x");
    refs[name] = { w: Number(wh[0]), h: Number(wh[1]), runs: sizes[best], of: total, source: "runs" };
  });
  Object.keys(file || {}).forEach(function (name?: any) {
    var f = file[name];
    if (f && f.width > 0 && f.height > 0) refs[name] = { w: f.width, h: f.height, runs: 0, of: 0, source: "file" };
  });
  return refs;
}

/** How the image of a run was set, read by the rule the relay shares with the site (src/shared/image-size.ts), with the reference and the screen of its device. */
function sizeOf(run?: any, device?: any) {
  return readSize(run, perfRefs[device] || null, perfFile[device] && perfFile[device].screen);
}

/** Reads the references of the set that is shown, whatever the page, so the tooltip of a run says the same thing everywhere (a hover builds it from the references read by then). */
function loadPerfRefs() {
  var env = state.env;
  perfRefs = {};
  perfFile = {};
  return call("/console/api/performance?env=" + env).then(function (data?: any) {
    if (state.env !== env) return;
    perfFile = data.resolutions || {};
    perfRefs = perfReferences(data.lines || [], perfFile);
    // The badges drawn before the screens of the devices were known are drawn again, so they agree with their tooltip.
    document.querySelectorAll(".perf-badge").forEach(function (badge?: any) { if (badge.again) badge.replaceWith(badge.again()); });
  }).catch(function () {});
}

/** The card of the page about the images the devices ask for: each device with its reference size, where it comes from, and the same as a JSON to copy into device_resolutions.json. */
function perfReferenceCard() {
  var names = Object.keys(perfRefs).sort();
  var file = {};
  var rows = names.map(function (name?: any) {
    var r = perfRefs[name];
    file[name] = { width: r.w, height: r.h };
    if (perfFile[name] && perfFile[name].screen) file[name].screen = perfFile[name].screen;
    var source = r.source === "file" ? L("from the file", "du fichier") : r.runs + L(" of ", " sur ") + r.of + L(r.of === 1 ? " run" : " runs", r.of === 1 ? " mesure" : " mesures");
    return el("div", { class: "perf-line" }, [el("span", { text: name }), el("b", { text: r.w + " × " + r.h }), el("span", { class: "muted", text: source })]);
  });
  var json = el("pre", { class: "perf-json", text: JSON.stringify(file, null, 2) });
  return el("details", { class: "entry fold" }, [
    el("summary", { class: "entry-sum" }, [el("b", { text: L("Default render sizes", "Tailles de rendu par défaut") }), el("span", { class: "muted", text: names.length + L(" devices", " appareils") })]),
    el("div", { class: "perf-lines" }, rows.concat([
      el("small", { class: "muted", text: L("The size the system recommends to a game on each device at its default render scale (not the size of the screen, which is larger). A device_resolutions.json entry wins over the runs; the JSON below is what is used now.", "La taille que le système recommande à un jeu sur chaque appareil à son échelle de rendu par défaut (pas la taille de l'écran, qui est plus grande). Une entrée de device_resolutions.json passe avant les mesures ; le JSON ci-dessous est ce qui est utilisé maintenant.") }),
      json,
    ])),
  ]);
}

/** Whether a line belongs to what the filter says: "" for everything, "kind:quest" for a whole kind of device, else the name of one device. */
function perfMatches(filter?: any, line?: any) {
  if (!filter) return true;
  return filter.indexOf("kind:") === 0 ? line.device === filter.slice(5) : line.deviceName === filter;
}
var PERF_KIND_FR = { quest: "Tous les Quest", pico: "Tous les Pico", samsung: "Tous les Samsung", phone: "Tous les téléphones", tablet: "Toutes les tablettes", other: "Tous les autres appareils" };
function perfKindName(kind?: any) { return L(KIND_ALL[kind] || "All " + kind, PERF_KIND_FR[kind] || "Tous les " + kind); }

/** The size of the image of a game measured only with a changed one, as the mark its line carries. Several of them in one game say "Several settings". */
function perfChangedChip(g?: any) {
  if (g.single) return perfSizeMark(g.single);
  return perfMark(ICON_SIZE, "m-size", L("Several settings", "Plusieurs réglages"), L("Measured with several settings, none of them the original resolution", "Mesuré avec plusieurs réglages, aucun à la résolution d'origine"));
}

/** Where a game was measured: its headset and frame rate, or how many headsets and which range of rates when the answers differ. */
function perfWhere(g?: any) {
  var rates = g.targets.slice().sort(function (a?: any, b?: any) { return a - b; });
  var hz = rates.length > 1 ? rates[0] + "–" + rates[rates.length - 1] + " Hz" : rates[0] + " Hz";
  return (g.devices.length > 1 ? g.devices.length + L(" devices", " appareils") : g.devices[0]) + " · " + hz;
}

/** How a combination or a game reached the frame rate asked for, as a bar in the colour of how good it is, with its figure. */
function perfBar(share?: any) {
  var fill = el("span", { class: "pad-bar perf-" + perfLevel(share) });
  fill.style.width = Math.max(2, share) + "%";
  return el("span", { class: "perf-steady" }, [el("span", { class: "pad-track" }, [fill]), el("b", { text: share + " %" })]);
}

/** One combination on a line: the headset, the frame rate to hold, the image, how steady, how many players, and the badge whose hover lays out the latest run. */
function perfLine(c?: any) {
  return el("div", { class: "perf-line" }, [
    el("span", { text: c.device }), perfMark(ICON_GAUGE, "m-rate", c.target + " Hz", L("Frame rate asked for: ", "Fréquence demandée : ") + c.target + " Hz"), perfMarks(c),
    perfMid(c.fpsMedian ? c.fpsMedian + " / " + c.target + " fps" : "", lowText(c.fpsLow)), perfBar(c.share), el("span", { class: "muted", text: c.players + L(c.players === 1 ? " player" : " players", c.players === 1 ? " joueur" : " joueurs") }), perfPill(c.last),
  ]);
}

/**
 * The card of the home about how smooth the games run, with the default image only: for each headset how many of its measured games reach at least 95 % of the frame rate asked for,
 * and the three least smooth games. It stays hidden while nothing was measured.
 */
function smoothnessCard(asked?: any) {
  var box = card("Smoothness", []);
  box.hidden = true;
  var env = state.env;
  call("/console/api/performance?env=" + env).then(function (data?: any) {
    if (asked !== homeAsked || state.view !== "home" || state.env !== env) return;
    perfFile = data.resolutions || {};
    var ranked = function (device?: any) { return perfGames(data.lines, device).filter(function (g?: any) { return g.main; }); };
    if (!ranked("").length) return;
    box.appendChild(el("small", { class: "muted", text: "Without changing the resolution: the games that reach at least 95 % of the frame rate asked for" }));
    var names = data.lines.map(function (l?: any) { return l.deviceName; }).filter(function (n?: any, i?: any, all?: any) { return all.indexOf(n) === i; });
    names.map(function (name?: any) {
      var games = ranked(name);
      return { name: name, total: games.length, smooth: games.filter(function (g?: any) { return perfLevel(g.share) === "good"; }).length };
    }).filter(function (d?: any) { return d.total; }).sort(function (a?: any, b?: any) { return b.total - a.total; }).forEach(function (d?: any) {
      var fill = el("span", { class: "pad-bar perf-good" });
      fill.style.width = Math.round(100 * d.smooth / d.total) + "%";
      box.appendChild(el("div", { class: "smooth-row" }, [el("span", { text: d.name }), el("span", { class: "pad-track" }, [fill]), el("b", { text: d.smooth + " / " + d.total })]));
    });
    var least = ranked("").filter(function (g?: any) { return perfLevel(g.share) !== "good"; }).sort(function (a?: any, b?: any) { return a.share - b.share; }).slice(0, 3);
    if (least.length) {
      box.appendChild(el("div", { class: "issues-label", text: "Least smooth" }));
      least.forEach(function (g?: any) {
        box.appendChild(el("div", { class: "smooth-row" }, [gameLink(g.appId), el("span", { class: "muted", text: perfWhere(g) }), el("b", { text: g.share + " %" })]));
      });
    }
    box.appendChild(el("div", {}, [textButton(ICON_GAUGE, "All performances", "", showPerformance)]));
    box.hidden = false;
  }).catch(function () {});
  return box;
}

function showPerformance() {
  state.current = null;
  state.view = "performance";
  drawGames();
  var panel = document.getElementById("detail");
  panel.textContent = "";
  var env = state.env;
  call("/console/api/performance?env=" + env).then(function (data?: any) {
    if (state.view !== "performance" || state.env !== env) return;
    state.performance = data.lines;
    perfFile = data.resolutions || {};
    drawPerformance();
  }).catch(function (e?: any) { toast(e.message, true); });
}

/** One game as a line to open on its combinations of headset, frame rate and image. */
function perfGameRow(g?: any) {
  var game = allGames().filter(function (x?: any) { return x.appid === g.appId; })[0];
  if (!game) { game = { appid: g.appId, name: "App " + g.appId, vr: false, installable: true, extra: true }; state.extra[g.appId] = game; resolveName(game); }
  var box = el("details", { class: "entry fold" }, [
    el("summary", { class: "entry-sum perf-sum" }, [
      gameCover(game), el("b", {}, [gameLink(g.appId)]),
      el("span", { class: "muted", text: perfWhere(g) }),
      g.changed ? perfChangedChip(g) : null,
      el("span", { class: "spacer" }),
      perfRates(g),
      perfBar(g.share),
      el("span", { class: "muted perf-players", text: g.players + L(g.players === 1 ? " player" : " players", g.players === 1 ? " joueur" : " joueurs") }),
    ]),
    el("div", { class: "perf-lines" }, g.combos.map(perfLine)),
  ]);
  box.setAttribute("data-find", (game.name + " " + g.appId).toLowerCase());
  return box;
}

/**
 * A set of games read together, for the view by headset: how many games were measured with the image as it comes, and the share of the frame rate asked for that the players of those games
 * reached (the median over every player, so a game played by ten weighs more than one measured once), with its latest answer.
 */
function perfAggregate(games?: any) {
  var ranked = games.filter(function (g?: any) { return g.main; });
  var ratios = [];
  var players = 0;
  var latest = "";
  games.forEach(function (g?: any) { if (g.latest > latest) latest = g.latest; });
  ranked.forEach(function (g?: any) { ratios = ratios.concat(g.ratios); players += g.players; });
  return { games: games, count: ranked.length, changed: games.length - ranked.length, share: ratios.length ? Math.round(median(ratios)) : null, players: players, latest: latest };
}

/** A headset (or a whole kind of headsets) as a line to open on what it contains. */
function perfGroupRow(title?: any, agg?: any, children?: any, open?: any) {
  var box = el("details", { class: "entry fold" }, [
    el("summary", { class: "entry-sum perf-sum" }, [
      el("b", { text: title }),
      el("span", { class: "spacer" }),
      el("span", { class: "perf-group-count", text: agg.count === 0 && agg.changed > 0
        ? agg.changed + L(agg.changed === 1 ? " game, resolution changed" : " games, resolution changed", agg.changed === 1 ? " jeu, résolution modifiée" : " jeux, résolution modifiée")
        : agg.count + L(agg.count === 1 ? " game" : " games", agg.count === 1 ? " jeu" : " jeux") }),
      agg.share === null ? el("span", { class: "muted", text: "" }) : perfBar(agg.share),
      el("span", { class: "muted perf-players", text: agg.players + L(agg.players === 1 ? " player" : " players", agg.players === 1 ? " joueur" : " joueurs") }),
    ]),
    el("div", { class: "perf-lines" }, children),
  ]);
  if (open) box.open = true;
  box.setAttribute("data-find", title.toLowerCase());
  return box;
}

function drawPerformance() {
  var panel = document.getElementById("detail");
  panel.textContent = "";
  panel.appendChild(el("h2", { text: L("Performance", "Performance") + " (" + (state.env === "prod" ? "production" : "test") + ")" }));
  var lines = state.performance || [];
  if (!lines.length) { panel.appendChild(el("p", { class: "muted", text: "No measure yet." })); return; }
  // The filter lists what the other pages do: every device, each kind of device, then each model.
  var kinds = lines.map(function (l?: any) { return l.device; }).filter(function (k?: any, i?: any, all?: any) { return k && all.indexOf(k) === i; }).sort(function (a?: any, b?: any) { return (a === "quest" ? 0 : a === "pico" ? 1 : a === "samsung" ? 2 : 3) - (b === "quest" ? 0 : b === "pico" ? 1 : b === "samsung" ? 2 : 3) || (a < b ? -1 : 1); });
  var names = lines.map(function (l?: any) { return l.deviceName; }).filter(function (n?: any, i?: any, all?: any) { return all.indexOf(n) === i; }).sort();
  var choices = [""].concat(kinds.map(function (k?: any) { return "kind:" + k; }), names);
  if (choices.indexOf(state.perfDevice) < 0) state.perfDevice = "";
  var labels = { "": L("All headsets", "Tous les casques") };
  kinds.forEach(function (k?: any) { labels["kind:" + k] = perfKindName(k); });
  names.forEach(function (n?: any) { labels[n] = n; });
  var device = select(choices, state.perfDevice, labels);
  device.className = "field";
  device.addEventListener("change", function () { state.perfDevice = device.value; drawPerformance(); });
  // The page opens with the latest answers first; the order chosen stays while the page is open.
  if (!state.perfOrder) state.perfOrder = "newest";
  var order = select(["newest", "oldest", "best", "worst"], state.perfOrder, { best: L("Smoothest first", "Les plus fluides d'abord"), worst: L("Least smooth first", "Les moins fluides d'abord"), newest: L("Most recent first", "Les plus récents d'abord"), oldest: L("Oldest first", "Les plus anciens d'abord") });
  order.className = "field";
  order.addEventListener("change", function () { state.perfOrder = order.value; drawPerformance(); });
  var byDevice = state.perfGroup === "device";
  var seg = el("span", { class: "perf-seg" }, [["game", L("By game", "Par jeu")], ["device", L("By headset", "Par casque")]].map(function (way?: any) {
    var button = el("button", { type: "button", "aria-pressed": String((way[0] === "device") === byDevice), text: way[1] });
    button.addEventListener("click", function () { state.perfGroup = way[0]; drawPerformance(); });
    return button;
  }));
  var games = perfGames(lines, state.perfDevice, lines);
  var way = state.perfOrder === "worst" ? -1 : 1;
  var newest = state.perfOrder === "newest" || state.perfOrder === "oldest";
  var sign = state.perfOrder === "newest" ? 1 : -1;
  // By date, the latest answer decides; else the share of the rate reached. A game measured only with a changed resolution, and a headset with no game with the image as it comes, come last.
  var rank = function (x?: any) { return x.count !== undefined ? (x.share === null ? 1 : 0) : (x.main ? 0 : 1); };
  var sorter = function (a?: any, b?: any) {
    if (newest) return sign * (a.latest < b.latest ? 1 : a.latest > b.latest ? -1 : 0) || (a.appId || 0) - (b.appId || 0);
    return rank(a) - rank(b) || way * ((b.share || 0) - (a.share || 0)) || (b.players || 0) - (a.players || 0);
  };
  games.sort(sorter);
  var ranked = games.filter(function (g?: any) { return g.main; });
  var smooth = ranked.filter(function (g?: any) { return perfLevel(g.share) === "good"; }).length;
  panel.appendChild(el("div", { class: "filters" }, [seg, device, order]));
  panel.appendChild(el("p", { class: "muted", text: L(smooth + " of " + ranked.length + " games reach at least 95 % of the frame rate asked for, without changing the resolution.", smooth + (smooth > 1 ? " jeux sur " : " jeu sur ") + ranked.length + (smooth > 1 ? " atteignent" : " atteint") + " au moins 95 % de la fréquence demandée, sans changer la résolution.") }));
  var tools = listTools(panel, byDevice ? "Filter the headsets by name" : "Filter the games by name");
  var list = el("div", { class: "reason" }, []);
  if (!byDevice) games.forEach(function (g?: any) { list.appendChild(perfGameRow(g)); });
  else {
    // The headsets as the filter lists them: each kind, then its models, each opening on its games.
    var groups = kinds.map(function (kind?: any) {
      var ofKind = lines.filter(function (l?: any) { return l.device === kind && perfMatches(state.perfDevice, l); });
      if (!ofKind.length) return null;
      var modelNames = ofKind.map(function (l?: any) { return l.deviceName; }).filter(function (n?: any, i?: any, all?: any) { return all.indexOf(n) === i; });
      var models = modelNames.map(function (name?: any) {
        var own = perfGames(ofKind.filter(function (l?: any) { return l.deviceName === name; }), "", lines).sort(sorter);
        var agg = perfAggregate(own);
        return { title: name, agg: agg, games: own, count: agg.count, share: agg.share, players: agg.players, latest: agg.latest, main: null };
      }).sort(sorter);
      var all = perfGames(ofKind, "", lines).sort(sorter);
      var kindAgg = perfAggregate(all);
      return { title: perfKindName(kind), agg: kindAgg, models: models, count: kindAgg.count, share: kindAgg.share, players: kindAgg.players, latest: kindAgg.latest, main: null };
    }).filter(Boolean).sort(sorter);
    groups.forEach(function (kind?: any) {
      list.appendChild(perfGroupRow(kind.title, kind.agg, kind.models.map(function (m?: any) {
        return perfGroupRow(m.title, m.agg, m.games.map(perfGameRow), false);
      }), true));
    });
  }
  panel.appendChild(list);
  panel.appendChild(perfReferenceCard());
  tools.ready();
}


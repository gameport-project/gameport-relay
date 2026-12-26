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

/** One step of the stack of the image: who decided it, and what they did (green when nothing, orange when they changed it), with [note] in small under it. */
function imageStep(who?: any, what?: any, changed?: any, note?: any) {
  var said = el("b", { class: changed ? "st-up" : "st-ok", text: what });
  return el("div", { class: "ptip-step" }, [el("span", { text: who }), note ? el("div", { class: "ptip-said" }, [said, el("small", { text: note })]) : said]);
}

/**
 * The size a player chose, as a step: their own figure, which is a share of the screen of the device, and under it what the size given is of the one the system advises. A figure the run does not
 * carry is not made up: without the player's, only the share of the advised size is told, and without the size given, only the player's.
 */
function chosenStep(run?: any, changed?: any) {
  var chosen = L("chosen: ", "choisi : ");
  var advised = run.givenW > 0 && run.recommendedW > 0 ? Math.round(100 * run.givenW / run.recommendedW) + L(" % of the advised size", " % de la taille conseillée") : "";
  if (run.sizePercent > 0) return imageStep(L("Player", "Joueur"), chosen + run.sizePercent + L(" % of the screen", " % de l'écran"), changed, advised);
  return imageStep(L("Player", "Joueur"), chosen + (advised || (run.givenW > 0 && run.givenH > 0 ? run.givenW + " × " + run.givenH : L("size not known", "taille inconnue"))), changed);
}

/**
 * The image of a run, as a stack read from the top: the size the device gives a game by default, what the optimizer or the system did to it, what the player chose, what the game added itself,
 * and under the line what the game finally showed. A step the run does not tell is left out. The player's choice is told as GamePort made it (the size it gave the game), so it is never
 * mistaken for what the developer decided: the game's own part is its image over the size it was given, and is left out when a size was chosen and the run does not say which one was given.
 */
function perfImageRow(run?: any, v?: any) {
  var size = sizeOf(run, v.deviceName);
  var recW = run.recommendedW || 0;
  var custom = run.sizeMode === "custom";
  var steps = [];
  if (recW) {
    var base = size.ref || { w: run.recommendedW, h: run.recommendedH };
    steps.push(el("div", { class: "ptip-step" }, [el("span", { text: L("Device", "Appareil") }), el("b", { text: base.w + " × " + base.h })]));
    if (size.ref && Math.abs(recW / size.ref.w - 1) >= 0.03) steps.push(imageStep(size.mode === "optimizer" ? L("Optimizer (QGO)", "Optimiseur (QGO)") : L("System", "Système"), signedPercent(recW / size.ref.w), true));
    else if (size.mode === "unverified") steps.push(imageStep(L("Optimizer (QGO)", "Optimiseur (QGO)"), L("effect unknown", "effet inconnu"), true));
  }
  var given = run.givenW > 0 ? run.givenW : custom ? 0 : recW;
  if (custom || (recW && Math.abs(given / recW - 1) >= 0.03)) steps.push(chosenStep(run, size.mode !== "default"));
  else if (recW) steps.push(imageStep(L("Player", "Joueur"), L("unchanged", "inchangé"), false));
  if (given) steps.push(Math.abs(run.drawnW / given - 1) >= 0.03 ? imageStep(L("Game", "Jeu"), signedPercent(run.drawnW / given), true) : imageStep(L("Game", "Jeu"), L("nothing added", "rien ajouté"), false));
  var chips = [];
  if (size.mode === "custom") chips.push(given ? L("Resolution changed by the player", "Résolution modifiée par le joueur") : L("Resolution chosen by the player", "Résolution choisie par le joueur"));
  else if (size.mode === "optimizer") chips.push(L("Resolution changed by the optimizer", "Résolution modifiée par l'optimiseur"));
  else if (size.mode === "unverified") chips.push(L("Optimizer (QGO) active, effect on the resolution unknown", "Optimiseur (QGO) actif, effet sur la résolution inconnu"));
  else if (size.optimizerActive) chips.push(L("Optimizer (QGO) active", "Optimiseur (QGO) actif"));
  if (run.sharpening) chips.push(sharpeningText(run.sharpening, run.sharpenArea));
  var body = [el("div", { class: "ptip-label", text: L("Image", "Image") }), el("div", { class: "ptip-value" }, [strong(run.drawnW + " × " + run.drawnH), muted(L("shown by the game", "affichée par le jeu"))])];
  if (steps.length) body.push(el("div", { class: "ptip-steps" }, steps));
  if (chips.length) body.push(el("div", { class: "ptip-chips" }, chips.map(function (text?: any) { return el("span", { class: "ptip-chip t-size", text: text }); })));
  return el("div", { class: "ptip-row" }, [iconSvg(ICON_IMAGE, 20, "t-size"), el("div", {}, body)]);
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
  } else if (run.sharpening) rows.push(perfRow(ICON_IMAGE, "t-size", L("Image", "Image"), [strong(sharpeningText(run.sharpening, run.sharpenArea))]));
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
    var key = [line.deviceName, line.perfTarget, mode, percent, size.pixels, sharp, area].join("|");
    var combo = game.combos[key] || (game.combos[key] = { device: line.deviceName, target: line.perfTarget, mode: mode, percent: percent, sharp: sharp, area: area, players: 0, seconds: 0, held: 0, ratios: [], fps: [], lows: [], last: line });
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
    combos.sort(function (a?: any, b?: any) { return (a.mode === "default" ? 0 : 1) - (b.mode === "default" ? 0 : 1) || (a.sharp ? 1 : 0) - (b.sharp ? 1 : 0) || b.players - a.players || b.seconds - a.seconds; });
    var main = combos[0].mode === "default" ? combos[0] : null;
    var out: any = { appId: game.appId, combos: combos, latest: game.latest, main: main, changed: !main };
    // The game is read over every player measured with the same image setting as the main combination, whatever their headset and frame rate: each is brought back to his own rate asked for first.
    // A game measured only with a changed resolution is read over all its players, and marked [changed]: it is shown, but kept out of the ranking of the games with the image as it comes.
    var same = main ? combos.filter(function (c?: any) { return c.mode === "default" && c.sharp === main.sharp && c.area === main.area; }) : combos;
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

function perfSetting(c?: any) {
  return perfResolution(c) + (c.sharp ? " · " + sharpeningText(c.sharp, c.area) : "");
}

function perfResolution(c?: any) {
  if (c.mode === "default") return L("Resolution unchanged", "Résolution inchangée");
  if (c.mode === "custom") return c.percent ? L("Resolution at ", "Résolution à ") + c.percent + L(" % of the screen (player)", " % de l'écran (joueur)") : L("Resolution chosen by the player", "Résolution choisie par le joueur");
  if (c.mode === "optimizer") return c.percent ? L("Resolution at ", "Résolution à ") + c.percent + L(" % (optimizer)", " % (optimiseur)") : L("Resolution forced by an optimizer", "Résolution imposée par un optimiseur");
  if (c.mode === "modified") return L("Resolution at ", "Résolution à ") + c.percent + L(" % (system)", " % (système)");
  if (c.mode === "unverified") return L("Resolution unknown under an optimizer", "Résolution inconnue sous optimiseur");
  return L("Resolution setting unknown", "Réglage de résolution inconnu");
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

/**
 * How the image of a run was set, checked against the reference of its device: the size the system recommended within 3 % (in pixels) of the reference is the original, whatever was
 * declared (an optimizer that is there may not have changed it). Further from it, the declared tool changed it (optimizer) or the system did ("modified"), and [percent] says by how much, to the
 * nearest 5, as a share of the width. Without a reference, an optimizer cannot be judged ("unverified"). A size chosen in GamePort stays as chosen, and [percent] is then the player's own figure,
 * a share of the screen (which is larger than the size advised): it is the original only when the size given is the one the system advised, within the same 3 %, whatever the figure. [ref] is the
 * reference used, if any. [pixels] is the size a run was at when the rest does not say it, so that two devices of one name are not read as the same setting with different images: the size given
 * for a choice, the size advised for a device with no reference, else nothing.
 */
function sizeOf(run?: any, device?: any) {
  var mode = run.sizeMode || "unknown";
  var ref = perfRefs[device] || null;
  var pixels = run.recommendedW && run.recommendedH ? run.recommendedW * run.recommendedH : 0;
  var near = function (size?: any, other?: any) { return size / other >= 0.97 && size / other <= 1.03; };
  if (mode === "custom") {
    var given = run.givenW && run.givenH ? run.givenW * run.givenH : 0;
    // A size chosen that is the one advised changed nothing. One advised by a system or a tool that moved away from the default of the device is still a choice of its own.
    if (!given || !pixels || !near(given, pixels) || (ref && !near(pixels, ref.w * ref.h))) return { mode: mode, percent: run.sizePercent || 0, ref: ref, pixels: given ? run.givenW + "x" + run.givenH : "" };
    mode = "default";
  }
  if (ref && pixels) {
    if (!near(pixels, ref.w * ref.h)) return { mode: mode === "optimizer" ? "optimizer" : "modified", percent: Math.round(100 * run.recommendedW / ref.w / 5) * 5, ref: ref, pixels: "" };
    if (mode === "optimizer") return { mode: "default", percent: 0, ref: ref, optimizerActive: true, pixels: "" };
  } else if (mode === "optimizer") return { mode: "unverified", percent: 0, ref: ref, pixels: pixels ? run.recommendedW + "x" + run.recommendedH : "" };
  return { mode: mode, percent: 0, ref: ref, pixels: !ref && pixels ? run.recommendedW + "x" + run.recommendedH : "" };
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
  }).catch(function () {});
}

/** The card of the page about the images the devices ask for: each device with its reference size, where it comes from, and the same as a JSON to copy into device_resolutions.json. */
function perfReferenceCard() {
  var names = Object.keys(perfRefs).sort();
  var file = {};
  var rows = names.map(function (name?: any) {
    var r = perfRefs[name];
    file[name] = { width: r.w, height: r.h };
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

/**
 * What was done to the resolution of a game measured only with a changed one, as a mark that names who did it: blue for the player ("Player 85 % of the screen") or an optimizer ("Optimizer + 30 %"), grey for
 * the system alone ("System - 10 %"), none for the image as it comes. Several kinds of change in one game say "Resolution changed".
 */
function perfChangedChip(g?: any) {
  var c = g.single;
  var shift = function (percent?: any) { return (percent >= 100 ? "+ " : "- ") + Math.abs(percent - 100) + " %"; };
  var text = L("Resolution changed", "Résolution modifiée"), tip = L("Measured with a resolution other than the original one", "Mesuré avec une résolution autre que celle d'origine"), tone = "";
  if (c && c.mode === "custom") { text = L("Player", "Joueur") + (c.percent ? " " + c.percent + L(" % of the screen", " % de l'écran") : ""); tip = L("A resolution chosen by the player", "Une résolution choisie par le joueur"); }
  else if (c && c.mode === "optimizer") { text = L("Optimizer ", "Optimiseur ") + (c.percent ? shift(c.percent) : ""); tip = L("A resolution changed by an optimizer", "Une résolution modifiée par un optimiseur"); }
  else if (c && c.mode === "modified") { text = L("System ", "Système ") + shift(c.percent); tip = L("The system recommended another size than the default one of the device (a dynamic resolution, for one)", "Le système a recommandé une autre taille que celle par défaut de l'appareil (une résolution dynamique, par exemple)"); tone = " perf-system"; }
  else if (c && c.mode === "unverified") { text = L("Optimizer (QGO), effect unknown", "Optimiseur (QGO), effet inconnu"); tip = L("An optimizer is active and the default size of this device is not known", "Un optimiseur est actif et la taille par défaut de cet appareil n'est pas connue"); tone = " perf-system"; }
  return el("span", { class: "perf-changed" + tone, tabindex: "0", "data-tip": tip, "aria-label": tip }, [iconSvg(ICON_IMAGE, 16, "t-size"), el("span", { text: text.trim() })]);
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
    el("span", { text: c.device }), el("span", { text: c.target + " Hz" }), el("span", { class: "muted", text: perfSetting(c) }),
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


// How the size of the image of a run is read, for the console (whose script this file is put in by scripts/build_console.mjs, without its exports) and for the relay. It uses nothing but what it is given.

/** The share of the screen of a device that a size given is, or 0 when it is not known for sure: the app offers steps of 5 from 50 to 200, each side rounded to 4 pixels, so both have to be exactly one of them. */
export function screenShare(run?: any, screen?: any) {
  var percent = Math.round(20 * run.givenW / screen.width) * 5;
  var side = function (pixels?: any) { return Math.round(pixels * percent / 400) * 4; };
  return percent >= 50 && percent <= 200 && side(screen.width) === run.givenW && side(screen.height) === run.givenH ? percent : 0;
}

/**
 * How the image of a run was set, by what the run really used: every place (in the console the list, its groups, the marks and the tooltip, and the figures the site shows) reads it here, so they say the same thing.
 *
 * [mode] is "default" (the image as it comes), "custom" (a size given by GamePort for a choice of the player), "optimizer" or "modified" (a tool or the system moved the size the system recommends
 * away from the reference of the device, by more than 3 % in pixels), "unverified" (an optimizer and no reference) or "unknown". GamePort gives a size only for a choice of the player: a size given
 * that is not the one advised is "custom" whatever the answer declares, since older versions of the app read the setting when the answer was sent, and the player may have changed it after the
 * run. A size given that is the one advised changed nothing: the run is read as one with no choice.
 *
 * [percent] is the share of the screen for a choice (from the size given when the screen of the device is known, else the player's own figure, 0 when neither says it), and of the reference for a
 * tool or the system, to the nearest 5. [chosen] is that share of the screen also when the choice changed nothing. [advised] is what the size given is of the one the system advised, in percent.
 * [given] is the size given ("3664x3840"), empty when it is not known. [pixels] is the size that tells two groups apart, so that two devices of one name are not read as the same setting with
 * different images. [way] is 1 for an image larger than the default one, -1 smaller, 0 the same, null when it cannot be told. [ref] is the reference used, if any: the size the
 * device recommends with nothing touching it. [screen] is the screen of the device for one eye, when it is known.
 *
 * What the game drew is read apart (see [readDrawn]), and never changes the rest: [drawn] ("1368x1506"), [drawnShare], [times] and [asGiven].
 */
export function readSize(run?: any, ref?: any, screen?: any) {
  var declared = run.sizeMode || "unknown";
  var usual = ref ? ref.w * ref.h : 0;
  var pixels = run.recommendedW && run.recommendedH ? run.recommendedW * run.recommendedH : 0;
  var given = run.givenW && run.givenH ? run.givenW * run.givenH : 0;
  var near = function (size?: any, other?: any) { return size / other >= 0.97 && size / other <= 1.03; };
  var way = function (size?: any, other?: any) { return !size || !other ? null : near(size, other) ? 0 : size > other ? 1 : -1; };
  var size = {
    mode: declared, percent: 0, chosen: given && screen ? screenShare(run, screen) : declared === "custom" ? run.sizePercent || 0 : 0,
    advised: given && pixels ? Math.round(100 * run.givenW / run.recommendedW) : 0, given: given ? run.givenW + "x" + run.givenH : "", pixels: "", way: null, ref: ref, optimizerActive: false,
  };
  var moved = !!(ref && pixels && !near(pixels, usual));
  if (given ? !pixels || !near(given, pixels) : declared === "custom") {
    size.mode = "custom"; size.percent = size.chosen; size.pixels = size.given; size.way = way(given, usual || pixels); size.optimizerActive = declared === "optimizer";
  } else if (moved) {
    size.mode = declared === "optimizer" ? "optimizer" : "modified"; size.percent = Math.round(100 * run.recommendedW / ref.w / 5) * 5; size.way = way(pixels, usual);
  } else {
    size.pixels = !ref && pixels ? run.recommendedW + "x" + run.recommendedH : "";
    if (declared === "custom") size.mode = "default";
    else if (declared === "optimizer") { size.optimizerActive = !!(ref && pixels); size.mode = size.optimizerActive ? "default" : "unverified"; }
  }
  // A choice with no size given known has nothing the image drawn can be compared with.
  var base = given ? { w: run.givenW, h: run.givenH } : size.mode !== "custom" && pixels ? { w: run.recommendedW, h: run.recommendedH } : null;
  var read: any = Object.assign(size, readDrawn(run, base, screen));
  // The screen is not known, but the size given is, and the share of the screen it was chosen as: the image drawn is that share times what the game did to it.
  if (!read.drawnShare && read.drawn && given && read.chosen) read.drawnShare = Math.round(read.chosen * read.times);
  return read;
}

/**
 * The image a game drew, as the layer of GamePort measured it: the part of the texture that one eye shows (so neither a texture that holds both eyes nor a texture array doubles it), on the
 * first frame it checked. An image drawn later at another size, or a foveation inside the image, is not in that figure.
 *
 * [drawn] is that size in pixels, [drawnShare] what it is of the screen of the device in percent (the mean of its two sides: an image and a screen seldom have the same shape), 0 when the screen is
 * not known (a choice then tells it, see [readSize]), [times] by how much the game multiplied the size it was given, or advised when it was given none ([base]), and [asGiven] whether it is that very size, within 3 % in pixels. A size
 * that is not measured, or that does not look like the image of one eye (another shape, or far smaller than what was asked: a loading picture), gives nothing, and neither does one that
 * nothing can be compared with.
 */
export function readDrawn(run?: any, base?: any, screen?: any) {
  var none = { drawn: "", drawnShare: 0, times: 0, asGiven: false };
  if (!run.drawnW || !run.drawnH) return none;
  var against = base || (screen ? { w: screen.width, h: screen.height } : null);
  if (!against) return none;
  var shape = run.drawnW / run.drawnH / (against.w / against.h);
  if (shape > 1.5 || shape < 1 / 1.5 || run.drawnW * run.drawnH < 0.1 * against.w * against.h) return none;
  var sides = function (w?: any, h?: any) { return Math.sqrt((run.drawnW / w) * (run.drawnH / h)); };
  var times = base ? sides(base.w, base.h) : 0;
  return { drawn: run.drawnW + "x" + run.drawnH, drawnShare: screen ? Math.round(100 * sides(screen.width, screen.height)) : 0, times: times, asGiven: times * times >= 0.97 && times * times <= 1.03 };
}

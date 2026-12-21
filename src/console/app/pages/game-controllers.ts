/** "left:dpad_down>left:x+left:y;..." as, for each button of the device, the controls of the Steam Frame it receives; and apart, those that reach no button (the system's left out). */
function padLinks(mapping?: any) {
  var received = {};
  var nowhere = [];
  mapping.split(";").forEach(function (binding?: any) {
    var sides = binding.split(">");
    if (!sides[1] || sides[0].split(":")[1] === "system") return;
    if (sides[1] === "none") { nowhere.push(sides[0]); return; }
    sides[1].split("+").forEach(function (target?: any) { (received[target] = received[target] || []).push(sides[0]); });
  });
  return { received: received, nowhere: nowhere };
}

/** A control of the Steam Frame in a few characters; its hand is said only when it is not the hand [hand] it is drawn on. */
function sourceName(ref?: any, hand?: any) {
  var parts = ref.split(":");
  var group = parts[1] || "";
  var name = SOURCE_NAMES[group] || (/^[a-z]$/.test(group) ? group.toUpperCase() : group.replace(/_/g, " "));
  return parts[0] === hand ? name : (parts[0] === "left" ? "L " : "R ") + name;
}

/** One controller of the device. A button that keeps its own control is drawn quietly, one that was given something else in full colour. */
function padDrawing(hand?: any, received?: any) {
  var right = hand === "right";
  var at = function (x?: any) { return right ? 380 - x : x; };
  var svg = svgNode("svg", { viewBox: "0 0 380 320", class: "pad-art" });
  svg.appendChild(svgNode("path", { d: right ? "M150 62C150 24 32 12 22 92C14 150 40 170 44 214L52 296C56 322 118 322 122 296L138 190C144 150 150 122 150 62Z" : "M230 62C230 24 348 12 358 92C366 150 340 170 336 214L328 296C324 322 262 322 258 296L242 190C236 150 230 122 230 62Z", fill: "#2b3446", stroke: "#56627a", "stroke-width": "2" }));
  var write = function (x?: any, y?: any, text?: any, attrs?: any) {
    var node = svgNode("text", Object.assign({ x: x, y: y, "text-anchor": "middle", "dominant-baseline": "central", "font-size": "13", "font-weight": "700" }, attrs));
    node.textContent = text;
    svg.appendChild(node);
  };
  PAD_ROWS.forEach(function (row?: any) {
    var group = row.group[right && row.group.length > 1 ? 1 : 0];
    var sources = received[hand + ":" + group] || [];
    // The right controller has no menu button of the player's: it is drawn only if something goes there.
    if (right && group === "menu" && !sources.length) return;
    var moved = sources.some(function (ref?: any) { return ref !== hand + ":" + group; });
    var color = sources.length ? row.color : "#6b7486";
    svg.appendChild(svgNode("line", { x1: at(186), y1: row.y, x2: at(row.x), y2: row.y, stroke: color, "stroke-width": moved ? "2.5" : "1.5", opacity: moved ? "1" : ".45" }));
    svg.appendChild(svgNode("rect", { x: right ? 194 : 6, y: row.y - 22, width: 180, height: 44, rx: 12, fill: color, "fill-opacity": moved ? ".28" : ".08", stroke: color, "stroke-opacity": moved ? "1" : ".4" }));
    var names = sources.map(function (ref?: any) { return sourceName(ref, hand); });
    var lines = names.length > 2 ? [names.slice(0, 2).join(" · "), names.slice(2).join(" · ")] : [names.join(" · ") || "—"];
    lines.forEach(function (line?: any, i?: any) { write(at(96), row.y + (i - (lines.length - 1) / 2) * 17, line, { fill: moved ? "#ffffff" : "#aab4c4" }); });
    var x = at(row.x);
    if (row.shape === "pill") svg.appendChild(svgNode("rect", { x: x - 30, y: row.y - 13, width: 60, height: 26, rx: 13, fill: color }));
    else svg.appendChild(svgNode("circle", { cx: x, cy: row.y, r: row.shape === "stick" ? 23 : row.shape === "dot" ? 12 : 18, fill: color }));
    if (row.shape === "stick") svg.appendChild(svgNode("circle", { cx: x, cy: row.y, r: 14, fill: "none", stroke: "#0f131b", "stroke-opacity": ".45", "stroke-width": "3" }));
    if (row.shape !== "stick") write(x, row.y, row.name[right ? 1 : 0], { fill: "#0f131b", "font-size": "12" });
  });
  return svg;
}

/** The popover of a mapping, drawn on the page itself so no card cuts it. One at a time. */
var padPopover = null;
function hidePads() {
  if (padPopover) padPopover.remove();
  padPopover = null;
}
function showPads(anchor?: any, title?: any, mapping?: any) {
  hidePads();
  var links = padLinks(mapping);
  var hands = ["left", "right"].map(function (hand?: any) {
    return el("div", { class: "pad-hand" }, [el("b", { text: hand === "left" ? "Left controller" : "Right controller" }), padDrawing(hand, links.received)]);
  });
  var lost = links.nowhere.map(function (ref?: any) { return el("span", { class: "pad-lost", text: sourceName(ref, "") }); });
  padPopover = el("div", { class: "pad-pop", role: "tooltip" }, [
    el("strong", { text: title }),
    el("div", { class: "pad-hands" }, hands),
    lost.length ? el("div", { class: "pad-nowhere" }, [el("span", { text: "Reaches no button:" })].concat(lost)) : null,
    el("small", { class: "muted", text: "In colour: a button given something else than its own control." }),
  ]);
  document.body.appendChild(padPopover);
  // Under the tile when it fits, else above, and never past an edge of the window.
  var from = anchor.getBoundingClientRect();
  var size = padPopover.getBoundingClientRect();
  var top = from.bottom + 8 + size.height <= window.innerHeight ? from.bottom + 8 : Math.max(8, from.top - 8 - size.height);
  padPopover.style.top = top + "px";
  padPopover.style.left = Math.max(8, Math.min(from.left, window.innerWidth - size.width - 8)) + "px";
}
window.addEventListener("scroll", hidePads, true);

/** The answers given on a mapping, each with its colour, its words and its count; an answer nobody gave is not shown. */
function padCounts(c?: any) {
  var row = el("span", { class: "counts" });
  [["works", "Works", c.works], ["offline_only", "Partly", c.partial], ["fails", "Does not work", c.fails]].forEach(function (one?: any) {
    if (one[2]) row.appendChild(el("span", { class: "count" }, [el("span", { class: "dot d-" + one[0] }), el("span", { text: one[1] }), document.createTextNode(" " + one[2])]));
  });
  return row;
}

/**
 * The same mapping answered on several families of device is one line: [devices] is what the relay gives for each. Each line says how many players have it, where, and what they answered,
 * the most used first (then the most found working). The custom ones are told apart by a letter, in that order.
 */
function rankMappings(devices?: any) {
  var byText = {};
  var all = [];
  DEVICES.forEach(function (d?: any) {
    ((devices[d] || {}).mappings || []).forEach(function (m?: any) {
      var one = byText[m.mapping];
      if (!one) { one = byText[m.mapping] = { mapping: m.mapping, preset: null, works: 0, partial: 0, fails: 0, players: 0, on: [], apps: [] }; all.push(one); }
      (m.apps || []).forEach(function (version?: any) { if (one.apps.indexOf(version) < 0) one.apps.push(version); });
      // A named preset says more than "auto", which says more than nothing.
      if (m.preset && (!one.preset || one.preset === "auto")) one.preset = m.preset;
      var players = m.works + m.partial + m.fails;
      one.works += m.works;
      one.partial += m.partial;
      one.fails += m.fails;
      one.players += players;
      one.on.push({ device: d, players: players });
    });
  });
  all.sort(function (a?: any, b?: any) { return b.players - a.players || b.works - a.works || a.fails - b.fails || (a.mapping < b.mapping ? -1 : 1); });
  var customs = 0;
  all.forEach(function (one?: any) {
    one.letter = one.preset ? "" : String.fromCharCode(65 + (customs % 26));
    if (!one.preset) customs++;
  });
  return all;
}

/** Compares two versions of GamePort (0.9.6, 0.11.0) by their numbers: the older first. */
function compareVersions(a?: any, b?: any) {
  var x = String(a).split("."), y = String(b).split(".");
  for (var i = 0; i < Math.max(x.length, y.length); i++) {
    var d = (parseInt(x[i], 10) || 0) - (parseInt(y[i], 10) || 0);
    if (d) return d;
  }
  return 0;
}

var PAD_COLORS = ["#52b7ff", "#ffd84d", "#4fd68b", "#ff6f9c", "#b98cff", "#ff9f45"];

/** One mapping as a line: its mark, its name, the share of the players who have it, and their answers. The links themselves are drawn when it is hovered or focused. */
function padTile(m?: any, rank?: any, total?: any) {
  var name = m.preset ? PRESET_NAMES[m.preset] : "Custom mapping";
  var share = total ? Math.round(100 * m.players / total) : 0;
  var color = PAD_COLORS[rank % PAD_COLORS.length];
  // The letter of a custom mapping; "Auto" for GamePort's own, a star for a ready-made preset.
  var mark = el("span", { class: "pad-mark" + (m.preset === "auto" ? " auto" : ""), text: m.letter || (m.preset === "auto" ? "Auto" : "★") });
  mark.style.background = color;
  var bar = el("span", { class: "pad-bar" });
  bar.style.width = share + "%";
  bar.style.background = color;
  var where = m.on.map(function (o?: any) { return o.device.charAt(0).toUpperCase() + o.device.slice(1) + " " + o.players; }).join(" · ");
  // The versions of GamePort that gave this mapping: the automatic split changes between versions, so the same name can stand for two different splits.
  var versions = m.apps.slice().sort(compareVersions).join(", ");
  if (versions) where += " · GamePort " + versions;
  var title = el("span", { class: "pad-name" }, [el("span", { text: name }), m.letter ? el("span", { text: " " + m.letter }) : null, m.original ? el("small", { class: "pad-original", text: L("  original value", "  valeur d'origine") }) : null]);
  var tile = el("button", { type: "button", class: "pad-tile" }, [
    mark,
    el("span", { class: "pad-main" }, [title, el("span", { class: "pad-track" }, [bar]), el("small", { class: "muted", text: where })]),
    el("span", { class: "pad-share" }, [el("b", { text: share + " %" }), el("small", { class: "muted", text: N(m.players, "player", "players", "joueur", "joueurs") })]),
    padCounts(m),
  ]);
  var show = function () { showPads(tile, name + (m.letter ? " " + m.letter : ""), m.mapping); };
  if (m.mapping) ["mouseenter", "focus", "click"].forEach(function (type?: any) { tile.addEventListener(type, show); });
  ["mouseleave", "blur"].forEach(function (type?: any) { tile.addEventListener(type, hidePads); });
  return tile;
}

/** Per family of device, whether this mapping is the one the app gives, and the button that makes it so. With nothing named, GamePort's own mapping is. */
function padDefaults(m?: any) {
  var g = state.current;
  var name = (m.preset ? PRESET_NAMES[m.preset] : "Custom mapping") + (m.letter ? " " + m.letter : "") + (m.preset === "auto" && m.apps.length ? " (GamePort " + m.apps.slice().sort(compareVersions).join(", ") + ")" : "");
  var buttons = ["quest", "pico"].map(function (family?: any) {
    var device = family === "quest" ? "Quest" : "Pico";
    var named = (state.defaults[g.appid] || {})["mapping_" + family] || "";
    // The original value is the automatic split of today's rules: taking the named mapping away gives it back. An older automatic split is a mapping like another and is named by its text.
    var original = !!m.original;
    var key = m.preset && m.preset !== "auto" ? m.preset : m.mapping;
    var on = original ? !named : named === key;
    var tip = on ? (original ? L("The default on " + device + ", the original value", "Par défaut sur " + device + ", valeur d'origine") : L("The default on " + device + ". Press to go back to the original value", "Par défaut sur " + device + ". Appuyer pour revenir à la valeur d'origine")) : L("Make it the default on " + device, "Mettre par défaut sur " + device);
    var button = textButton(on ? ICON_HANDLED : ICON_PIN, device, "pad-default", function () {
      if (on && original) return;
      var back = on || original;
      writeMapping(g.appid, g.name, family, back ? null : key, back ? L("Automatic mapping", "Mapping automatique") : name);
    });
    button.setAttribute("aria-pressed", on ? "true" : "false");
    button.title = tip;
    button.setAttribute("aria-label", tip);
    return button;
  });
  return el("div", { class: "pad-use" }, [el("small", { class: "muted", text: "Default" }), el("div", { class: "pad-use-buttons" }, buttons)]);
}

function drawControllers() {
  var holder = document.getElementById("controllers-card");
  var asked = state.current && state.current.appid;
  if (!holder || !asked) return;
  call("/console/api/controllers?env=" + state.env + "&appId=" + asked).then(function (data?: any) {
    if (!state.current || state.current.appid !== asked || !document.getElementById("controllers-card")) return;
    holder.textContent = "";
    hidePads();
    // The votes "the game works, but not the controls" are with the problems of the game, above: only the mappings are shown here.
    var ranked = rankMappings(data.devices);
    if (!ranked.length) return;
    var total = ranked.reduce(function (n?: any, m?: any) { return n + m.players; }, 0);
    // The original value is always listed, even when no player has it, so that it can be seen and taken back.
    // The original value is the automatic split of the newest version of GamePort that gave one.
    var autos = ranked.filter(function (m?: any) { return m.preset === "auto"; });
    var newest = function (m?: any) { return m.apps.slice().sort(compareVersions).pop() || "0"; };
    var auto = autos.sort(function (a?: any, b?: any) { return compareVersions(newest(b), newest(a)); })[0];
    var lines = ranked;
    if (!auto) { auto = { mapping: "", preset: "auto", letter: "", works: 0, partial: 0, fails: 0, players: 0, on: [], apps: [] }; lines = ranked.concat([auto]); }
    auto.original = true;
    holder.appendChild(card("Controllers", [
      el("p", { class: "muted", text: "The same mapping counts as one whatever the device, the most used first. Hover one to see it drawn." }),
      el("div", { class: "pad-list" }, lines.map(function (m?: any, rank?: any) {
        return el("div", { class: "pad-row" }, [padTile(m, rank, total), padDefaults(m)]);
      })),
    ]));
  }).catch(function () {});
}


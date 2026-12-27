function loadVotes() {
  var env = state.env;
  var appId = state.current.appid;
  call("/console/api/votes?env=" + env + "&appId=" + appId).then(function (data?: any) {
    // The set or the game changed while the answer was on its way: it is not what the page shows any more.
    if (env !== state.env || !state.current || state.current.appid !== appId) return;
    state.votes = data.votes;
    state.synth = data.synth;
    state.advice = data.advice || [];
    state.steamOnline = (data.steamOnline || []).map(function (row?: any) { return Object.assign(row, { builds: data.steamOnlineBuilds || {} }); });
    state.engines = data.engines || [];
    state.launches = data.launches || [];
    state.deviceChoices = data.deviceChoices || [];
    drawDetail();
  }).catch(function (e?: any) { toast(e.message, true); });
}

function select(options?: any, value?: any, labels?: any) {
  var node = el("select");
  options.forEach(function (o?: any) { node.appendChild(el("option", { value: o, text: labels ? labels[o] : o })); });
  node.value = value;
  return node;
}

function size(bytes?: any) { return bytes < 1024 ? bytes + " B" : Math.round(bytes / 1024) + " KB"; }

var ANSWERS = { works: "Works", offline_only: "Works offline only", fails: "Does not work" };

/** What became of the report the app sent just before an answer, in the colour of what it means: nothing for an answer that has no state (it worked, or an older app). */
var REPORT_STATES = { sent: ["Report sent", "v-works", "The relay has the report"], waiting: ["Report waiting", "v-offline_only", "Kept on the device: no network, or the relay was busy"], refused: ["Report refused", "v-fails", "The relay would not take the report"], none: ["No report", "v-none", "None was made: the game is not installed, or the report is too large"] };
function reportPill(state?: any) {
  var info = REPORT_STATES[state];
  return info ? el("span", { class: "pill " + info[1], text: info[0], title: info[2] }) : document.createTextNode("");
}

var ICON_GAUGE = ["M4 17a8 8 0 1116 0", "M12 17l4-5", "M12 17h.01"];
// The settings of a run, each with one icon and one colour everywhere, the ones of the app: the size of the image blue, the sharpening pink, the frame rate green with the gauge.
var ICON_SIZE = ["M3 5h18v14H3z", "M6.5 11.5v-3h3", "M17.5 12.5v3h-3"];
var ICON_SHARP = ["M13 3.5a8.6 8.6 0 010 17z", "M9 5.5h.01", "M9 10h.01", "M9 14h.01", "M9 18.5h.01", "M5.5 8h.01", "M5.5 12h.01", "M5.5 16h.01"];
var ICON_CHIP = ["M7 7h10v10H7z", "M9 3v4", "M15 3v4", "M9 17v4", "M15 17v4", "M3 9h4", "M3 15h4", "M17 9h4", "M17 15h4"];
var ICON_CLOCK = ["M12 3a9 9 0 100 18 9 9 0 000-18", "M12 7v5l3 2"];
var ICON_HEADSET = ["M4 9c0-1 1-2 2-2h12c1 0 2 1 2 2v6c0 1-1 2-2 2h-3l-2-3h-2l-2 3H6c-1 0-2-1-2-2z"];


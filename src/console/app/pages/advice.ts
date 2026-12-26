/** The compatibility options, by the name the developer reads. An id that is not here is shown as it is. */
var OPTION_NAMES = {
  presence: ["Presence", "Présence"], steam_frame_gpu: ["Steam Frame graphics chip", "Puce graphique du Steam Frame"], steam_frame_identity: ["Steam Frame identity", "Identité Steam Frame"],
  ovrplugin_stand_in: ["OVRPlugin stand-in", "Remplaçant d'OVRPlugin"], steam_frame_extensions: ["Steam Frame extensions", "Extensions Steam Frame"], steam_frame_extensions_off: ["Steam Frame extensions held back", "Extensions Steam Frame retenues"],
  passthrough: ["Passthrough", "Passthrough"], recenter: ["Recentering", "Recentrage"], eye_foveation: ["Eye-tracked foveation", "Rendu fovéal suivi du regard"], package_name: ["Package name", "Nom du paquet"],
  open_in_vr: ["Open in VR", "Ouverture en VR"], store_disguise: ["Store disguise", "Déguisement pour le store"], all_files: ["Access to all files", "Accès à tous les fichiers"], hand_tilt: ["Hand tilt", "Inclinaison des mains"],
};
function optionName(id?: any) { return Object.prototype.hasOwnProperty.call(OPTION_NAMES, id) ? L(OPTION_NAMES[id][0], OPTION_NAMES[id][1]) : id; }

/** The options an answer was given with, in words: "Recentering (player), Passthrough (auto)". */
function optionsText(text?: any) {
  return text.split(",").filter(Boolean).map(function (item?: any) {
    var parts = item.split(":");
    return optionName(parts[0]) + " (" + (parts[1] === "on" ? L("on, chosen", "activé, choisi") : parts[1] === "off" ? L("off, chosen", "désactivé, choisi") : L("automatic", "automatique")) + ")";
  }).join(", ") || L("none", "aucune");
}

/** Whether what a suggestion asks for is already set (it was just applied, or changed below on the page). */
function adviceSettled(a?: any) {
  if (!a.relay) return false;
  if (a.relay === "default") return ((state.defaults[a.appId] || {})[a.settle.id] === "on") === a.settle.on;
  return state.workaroundGames.some(function (r?: any) { return r.appId === a.appId && r.id === a.settle.id && r.family === a.family; }) === a.settle.on;
}

/** What to do, and what it rests on. */
function adviceWords(a?: any) {
  var brand = a.family === "meta" ? "Quest" : "Pico";
  var title = (a.action === "on" ? L("Switch on: ", "Activer : ") : L("Switch off: ", "Désactiver : ")) + optionName(a.option) + " (" + brand + ")";
  var many = a.players > 1;
  var why = a.action === "on"
    ? L(many ? "The " + a.players + " players for whom the game works and whose options are known all have it on" : "The only player for whom the game works and whose options are known has it on", many ? "Les " + a.players + " joueurs chez qui le jeu marche et dont les options sont connues l'ont tous activée" : "Le seul joueur chez qui le jeu marche et dont les options sont connues l'a activée")
    : L(many ? "The " + a.players + " players for whom the game works and whose options are known all switched it off" : "The only player for whom the game works and whose options are known switched it off", many ? "Les " + a.players + " joueurs chez qui le jeu marche et dont les options sont connues l'ont tous désactivée" : "Le seul joueur chez qui le jeu marche et dont les options sont connues l'a désactivée");
  if (a.devices.length) why += " (" + a.devices.join(", ") + ")";
  why += ".";
  if (a.unknown) why += L(" It also works for " + a.unknown + " whose options are not known.", " Il marche aussi chez " + a.unknown + " dont les options ne sont pas connues.");
  if (a.fails) why += L(" It does not work for " + a.fails + ", not counted here: the cause may be another one.", " Il ne marche pas chez " + a.fails + ", non compté ici : la cause peut être une autre.");
  if (a.relay === "default") why += L(" This setting holds for every device, not only this brand.", " Ce réglage vaut pour tous les appareils, pas seulement cette marque.");
  if (a.action === "off" && a.option === "ovrplugin_stand_in") why += L(" A game that already has it keeps it.", " Un jeu qui l'a déjà le garde.");
  return { title: title, why: why };
}

function adviceChip(a?: any) { return el("span", { class: "chip", text: a.solid ? L("Solid", "Solide") : L("To confirm", "À confirmer") }); }

/** The card of the home: one line for each suggestion, with the game it is about. */
function adviceCard(list?: any) {
  return el("section", { class: "gcard advice" }, [
    el("h2", { text: L("Suggested options (", "Options conseillées (") + list.length + ")" }),
    el("div", { class: "scroll-list" }, list.map(function (a?: any) {
      var words = adviceWords(a);
      return el("div", { class: "tgl-row" }, [el("span", {}, [gameLink(a.appId), document.createTextNode(" · " + words.title), el("small", { class: "muted", text: words.why })]), adviceChip(a)]);
    })),
  ]);
}

/** The suggestions of the open game, each with the button that applies it when it is something the app can be told. */
function drawAdvice() {
  var holder = document.getElementById("game-advice");
  if (!holder || !state.current) return;
  holder.textContent = "";
  var g = state.current;
  var env = state.env;
  var list = (state.advice || []).filter(function (a?: any) { return a.appId === g.appid && !adviceSettled(a); });
  if (!list.length) return;
  holder.appendChild(el("section", { class: "gcard advice" }, [el("h2", { text: "Suggested options" })].concat(list.map(function (a?: any) {
    var words = adviceWords(a);
    var side = [adviceChip(a)];
    var note = "";
    if (!a.relay) note = L("Only the player can set this one, it cannot be sent to the app.", "Seul le joueur peut la régler, elle ne peut pas être envoyée à l'app.");
    else if (a.relay === "workaround" && a.settle.on && !state.workarounds.some(function (w?: any) { return w.id === a.settle.id; })) note = L("To describe first in the game settings, with the identifier ", "À décrire d'abord dans les réglages des jeux, avec l'identifiant ") + a.settle.id + ".";
    else {
      side.push(textButton(ICON_HANDLED, "Apply", "", function () {
        // Made from the answers of one set: never written to the other.
        if (env !== state.env) return;
        if (!confirmWrite(words.title + ", " + g.name + ".")) return;
        var sent = a.relay === "default" ? call("/console/api/game-default-set", { appId: a.appId, setting: a.settle.id, value: a.settle.on ? "on" : null })
          : call("/console/api/game-workaround-set", { appId: a.appId, id: a.settle.id, family: a.family, on: a.settle.on });
        sent.then(function () { toast("Saved"); loadDefaults(); }).catch(function (e?: any) { toast(e.message, true); });
      }));
    }
    return el("div", { class: "tgl-row" }, [el("span", {}, [document.createTextNode(words.title), el("small", { class: "muted", text: words.why + (note ? " " + note : "") })]), el("span", { class: "families" }, side)]);
  }))));
}


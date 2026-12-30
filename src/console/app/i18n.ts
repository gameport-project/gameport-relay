"use strict";
// ---- Language: English (as written in the page) or French, picked at the top and remembered in this browser. Everything visible is translated after it is drawn:
// the fixed texts by the dictionary below, the sentences built around a number or a name where they are built, and what the developer or a player wrote (names, labels) is left alone.
var LANG = "en";
try {
  var savedLang = localStorage.getItem("gp-console-lang");
  LANG = savedLang === "fr" || savedLang === "en" ? savedLang : String(navigator.language || "").slice(0, 2) === "fr" ? "fr" : "en";
} catch (e) { LANG = "en"; }

var FR = {
  "GamePort console": "Console GamePort", "Environment": "Environnement", "Pages": "Pages", "Language": "Langue", "Period": "Période",
  "Search a game": "Rechercher un jeu", "Device": "Appareil", "Status of the games": "Statut des jeux", "Games": "Jeux",
  "Home": "Accueil", "Reports": "Rapports", "What is new": "Nouveautés", "Incompatibility reasons": "Raisons d'incompatibilité", "Game settings": "Réglages des jeux",
  "Sort: name A to Z": "Tri : nom de A à Z", "Sort: price, lowest first": "Tri : prix croissant", "Sort: price, highest first": "Tri : prix décroissant", "Sort: most votes first": "Tri : les plus votés", "Only games with votes": "Seulement les jeux avec des votes", "All demos": "Voir toutes les démos", "Engine": "Moteur", "Uses Steam online": "Utilise Steam en ligne", "Games seen using Steam's lobbies or its network": "Jeux vus en train d'utiliser les salons ou le réseau de Steam", "All engines": "Tous les moteurs", "The engine the page of each game shows, from the reports and the answers": "Le moteur que montre la page de chaque jeu, d'après les rapports et les réponses", "With votes": "Avec votes", "Demos": "Démos", "Adult only": "Adultes", "No votes": "Sans votes", "No demos": "Sans démos", "No adult": "Sans adultes", "All": "Tous", "In my games": "Dans mes jeux", "Pick a game.": "Choisir un jeu.", "All devices": "Tous les appareils", "All statuses": "Tous les statuts",
  "Works": "Marche", "Offline only": "Hors ligne seulement", "Does not work": "Ne marche pas", "Works offline only": "Marche hors ligne seulement",
  "Work": "Marchent", "Work offline only": "Marchent hors ligne seulement", "Do not work": "Ne marchent pas", "No vote": "Aucun vote", "no vote": "aucun vote",
  "Suggested options": "Options conseillées", "Apply": "Appliquer",
  "Passthrough": "Passthrough", "Saved": "Enregistré", "Removed": "Retiré", "Deleted": "Supprimé", "Edit": "Modifier", "Delete": "Supprimer", "Remove": "Retirer", "Save": "Enregistrer",
  "Game": "Jeu", "Setting": "Réglage", "Since": "Depuis", "Player": "Joueur", "Day": "Jour", "Answer": "Réponse", "State": "État", "Size": "Taille", "Problems": "Problèmes", "Report": "Rapport",
  "Reopen": "Rouvrir", "Libraries": "Bibliothèques", "Older than 1 week": "Plus d'une semaine", "Older than 2 weeks": "Plus de 2 semaines", "Older than 1 month": "Plus d'un mois", "Any age": "Toutes les dates", "Type": "Type", "All types": "Tous les types", "Reports only": "Rapports seulement", "Libraries only": "Bibliothèques seulement", "Mark selection handled": "Marquer la sélection comme traitée", "Reopen selection": "Rouvrir la sélection", "Already handled": "Déjà traité", "Nothing to reopen": "Rien à rouvrir", "Age": "Ancienneté", "Search a player": "Rechercher un joueur", "Search a device": "Rechercher un appareil", "Select all": "Tout sélectionner", "Select": "Sélectionner", "Download selection": "Télécharger la sélection", "Delete selection": "Supprimer la sélection", "Mark handled": "Marquer comme traité", "Back to waiting": "Remis en attente", "Marked handled": "Marqué comme traité", "Download": "Télécharger", "To handle": "À traiter", "Unknown": "Inconnu", "Reports by device model": "Rapports par modèle d'appareil",
  "Controllers": "Manettes", "Face buttons A, B, X, Y": "Boutons A, B, X, Y", "D-pad up and down": "Croix haut et bas", "D-pad left and right": "Croix gauche et droite", "Automatic mapping": "Mapping automatique", "Chosen by players": "Choisis par les joueurs", "Partly": "En partie", "Controller feedback": "Retour manettes", "all time": "depuis le début", "Custom mapping": "Mapping personnalisé",   "Report sent": "Rapport envoyé", "The relay has the report": "Le relais a le rapport", "Report waiting": "Rapport en attente",
  "Kept on the device: no network, or the relay was busy": "Gardé sur l'appareil : pas de réseau, ou le relais était occupé",
  "Report refused": "Rapport refusé", "The relay would not take the report": "Le relais n'a pas pris le rapport", "No report": "Aucun rapport",
  "None was made: the game is not installed, or the report is too large": "Aucun n'a été fait : le jeu n'est pas installé, ou le rapport est trop gros",
  "Declared by the app, unless the player chose otherwise": "Déclaré par l'app, sauf si le joueur a choisi autrement",
  "What the app is told about each game. It reads this again within a day, or after an update of GamePort, and applies it where the player left the choice on automatic. A game is added from its own page.": "Ce que l'app sait de chaque jeu. Elle le relit sous un jour, ou après une mise à jour de GamePort, et l'applique là où le joueur a laissé le choix sur automatique. Un jeu s'ajoute depuis sa propre page.",
  "No game has a setting.": "Aucun jeu n'a de réglage.", "Passthrough declared": "Passthrough déclaré", "Compatibility": "Compatibilité",
  "Settings sent to the app:": "Réglages envoyés à l'app :", "Workarounds": "Contournements", "Change": "Modifier", "workarounds": "contournements", "On Quest": "Sur Quest", "On Pico": "Sur Pico", "No workaround is described.": "Aucun contournement n'est décrit.", "Add or change a workaround": "Ajouter ou modifier un contournement", "Identifier (the one the app knows)": "Identifiant (celui que l'app connaît)", "Name in English": "Nom en anglais", "Name in French": "Nom en français", "Text in English": "Texte en anglais", "Text in French": "Texte en français", "none": "aucun", "passthrough declared": "passthrough déclaré", "launch arguments": "arguments de lancement",
  "Controls": "Contrôles", "controls": "contrôles", "Automatic": "Automatique", "Given by the app, unless the player chose otherwise": "Donnés par l'app, sauf choix contraire du joueur",
  "Launch arguments": "Arguments de lancement", "Arguments": "Arguments", "no argument": "aucun argument", "custom arguments": "arguments personnalisés", "unknown": "inconnu",
  "No argument": "Aucun argument", "Only for VR games on headsets, unless the player chose otherwise": "Seulement pour les jeux VR sur les casques, sauf si le joueur a choisi autrement",
  "A player counts once for each set of arguments they answered with.": "Un joueur compte une fois pour chaque jeu d'arguments avec lequel il a répondu.",
  "Chosen by the player": "Choisis par le joueur", "From GamePort's list": "Venus de la liste de GamePort", "From Steam's launch options": "Venus des options de lancement de Steam", "No argument was given": "Aucun argument n'a été donné",
  "Type arguments, or use No argument.": "Saisir des arguments, ou utiliser Aucun argument.",
  "No reason yet: add one first, then a game can be marked as incompatible.": "Aucune raison pour l'instant : en ajouter une d'abord, puis un jeu pourra être marqué comme incompatible.",
  "Add a reason": "Ajouter une raison", "Change the reason": "Changer la raison", "Mark as incompatible": "Marquer comme incompatible", "Make compatible": "Rendre compatible", "Taken off the list": "Retiré de la liste",
  "Incompatible: shown as such in the app and on the site": "Incompatible : affiché comme tel dans l'app et sur le site", "Compatibility: not marked as incompatible": "Compatibilité : non marqué comme incompatible",
  "Identifier, e.g. anti-tamper": "Identifiant, par ex. anti-tamper", "Explanation, for any reader": "Explication, pour tout lecteur", "Title": "Titre", "Save the reason": "Enregistrer la raison", "Blocks the game": "Bloque le jeu", "Warns only": "Prévient seulement",
  "New reason, or change one by its identifier": "Nouvelle raison, ou en modifier une par son identifiant", "English": "Anglais", "Français": "Français", "No reason yet.": "Aucune raison pour l'instant.",
  "Games still name this reason": "Des jeux citent encore cette raison", "The first 200 are listed": "Les 200 premiers sont listés", "not in the catalog": "pas dans le catalogue", "Not in the catalog": "Pas dans le catalogue",
  "Messages: none": "Messages : aucun", "New message": "Nouveau message", "Default mapping on Quest": "Mapping par défaut sur Quest", "Default mapping on Pico": "Mapping par défaut sur Pico", "A mapping of the players": "Un mapping des joueurs", "Default": "Par défaut", "Copy the production data": "Copier les données de production", "Smoothness": "Fluidité", "Without changing the resolution: the games that reach at least 95 % of the frame rate asked for": "Sans changer la résolution : les jeux qui atteignent au moins 95 % de la fréquence demandée", "Least smooth": "Les moins fluides", "All performances": "Toutes les performances", "No measure yet.": "Aucune mesure pour l'instant.", "Filter the games by name": "Filtrer les jeux par nom", "Filter the headsets by name": "Filtrer les casques par nom", "The same mapping counts as one whatever the device, the most used first. Hover one to see it drawn.": "Un même mapping compte pour un quel que soit l'appareil, le plus utilisé d'abord. En survoler un le dessine.", "Left controller": "Manette gauche", "Right controller": "Manette droite", "Reaches no button:": "Sans bouton :", "In colour: a button given something else than its own control.": "En couleur : un bouton qui reçoit autre chose que sa propre commande.",   "Expand all": "Tout déplier", "Collapse all": "Tout replier", "Filter the list by game name or app id": "Filtrer la liste par nom de jeu ou identifiant",
  "Filter the messages by game, identifier or title": "Filtrer les messages par jeu, identifiant ou titre", "Information": "Information", "Warning": "Avertissement",
  "Messages on a game": "Messages sur un jeu", "Add the message": "Ajouter le message", "Also give this message to these games": "Donner aussi ce message à ces jeux", "Add to both sets": "Ajouter aux deux environnements",
  "Identifier (lowercase letters, digits, hyphens)": "Identifiant (minuscules, chiffres, tirets)", "Tone": "Ton", "Title (français)": "Titre (français)", "Title (English)": "Titre (anglais)",
  "Text (français), starts with a lowercase letter": "Texte (français), commence par une minuscule", "Text (English), starts with a lowercase letter": "Texte (anglais), commence par une minuscule",
  "Warning: in orange, something to do or to know first": "Avertissement : en orange, quelque chose à faire ou à savoir d'abord", "Information: said without alarm": "Information : dite sans alarme",
  "No message yet.": "Aucun message pour l'instant.", "Choose a game first.": "Choisir d'abord un jeu.",
  "A message is shown on the page of the game and when it is started, until the player presses Understood. It never marks the game as incompatible. Changing the identifier shows the message again to everyone, changing only its words does not.": "Un message s'affiche sur la page du jeu et quand il est lancé, jusqu'à ce que le joueur appuie sur Compris. Il ne marque jamais le jeu comme incompatible. Changer l'identifiant remontre le message à tout le monde, changer seulement ses mots ne le remontre pas.",
  "The database has no table for these messages yet: run migration 0030_game_notices.sql.": "La base n'a pas encore la table de ces messages : jouer la migration 0030_game_notices.sql.",
  "Incompatible games": "Jeux incompatibles", "Add a game to a reason": "Ajouter un jeu à une raison", "Search a game by name or app id": "Rechercher un jeu par nom ou identifiant",
  "No game found.": "Aucun jeu trouvé.", "No game is marked as incompatible.": "Aucun jeu n'est marqué comme incompatible.", "No game": "Aucun jeu", 
  "Limited to these devices": "Limité à ces appareils", "Add another reason": "Ajouter une autre raison", "Add a brand or a model": "Ajouter une marque ou un modèle", "No match: Enter adds what is typed.": "Aucun résultat : Entrée ajoute ce qui est saisi.", "Nothing to suggest.": "Rien à proposer.",
  "Quest (all)": "Quest (tous)", "Pico (all)": "Pico (tous)", "Samsung (all)": "Samsung (tous)", "Phone (all)": "Téléphones (tous)", "Tablet (all)": "Tablettes (toutes)", "Other (all)": "Autres (tous)", "Limited to these devices (none chosen: every device)": "Limité à ces appareils (aucun choisi : tous les appareils)", "Nothing chosen: incompatible on every device.": "Rien de choisi : incompatible sur tous les appareils.",
  "Phone": "Téléphone", "Tablet": "Tablette",
  "Open the game": "Ouvrir le jeu", "Updated": "Mis à jour", "Chosen game": "Jeu choisi", "None yet": "Aucun pour l'instant",
  "Flat": "Plat", "Available": "Disponibles", "Soon": "À venir", "Delisted": "Retirés", "Not mine": "Pas à moi", "Sale": "Promo", "Best deal": "Super promo", "Incompatible": "Incompatible", "Steady": "Stable", "Handled": "Traité",
  "Discord name": "Pseudo Discord", "Everything this player sent": "Tout ce que ce joueur a envoyé", "Every answer and report of this version": "Toutes les réponses et tous les rapports de cette version",
  "few answers": "peu de réponses", "same game build": "même version du jeu", "replaced by a later answer": "remplacée par une réponse plus récente", "the game was updated too": "le jeu a aussi été mis à jour", "game updated": "jeu mis à jour",
  "game build unknown": "version du jeu inconnue",
  "Changes between versions of GamePort": "Changements entre versions de GamePort", "No player moved between these versions.": "Aucun joueur n'a changé entre ces versions.",
  "What is counted": "Ce qui est compté", "Answers": "Réponses", "Different games": "Jeux différents",
  "Each player counts once per game, with the last answer they gave": "Chaque joueur compte une fois par jeu, avec la dernière réponse qu'il a donnée",
  "Each game counts once, as the answer most of its answers give": "Chaque jeu compte une fois, selon la réponse que donnent la plupart de ses réponses",
  "Does it work?": "Est-ce que ça marche ?", "What goes wrong": "Ce qui ne va pas", "By version of GamePort": "Par version de GamePort", "Show all": "Tout afficher",
  "No answer here.": "Aucune réponse ici.", "No report here.": "Aucun rapport ici.", "Games that work or not, day by day": "Jeux qui marchent ou non, jour par jour",
  "Today": "Aujourd'hui", "New players": "Nouveaux joueurs", "Reports received": "Rapports reçus", "New games": "Nouveaux jeux", "Reports to handle": "Rapports à traiter", "On the newest version": "Sur la version la plus récente",
  "Activity": "Activité", "Arrows: change against the period of the same length just before.": "Flèches : écart avec la période de même durée juste avant.",
  "No new game in the last 31 days.": "Aucun nouveau jeu ces 31 derniers jours.", "Top players": "Top joueurs", "By different games answered, with how their games split": "Par jeux différents notés, avec la répartition de leurs jeux",
  "No player yet.": "Aucun joueur pour l'instant.", "Nothing yet.": "Rien pour l'instant.", "Top games": "Top jeux", "Most answered": "Les plus notés", "Most “does not work”": "Les plus « ne marche pas »",
  "Work / not": "Marche / non", "NEWEST": "RÉCENTE", "Players by version of GamePort": "Joueurs par version de GamePort",
  "Seen in the last 31 days, by the version of their last answer. Click a version for everything it sent.": "Vus ces 31 derniers jours, selon la version de leur dernière réponse. Cliquer sur une version pour tout ce qu'elle a envoyé.",
  "No player seen.": "Aucun joueur vu.", "Games by device: work, work offline only, do not work": "Jeux par appareil : marchent, marchent hors ligne seulement, ne marchent pas", "No answer yet.": "Aucune réponse pour l'instant.",
  "Changes this week between versions": "Changements de la semaine entre versions", "Name of this player (a Discord name, for example)": "Nom de ce joueur (un pseudo Discord, par exemple)", "Name of this player": "Nom de ce joueur",
  "Save the name": "Enregistrer le nom", "Name saved": "Nom enregistré", "Name removed": "Nom retiré",
  "The name stays in the relay's database and in this console. The app and the site never see it.": "Le nom reste dans la base du relais et dans cette console. L'app et le site ne le voient jamais.",
  "No answer from this player.": "Aucune réponse de ce joueur.", "No report from this player.": "Aucun rapport de ce joueur.", "No new vote.": "Aucun nouveau vote.",
  "New votes": "Nouveaux votes", "Games that came to Android": "Jeux arrivés sur Android", "Yesterday": "Hier", "No game.": "Aucun jeu.", "No report.": "Aucun rapport.", "Price": "Prix", "Price range": "Fourchette de prix", "Lowest price shown": "Prix le plus bas affiché", "Highest price shown": "Prix le plus haut affiché", "Free": "Gratuit", "SteamDB": "SteamDB",
  "Model not sent": "Modèle non envoyé", "Sync from Steam": "Synchroniser avec Steam", "Show these answers": "Afficher ces réponses", "Show every answer": "Afficher toutes les réponses", "No problem": "Aucun problème", "No vote counted": "Aucun vote compté", "GamePort version": "Version de GamePort",
  "GamePort version (empty: the newest release)": "Version de GamePort, facultatif", "Problems: none": "Problèmes : aucun", "Add a vote": "Ajouter un vote", "Vote added": "Vote ajouté", "New vote (to try the console)": "Nouveau vote (pour essayer la console)",
  "The version: letters, digits, dots, dashes only": "La version : lettres, chiffres, points, tirets seulement", "Reports of this game": "Rapports de ce jeu",
  "No vote for this game on this device.": "Aucun vote pour ce jeu sur cet appareil.", "No vote for this game.": "Aucun vote pour ce jeu.",
  "Nothing shows": "Rien ne s'affiche", "Flat window instead of VR": "Fenêtre plate au lieu de la VR", "Closes by itself": "Se ferme tout seul", "Stuck on loading": "Bloqué au chargement",
  "Codename": "Nom de code", "Shown as": "Affiché comme", "The headset says": "Le casque dit", "Their model code is not in the list of headsets: the name shown is guessed from the codename, or is the raw code. A code leaves this card once it is named.": "Leur code de modèle n'est pas dans la liste des casques. Le nom affiché est déduit du nom de code, ou c'est le code brut. Un code quitte cette carte une fois nommé.", "Works, with a controls problem": "Marche, avec un problème de commandes", "Controls missing or wrong": "Commandes absentes ou fausses", "Controls: nothing responds": "Commandes : rien ne répond", "Controls: a button does not work": "Commandes : un bouton ne marche pas", "Controls: hands badly placed": "Commandes : mains mal placées", "No sound": "Pas de son", "Cannot play online": "Impossible de jouer en ligne", "Slow or stuttering": "Lent ou saccadé", "No passthrough": "Pas de passthrough",
  "Wrong colors or broken image": "Couleurs fausses ou image cassée", "Something else": "Autre chose", "Not specified": "Non précisé", "Add games to a reason": "Ajouter des jeux à une raison", "Add a game: type its name": "Ajouter un jeu : taper son nom", "Add a game": "Ajouter un jeu", "My games": "Mes jeux", "My list": "Ma liste", "Add to my list": "Ajouter à ma liste", "In my list": "Dans ma liste", "Now": "Maintenant", "Lowest": "Plus bas", "Lowest price seen": "Prix le plus bas jamais vu", "Great price": "Très bon prix", "Good price": "Bon prix", "Fair price": "Prix correct", "Better to wait": "Mieux vaut attendre", "Usual price": "Prix habituel", "Search a model": "Rechercher un modèle",
  "Not fixed": "Non corrigé", "Mark fixed": "Marquer comme corrigé", "Back to the answer given": "Retour à la réponse donnée",
  "Fixed in which version? (optional, for example 0.9.0)": "Corrigé dans quelle version ? (facultatif, par exemple 0.9.0)", "Letters, digits, dots, dashes and spaces only": "Lettres, chiffres, points, tirets et espaces seulement", "Marked fixed": "Marqué comme corrigé",
  "More": "Plus", "Model": "Modèle", "Worked offline": "A marché hors ligne", "worked offline": "a marché hors ligne",
  "Version of GamePort that sent this vote: opens every answer of this version": "Version de GamePort qui a envoyé ce vote : ouvre toutes les réponses de cette version", "Every answer of this player for the game": "Toutes les réponses de ce joueur pour ce jeu",
  "The catalog could not be read": "Le catalogue n'a pas pu être lu", "Mark as incompatible: ": "Marquer comme incompatible : ",
  "Votes": "Votes", "Version": "Version", "Offline": "Hors ligne", "Fixed": "Corrigé", "Edit the vote": "Modifier le vote",
  "Every answer and report of": "Toutes les réponses et tous les rapports de",
  "No new game in this period.": "Aucun nouveau jeu sur cette période.",
  "Each game counts once, as the answer most of its answers give (a tie counts as not working). Only games with at least one answer are counted.": "Chaque jeu compte une fois, selon la réponse que donnent la plupart de ses réponses (une égalité compte comme « ne marche pas »). Seuls les jeux avec au moins une réponse sont comptés.",
  "By different games answered, with how their games split and the devices they use": "Par jeux différents notés, avec la répartition de leurs jeux et les appareils utilisés",
  "Work best": "Marchent le mieux", "Fail the most": "Échouent le plus", "Newest version seen": "Version la plus récente vue", "A little behind: same line or the one before": "Un peu en retard : même ligne ou la précédente",
  "Old version": "Version ancienne", "Not a version number (added by hand)": "Pas un numéro de version (ajouté à la main)",
  "Updates: how fast players move to a new version": "Mises à jour : à quelle vitesse les joueurs passent à une nouvelle version",
  "For each version: among the players who answered in the days after it first appeared, the share already on it (or a newer one). Only players who answer are seen.": "Pour chaque version : parmi les joueurs qui ont répondu dans les jours après son apparition, la part déjà dessus (ou sur une plus récente). Seuls les joueurs qui répondent sont vus.",
  "No version yet.": "Aucune version pour l'instant.", "No release version yet.": "Aucune version publiée pour l'instant.", "Out since": "Sortie le", "Within 3 days": "En 3 jours", "Within 7 days": "En 7 jours", "Within 14 days": "En 14 jours", "in progress": "en cours", "Nobody answered in this window": "Personne n'a répondu sur cette fenêtre",
  "Reading: among the players who answered during the first 7 days of a version, this share was already on it. Only players who answer are seen.": "Lecture : parmi les joueurs qui ont répondu pendant les 7 premiers jours d'une version, cette part était déjà dessus. Seuls les joueurs qui répondent sont vus.",
  "Players": "Joueurs", "All Quest": "Tous les Quest", "All Pico": "Tous les Pico", "All Samsung": "Tous les Samsung", "All phones": "Tous les téléphones", "All tablets": "Toutes les tablettes", "All other devices": "Tous les autres appareils", "Verdict": "Verdict", "No game here.": "Aucun jeu ici.", "Phones": "Téléphones", "Tablets": "Tablettes", "Other": "Autres", "now": "en ce moment", "last 31 days": "31 derniers jours", "month": "mois", "Users of earlier versions": "Utilisateurs des versions précédentes", "Usual wait": "Délai habituel", "the same day": "le même jour", 
  "For each version: the players active in this period who were already using an earlier one before it came out, and the share of them who have moved to it (or to a newer one).": "Pour chaque version : les joueurs actifs sur cette période qui utilisaient déjà une version précédente avant sa sortie, et la part d'entre eux qui est passée dessus (ou sur une plus récente).",
  "No player seen in this period was there before this version": "Aucun joueur vu sur cette période n'était là avant cette version", "Sort": "Trier",
  "The players with a name: the one you gave them, or the Discord name they typed. A name opens everything the player sent.": "Les joueurs qui ont un nom : celui que tu leur as donné, ou le pseudo Discord qu'ils ont saisi. Un nom ouvre tout ce que le joueur a envoyé.",
  "Filter by name": "Filtrer par nom", "History": "Historique", "No player matches.": "Aucun joueur ne correspond.", "No player with a name yet.": "Aucun joueur avec un nom pour l'instant.",
  "7 days": "7 jours", "14 days": "14 jours", "31 days": "31 jours", "1 month": "1 mois", "in 31 days": "en 31 jours"
};

// A text that is always the same is found in FR when it is drawn. A sentence built around a number or a name gives both languages where it is built, with L or N.
function L(en?: any, fr?: any) { return LANG === "fr" ? fr : en; }

/** A count and its word, singular or plural, in the language picked. */
function N(n?: any, one?: any, many?: any, frOne?: any, frMany?: any) { var single = Number(n) === 1; return n + " " + L(single ? one : many, single ? frOne : frMany); }

function trText(text?: any) {
  var lead = /^\s*/.exec(text)[0];
  var tail = /\s*$/.exec(text)[0];
  var core = text.slice(lead.length, text.length - tail.length);
  if (!core || !Object.prototype.hasOwnProperty.call(FR, core)) return text;
  return lead + FR[core] + tail;
}

/** A fixed text that goes into a sentence: an answer, the name of a problem. */
function W(text?: any) { return LANG === "fr" ? trText(String(text)) : text; }

var EN_TEXT = typeof WeakMap === "function" ? new WeakMap() : null;
var EN_ATTR = typeof WeakMap === "function" ? new WeakMap() : null;
var TRANSLATED_ATTRS = ["title", "placeholder", "aria-label", "label"];

/** Draws [node] and what is under it in the language picked: a text keeps its English original, so the language can be switched back and forth. */
function localize(node?: any) {
  if (!node) return;
  if (node.nodeType === 3) {
    var parent = node.parentNode;
    if (!parent || /^(SCRIPT|STYLE|TEXTAREA)$/.test(parent.nodeName)) return;
    if (!EN_TEXT.has(node)) EN_TEXT.set(node, node.nodeValue);
    var wanted = LANG === "fr" ? trText(EN_TEXT.get(node)) : EN_TEXT.get(node);
    if (node.nodeValue !== wanted) node.nodeValue = wanted;
    return;
  }
  if (node.nodeType !== 1 || /^(SCRIPT|STYLE)$/.test(node.nodeName)) return;
  var saved = EN_ATTR.get(node) || {};
  TRANSLATED_ATTRS.forEach(function (name?: any) {
    if (!node.hasAttribute(name)) return;
    if (saved[name] === undefined) saved[name] = node.getAttribute(name);
    var value = LANG === "fr" ? trText(saved[name]) : saved[name];
    if (node.getAttribute(name) !== value) node.setAttribute(name, value);
  });
  EN_ATTR.set(node, saved);
  for (var child = node.firstChild; child; child = child.nextSibling) localize(child);
}

/** Switches the language: the whole page is drawn again in it, and the choice is kept for next time. */
function setLang(lang?: any) {
  var was = LANG;
  LANG = lang === "fr" ? "fr" : "en";
  try { localStorage.setItem("gp-console-lang", LANG); } catch (e) { /* not kept */ }
  document.documentElement.setAttribute("lang", LANG);
  Array.prototype.forEach.call(document.querySelectorAll("#lang button"), function (b?: any) { b.setAttribute("aria-pressed", String(b.getAttribute("data-lang") === LANG)); });
  // Sentences are built in the language they are drawn in: another language loads the page again.
  // Only when the choice was kept: the page that comes back reads it, and would otherwise load itself for ever.
  var kept = false;
  try { kept = localStorage.getItem("gp-console-lang") === LANG; } catch (e) { /* storage is closed */ }
  if (LANG !== was && kept) { location.reload(); return; }
  localize(document.body);
}

if (EN_TEXT && typeof MutationObserver === "function") {
  new MutationObserver(function (records?: any) {
    if (LANG !== "fr") return;
    records.forEach(function (record?: any) { Array.prototype.forEach.call(record.addedNodes, localize); });
  }).observe(document.body, { childList: true, subtree: true });
}
var nativeConfirm = window.confirm;
window.confirm = function (text?: any) { return nativeConfirm.call(window, LANG === "fr" ? trText(String(text)) : text); };

var CATALOG = "https://raw.githubusercontent.com/gameport-project/gameport-catalog/main/v1/catalog.json";
var DEVICES = ["quest", "pico", "samsung", "phone", "tablet", "other"];
var VERDICTS = { works: "Works", offline_only: "Offline only", fails: "Does not work" };
var state: any = { env: "test", games: [], current: null, votes: [], counts: {}, onlyVoted: false, noVotes: false, onlyAdult: false, onlyDemos: false, hideDemos: false, prices: {}, lowest: {}, notMine: false, sort: "name", avail: "all", kind: "all", deal: "all", hideAdult: false, mine: false, incompat: {}, reasons: [], view: "", playerId: null, statuses: {}, defaults: {}, defaultRows: [], workarounds: [], workaroundGames: [], extra: {}, unhandled: 0, waiting: {}, device: "all", engine: "all", engines: [], gameEngines: null, enginesRead: Promise.resolve(), steamGames: null, steamOnly: false, ready: false };


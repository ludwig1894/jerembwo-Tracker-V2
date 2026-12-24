(function (root) {
  'use strict';

  var BWO = root.BWO = root.BWO || {};
  var STORAGE_KEY = 'jerembwo-tracker-lang';
  var current = 'fr';

  var EN = {
    "Aller au contenu principal": "Skip to main content",
    "Échap pour fermer": "Esc to close",
    "Tous les types": "All types",
    "Toutes les sources": "All sources",
    "Sans lien": "No link",
    "Année": "Year",
    "Toutes les années": "All years",
    "Disponibilité": "Availability",
    "Toutes": "All",
    "Avec lien": "With link",
    "Lost media": "Lost media",
    "Producteur": "Producer",
    "Tous les producteurs": "All producers",
    "Favoris": "Favorites",
    "Réinitialiser les filtres": "Reset filters",
    "Nouveautés": "New",
    "À propos": "About",
    "Catalogue · BWÖ": "Catalog · BWÖ",
    "Morceaux": "Tracks",
    "Liens d'écoute": "Listening links",
    "Écouter tout": "Play all",
    "Suivre": "Follow",
    "Partager": "Share",
    "Nouveautés & découvertes": "New & discoveries",
    "Derniers ajouts, ères récentes, producteurs et collaborations": "Latest additions, recent eras, producers and collaborations",
    "Aucun élément ne correspond à votre recherche.": "No items match your search.",
    "Derniers morceaux ajoutés": "Latest added tracks",
    "Par date de sortie": "By release date",
    "Top producteurs": "Top producers",
    "Cliquer pour filtrer": "Click to filter",
    "Top collaborations": "Top collaborations",
    "Contexte, intention et crédits": "Context, intent and credits",
    "est un artiste et producteur dont le catalogue s'étend de 2017 à 2026, de": "is an artist and producer whose catalog spans 2017 to 2026, from",
    "à": "to",
    ". Ce tracker rassemble les morceaux sortis, leurs notes, leurs types et leurs liens d'écoute, ère par ère.": ". This tracker gathers released tracks, their notes, their types and their listening links, era by era.",
    "Catalogue synchronisé depuis le Google Sheet ·": "Catalog synced from the Google Sheet ·",
    "morceaux ·": "tracks ·",
    "Suivi désactivé · 0 favori · 0 écouté": "Following off · 0 favorite · 0 listened",
    "Exporter": "Export",
    "Importer": "Import",
    "Tous les morceaux, classés par ère": "All tracks, grouped by era",
    "Écouter uniquement les morceaux avec lien": "Only show tracks with a link",
    "Trier": "Sort",
    "Ordre du sheet": "Sheet order",
    "Plus récent d'abord": "Newest first",
    "Titre A–Z": "Title A–Z",
    "Avec lien d'abord": "With link first",
    "Aperçu": "Preview",
    "Externe": "External",
    "Focus": "Focus",
    "Aucun morceau ne correspond à votre recherche.": "No tracks match your search.",
    "Guides & FAQ": "Guides & FAQ",
    "Questions fréquentes et repères de lecture": "Frequently asked questions and listening tips",
    "Que contient chaque ère ?": "What does each era contain?",
    "Chaque bloc de la tracklist correspond à une ère du sheet (The Needlz, Pre @jerembwo, bandlab shit, … 3%LIA). Son en-tête indique la plage d'années, le type, le ratio de liens disponibles et un résumé. Les pastilles d'ères permettent de se concentrer sur une seule ère (mode Focus, ancre": "Each tracklist block corresponds to an era from the sheet (The Needlz, Pre @jerembwo, bandlab shit, … 3%LIA). Its header shows the year range, the type, the available links ratio and a summary. The era pills let you focus on a single era (Focus mode, anchor",
    ") puis de tout redéplier.": ") and then expand everything again.",
    "Comment écouter un morceau ?": "How do I play a track?",
    "Un clic sur un morceau avec lien le charge dans le mini-lecteur en bas d'écran. YouTube affiche son aperçu dans « Aperçu intégré » ; SoundCloud et BandLab sont lus en arrière-plan sans widget visible. « Ouvrir la source ↗ » ouvre toujours la page d'origine dans un nouvel onglet. Les morceaux sans lien restent consultables dans la fiche du morceau.": "Clicking a track with a link loads it in the mini-player at the bottom of the screen. YouTube shows its preview in “Integrated preview”; SoundCloud and BandLab play in the background without a visible widget. “Open source ↗” always opens the original page in a new tab. Tracks without a link remain available in the track details.",
    "D'où viennent les données ?": "Where does the data come from?",
    "Du Google Sheet public": "From the public Google Sheet",
    ", onglet": ", tab",
    ". Le script": ". The script",
    "télécharge les données en CSV et les couvertures d'ère depuis la version publiée du sheet, nettoie les notes, écrit": "downloads the data as CSV and the era covers from the published sheet, cleans the notes, writes",
    "et": "and",
    ", puis met à jour les compteurs de": ", then updates the counters in",
    ". Les couvertures sont enregistrées en résolution originale dans": ". Covers are saved in original resolution in",
    "; les fichiers existants servent de secours si un téléchargement échoue.": "; existing files serve as fallback if a download fails.",
    "Où sont enregistrés mes favoris et mon suivi ?": "Where are my favorites and following stored?",
    "Le bouton": "The",
    ", les favoris (cœur dans la fiche du morceau) et les morceaux déjà écoutés restent dans le stockage local de ce navigateur : rien n'est envoyé ailleurs. La section À propos permet de les exporter dans un fichier JSON puis de les réimporter sur un autre appareil.": ", favorites (heart in the track details) and already listened tracks stay in this browser’s local storage: nothing is sent anywhere. The About section lets you export them to a JSON file and import them again on another device.",
    "Haut de page ↑": "Back to top ↑",
    "Fiche morceau": "Track details",
    "Aperçu YouTube": "YouTube preview",
    "Lecture intégrée indisponible pour ce titre.": "Embedded playback unavailable for this track.",
    "Ouvrir la source ↗": "Open source ↗",
    "Aucun morceau sélectionné": "No track selected",

    "BWÖ — retour en haut": "BWÖ — back to top",
    "Rechercher": "Search",
    "Ouvrir le menu": "Open menu",
    "Rechercher un titre, une ère, un producteur…": "Search for a title, era, producer…",
    "Rechercher dans le catalogue": "Search the catalog",
    "Effacer la recherche": "Clear search",
    "Filtres combinables": "Combined filters",
    "Navigation mobile": "Mobile navigation",
    "Statistiques du catalogue": "Catalog statistics",
    "Partager la page": "Share page",
    "Bibliothèque locale": "Local library",
    "Options de la tracklist": "Tracklist options",
    "Trier les morceaux": "Sort tracks",
    "Navigation par ère": "Era navigation",
    "Choisir une ère": "Choose an era",
    "Liens de pied de page": "Footer links",
    "Fermer la fiche": "Close track details",
    "Aperçu intégré": "Integrated preview",
    "Masquer l'aperçu intégré": "Hide integrated preview",
    "Mini-lecteur": "Mini-player",
    "Morceau précédent": "Previous track",
    "Lecture": "Play",
    "Morceau suivant": "Next track",
    "Progression du morceau": "Track progress",

    "résultat": "result",
    "résultats": "results",
    "morceau": "track",
    "morceaux": "tracks",
    "élément": "item",
    "éléments": "items",
    "titre": "track",
    "titres": "tracks",
    "lien": "link",
    "liens": "links",
    "favori": "favorite",
    "favoris": "favorites",
    "écouté": "listened",
    "écoutés": "listened",
    "Lire": "Play",
    "{n} résultat": "{n} result",
    "{n} résultats": "{n} results",
    "{n} morceau": "{n} track",
    "{n} morceaux": "{n} tracks",
    "{n} élément": "{n} item",
    "{n} éléments": "{n} items",
    "{n} titre": "{n} track",
    "{n} titres": "{n} tracks",
    "{n} lien": "{n} link",
    "{n} liens": "{n} links",
    "{n} favori": "{n} favorite",
    "{n} favoris": "{n} favorites",
    "{n} écouté": "{n} listened",
    "{n} écoutés": "{n} listened",
    "Tout déplier": "Expand all",
    "Filtre producteur : {name}": "Producer filter: {name}",
    "Recherche : {name}": "Search: {name}",
    "Filtres réinitialisés": "Filters reset",
    "Seuls les morceaux avec lien sont affichés ({n})": "Only tracks with a link are shown ({n})",
    "Aucun morceau avec lien dans la sélection": "No track with a link in the selection",
    "Toutes les ères sont affichées": "All eras are shown",

    "Suivi désactivé": "Following off",
    "Suivi": "Following",
    "Favori": "Favorite",
    "Déjà écouté": "Already listened",
    "Fichier trop volumineux": "File too large",
    "Fichier JSON invalide": "Invalid JSON file",
    "Format de bibliothèque non reconnu": "Unrecognized library format",
    "Format de bibliothèque incomplet": "Incomplete library format",
    "Remplacer la bibliothèque locale actuelle par le fichier importé ?": "Replace the current local library with the imported file?",
    "Bibliothèque importée": "Library imported",
    "Lecture du fichier impossible": "Could not read file",
    "Bibliothèque exportée en JSON": "Library exported as JSON",
    "Export indisponible dans ce navigateur": "Export unavailable in this browser",
    "Ajouté à votre bibliothèque": "Added to your library",
    "Suivi activé — notifications activées": "Following enabled — notifications on",
    "Notifications activées": "Notifications enabled",
    "Notifications bloquées par le navigateur": "Notifications blocked by the browser",
    "Notifications non prises en charge par ce navigateur": "Notifications not supported by this browser",
    "Nouveau morceau : {name}": "New track: {name}",
    "{n} nouveaux morceaux ajoutés": "{n} new tracks added",
    "Retiré de votre bibliothèque": "Removed from your library",
    "Fermer la recherche": "Close search",
    "Fermer le menu": "Close menu",
    "Lien copié dans le presse-papiers": "Link copied to clipboard",
    "Copiez le lien depuis la barre d’adresse": "Copy the link from the address bar",

    "Inconnue": "Unknown",
    "YouTube · aperçu intégré": "YouTube · embedded preview",
    "lecture en arrière-plan": "background playback",
    "externe": "external",
    "Disponible": "Available",
    "Non renseigné": "Not provided",
    "Ère": "Era",
    "Sortie": "Release",
    "Collaborateurs": "Collaborators",
    "Statut": "Status",
    "Lire dans le lecteur": "Play in player",
    "Charger dans le lecteur": "Load in player",
    "Retirer des favoris": "Remove from favorites",
    "Ajouter aux favoris": "Add to favorites",
    "Copier le lien du morceau": "Copy track link",
    "Aucune note complémentaire : ce morceau est référencé comme lost media.": "No additional notes: this track is listed as lost media.",
    "Aucune note.": "No notes.",
    "Notes complètes": "Full notes",
    "Ajouté aux favoris": "Added to favorites",
    "Retiré des favoris": "Removed from favorites",
    "Lien du morceau copié": "Track link copied",

    "{source} · lecture intégrée": "{source} · embedded playback",
    "Aperçu dispo": "Preview available",
    "{source} · source externe": "{source} · external source",
    "Externe ↗": "External ↗",
    "Année {year}": "Year {year}",
    "Lecture intégrée disponible": "Embedded playback available",
    "Source externe disponible": "External source available",
    "Lire {name} — {era}": "Play {name} — {era}",
    "Ouvrir la fiche de {name}": "Open details for {name}",
    "Lire {name}": "Play {name}",
    "Pas de lien — ouvrir la fiche de {name}": "No link — open details for {name}",
    "Fiche du morceau : {name}": "Track details: {name}",
    "Lire l'ère {name} ({no})": "Play the {name} era ({no})",
    "Voir l'ère {name}": "View the {name} era",
    "Filtrer les morceaux produits par {name}": "Filter tracks produced by {name}",
    "Rechercher les morceaux avec {name}": "Search tracks with {name}",

    "Ouvrez la page via un serveur local (prod/lancer.sh) ou en ligne.": "Open the page via a local server (prod/lancer.sh) or online.",
    "Lecture intégrée bloquée ou indisponible pour ce titre.": "Embedded playback blocked or unavailable for this track.",
    "Ouvrez la source sur YouTube.": "Open the source on YouTube.",
    "Aperçu intégré indisponible — ouvrez la source ↗": "Embedded preview unavailable — open the source ↗",
    "Aperçu YouTube · {name}": "YouTube preview · {name}",
    "délai dépassé": "timed out",
    "SoundCloud indisponible — ouvrez la source ↗": "SoundCloud unavailable — open the source ↗",
    "Lecture SoundCloud indisponible — ouvrez la source ↗": "SoundCloud playback unavailable — open the source ↗",
    "Lecteur SoundCloud": "SoundCloud player",
    "BandLab indisponible ({reason}) — ouvrez la source ↗": "BandLab unavailable ({reason}) — open the source ↗",
    "Lecture BandLab indisponible — ouvrez la source ↗": "BandLab playback unavailable — open the source ↗",
    "Appuyez à nouveau sur Lecture pour démarrer": "Press Play again to start",
    "SoundCloud · indisponible": "SoundCloud · unavailable",
    "SoundCloud · chargement…": "SoundCloud · loading…",
    "BandLab · indisponible": "BandLab · unavailable",
    "BandLab · chargement…": "BandLab · loading…",
    "Ouvrir la source de {name} dans un nouvel onglet": "Open the source for {name} in a new tab",
    "Mettre en pause {name}": "Pause {name}",
    "Lire l'ère {name}": "Play the {name} era",
    "Mettre en pause l'ère {name}": "Pause the {name} era",
    "Mettre en pause": "Pause",
    "Ouvrir la source externe": "Open external source",
    "Aucun lien": "No link",
    "Reprendre": "Resume",
    "Aucun lien d’écoute pour ce morceau": "No listening link for this track",
    "Source externe ouverte dans un nouvel onglet": "External source opened in a new tab",
    "Source externe : utilisez « Ouvrir la source ↗ »": "External source: use “Open source ↗”",
    "Chargement du morceau…": "Loading track…",
    "Aucun lien d’écoute — fiche du morceau ouverte": "No listening link — track details opened",
    "Aucun morceau avec lien dans cette ère": "No track with a link in this era",
    "Aucun autre morceau avec lien dans la file": "No other track with a link in the queue",

    "années inconnues": "unknown years"
  };

  var SKIP = [
    '#tracklist-eras', '#cards', '#era-pills', '#latest-tracks', '#top-producers',
    '#top-collabs', '#drawer-body', '#toast', '#library-summary', '#search-status',
    '#mp-title', '#mp-badge', '#mp-meta', '#mp-current', '#mp-duration',
    '#player-embed-label', '#yt-fallback-text', '[data-stat]', '[data-count]',
    '[data-linked-count]', '[data-focus-label]', '[data-follow] span',
    '[data-lang-toggle]'
  ].join(', ');
  var SKIP_TAGS = { SCRIPT: 1, STYLE: 1, NOSCRIPT: 1, SVG: 1, TEMPLATE: 1 };
  var ATTRS = ['placeholder', 'aria-label', 'title', 'alt'];
  var textOriginals = new WeakMap();
  var attrOriginals = new WeakMap();
  var has = Object.prototype.hasOwnProperty;

  function normalize(value) {
    return String(value == null ? '' : value).replace(/\s+/g, ' ').trim();
  }
  function t(key, vars) {
    var text = current === 'en' && has.call(EN, key) ? EN[key] : key;
    if (vars) {
      text = text.replace(/\{(\w+)\}/g, function (match, name) {
        return vars[name] != null ? String(vars[name]) : match;
      });
    }
    return text;
  }
  function plural(count, one, many) {
    return t(count > 1 ? many : one);
  }
  function translateText(node) {
    var orig = textOriginals.get(node);
    if (orig === undefined) {
      orig = node.nodeValue;
      textOriginals.set(node, orig);
    }
    var leading = orig.match(/^\s*/)[0];
    var trailing = orig.match(/\s*$/)[0];
    var core = orig.slice(leading.length, orig.length - trailing.length);
    var key = normalize(core);
    if (!key || !has.call(EN, key)) return;
    node.nodeValue = current === 'en' ? leading + EN[key] + trailing : orig;
  }
  function translateAttr(el, attr) {
    var map = attrOriginals.get(el);
    if (!map) { map = {}; attrOriginals.set(el, map); }
    if (!has.call(map, attr)) {
      var initial = el.getAttribute(attr);
      if (initial == null) return;
      map[attr] = initial;
    }
    var orig = map[attr];
    var key = normalize(orig);
    if (!key || !has.call(EN, key)) return;
    el.setAttribute(attr, current === 'en' ? EN[key] : orig);
  }
  function walk(el) {
    if (!el || el.nodeType !== 1) return;
    if (SKIP_TAGS[el.tagName]) return;
    if (el.matches && el.matches(SKIP)) return;
    for (var i = 0; i < ATTRS.length; i++) {
      if (el.hasAttribute(ATTRS[i])) translateAttr(el, ATTRS[i]);
    }
    var children = el.childNodes;
    for (var j = 0; j < children.length; j++) {
      var child = children[j];
      if (child.nodeType === 3) translateText(child);
      else if (child.nodeType === 1) walk(child);
    }
  }
  function apply() {
    document.documentElement.lang = current === 'en' ? 'en' : 'fr';
    if (document.body) walk(document.body);
    updateToggle();
  }
  function updateToggle() {
    var btn = document.querySelector('[data-lang-toggle]');
    if (!btn) return;
    var label = current === 'fr' ? 'Passer en anglais' : 'Switch to French';
    btn.textContent = current === 'fr' ? 'EN' : 'FR';
    btn.setAttribute('aria-label', label);
    btn.setAttribute('title', label);
  }
  function setLang(lang) {
    current = lang === 'en' ? 'en' : 'fr';
    document.documentElement.lang = current === 'en' ? 'en' : 'fr';
    updateToggle();
  }
  function init() {
    try {
      var saved = localStorage.getItem(STORAGE_KEY);
      if (saved === 'en' || saved === 'fr') current = saved;
    } catch (err) { /* stockage indisponible : langue par défaut */ }
    setLang(current);
  }
  function bindToggle(onChange) {
    var btn = document.querySelector('[data-lang-toggle]');
    if (!btn) return;
    btn.addEventListener('click', function () {
      setLang(current === 'fr' ? 'en' : 'fr');
      try { localStorage.setItem(STORAGE_KEY, current); } catch (err) { /* session sans persistance */ }
      if (typeof onChange === 'function') onChange();
    });
  }

  BWO.i18n = {
    t: t,
    plural: plural,
    apply: apply,
    init: init,
    setLang: setLang,
    bindToggle: bindToggle,
    getLang: function () { return current; }
  };
})(window);

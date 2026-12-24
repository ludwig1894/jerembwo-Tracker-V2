(function (root) {
  'use strict';

  var BWO = root.BWO = root.BWO || {};
  var catalog = BWO.catalog;
  var i18n = BWO.i18n;
  var t = i18n.t;

  var STORAGE_KEY = 'jerembwo-tracker-v2';
  var SEEN_KEY = 'jerembwo-tracker-follow-seen';
  var data = { following: false, favorites: [], listened: [], history: [] };
  var favSet = new Set();
  var listenedSet = new Set();

  function validIds(value) {
    var seen = {};
    return (Array.isArray(value) ? value : []).filter(function (id) {
      if (typeof id !== 'string' || !catalog.trackById[id] || seen[id]) return false;
      seen[id] = true;
      return true;
    });
  }
  function loadLibrary() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      var parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return;
      data.following = parsed.following === true;
      data.favorites = validIds(parsed.favorites);
      data.listened = validIds(parsed.listened);
      data.history = validIds(parsed.history);
    } catch (err) { /* stockage indisponible ou corrompu : on repart d'une bibliothèque vide */ }
    data.favorites.forEach(function (id) { favSet.add(id); });
    data.listened.forEach(function (id) { listenedSet.add(id); });
  }
  function updateLibrarySummary() {
    var el = document.getElementById('library-summary');
    if (!el) return;
    el.textContent = t(data.following ? 'Suivi' : 'Suivi désactivé') + ' · ' + favSet.size + ' ' + i18n.plural(favSet.size, 'favori', 'favoris') + ' · ' + listenedSet.size + ' ' + i18n.plural(listenedSet.size, 'écouté', 'écoutés');
  }
  function saveLibrary() {
    data.favorites = Array.from(favSet);
    data.listened = Array.from(listenedSet);
    data.history = data.history.filter(function (id) { return !!catalog.trackById[id]; }).slice(0, 60);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        version: 1,
        following: data.following,
        favorites: data.favorites,
        listened: data.listened,
        history: data.history
      }));
    } catch (err) { /* mode privé / quota : la session reste fonctionnelle sans persistance */ }
    updateLibrarySummary();
  }
  function currentTrackIds() {
    return catalog.tracks.map(function (track) { return track.id; });
  }
  function readSeenIds() {
    try {
      var raw = localStorage.getItem(SEEN_KEY);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? validIds(parsed) : null;
    } catch (err) { return null; }
  }
  function saveSeenIds(ids) {
    try { localStorage.setItem(SEEN_KEY, JSON.stringify(validIds(ids))); } catch (err) { /* stockage indisponible */ }
  }
  function clearSeenIds() {
    try { localStorage.removeItem(SEEN_KEY); } catch (err) { /* stockage indisponible */ }
  }
  function showNewTracksNotice(tracks) {
    if (typeof root.Notification !== 'function' || root.Notification.permission !== 'granted') return;
    var first = tracks[0];
    var body = tracks.length === 1
      ? BWO.i18n.t('Nouveau morceau : {name}', { name: first.name })
      : BWO.i18n.t('{n} nouveaux morceaux ajoutés', { n: tracks.length });
    var notice;
    try {
      notice = new root.Notification('jerembwo', { body: body, tag: 'jerembwo-new-tracks' });
    } catch (err) { return; }
    notice.onclick = function () {
      if (typeof root.focus === 'function') root.focus();
      if (notice.close) notice.close();
      BWO.navigation.applyLocationHash('#track-' + first.id, false);
    };
  }
  function checkNewTracks() {
    if (!data.following) return;
    var seen = readSeenIds();
    var ids = currentTrackIds();
    if (seen === null) { saveSeenIds(ids); return; }
    var known = {};
    seen.forEach(function (id) { known[id] = true; });
    var fresh = catalog.tracks.filter(function (track) { return !known[track.id]; });
    saveSeenIds(ids);
    if (fresh.length) showNewTracksNotice(fresh);
  }
  function marksHtml(track) {
    var html = '';
    if (favSet.has(track.id)) html += '<span class="row-mark is-fav" title="' + t('Favori') + '"><svg class="icon" aria-hidden="true"><use href="#i-heart"/></svg></span>';
    if (listenedSet.has(track.id)) html += '<span class="row-mark is-listened" title="' + t('Déjà écouté') + '"><svg class="icon" aria-hidden="true"><use href="#i-check"/></svg></span>';
    return html;
  }

  function importLibrary(file) {
    if (!file) return;
    if (file.size > 1024 * 1024) { BWO.interface.toast(t('Fichier trop volumineux')); return; }
    file.text().then(function (text) {
      var parsed;
      try { parsed = JSON.parse(text); } catch (err) { BWO.interface.toast(t('Fichier JSON invalide')); return; }
      if (!parsed || typeof parsed !== 'object' || parsed.version !== 1) {
        BWO.interface.toast(t('Format de bibliothèque non reconnu'));
        return;
      }
      if (!Array.isArray(parsed.favorites) || !Array.isArray(parsed.listened) ||
          (parsed.history !== undefined && !Array.isArray(parsed.history)) ||
          (parsed.following !== undefined && typeof parsed.following !== 'boolean')) {
        BWO.interface.toast(t('Format de bibliothèque incomplet'));
        return;
      }
      var favorites = validIds(parsed.favorites);
      var listened = validIds(parsed.listened);
      var history = validIds(parsed.history);
      var hasExisting = data.following || favSet.size > 0 || listenedSet.size > 0 || data.history.length > 0;
      if (hasExisting && !window.confirm(t('Remplacer la bibliothèque locale actuelle par le fichier importé ?'))) return;
      data.following = parsed.following === true;
      favSet.clear();
      favorites.forEach(function (id) { favSet.add(id); });
      listenedSet.clear();
      listened.forEach(function (id) { listenedSet.add(id); });
      data.favorites = favorites;
      data.listened = listened;
      data.history = history;
      saveLibrary();
      if (data.following) saveSeenIds(currentTrackIds()); else clearSeenIds();
      BWO.interface.refreshAllMarks();
      BWO.interface.applyFollowUI();
      if (BWO.filters.state.filters.fav) BWO.filters.applyFilters();
      BWO.interface.toast(t('Bibliothèque importée'));
    }).catch(function () {
      BWO.interface.toast(t('Lecture du fichier impossible'));
    });
  }
  function exportLibrary() {
    var payload = {
      version: 1,
      exportedAt: new Date().toISOString(),
      following: data.following,
      favorites: Array.from(favSet),
      listened: Array.from(listenedSet),
      history: data.history.slice()
    };
    try {
      var blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = 'jerembwo-tracker-bibliotheque.json';
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
      BWO.interface.toast(t('Bibliothèque exportée en JSON'));
    } catch (err) {
      BWO.interface.toast(t('Export indisponible dans ce navigateur'));
    }
  }

  function bindEvents() {
    var $ = BWO.interface.$;
    var followBtn = $('[data-follow]');
    var shareBtn = $('[data-share]');
    if (followBtn) followBtn.addEventListener('click', function () {
      data.following = !data.following;
      saveLibrary();
      if (data.following) saveSeenIds(currentTrackIds()); else clearSeenIds();
      BWO.interface.applyFollowUI();
      if (!data.following) {
        BWO.interface.toast(t('Retiré de votre bibliothèque'));
        return;
      }
      if (typeof root.Notification !== 'function') {
        BWO.interface.toast(t('Notifications non prises en charge par ce navigateur'));
        return;
      }
      if (root.Notification.permission === 'granted') {
        BWO.interface.toast(t('Suivi activé — notifications activées'));
        return;
      }
      if (root.Notification.permission === 'denied') {
        BWO.interface.toast(t('Notifications bloquées par le navigateur'));
        return;
      }
      BWO.interface.toast(t('Ajouté à votre bibliothèque'));
      root.Notification.requestPermission().then(function (permission) {
        BWO.interface.toast(t(permission === 'granted' ? 'Notifications activées' : 'Notifications bloquées par le navigateur'));
      }).catch(function () {
        BWO.interface.toast(t('Notifications bloquées par le navigateur'));
      });
    });
    if (shareBtn) shareBtn.addEventListener('click', function () {
      var url = window.location.href;
      if (navigator.share) {
        navigator.share({ title: document.title, url: url }).catch(function (err) {
          if (!err || err.name !== 'AbortError') BWO.interface.copyLink(url);
        });
        return;
      }
      BWO.interface.copyLink(url);
    });
    var exportBtn = $('[data-export-library]');
    if (exportBtn) exportBtn.addEventListener('click', exportLibrary);
    var importBtn = $('[data-import-library]');
    var importInput = $('[data-import-library-input]');
    if (importBtn && importInput) {
      importBtn.addEventListener('click', function () { importInput.click(); });
      importInput.addEventListener('change', function () {
        var file = importInput.files && importInput.files[0];
        importInput.value = '';
        if (file) importLibrary(file);
      });
    }
  }

  BWO.library = {
    data: data,
    favSet: favSet,
    listenedSet: listenedSet,
    validIds: validIds,
    load: loadLibrary,
    save: saveLibrary,
    updateSummary: updateLibrarySummary,
    marksHtml: marksHtml,
    checkNewTracks: checkNewTracks,
    importFile: importLibrary,
    exportJson: exportLibrary,
    bindEvents: bindEvents
  };
})(window);

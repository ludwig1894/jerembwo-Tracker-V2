(function () {
  'use strict';

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  function setIcon(host, name) {
    var use = host && host.querySelector('use');
    if (use) use.setAttribute('href', '#i-' + name);
  }
  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }
  function plural(count, one, many) { return count > 1 ? many : one; }
  function pad2(value) { return String(value).padStart(2, '0'); }
  function normalize(value) {
    return String(value || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();
  }
  var playerCore = window.BWOPlayerCore;
  function isHttp(link) { return /^https?:\/\//i.test(link || ''); }
  function slugify(value) {
    var text = normalize(value).replace(/\s*\+\+\s*/g, '-plus').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    return text || 'ere';
  }
  function sourceName(link) {
    if (!isHttp(link)) return '';
    var platform = playerCore.detectPlatform(link);
    if (platform === 'youtube') return 'YouTube';
    if (platform === 'soundcloud') return 'SoundCloud';
    if (platform === 'bandlab') return 'BandLab';
    return 'Lien';
  }
  function youtubeId(link) {
    if (!isHttp(link)) return '';
    return playerCore.extractYouTubeId(link);
  }
  function trackPlayMode(source, link, ytId) {
    if (!link) return 'none';
    if (source === 'YouTube' && ytId) return 'youtube';
    if (source === 'SoundCloud') return 'soundcloud';
    if (source === 'BandLab') return 'bandlab';
    return 'external';
  }
  function isInline(track) {
    if (!track) return false;
    return track.playMode === 'youtube' || track.playMode === 'soundcloud' || track.playMode === 'bandlab';
  }
  function coverStyle(cover) {
    return cover ? ' style="--cover:url(\'' + esc(cover) + '\')"' : '';
  }

  /* ---------- Catalogue (généré par sync_sheet.py dans catalog.js) ---------- */
  var catalog = window.JEREMBWO_CATALOG || { eras: [] };
  var rawEras = Array.isArray(catalog.eras) ? catalog.eras : [];

  var MONTHS = { january: 0, february: 1, march: 2, april: 3, may: 4, june: 5, july: 6, august: 7, september: 8, october: 9, november: 10, december: 11 };
  var FR_MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

  function cleanProducerName(name) {
    return String(name || '').replace(/\s*\([^)]*\)\s*/g, ' ').replace(/^@/, '').replace(/\s+/g, ' ').trim();
  }
  function parseProducers(notes) {
    var match = /^\s*prod\.\s*([^;]+)/i.exec(notes || '');
    if (!match) return [];
    var seen = {};
    return match[1].split(/\s+(?:\+|&|x)\s+/i).map(cleanProducerName).filter(function (name) {
      var key = normalize(name);
      if (!key || seen[key]) return false;
      seen[key] = true;
      return true;
    });
  }
  function parseTrackDate(notes, year) {
    var match = /Released on\s+([A-Za-z]+)\s+(\d{1,2})(?:st|nd|rd|th)?,?\s*(\d{4})/.exec(notes || '');
    if (match) {
      var month = MONTHS[match[1].toLowerCase()];
      if (month != null) {
        var day = parseInt(match[2], 10);
        var yr = parseInt(match[3], 10);
        return {
          exact: true,
          timestamp: Date.UTC(yr, month, day),
          iso: yr + '-' + pad2(month + 1) + '-' + pad2(day),
          label: day + ' ' + FR_MONTHS[month] + ' ' + yr,
          year: String(yr)
        };
      }
    }
    var fallbackYear = parseInt(year, 10) || 0;
    return {
      exact: false,
      timestamp: fallbackYear ? Date.UTC(fallbackYear, 0, 1) : 0,
      iso: '',
      label: String(year || ''),
      year: String(year || '')
    };
  }
  function parseCollabs(title) {
    var match = /\(with\s+([^)]+)\)/i.exec(title || '');
    if (!match) return [];
    return match[1].split(/\s*,\s*|\s+&\s+/).map(function (name) { return name.trim(); }).filter(Boolean);
  }

  var eras = [];
  var tracks = [];
  var trackById = Object.create(null);
  var usedSlugs = Object.create(null);
  var producerStats = Object.create(null);
  var collabStats = Object.create(null);

  rawEras.forEach(function (rawEra, eraIndex) {
    var eraName = String(rawEra.name || 'Ère');
    var baseSlug = rawEra.slug || slugify(eraName);
    var slug = baseSlug;
    var suffix = 2;
    while (usedSlugs[slug]) slug = baseSlug + '-' + (suffix++);
    usedSlugs[slug] = true;
    var era = {
      name: eraName,
      kind: String(rawEra.kind || 'Ère'),
      cover: rawEra.cover || null,
      summary: String(rawEra.summary || ''),
      slug: slug,
      index: eraIndex,
      tracks: [],
      links: 0,
      yearStart: '',
      yearEnd: ''
    };
    var years = [];
    (rawEra.tracks || []).forEach(function (rawTrack, trackIndex) {
      var link = isHttp(rawTrack.link) ? String(rawTrack.link).trim() : '';
      var source = sourceName(link);
      var ytId = source === 'YouTube' ? youtubeId(link) : '';
      var notes = String(rawTrack.notes == null ? '' : rawTrack.notes).trim();
      var producers = parseProducers(notes);
      var producerKeys = producers.map(function (name) { return normalize(name); });
      var year = String(rawTrack.year || '');
      var date = parseTrackDate(notes, year);
      if (!year) year = date.year;
      var lost = /lost\s*media/i.test(notes);
      var collabs = parseCollabs(rawTrack.name);
      var id = slug + '-' + pad2(trackIndex + 1);
      var track = {
        id: id,
        era: era,
        eraIndex: eraIndex,
        eraSlug: slug,
        eraName: eraName,
        indexInEra: trackIndex,
        name: String(rawTrack.name || 'Sans titre'),
        notes: notes,
        bodyNotes: notes.replace(/^\[Lost media\]\s*/i, '').trim(),
        year: year,
        type: String(rawTrack.type || 'Album Track'),
        link: link,
        source: source,
        ytId: ytId,
        producers: producers,
        producerKeys: producerKeys,
        producerLabel: producers.join(' + '),
        date: date,
        lost: lost,
        collabs: collabs,
        playMode: trackPlayMode(source, link, ytId)
      };
      track.search = normalize([
        track.name, track.notes, track.year, track.type, track.source,
        track.producerLabel, era.name, era.kind, track.collabs.join(' '), track.lost ? 'lost media' : ''
      ].join(' '));
      era.tracks.push(track);
      tracks.push(track);
      trackById[id] = track;
      if (link) era.links++;
      if (year) years.push(parseInt(year, 10));
      producers.forEach(function (name, producerIndex) {
        var key = producerKeys[producerIndex];
        if (!key) return;
        if (!producerStats[key]) producerStats[key] = { key: key, name: name, count: 0 };
        producerStats[key].count++;
      });
      var seenCollabs = {};
      collabs.forEach(function (name) {
        var key = normalize(name);
        if (!key || seenCollabs[key]) return;
        seenCollabs[key] = true;
        if (!collabStats[key]) collabStats[key] = { key: key, name: name, count: 0 };
        collabStats[key].count++;
      });
    });
    if (years.length) {
      era.yearStart = String(Math.min.apply(null, years));
      era.yearEnd = String(Math.max.apply(null, years));
    }
    if (!era.summary) {
      var range = era.yearStart ? (era.yearStart === era.yearEnd ? era.yearStart : era.yearStart + '–' + era.yearEnd) : 'années inconnues';
      era.summary = era.kind + ' · ' + range + ' · ' + era.tracks.length + ' ' + plural(era.tracks.length, 'titre', 'titres') + ' · ' + era.links + ' ' + plural(era.links, 'lien', 'liens') + '.';
    }
    eras.push(era);
  });

  /* ---------- Bibliothèque locale (suivi, favoris, écoute) ---------- */
  var STORAGE_KEY = 'jerembwo-tracker-v2';
  var library = { following: false, favorites: [], listened: [], history: [] };
  var favSet = new Set();
  var listenedSet = new Set();

  function validIds(value) {
    var seen = {};
    return (Array.isArray(value) ? value : []).filter(function (id) {
      if (typeof id !== 'string' || !trackById[id] || seen[id]) return false;
      seen[id] = true;
      return true;
    });
  }
  function loadLibrary() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      var data = JSON.parse(raw);
      if (!data || typeof data !== 'object') return;
      library.following = data.following === true;
      library.favorites = validIds(data.favorites);
      library.listened = validIds(data.listened);
      library.history = validIds(data.history);
    } catch (err) { /* stockage indisponible ou corrompu : on repart d'une bibliothèque vide */ }
    library.favorites.forEach(function (id) { favSet.add(id); });
    library.listened.forEach(function (id) { listenedSet.add(id); });
  }
  function saveLibrary() {
    library.favorites = Array.from(favSet);
    library.listened = Array.from(listenedSet);
    library.history = library.history.filter(function (id) { return !!trackById[id]; }).slice(0, 60);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        version: 1,
        following: library.following,
        favorites: library.favorites,
        listened: library.listened,
        history: library.history
      }));
    } catch (err) { /* mode privé / quota : la session reste fonctionnelle sans persistance */ }
    updateLibrarySummary();
  }
  function updateLibrarySummary() {
    var el = $('#library-summary');
    if (!el) return;
    el.textContent = (library.following ? 'Suivi' : 'Suivi désactivé') + ' · ' + favSet.size + ' ' + plural(favSet.size, 'favori', 'favoris') + ' · ' + listenedSet.size + ' ' + plural(listenedSet.size, 'écouté', 'écoutés');
  }
  function marksHtml(track) {
    var html = '';
    if (favSet.has(track.id)) html += '<span class="row-mark is-fav" title="Favori"><svg class="icon" aria-hidden="true"><use href="#i-heart"/></svg></span>';
    if (listenedSet.has(track.id)) html += '<span class="row-mark is-listened" title="Déjà écouté"><svg class="icon" aria-hidden="true"><use href="#i-check"/></svg></span>';
    return html;
  }
  loadLibrary();

  /* ---------- Rendu tracklist, cartes, pastilles, découverte ---------- */
  var erasHost = document.getElementById('tracklist-eras');
  var cardsHost = document.getElementById('cards');
  var pillsHost = document.getElementById('era-pills');
  var latestHost = document.getElementById('latest-tracks');
  var producersHost = document.getElementById('top-producers');
  var collabsHost = document.getElementById('top-collabs');
  var rowEls = new Map();
  var rowHosts = Object.create(null);
  var cardEls = Object.create(null);
  var rowCount = 0;
  var linkCount = 0;

  function chipHtml(track) {
    var html = '';
    var typeClass = (track.type === 'Demo' || track.type === 'Open verse')
      ? 'chip chip-quiet'
      : (track.type === 'Single' ? 'chip chip-accent' : 'chip');
    if (track.type) html += '<span class="' + typeClass + '">' + esc(track.type) + '</span>';
    if (track.lost) html += '<span class="chip chip-lost">Lost media</span>';
    if (isInline(track)) html += '<span class="chip chip-preview" title="' + esc(track.source) + ' · lecture intégrée">Aperçu dispo</span>';
    else if (track.playMode === 'external') html += '<span class="chip chip-external" title="' + esc(track.source) + ' · source externe">Externe ↗</span>';
    else html += '<span class="chip chip-quiet">Sans lien</span>';
    return html;
  }
  function rowMetaHtml(track) {
    var parts = [];
    if (track.producerLabel) parts.push('<span class="row-prod">Prod. ' + esc(track.producerLabel) + '</span>');
    if (track.date.exact) {
      if (parts.length) parts.push('<span class="row-dot" aria-hidden="true">·</span>');
      parts.push('<span class="row-date">' + esc(track.date.label) + '</span>');
    } else if (!track.producerLabel) {
      parts.push('<span class="row-date">' + (track.lost ? 'Lost media' : 'Année ' + esc(track.year)) + '</span>');
    }
    return parts.join('');
  }
  function renderTracklist() {
    if (!erasHost) return;
    erasHost.innerHTML = eras.map(function (era) {
      var pad = pad2(era.tracks.length);
      var coverClass = era.cover ? ' has-cover' : '';
      var yearsLabel = era.yearStart ? (era.yearStart === era.yearEnd ? era.yearStart : era.yearStart + '–' + era.yearEnd) : '—';
      var rowsHtml = era.tracks.map(function (track) {
        rowCount++;
        if (track.link) linkCount++;
        var hasLink = !!track.link;
        var dot = '';
        if (hasLink) {
          dot = '<span class="avail-dot ' + (isInline(track) ? 'is-preview' : 'is-external') + '" title="' + (isInline(track) ? 'Lecture intégrée disponible' : 'Source externe disponible') + '"></span>';
        }
        var mainLabel = hasLink ? 'Lire ' + track.name + ' — ' + era.name : 'Ouvrir la fiche de ' + track.name;
        return '<div class="row" data-id="' + esc(track.id) + '">' +
          '<button class="row-play" type="button" aria-pressed="false" aria-label="' + (hasLink ? 'Lire ' + esc(track.name) : 'Pas de lien — ouvrir la fiche de ' + esc(track.name)) + '">' +
            '<svg class="icon" aria-hidden="true"><use href="#i-play"/></svg></button>' +
          '<span class="row-art' + coverClass + '" aria-hidden="true"' + coverStyle(era.cover) + '>' +
            '<span class="row-marks">' + marksHtml(track) + '</span>' + dot +
          '</span>' +
          '<button class="row-main" type="button" aria-label="' + esc(mainLabel) + '">' +
            '<span class="row-title">' + esc(track.name) + '</span>' +
            '<span class="row-sub">' + rowMetaHtml(track) + '</span>' +
          '</button>' +
          '<span class="row-chips">' + chipHtml(track) + '</span>' +
          '<span class="row-duration">' + esc(track.year) + '</span>' +
          '<button class="row-more" type="button" data-open-track aria-label="Fiche du morceau : ' + esc(track.name) + '" aria-haspopup="dialog">' +
            '<svg class="icon" aria-hidden="true"><use href="#i-info"/></svg></button>' +
        '</div>';
      }).join('');
      return '<details class="era-block" id="era-' + esc(era.slug) + '" data-era="' + esc(era.slug) + '" data-era-name="' + esc(era.name) + '">' +
        '<summary class="era-head">' +
          '<h3>' + esc(era.name) + '</h3>' +
          '<span class="era-count" data-total="' + pad + '">' + pad + '</span>' +
          '<span class="era-facts">' +
            '<span class="era-fact">' + esc(yearsLabel) + '</span>' +
            '<span class="era-fact era-fact-kind">' + esc(era.kind) + '</span>' +
            '<span class="era-fact era-fact-links">' + era.links + '/' + era.tracks.length + ' ' + plural(era.links, 'lien', 'liens') + '</span>' +
          '</span>' +
          '<span class="era-toggle-icon" aria-hidden="true"><svg class="icon"><use href="#i-chevron"/></svg></span>' +
        '</summary>' +
        '<p class="era-summary">' + esc(era.summary) + '</p>' +
        '<div class="era-rows">' + rowsHtml + '</div>' +
      '</details>';
    }).join('');

    rowEls.clear();
    eras.forEach(function (era) {
      var block = document.getElementById('era-' + era.slug);
      rowHosts[era.slug] = block ? $('.era-rows', block) : null;
      era.tracks.forEach(function (track) {
        var row = block ? $('.row[data-id="' + track.id + '"]', block) : null;
        if (row) rowEls.set(track.id, row);
      });
    });
  }

  function renderCards() {
    if (!cardsHost) return;
    var latestEras = eras.slice(-8).reverse();
    cardsHost.innerHTML = latestEras.map(function (era, cardIndex) {
      var count = era.tracks.length;
      var no = pad2(cardIndex + 1);
      return '<article class="card" data-era="' + esc(era.slug) + '">' +
        '<div class="card-art' + (era.cover ? ' has-cover' : '') + '"' + coverStyle(era.cover) + '>' +
          '<span class="art-no" aria-hidden="true">' + no + '</span>' +
          '<button class="card-play" type="button" aria-pressed="false" aria-label="Lire l\'ère ' + esc(era.name) + ' (' + no + ')">' +
            '<svg class="icon" aria-hidden="true"><use href="#i-play"/></svg></button>' +
        '</div>' +
        '<div class="card-text">' +
          '<button class="card-title" type="button" data-card-open="' + esc(era.slug) + '" title="Voir l\'ère ' + esc(era.name) + '">' + esc(era.name) + '</button>' +
          '<div class="card-sub">' + esc(era.kind) + ' · ' + count + ' ' + plural(count, 'titre', 'titres') + '</div>' +
        '</div>' +
      '</article>';
    }).join('');
    cardEls = Object.create(null);
    latestEras.forEach(function (era) {
      var el = $('.card[data-era="' + era.slug + '"]', cardsHost);
      if (el) cardEls[era.slug] = el;
    });
    var cardsCountEl = $('[data-count="cards"]');
    if (cardsCountEl && latestEras.length) {
      cardsCountEl.dataset.default = latestEras.length + ' ' + plural(latestEras.length, 'élément', 'éléments');
      cardsCountEl.textContent = cardsCountEl.dataset.default;
    }
  }

  function renderEraPills() {
    if (!pillsHost) return;
    var html = '<button class="era-pill" type="button" data-era-pill="" aria-pressed="true">' +
      '<span>Toutes</span><span class="era-pill-count" data-total="' + tracks.length + '">' + tracks.length + '</span></button>';
    eras.forEach(function (era) {
      html += '<button class="era-pill" type="button" data-era-pill="' + esc(era.slug) + '" aria-pressed="false">' +
        '<span>' + esc(era.name) + '</span><span class="era-pill-count" data-total="' + era.tracks.length + '">' + era.tracks.length + '</span></button>';
    });
    pillsHost.innerHTML = html;
  }

  function renderDiscovery() {
    if (latestHost) {
      var latest = tracks.filter(function (track) { return track.date.exact; })
        .slice()
        .sort(function (a, b) { return (b.timestamp - a.timestamp) || (b.eraIndex - a.eraIndex) || (b.indexInEra - a.indexInEra); })
        .slice(0, 8);
      latestHost.innerHTML = latest.map(function (track, index) {
        var sub = track.eraName + (track.producerLabel ? ' · Prod. ' + track.producerLabel : '');
        return '<li><button class="latest-item" type="button" data-latest-id="' + esc(track.id) + '">' +
          '<span class="latest-no">' + pad2(index + 1) + '</span>' +
          '<span class="latest-text"><span class="latest-title">' + esc(track.name) + '</span>' +
          '<span class="latest-sub">' + esc(sub) + '</span></span>' +
          '<span class="latest-date">' + esc(track.date.label) + '</span>' +
        '</button></li>';
      }).join('');
    }
    if (producersHost) {
      var topProducers = Object.keys(producerStats).map(function (key) { return producerStats[key]; })
        .sort(function (a, b) { return (b.count - a.count) || a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' }); })
        .slice(0, 7);
      producersHost.innerHTML = topProducers.map(function (producer, index) {
        return '<li><button class="rank-item" type="button" data-producer-filter="' + esc(producer.key) + '" title="Filtrer les morceaux produits par ' + esc(producer.name) + '">' +
          '<span class="rank-no">' + pad2(index + 1) + '</span>' +
          '<span class="rank-text"><span class="rank-name">' + esc(producer.name) + '</span></span>' +
          '<span class="rank-count">' + producer.count + '</span>' +
        '</button></li>';
      }).join('');
    }
    if (collabsHost) {
      var topCollabs = Object.keys(collabStats).map(function (key) { return collabStats[key]; })
        .sort(function (a, b) { return (b.count - a.count) || a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' }); })
        .slice(0, 7);
      collabsHost.innerHTML = topCollabs.map(function (collab, index) {
        return '<li><button class="rank-item" type="button" data-collab-filter="' + esc(collab.name) + '" title="Rechercher les morceaux avec ' + esc(collab.name) + '">' +
          '<span class="rank-no">' + pad2(index + 1) + '</span>' +
          '<span class="rank-text"><span class="rank-name">' + esc(collab.name) + '</span></span>' +
          '<span class="rank-count">' + collab.count + '</span>' +
        '</button></li>';
      }).join('');
    }
  }

  function setStat(name, value) {
    $$('[data-stat="' + name + '"]').forEach(function (el) { el.textContent = String(value); });
  }

  /* ---------- Toast accessible & presse-papiers ---------- */
  var toastEl = $('#toast');
  var toastTimer;
  function toast(message) {
    if (!toastEl) return;
    toastEl.textContent = message;
    toastEl.classList.add('is-visible');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () { toastEl.classList.remove('is-visible'); }, 2800);
  }
  function fallbackCopy(url) {
    var area = document.createElement('textarea');
    area.value = url;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    var ok = false;
    try { ok = document.execCommand('copy'); } catch (err) { ok = false; }
    area.remove();
    toast(ok ? 'Lien copié dans le presse-papiers' : 'Copiez le lien depuis la barre d’adresse');
  }
  function copyLink(url, message) {
    var done = function () { toast(message || 'Lien copié dans le presse-papiers'); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(done).catch(function () { fallbackCopy(url); });
      return;
    }
    fallbackCopy(url);
  }
  function baseUrl() { return window.location.href.split('#')[0]; }
  function replaceHash(hash) {
    var url = baseUrl() + (hash ? '#' + hash : '');
    try { window.history.replaceState(null, '', url); }
    catch (err) { if (hash) window.location.hash = hash; }
  }

  /* ---------- État filtres / tri / focus ---------- */
  var state = {
    query: '',
    filters: { type: '', source: '', year: '', avail: '', producer: '', fav: false },
    sort: 'sheet',
    focusedEra: null
  };
  var searchInput = $('#search-input');
  var searchClear = $('[data-search-clear]');
  var searchStatus = $('#search-status');
  var filterType = $('#filter-type');
  var filterSource = $('#filter-source');
  var filterYear = $('#filter-year');
  var filterAvail = $('#filter-avail');
  var filterProducer = $('#filter-producer');
  var filterFavBtn = $('#filter-fav');
  var filterResetBtn = $('#filter-reset');
  var linkedToggle = $('[data-linked-only]');
  var linkedCountEl = $('[data-linked-count]');
  var sortSelect = $('#sort-select');
  var focusToggle = $('[data-focus-toggle]');
  var focusLabel = $('[data-focus-label]');
  var tracksCount = $('[data-count="tracks"]');
  var tracksEmpty = $('[data-empty="tracks"]');

  function findEra(slug) {
    for (var i = 0; i < eras.length; i++) if (eras[i].slug === slug) return eras[i];
    return null;
  }
  function populateFilterOptions() {
    var typeOrder = ['Single', 'Album Track', 'Remix', 'Feature', 'Demo', 'Open verse'];
    var presentTypes = {};
    var years = {};
    tracks.forEach(function (track) {
      if (track.type) presentTypes[track.type] = true;
      if (track.year) years[track.year] = true;
    });
    var allTypes = typeOrder.concat(Object.keys(presentTypes).filter(function (type) { return typeOrder.indexOf(type) === -1; }));
    if (filterType) {
      allTypes.forEach(function (type) {
        if (!presentTypes[type]) return;
        var option = document.createElement('option');
        option.value = type;
        option.textContent = type;
        filterType.appendChild(option);
      });
    }
    if (filterYear) {
      Object.keys(years).sort(function (a, b) { return parseInt(b, 10) - parseInt(a, 10); }).forEach(function (year) {
        var option = document.createElement('option');
        option.value = year;
        option.textContent = year;
        filterYear.appendChild(option);
      });
    }
    if (filterProducer) {
      Object.keys(producerStats).map(function (key) { return producerStats[key]; })
        .sort(function (a, b) { return (b.count - a.count) || a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' }); })
        .forEach(function (producer) {
          var option = document.createElement('option');
          option.value = producer.key;
          option.textContent = producer.name + ' (' + producer.count + ')';
          filterProducer.appendChild(option);
        });
    }
  }
  function syncFilterControls() {
    var f = state.filters;
    if (filterType) filterType.value = f.type;
    if (filterSource) filterSource.value = f.source;
    if (filterYear) filterYear.value = f.year;
    if (filterAvail) filterAvail.value = f.avail;
    if (filterProducer) filterProducer.value = f.producer;
    if (filterFavBtn) filterFavBtn.setAttribute('aria-pressed', String(f.fav));
    if (linkedToggle) linkedToggle.setAttribute('aria-pressed', String(f.avail === 'linked'));
    if (searchClear) searchClear.hidden = state.query.length === 0;
  }
  function hasActiveFilters() {
    var f = state.filters;
    return !!(state.query || f.type || f.source || f.year || f.avail || f.producer || f.fav);
  }
  function trackMatches(track, query) {
    var f = state.filters;
    if (f.type && track.type !== f.type) return false;
    if (f.source) {
      if (f.source === '__none__') { if (track.link) return false; }
      else if (track.source !== f.source) return false;
    }
    if (f.year && track.year !== f.year) return false;
    if (f.avail === 'linked' && !track.link) return false;
    if (f.avail === 'lost' && !track.lost) return false;
    if (f.producer && track.producerKeys.indexOf(f.producer) === -1) return false;
    if (f.fav && !favSet.has(track.id)) return false;
    if (query && track.search.indexOf(query) === -1) return false;
    return true;
  }
  function syncFocusControls() {
    var focused = state.focusedEra;
    if (focusToggle) focusToggle.setAttribute('aria-pressed', String(!!focused));
    if (focusLabel) focusLabel.textContent = focused ? 'Tout déplier' : 'Focus';
    $$('.era-pill', pillsHost).forEach(function (pill) {
      var slug = pill.getAttribute('data-era-pill');
      var active = slug ? slug === focused : !focused;
      pill.classList.toggle('is-active', active);
      pill.setAttribute('aria-pressed', String(active));
    });
  }
  function applyFilters() {
    var query = normalize(state.query);
    var active = hasActiveFilters();
    var focused = state.focusedEra;
    var eraCounts = {};
    var rowVisible = 0;

    eras.forEach(function (era) {
      var count = 0;
      era.tracks.forEach(function (track) {
        var matches = trackMatches(track, query);
        var show = matches && (!focused || era.slug === focused);
        var row = rowEls.get(track.id);
        if (row) row.hidden = !show;
        if (matches) count++;
        if (show) rowVisible++;
      });
      eraCounts[era.slug] = count;
      var block = document.getElementById('era-' + era.slug);
      if (block) {
        block.hidden = focused ? era.slug !== focused : (active && count === 0);
        var badge = $('.era-count', block);
        if (badge) badge.textContent = active ? pad2(count) : (badge.dataset.total || '00');
      }
    });

    $$('.era-pill', pillsHost).forEach(function (pill) {
      var slug = pill.getAttribute('data-era-pill');
      var countEl = $('.era-pill-count', pill);
      if (!countEl) return;
      var total = countEl.dataset.total || '0';
      if (!slug) countEl.textContent = active ? String(rowVisible) : total;
      else countEl.textContent = active ? String(eraCounts[slug] || 0) : total;
      pill.classList.toggle('is-empty', active && slug && !eraCounts[slug]);
    });

    if (tracksCount) {
      if (active) tracksCount.textContent = rowVisible + ' ' + plural(rowVisible, 'résultat', 'résultats');
      else if (focused) tracksCount.textContent = rowVisible + ' ' + plural(rowVisible, 'morceau', 'morceaux');
      else tracksCount.textContent = tracksCount.dataset.default || '';
    }
    if (tracksEmpty) tracksEmpty.hidden = !(active || focused) || rowVisible > 0;
    if (searchStatus) searchStatus.textContent = active ? rowVisible + ' ' + plural(rowVisible, 'résultat', 'résultats') : '';
    if (linkedCountEl) linkedCountEl.textContent = active ? String(rowVisible) : String(linkCount);
    syncFilterControls();
    syncFocusControls();
  }
  function scrollToEra(slug, instant) {
    var block = document.getElementById('era-' + slug);
    if (!block || block.hidden) return;
    block.open = true;
    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    block.scrollIntoView({ behavior: (instant || reduce) ? 'auto' : 'smooth', block: 'start' });
  }
  function syncHash() {
    var hash = '';
    if (drawerTrack) hash = 'track-' + drawerTrack.id;
    else if (state.focusedEra) hash = 'era-' + state.focusedEra;
    replaceHash(hash);
  }
  function setFocusEra(slug, opts) {
    opts = opts || {};
    var era = findEra(slug);
    state.focusedEra = era ? era.slug : null;
    applyFilters();
    syncHash();
    if (era && opts.scroll !== false) scrollToEra(era.slug, opts.instant);
    if (opts.focusPill !== false) {
      var activePill = null;
      $$('.era-pill', pillsHost).forEach(function (pill) {
        if (pill.getAttribute('data-era-pill') === state.focusedEra) activePill = pill;
      });
      if (activePill && pillsHost) {
        /* Défilement horizontal uniquement : scrollIntoView déplacerait aussi la page et annulerait scrollToEra. */
        var hostRect = pillsHost.getBoundingClientRect();
        var pillRect = activePill.getBoundingClientRect();
        pillsHost.scrollLeft += (pillRect.left - hostRect.left) - (hostRect.width - pillRect.width) / 2;
      }
    }
  }
  function clearFocus(opts) {
    opts = opts || {};
    state.focusedEra = null;
    applyFilters();
    if (!opts.keepHash) syncHash();
  }
  function clearFilterState(keepFocus) {
    state.query = '';
    if (searchInput) searchInput.value = '';
    state.filters = { type: '', source: '', year: '', avail: '', producer: '', fav: false };
    if (!keepFocus) state.focusedEra = null;
    applyFilters();
    if (!keepFocus) syncHash();
  }
  function scrollToTracklist() {
    var section = document.getElementById('tracklist');
    if (!section) return;
    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var topbar = document.querySelector('.topbar');
    var offset = topbar ? topbar.offsetHeight : 64;
    var y = section.getBoundingClientRect().top + window.pageYOffset - offset;
    window.scrollTo({ top: y, behavior: reduce ? 'auto' : 'smooth' });
  }
  function sortEraRows() {
    eras.forEach(function (era) {
      var host = rowHosts[era.slug];
      if (!host) return;
      var list = era.tracks.slice();
      if (state.sort === 'recent') {
        list.sort(function (a, b) { return ((b.date.timestamp || 0) - (a.date.timestamp || 0)) || (a.indexInEra - b.indexInEra); });
      } else if (state.sort === 'title') {
        list.sort(function (a, b) { return a.name.localeCompare(b.name, 'fr', { sensitivity: 'base', numeric: true }) || (a.indexInEra - b.indexInEra); });
      } else if (state.sort === 'linked') {
        list.sort(function (a, b) { return ((b.link ? 1 : 0) - (a.link ? 1 : 0)) || (a.indexInEra - b.indexInEra); });
      } else {
        list.sort(function (a, b) { return a.indexInEra - b.indexInEra; });
      }
      list.forEach(function (track) {
        var row = rowEls.get(track.id);
        if (row) host.appendChild(row);
      });
    });
  }

  /* ---------- Tiroir « Fiche morceau » ---------- */
  var drawerEl = $('#track-drawer');
  var drawerBackdrop = $('#drawer-backdrop');
  var drawerBody = $('#drawer-body');
  var drawerTrack = null;
  var drawerOpener = null;

  function factsHtml(track) {
    var dateLabel = track.date.exact ? track.date.label : (track.year || 'Inconnue');
    var sourceLabel = track.playMode === 'youtube'
      ? 'YouTube · aperçu intégré'
      : (track.playMode === 'soundcloud' || track.playMode === 'bandlab'
        ? track.source + ' · lecture en arrière-plan'
        : (track.playMode === 'external' ? track.source + ' · externe' : 'Sans lien'));
    var statusLabel = track.lost ? 'Lost media' : (track.link ? 'Disponible' : 'Sans lien');
    var facts = [
      ['Ère', track.eraName + ' · ' + track.era.kind],
      ['Sortie', dateLabel],
      ['Producteur', track.producerLabel || 'Non renseigné'],
      ['Source', sourceLabel],
      ['Collaborateurs', track.collabs.length ? track.collabs.join(', ') : '—'],
      ['Statut', statusLabel]
    ];
    return '<dl class="drawer-facts">' + facts.map(function (fact) {
      return '<div><dt>' + esc(fact[0]) + '</dt><dd>' + esc(fact[1]) + '</dd></div>';
    }).join('') + '</dl>';
  }
  function renderDrawer(track) {
    if (!drawerBody) return;
    var era = track.era;
    var badges = chipHtml(track);
    var actions = '';
    if (track.link) {
      actions += '<button class="btn btn-primary" type="button" data-drawer-play>' +
        '<svg class="icon" aria-hidden="true"><use href="#i-play"/></svg><span>' +
        (isInline(track) ? 'Lire dans le lecteur' : 'Charger dans le lecteur') + '</span></button>';
      actions += '<a class="btn" href="' + esc(track.link) + '" target="_blank" rel="noopener">' +
        '<svg class="icon" aria-hidden="true"><use href="#i-external"/></svg><span>Ouvrir la source ↗</span></a>';
    }
    var isFav = favSet.has(track.id);
    actions += '<button class="btn' + (isFav ? ' is-fav' : '') + '" type="button" data-drawer-fav aria-pressed="' + String(isFav) + '">' +
      '<svg class="icon" aria-hidden="true"><use href="#i-heart"/></svg><span>' + (isFav ? 'Retirer des favoris' : 'Ajouter aux favoris') + '</span></button>';
    actions += '<button class="btn" type="button" data-drawer-copy>' +
      '<svg class="icon" aria-hidden="true"><use href="#i-copy"/></svg><span>Copier le lien du morceau</span></button>';
    var notes = track.bodyNotes || (track.lost ? 'Aucune note complémentaire : ce morceau est référencé comme lost media.' : 'Aucune note.');
    drawerBody.innerHTML =
      '<div class="drawer-cover' + (era.cover ? ' has-cover' : '') + '"' + coverStyle(era.cover) + '>' +
        '<span class="drawer-kicker">' + esc(era.name) + ' · ' + esc(era.kind) + '</span>' +
        '<h3 id="drawer-title">' + esc(track.name) + '</h3>' +
        '<div class="drawer-badges">' + badges +
          (listenedSet.has(track.id) ? '<span class="chip chip-preview">Déjà écouté</span>' : '') +
        '</div>' +
      '</div>' +
      '<div class="drawer-content">' +
        factsHtml(track) +
        '<section class="drawer-notes"><h4>Notes complètes</h4><p>' + esc(notes) + '</p></section>' +
        '<div class="drawer-actions">' + actions + '</div>' +
      '</div>';
  }
  function openDrawer(track, opener, opts) {
    if (!drawerEl || !track) return;
    opts = opts || {};
    drawerTrack = track;
    drawerOpener = opener || null;
    renderDrawer(track);
    drawerEl.hidden = false;
    if (drawerBackdrop) drawerBackdrop.hidden = false;
    document.documentElement.classList.add('drawer-open');
    if (opts.focus !== false) {
      var closeBtn = $('[data-drawer-close]', drawerEl);
      if (closeBtn) { try { closeBtn.focus({ preventScroll: true }); } catch (err) { closeBtn.focus(); } }
    }
    if (!opts.keepHash) syncHash();
  }
  function closeDrawer(opts) {
    opts = opts || {};
    if (!drawerEl || drawerEl.hidden) return;
    var opener = drawerOpener;
    drawerEl.hidden = true;
    if (drawerBackdrop) drawerBackdrop.hidden = true;
    document.documentElement.classList.remove('drawer-open');
    drawerTrack = null;
    drawerOpener = null;
    if (!opts.keepHash) syncHash();
    if (!opts.noFocus && opener && document.contains(opener)) {
      try { opener.focus({ preventScroll: true }); } catch (err) { opener.focus(); }
    }
  }
  function toggleFavorite(track) {
    if (!track) return;
    var on = !favSet.has(track.id);
    if (on) favSet.add(track.id); else favSet.delete(track.id);
    saveLibrary();
    updateTrackMarks(track);
    if (drawerTrack === track && drawerBody) {
      var btn = $('[data-drawer-fav]', drawerBody);
      if (btn) {
        btn.classList.toggle('is-fav', on);
        btn.setAttribute('aria-pressed', String(on));
        var span = $('span', btn);
        if (span) span.textContent = on ? 'Retirer des favoris' : 'Ajouter aux favoris';
      }
    }
    if (state.filters.fav) applyFilters();
    toast(on ? 'Ajouté aux favoris' : 'Retiré des favoris');
  }
  function markListened(track) {
    if (!track) return;
    var isNew = !listenedSet.has(track.id);
    listenedSet.add(track.id);
    library.history = [track.id].concat(library.history.filter(function (id) { return id !== track.id; })).slice(0, 60);
    saveLibrary();
    updateTrackMarks(track);
    if (isNew && drawerTrack === track && drawerBody) {
      var badges = $('.drawer-badges', drawerBody);
      if (badges && !$('.chip-preview', badges)) {
        var mark = document.createElement('span');
        mark.className = 'chip chip-preview';
        mark.textContent = 'Déjà écouté';
        badges.appendChild(mark);
      }
    }
  }
  function updateTrackMarks(track) {
    if (!track) return;
    var row = rowEls.get(track.id);
    if (!row) return;
    var marks = $('.row-marks', row);
    if (marks) marks.innerHTML = marksHtml(track);
    row.classList.toggle('is-fav', favSet.has(track.id));
    row.classList.toggle('is-listened', listenedSet.has(track.id));
  }
  function refreshAllMarks() {
    tracks.forEach(function (track) { updateTrackMarks(track); });
    if (drawerTrack && drawerBody) {
      var btn = $('[data-drawer-fav]', drawerBody);
      var on = favSet.has(drawerTrack.id);
      if (btn) {
        btn.classList.toggle('is-fav', on);
        btn.setAttribute('aria-pressed', String(on));
        var span = $('span', btn);
        if (span) span.textContent = on ? 'Retirer des favoris' : 'Ajouter aux favoris';
      }
    }
  }

  /* ---------- Exporter la bibliothèque ---------- */
  function exportLibrary() {
    var data = {
      version: 1,
      exportedAt: new Date().toISOString(),
      following: library.following,
      favorites: Array.from(favSet),
      listened: Array.from(listenedSet),
      history: library.history.slice()
    };
    try {
      var blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = 'jerembwo-tracker-bibliotheque.json';
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
      toast('Bibliothèque exportée en JSON');
    } catch (err) {
      toast('Export indisponible dans ce navigateur');
    }
  }
  /* ---------- Mini-lecteur & file d'attente ---------- */
  var playerDock = $('#player-dock');
  var playerEmbed = $('#player-embed');
  var embedLabel = $('#player-embed-label');
  var embedCloseBtn = $('[data-embed-close]');
  var ytFallback = $('#yt-fallback');
  var ytFallbackText = $('#yt-fallback-text');
  var ytFallbackLink = $('#yt-fallback-link');
  var mpArt = $('#mp-art');
  var mpTitle = $('#mp-title');
  var mpBadge = $('#mp-badge');
  var mpMeta = $('#mp-meta');
  var mpPlayBtn = $('[data-mp-play]');
  var mpPrevBtn = $('[data-mp-prev]');
  var mpNextBtn = $('[data-mp-next]');
  var mpSource = $('#mp-source');
  var mpSeek = $('#mp-seek');
  var mpCurrent = $('#mp-current');
  var mpDuration = $('#mp-duration');
  var playAllBtn = $('[data-play-all]');
  var playAllLabel = playAllBtn ? $('span', playAllBtn) : null;

  var currentTrack = null;
  var queue = [];
  var isPlaying = false;
  var ytPlayer = null;
  var ytReady = false;
  var ytApiPromise = null;
  var ytRequest = 0;
  var ytPendingAutoplay = false;
  var ytCurrentVideoId = '';
  var ytBlocked = false;
  var ytProgressTimer = null;
  var ytActiveTrack = null;

  var engineRequest = 0;
  var scHost = null;
  var scApiPromise = null;
  var scWidget = null;
  var scTrack = null;
  var scToken = 0;
  var scReady = false;
  var scFailed = false;
  var scPendingPlay = false;
  var scDuration = 0;
  var scPosition = 0;

  var audioEl = null;
  var blTrack = null;
  var blToken = 0;
  var blLoading = false;
  var blReady = false;
  var blFailed = false;
  var blDuration = 0;

  function formatTime(seconds) {
    var total = Math.max(0, Math.floor(Number(seconds) || 0));
    var mins = Math.floor(total / 60);
    var secs = total % 60;
    return mins + ':' + (secs < 10 ? '0' : '') + secs;
  }
  function updateBodyPlayerClasses() {
    var open = !!(playerDock && !playerDock.hidden);
    document.body.classList.toggle('has-player', open);
    document.body.classList.toggle('has-embed', open && !!(playerEmbed && !playerEmbed.hidden));
  }
  function setProgressBar(current, duration) {
    if (!mpSeek) return;
    var pct = duration > 0 ? Math.min(100, Math.max(0, (current / duration) * 100)) : 0;
    mpSeek.style.setProperty('--p', pct.toFixed(2) + '%');
  }
  function setPlayProgressRing(current, duration) {
    var pct = duration > 0 ? Math.min(100, Math.max(0, (current / duration) * 100)) : 0;
    var value = pct.toFixed(1) + '%';
    if (mpPlayBtn) mpPlayBtn.style.setProperty('--progress', value);
    if (!currentTrack) return;
    var row = rowEls.get(currentTrack.id);
    var rowBtn = row && $('.row-play', row);
    if (rowBtn) rowBtn.style.setProperty('--progress', value);
    var card = cardEls[currentTrack.eraSlug];
    var cardBtn = card && $('.card-play', card);
    if (cardBtn) cardBtn.style.setProperty('--progress', value);
  }
  function getEngineProgress() {
    if (!currentTrack) return null;
    if (currentTrack.playMode === 'youtube') {
      if (!ytPlayer || !ytReady || ytBlocked) return null;
      var ytCurrent = 0;
      var ytDuration = 0;
      try {
        ytCurrent = Number(ytPlayer.getCurrentTime()) || 0;
        ytDuration = Number(ytPlayer.getDuration()) || 0;
      } catch (err) { ytCurrent = 0; ytDuration = 0; }
      return { current: ytCurrent, duration: ytDuration, canSeek: ytDuration > 0 };
    }
    if (currentTrack.playMode === 'soundcloud') {
      if (!scReady || scFailed) return null;
      return { current: scPosition, duration: scDuration, canSeek: scDuration > 0 };
    }
    if (currentTrack.playMode === 'bandlab') {
      if (!blReady || blFailed || !audioEl) return null;
      var blCurrent = Number(audioEl.currentTime) || 0;
      var blDur = Number(audioEl.duration);
      if (!isFinite(blDur) || blDur <= 0) blDur = blDuration;
      return { current: blCurrent, duration: blDur || 0, canSeek: (blDur || 0) > 0 };
    }
    return null;
  }
  function updateProgressUI() {
    var info = getEngineProgress();
    if (!info) {
      if (mpSeek) {
        mpSeek.disabled = true;
        mpSeek.max = 100;
        mpSeek.value = 0;
        mpSeek.style.setProperty('--p', '0%');
      }
      if (mpCurrent) mpCurrent.textContent = '0:00';
      if (mpDuration) mpDuration.textContent = '0:00';
      setPlayProgressRing(0, 0);
      return;
    }
    if (mpSeek) {
      mpSeek.disabled = !info.canSeek;
      mpSeek.max = info.duration > 0 ? info.duration : 100;
      if (document.activeElement !== mpSeek) mpSeek.value = info.canSeek ? info.current : 0;
    }
    if (mpCurrent) mpCurrent.textContent = formatTime(info.current);
    if (mpDuration) mpDuration.textContent = info.duration > 0 ? formatTime(info.duration) : '0:00';
    setProgressBar(info.current, info.duration);
    setPlayProgressRing(info.current, info.duration);
  }
  function isEngineFailed(track) {
    if (!track) return false;
    if (track.playMode === 'youtube') return !!ytBlocked;
    if (track.playMode === 'soundcloud') return !!scFailed;
    if (track.playMode === 'bandlab') return !!blFailed;
    return false;
  }
  function isCurrentEngineUsable() {
    if (!currentTrack) return false;
    if (currentTrack.playMode === 'youtube') return !ytBlocked;
    if (currentTrack.playMode === 'soundcloud') return !scFailed;
    if (currentTrack.playMode === 'bandlab') return !blFailed && !blLoading && blReady;
    return false;
  }
  function startProgressTimer() {
    stopProgressTimer();
    ytProgressTimer = window.setInterval(updateProgressUI, 500);
  }
  function stopProgressTimer() {
    if (ytProgressTimer) { window.clearInterval(ytProgressTimer); ytProgressTimer = null; }
  }
  function loadYouTubeApi() {
    if (window.YT && window.YT.Player) return Promise.resolve(window.YT);
    if (ytApiPromise) return ytApiPromise;
    ytApiPromise = new Promise(function (resolve, reject) {
      var done = false;
      function finish(ok) {
        if (done) return;
        done = true;
        if (ok && window.YT && window.YT.Player) resolve(window.YT);
        else { ytApiPromise = null; reject(new Error('YouTube API indisponible')); }
      }
      var previous = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = function () {
        if (typeof previous === 'function') { try { previous(); } catch (err) { /* callback tiers */ } }
        finish(!!(window.YT && window.YT.Player));
      };
      var script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      script.onerror = function () { finish(false); };
      document.head.appendChild(script);
      window.setTimeout(function () { finish(!!(window.YT && window.YT.Player)); }, 9000);
    });
    return ytApiPromise;
  }
  function showYtFallback(track, message) {
    if (ytFallback) ytFallback.hidden = false;
    if (ytFallbackText) ytFallbackText.textContent = message;
    if (ytFallbackLink && track) ytFallbackLink.href = track.link;
  }
  function handleYtError(track, code) {
    if (!track || currentTrack !== track) return;
    isPlaying = false;
    ytBlocked = true;
    ytPendingAutoplay = false;
    stopProgressTimer();
    var fileHint = window.location.protocol === 'file:'
      ? ' Ouvrez la page via un serveur local (prod/lancer.sh) ou en ligne.'
      : '';
    showYtFallback(track, 'Lecture intégrée bloquée ou indisponible pour ce titre.' + fileHint + ' Ouvrez la source sur YouTube.');
    updateMiniPlayer();
    updateProgressUI();
    syncPlayerUI();
    if (!track._fallbackToastShown) {
      track._fallbackToastShown = true;
      toast('Aperçu intégré indisponible — ouvrez la source ↗');
    }
  }
  function createYtPlayer(track) {
    var host = document.getElementById('yt-player');
    if (!host || !window.YT || !window.YT.Player) { handleYtError(track, 'api'); return; }
    ytReady = false;
    ytCurrentVideoId = track.ytId;
    ytBlocked = false;
    if (ytFallback) ytFallback.hidden = true;
    ytPlayer = new window.YT.Player(host, {
      videoId: track.ytId,
      playerVars: { autoplay: ytPendingAutoplay ? 1 : 0, playsinline: 1, rel: 0, modestbranding: 1, controls: 1, enablejsapi: 1 },
      events: {
        onReady: function (event) {
          if (ytPlayer !== event.target) return;
          ytReady = true;
          var active = currentTrack;
          if (!active || active.playMode !== 'youtube' || active !== ytActiveTrack) return;
          if (ytCurrentVideoId !== active.ytId) {
            ytCurrentVideoId = active.ytId;
            try {
              if (ytPendingAutoplay) ytPlayer.loadVideoById(active.ytId);
              else ytPlayer.cueVideoById(active.ytId);
            } catch (err) { handleYtError(active, 'load'); }
          } else if (ytPendingAutoplay && !ytBlocked) {
            try { ytPlayer.playVideo(); } catch (err) { /* le bouton YouTube reste utilisable */ }
          }
          updateProgressUI();
          syncPlayerUI();
        },
        onStateChange: function (event) {
          if (ytPlayer !== event.target) return;
          var active = currentTrack;
          if (!active || active.playMode !== 'youtube' || active !== ytActiveTrack) return;
          var stateValue = event.data;
          if (stateValue === 1) {
            isPlaying = true;
            ytBlocked = false;
            ytPendingAutoplay = false;
            if (ytFallback) ytFallback.hidden = true;
            markListened(active);
            startProgressTimer();
          } else if (stateValue === 2) {
            isPlaying = false;
            stopProgressTimer();
          } else if (stateValue === 0) {
            isPlaying = false;
            stopProgressTimer();
            updateProgressUI();
            syncPlayerUI();
            handleTrackEnded();
            return;
          } else if (stateValue === 5) {
            isPlaying = false;
          }
          syncPlayerUI();
        },
        onError: function (event) {
          if (ytPlayer !== event.target) return;
          var active = currentTrack;
          if (!active || active.playMode !== 'youtube' || active !== ytActiveTrack) return;
          handleYtError(active, event.data);
        }
      }
    });
  }
  function loadYouTubeTrack(track, autoplay) {
    var seq = ++ytRequest;
    ytActiveTrack = track;
    ytPendingAutoplay = !!autoplay;
    ytBlocked = false;
    if (playerEmbed) playerEmbed.hidden = false;
    if (ytFallback) ytFallback.hidden = true;
    if (embedLabel) embedLabel.textContent = 'Aperçu YouTube · ' + track.name;
    updateBodyPlayerClasses();
    if (ytPlayer && ytReady) {
      try {
        ytCurrentVideoId = track.ytId;
        if (autoplay) ytPlayer.loadVideoById(track.ytId);
        else ytPlayer.cueVideoById(track.ytId);
      } catch (err) { handleYtError(track, 'load'); }
      return;
    }
    if (ytPlayer) return;
    loadYouTubeApi().then(function () {
      if (seq !== ytRequest || currentTrack !== track || ytActiveTrack !== track) return;
      if (ytPlayer && ytReady) {
        try {
          ytCurrentVideoId = track.ytId;
          if (autoplay) ytPlayer.loadVideoById(track.ytId);
          else ytPlayer.cueVideoById(track.ytId);
        } catch (err) { handleYtError(track, 'load'); }
        return;
      }
      if (!ytPlayer) createYtPlayer(track);
    }).catch(function () {
      if (seq !== ytRequest || currentTrack !== track || ytActiveTrack !== track) return;
      handleYtError(track, 'api');
    });
  }
  function getScHost() {
    if (scHost) return scHost;
    scHost = document.createElement('div');
    scHost.className = 'engine-offscreen';
    scHost.setAttribute('aria-hidden', 'true');
    document.body.appendChild(scHost);
    return scHost;
  }
  function loadSoundCloudApi() {
    if (window.SC && window.SC.Widget) return Promise.resolve(window.SC);
    if (scApiPromise) return scApiPromise;
    scApiPromise = new Promise(function (resolve, reject) {
      var done = false;
      function finish(ok) {
        if (done) return;
        done = true;
        if (ok && window.SC && window.SC.Widget) resolve(window.SC);
        else { scApiPromise = null; reject(new Error('API SoundCloud indisponible')); }
      }
      var script = document.createElement('script');
      script.src = 'https://w.soundcloud.com/player/api.js';
      script.async = true;
      script.onload = function () { finish(!!(window.SC && window.SC.Widget)); };
      script.onerror = function () { finish(false); };
      document.head.appendChild(script);
      window.setTimeout(function () { finish(!!(window.SC && window.SC.Widget)); }, 9000);
    });
    return scApiPromise;
  }
  function handleSoundCloudError(track, reason) {
    if (!track || currentTrack !== track) return;
    if (scFailed) return;
    isPlaying = false;
    scFailed = true;
    scPendingPlay = false;
    stopProgressTimer();
    updateMiniPlayer();
    syncPlayerUI();
    toast(reason === 'API indisponible' || reason === 'délai dépassé'
      ? 'SoundCloud indisponible — ouvrez la source ↗'
      : 'Lecture SoundCloud indisponible — ouvrez la source ↗');
  }
  function bindSoundCloudWidget(widget, track, token) {
    var E = window.SC && window.SC.Widget && window.SC.Widget.Events;
    if (!E) { handleSoundCloudError(track); return; }
    function guard() {
      return token === engineRequest && currentTrack === track && scWidget === widget && scToken === token;
    }
    widget.bind(E.READY, function () {
      if (!guard()) return;
      scReady = true;
      updateMiniPlayer();
      try {
        widget.getDuration(function (ms) {
          if (!guard()) return;
          var seconds = (Number(ms) || 0) / 1000;
          if (seconds > 0) scDuration = seconds;
          updateProgressUI();
          syncPlayerUI();
        });
      } catch (err) { /* durée indisponible */ }
      if (scPendingPlay) {
        try { widget.play(); } catch (err) { /* le clic suivant relance */ }
      }
      updateProgressUI();
      syncPlayerUI();
    });
    widget.bind(E.PLAY, function () {
      if (!guard()) return;
      isPlaying = true;
      scPendingPlay = false;
      markListened(track);
      updateProgressUI();
      syncPlayerUI();
    });
    widget.bind(E.PAUSE, function () {
      if (!guard()) return;
      isPlaying = false;
      syncPlayerUI();
    });
    widget.bind(E.PLAY_PROGRESS, function (data) {
      if (!guard()) return;
      if (data && data.currentPosition != null) scPosition = (Number(data.currentPosition) || 0) / 1000;
      updateProgressUI();
    });
    widget.bind(E.SEEK, function (data) {
      if (!guard()) return;
      if (data && data.currentPosition != null) scPosition = (Number(data.currentPosition) || 0) / 1000;
      updateProgressUI();
    });
    widget.bind(E.FINISH, function () {
      if (!guard()) return;
      isPlaying = false;
      scPosition = scDuration;
      updateProgressUI();
      syncPlayerUI();
      handleTrackEnded();
    });
    widget.bind(E.ERROR, function () {
      if (!guard()) return;
      handleSoundCloudError(track);
    });
  }
  function loadSoundCloudTrack(track, autoplay, token) {
    scTrack = track;
    scToken = token;
    scReady = false;
    scFailed = false;
    scDuration = 0;
    scPosition = 0;
    scPendingPlay = !!autoplay;
    scWidget = null;
    if (scHost) scHost.replaceChildren();
    updateMiniPlayer();
    Promise.all([playerCore.resolveSoundcloud(track.link), loadSoundCloudApi()]).then(function (results) {
      if (token !== engineRequest || currentTrack !== track || scToken !== token) return;
      var resolved = results[0];
      var SC = results[1];
      if (!resolved || !resolved.trackUrl) { handleSoundCloudError(track); return; }
      var embedSrc = playerCore.soundcloudEmbedSrc(resolved.trackUrl, autoplay);
      if (!embedSrc) { handleSoundCloudError(track); return; }
      var iframe = document.createElement('iframe');
      iframe.title = 'Lecteur SoundCloud';
      iframe.tabIndex = -1;
      iframe.setAttribute('aria-hidden', 'true');
      iframe.setAttribute('allow', 'autoplay');
      iframe.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
      iframe.src = embedSrc;
      getScHost().appendChild(iframe);
      var widget;
      try { widget = new SC.Widget(iframe); } catch (err) { handleSoundCloudError(track); return; }
      scWidget = widget;
      bindSoundCloudWidget(widget, track, token);
      window.setTimeout(function () {
        if (token !== engineRequest || currentTrack !== track || scWidget !== widget || scReady || scFailed) return;
        handleSoundCloudError(track, 'délai dépassé');
      }, 12000);
    }).catch(function () {
      if (token !== engineRequest || currentTrack !== track) return;
      handleSoundCloudError(track, 'API indisponible');
    });
  }

  function isBandlabCurrent() {
    return !!(currentTrack && currentTrack.playMode === 'bandlab' && blTrack === currentTrack && blToken === engineRequest && blReady && !blFailed);
  }
  function handleBandlabError(track, reason) {
    if (!track || currentTrack !== track) return;
    if (blFailed) return;
    isPlaying = false;
    blLoading = false;
    blReady = false;
    blFailed = true;
    stopProgressTimer();
    updateMiniPlayer();
    syncPlayerUI();
    toast(reason ? 'BandLab indisponible (' + reason + ') — ouvrez la source ↗' : 'Lecture BandLab indisponible — ouvrez la source ↗');
  }
  function getAudioEl() {
    if (audioEl) return audioEl;
    var audio = document.createElement('audio');
    audio.preload = 'none';
    audio.hidden = true;
    audio.setAttribute('aria-hidden', 'true');
    audio.addEventListener('play', function () {
      if (!isBandlabCurrent()) return;
      isPlaying = true;
      if (blTrack) markListened(blTrack);
      updateProgressUI();
      syncPlayerUI();
    });
    audio.addEventListener('pause', function () {
      if (!isBandlabCurrent() || audio.ended) return;
      isPlaying = false;
      updateProgressUI();
      syncPlayerUI();
    });
    audio.addEventListener('timeupdate', function () {
      if (!isBandlabCurrent()) return;
      updateProgressUI();
    });
    audio.addEventListener('loadedmetadata', function () {
      if (!isBandlabCurrent()) return;
      updateProgressUI();
      syncPlayerUI();
    });
    audio.addEventListener('durationchange', function () {
      if (!isBandlabCurrent()) return;
      updateProgressUI();
      syncPlayerUI();
    });
    audio.addEventListener('ended', function () {
      if (!isBandlabCurrent()) return;
      isPlaying = false;
      updateProgressUI();
      syncPlayerUI();
      handleTrackEnded();
    });
    audio.addEventListener('error', function () {
      if (!isBandlabCurrent() || !audio.getAttribute('src')) return;
      handleBandlabError(blTrack);
    });
    document.body.appendChild(audio);
    audioEl = audio;
    return audio;
  }
  function playBandlab(track, token) {
    if (!audioEl || token !== engineRequest || currentTrack !== track) return;
    var promise;
    try { promise = audioEl.play(); } catch (err) { handleBandlabError(track); return; }
    if (promise && typeof promise.catch === 'function') {
      promise.catch(function (err) {
        if (token !== engineRequest || currentTrack !== track) return;
        if (err && err.name === 'NotAllowedError') {
          isPlaying = false;
          toast('Appuyez à nouveau sur Lecture pour démarrer');
          updateProgressUI();
          syncPlayerUI();
        } else {
          handleBandlabError(track);
        }
      });
    }
  }
  function loadBandlabTrack(track, autoplay, token) {
    blTrack = track;
    blToken = token;
    blLoading = true;
    blReady = false;
    blFailed = false;
    blDuration = 0;
    updateMiniPlayer();
    syncPlayerUI();
    playerCore.resolveBandlab(track.link).then(function (resolved) {
      if (token !== engineRequest || currentTrack !== track) return;
      if (!resolved || !resolved.audioUrl) {
        handleBandlabError(track);
        return;
      }
      var audio = getAudioEl();
      blDuration = Number(resolved.duration) || 0;
      blLoading = false;
      blReady = true;
      audio.preload = 'metadata';
      audio.src = resolved.audioUrl;
      try { audio.load(); } catch (err) { /* le chargement démarre au play */ }
      updateMiniPlayer();
      updateProgressUI();
      syncPlayerUI();
      if (autoplay) playBandlab(track, token);
    }).catch(function () {
      if (token !== engineRequest || currentTrack !== track) return;
      handleBandlabError(track);
    });
  }
  function stopCurrentEngines(nextMode) {
    if (nextMode !== 'youtube') {
      ytActiveTrack = null;
      if (ytPlayer && ytReady) { try { ytPlayer.stopVideo(); } catch (err) { /* déjà arrêté */ } }
    }
    if (scWidget) { try { scWidget.pause(); } catch (err) { /* déjà arrêté */ } }
    scTrack = null;
    scWidget = null;
    scToken = 0;
    scReady = false;
    scFailed = false;
    scPendingPlay = false;
    scDuration = 0;
    scPosition = 0;
    if (scHost) scHost.replaceChildren();
    blTrack = null;
    blToken = 0;
    blLoading = false;
    blReady = false;
    blFailed = false;
    blDuration = 0;
    if (audioEl) {
      try { audioEl.pause(); } catch (err) { /* rien */ }
      audioEl.removeAttribute('src');
      try { audioEl.load(); } catch (err) { /* rien */ }
    }
    isPlaying = false;
    stopProgressTimer();
  }
  function updateMiniPlayer() {
    if (!playerDock) return;
    if (!currentTrack) {
      playerDock.hidden = true;
      updateBodyPlayerClasses();
      return;
    }
    playerDock.hidden = false;
    if (mpTitle) mpTitle.textContent = currentTrack.name;
    if (mpBadge) {
      var badgeText = 'Sans lien';
      var badgeClass = '';
      if (currentTrack.playMode === 'youtube') {
        badgeText = 'Aperçu YouTube';
        badgeClass = ytBlocked ? 'is-external' : 'is-preview';
      } else if (currentTrack.playMode === 'soundcloud') {
        badgeText = scFailed ? 'SoundCloud · indisponible' : (!scReady ? 'SoundCloud · chargement…' : 'SoundCloud');
        badgeClass = scFailed ? 'is-external' : 'is-preview';
      } else if (currentTrack.playMode === 'bandlab') {
        badgeText = blFailed ? 'BandLab · indisponible' : (blLoading ? 'BandLab · chargement…' : 'BandLab');
        badgeClass = blFailed ? 'is-external' : 'is-preview';
      } else if (currentTrack.playMode === 'external') {
        badgeText = currentTrack.source + ' · externe';
        badgeClass = 'is-external';
      }
      mpBadge.className = 'mp-badge ' + badgeClass;
      mpBadge.textContent = badgeText;
    }
    if (mpMeta) {
      mpMeta.textContent = [currentTrack.eraName, currentTrack.producerLabel ? 'Prod. ' + currentTrack.producerLabel : ''].filter(Boolean).join(' · ');
    }
    if (mpArt) {
      if (currentTrack.era.cover) {
        mpArt.classList.add('has-cover');
        mpArt.style.setProperty('--cover', 'url("' + currentTrack.era.cover + '")');
      } else {
        mpArt.classList.remove('has-cover');
        mpArt.style.removeProperty('--cover');
      }
    }
    if (mpSource) {
      if (currentTrack.link) {
        mpSource.href = currentTrack.link;
        mpSource.hidden = false;
        mpSource.setAttribute('aria-label', 'Ouvrir la source de ' + currentTrack.name + ' dans un nouvel onglet');
      } else {
        mpSource.hidden = true;
      }
    }
    updateProgressUI();
    updateBodyPlayerClasses();
  }
  function syncPlayingUI() {
    rowEls.forEach(function (row, id) {
      var isCurrent = !!(currentTrack && currentTrack.id === id);
      var playingNow = isCurrent && isPlaying;
      row.classList.toggle('is-playing', isCurrent);
      row.classList.toggle('is-paused', isCurrent && !isPlaying);
      var btn = $('.row-play', row);
      if (btn) {
        if (!isCurrent) btn.style.removeProperty('--progress');
        btn.setAttribute('aria-pressed', String(playingNow));
        btn.setAttribute('aria-label', playingNow ? 'Mettre en pause ' + trackById[id].name : (trackById[id].link ? 'Lire ' + trackById[id].name : 'Pas de lien — ouvrir la fiche de ' + trackById[id].name));
        setIcon(btn, playingNow ? 'pause' : 'play');
      }
    });
    eras.forEach(function (era) {
      var card = cardEls[era.slug];
      if (!card) return;
      var isEraCurrent = !!(currentTrack && currentTrack.eraSlug === era.slug);
      card.classList.toggle('is-playing', isEraCurrent);
      var cardBtn = $('.card-play', card);
      if (cardBtn) {
        if (!isEraCurrent) cardBtn.style.removeProperty('--progress');
        cardBtn.setAttribute('aria-pressed', String(isEraCurrent && isPlaying));
        setIcon(cardBtn, isEraCurrent && isPlaying ? 'pause' : 'play');
        cardBtn.setAttribute('aria-label', (isEraCurrent && isPlaying ? 'Mettre en pause' : 'Lire') + ' l\'ère ' + era.name);
      }
    });
  }
  function syncPlayerUI() {
    if (mpPlayBtn) {
      setIcon(mpPlayBtn, isPlaying ? 'pause' : 'play');
      var playLabel = 'Lire';
      if (isPlaying) playLabel = 'Mettre en pause';
      else if (currentTrack && (currentTrack.playMode === 'external' || isEngineFailed(currentTrack))) playLabel = 'Ouvrir la source externe';
      else if (currentTrack && currentTrack.playMode === 'none') playLabel = 'Aucun lien';
      mpPlayBtn.setAttribute('aria-label', playLabel);
      mpPlayBtn.setAttribute('aria-pressed', String(isPlaying));
    }
    if (mpPrevBtn) mpPrevBtn.disabled = linkCount === 0;
    if (mpNextBtn) mpNextBtn.disabled = linkCount === 0;
    var progress = getEngineProgress();
    if (mpSeek) mpSeek.disabled = !(progress && progress.canSeek);
    if (playAllBtn) {
      var hasLoadedAudio = !!(currentTrack && isInline(currentTrack) && !isEngineFailed(currentTrack));
      playAllBtn.setAttribute('aria-pressed', String(isPlaying));
      setIcon(playAllBtn, isPlaying ? 'pause' : 'play');
      if (playAllLabel) playAllLabel.textContent = isPlaying ? 'Pause' : (hasLoadedAudio ? 'Reprendre' : 'Écouter tout');
    }
    syncPlayingUI();
  }
  function getVisiblePlayableQueue(eraSlug) {
    var result = [];
    if (!erasHost) return result;
    $$('.era-rows .row', erasHost).forEach(function (row) {
      if (row.hidden) return;
      var track = trackById[row.getAttribute('data-id')];
      if (!track || !track.link) return;
      if (eraSlug && track.eraSlug !== eraSlug) return;
      result.push(track);
    });
    return result;
  }
  function queueForTrack(track) {
    var visible = getVisiblePlayableQueue();
    if (visible.indexOf(track) !== -1) return visible;
    var result = [track];
    eras.forEach(function (era) {
      if (era.slug !== track.eraSlug) return;
      era.tracks.forEach(function (item) {
        if (item.id !== track.id && item.link) result.push(item);
      });
    });
    return result;
  }
  function openExternal(track) {
    if (!track || !track.link) { toast('Aucun lien d’écoute pour ce morceau'); return; }
    markListened(track);
    try { window.open(track.link, '_blank', 'noopener'); } catch (err) { /* le lien direct reste dans le lecteur */ }
    if (currentTrack === track && track.playMode === 'external') toast('Source externe ouverte dans un nouvel onglet');
  }
  function selectTrack(track, opts) {
    opts = opts || {};
    var previous = currentTrack;
    var token = ++engineRequest;
    stopCurrentEngines(track.playMode);
    currentTrack = track;
    isPlaying = false;
    if (Array.isArray(opts.queue)) queue = opts.queue.slice();
    if (previous && previous.id !== track.id) stopProgressTimer();
    if (track.playMode !== 'youtube') {
      ++ytRequest;
      ytPendingAutoplay = false;
      ytBlocked = false;
      if (playerEmbed) playerEmbed.hidden = true;
    } else {
      ytBlocked = false;
    }
    updateMiniPlayer();
    updateBodyPlayerClasses();
    if (track.playMode === 'youtube') {
      loadYouTubeTrack(track, opts.autoplay !== false);
      if (opts.autoplay === false) syncPlayerUI();
    } else if (track.playMode === 'soundcloud') {
      loadSoundCloudTrack(track, opts.autoplay !== false, token);
    } else if (track.playMode === 'bandlab') {
      loadBandlabTrack(track, opts.autoplay !== false, token);
    } else {
      updateProgressUI();
      if (opts.autoplay !== false) {
        if (track.playMode === 'external') toast('Source externe : utilisez « Ouvrir la source ↗ »');
        else toast('Aucun lien d’écoute pour ce morceau');
      }
      syncPlayerUI();
    }
  }
  function togglePlay() {
    if (!currentTrack) { startPlayAll(); return; }
    if (currentTrack.playMode === 'external') { openExternal(currentTrack); return; }
    if (currentTrack.playMode === 'none') { toast('Aucun lien d’écoute pour ce morceau'); return; }
    if (currentTrack.playMode === 'youtube') {
      if (ytBlocked) { openExternal(currentTrack); return; }
      if (playerEmbed && playerEmbed.hidden) {
        playerEmbed.hidden = false;
        if (embedLabel) embedLabel.textContent = 'Aperçu YouTube · ' + currentTrack.name;
        updateBodyPlayerClasses();
      }
      if (!ytPlayer || !ytReady) {
        ytPendingAutoplay = true;
        if (!ytPlayer) loadYouTubeTrack(currentTrack, true);
        syncPlayerUI();
        return;
      }
      try {
        if (isPlaying) {
          ytPlayer.pauseVideo();
        } else if (ytCurrentVideoId !== currentTrack.ytId) {
          loadYouTubeTrack(currentTrack, true);
        } else {
          ytPlayer.playVideo();
        }
      } catch (err) { handleYtError(currentTrack, 'play'); }
      return;
    }
    if (currentTrack.playMode === 'soundcloud') {
      if (scFailed) { openExternal(currentTrack); return; }
      if (!scWidget) {
        scPendingPlay = true;
        if (scTrack !== currentTrack) loadSoundCloudTrack(currentTrack, true, engineRequest);
        return;
      }
      if (!scReady) { scPendingPlay = true; return; }
      try {
        if (isPlaying) scWidget.pause();
        else { scPendingPlay = true; scWidget.play(); }
      } catch (err) { handleSoundCloudError(currentTrack); }
      return;
    }
    if (currentTrack.playMode === 'bandlab') {
      if (blFailed) { openExternal(currentTrack); return; }
      if (blLoading || !blReady) { toast('Chargement du morceau…'); return; }
      if (isPlaying) {
        try { audioEl.pause(); } catch (err) { /* déjà arrêté */ }
      } else {
        playBandlab(currentTrack, engineRequest);
      }
    }
  }
  function playTrackFromUser(track, queueOverride) {
    if (!track) return;
    if (!track.link) {
      toast('Aucun lien d’écoute — fiche du morceau ouverte');
      openDrawer(track, null);
      return;
    }
    if (currentTrack && currentTrack.id === track.id) {
      togglePlay();
      return;
    }
    selectTrack(track, { queue: queueOverride || queueForTrack(track), autoplay: true });
  }
  function pickInline(list) {
    for (var i = 0; i < list.length; i++) if (isInline(list[i])) return list[i];
    return null;
  }
  function playEra(eraSlug) {
    var era = findEra(eraSlug);
    if (!era) return;
    if (currentTrack && currentTrack.eraSlug === eraSlug && isInline(currentTrack) && isCurrentEngineUsable()) {
      togglePlay();
      return;
    }
    var q = getVisiblePlayableQueue(eraSlug);
    if (!q.length) {
      var allLinked = era.tracks.filter(function (track) { return !!track.link; });
      if (!allLinked.length) { toast('Aucun morceau avec lien dans cette ère'); return; }
      var firstAll = pickInline(allLinked);
      if (firstAll) { selectTrack(firstAll, { queue: allLinked, autoplay: true }); return; }
      selectTrack(allLinked[0], { queue: allLinked, autoplay: false });
      openExternal(allLinked[0]);
      return;
    }
    var first = pickInline(q);
    if (first) { selectTrack(first, { queue: q, autoplay: true }); return; }
    selectTrack(q[0], { queue: q, autoplay: false });
    openExternal(q[0]);
  }
  function startPlayAll() {
    var q = getVisiblePlayableQueue();
    if (!q.length) { toast('Aucun morceau avec lien dans la sélection'); return; }
    var first = pickInline(q);
    if (first) { selectTrack(first, { queue: q, autoplay: true }); return; }
    selectTrack(q[0], { queue: q, autoplay: false });
    openExternal(q[0]);
  }
  function onPlayAllClick() {
    if (isPlaying) { togglePlay(); return; }
    if (currentTrack && isInline(currentTrack) && !isEngineFailed(currentTrack)) { togglePlay(); return; }
    startPlayAll();
  }
  function stepQueue(direction, auto) {
    if (!currentTrack) { startPlayAll(); return; }
    var q = queue.length ? queue : queueForTrack(currentTrack);
    if (!q.length) q = [currentTrack];
    var idx = -1;
    for (var i = 0; i < q.length; i++) if (q[i].id === currentTrack.id) { idx = i; break; }
    var start = idx === -1 ? (direction > 0 ? -1 : 0) : idx;
    var maxSteps = auto ? (idx === -1 ? q.length : q.length - 1) : q.length;
    for (var n = 1; n <= maxSteps; n++) {
      var pos = ((start + direction * n) % q.length + q.length) % q.length;
      var candidate = q[pos];
      if (!candidate || candidate.id === currentTrack.id) continue;
      if (auto && !isInline(candidate)) continue;
      selectTrack(candidate, { queue: q, autoplay: true });
      return;
    }
    if (auto) { isPlaying = false; stopProgressTimer(); updateProgressUI(); syncPlayerUI(); }
    else toast('Aucun autre morceau avec lien dans la file');
  }
  function handleTrackEnded() {
    if (queue.length > 1) stepQueue(1, true);
    else { isPlaying = false; updateProgressUI(); syncPlayerUI(); }
  }

  /* ---------- Suivre, partager, bibliothèque ---------- */
  var followBtn = $('[data-follow]');
  var shareBtn = $('[data-share]');
  function applyFollowUI() {
    if (!followBtn) return;
    var on = !!library.following;
    followBtn.setAttribute('aria-pressed', String(on));
    followBtn.classList.toggle('is-active', on);
    setIcon(followBtn, on ? 'check' : 'plus');
    var label = $('span', followBtn);
    if (label) label.textContent = on ? 'Suivi' : 'Suivre';
  }
  if (followBtn) followBtn.addEventListener('click', function () {
    library.following = !library.following;
    saveLibrary();
    applyFollowUI();
    toast(library.following ? 'Ajouté à votre bibliothèque' : 'Retiré de votre bibliothèque');
  });
  if (shareBtn) shareBtn.addEventListener('click', function () {
    var url = window.location.href;
    if (navigator.share) {
      navigator.share({ title: document.title, url: url }).catch(function (err) {
        if (!err || err.name !== 'AbortError') copyLink(url);
      });
      return;
    }
    copyLink(url);
  });
  var exportBtn = $('[data-export-library]');
  if (exportBtn) exportBtn.addEventListener('click', exportLibrary);

  /* ---------- Filtres, tri, navigation par ère ---------- */
  function bindFilterSelect(el, key) {
    if (!el) return;
    el.addEventListener('change', function () {
      state.filters[key] = el.value;
      applyFilters();
    });
  }
  bindFilterSelect(filterType, 'type');
  bindFilterSelect(filterSource, 'source');
  bindFilterSelect(filterYear, 'year');
  bindFilterSelect(filterAvail, 'avail');
  bindFilterSelect(filterProducer, 'producer');
  if (filterFavBtn) filterFavBtn.addEventListener('click', function () {
    state.filters.fav = !state.filters.fav;
    applyFilters();
  });
  if (filterResetBtn) filterResetBtn.addEventListener('click', function () {
    clearFilterState(true);
    toast('Filtres réinitialisés');
  });
  if (linkedToggle) linkedToggle.addEventListener('click', function () {
    state.filters.avail = state.filters.avail === 'linked' ? '' : 'linked';
    applyFilters();
    if (state.filters.avail === 'linked') {
      var count = $$('.era-rows .row', erasHost).filter(function (row) { return !row.hidden; }).length;
      toast(count ? 'Seuls les morceaux avec lien sont affichés (' + count + ')' : 'Aucun morceau avec lien dans la sélection');
    }
  });
  if (sortSelect) sortSelect.addEventListener('change', function () {
    state.sort = sortSelect.value;
    sortEraRows();
    syncPlayingUI();
  });
  if (pillsHost) pillsHost.addEventListener('click', function (event) {
    var pill = event.target.closest('[data-era-pill]');
    if (!pill) return;
    var slug = pill.getAttribute('data-era-pill');
    if (!slug) { clearFocus(); return; }
    if (state.focusedEra === slug) { scrollToEra(slug); return; }
    setFocusEra(slug);
  });
  if (focusToggle) focusToggle.addEventListener('click', function () {
    if (state.focusedEra) {
      clearFocus();
      $$('.era-block', erasHost).forEach(function (block) { block.open = true; });
      toast('Toutes les ères sont affichées');
      return;
    }
    var target = eras.filter(function (era) {
      var block = document.getElementById('era-' + era.slug);
      return block && !block.hidden;
    })[0] || eras[0];
    if (target) setFocusEra(target.slug);
  });
  function filterByProducer(key) {
    var stat = producerStats[key];
    if (!stat) return;
    state.query = '';
    if (searchInput) searchInput.value = '';
    state.filters = { type: '', source: '', year: '', avail: '', producer: key, fav: false };
    state.focusedEra = null;
    applyFilters();
    syncHash();
    scrollToTracklist();
    toast('Filtre producteur : ' + stat.name);
  }
  function filterByCollab(name) {
    state.filters = { type: '', source: '', year: '', avail: '', producer: '', fav: false };
    state.focusedEra = null;
    state.query = name;
    if (searchInput) searchInput.value = name;
    applyFilters();
    syncHash();
    scrollToTracklist();
    toast('Recherche : ' + name);
  }

  /* ---------- Tracklist : lecture et fiche ---------- */
  if (erasHost) {
    erasHost.addEventListener('click', function (event) {
      var more = event.target.closest('[data-open-track]');
      if (more) {
        var moreRow = more.closest('.row');
        var moreTrack = moreRow ? trackById[moreRow.getAttribute('data-id')] : null;
        if (moreTrack) openDrawer(moreTrack, more);
        return;
      }
      var trigger = event.target.closest('.row-play, .row-main');
      if (!trigger) return;
      var row = trigger.closest('.row');
      var track = row ? trackById[row.getAttribute('data-id')] : null;
      if (track) playTrackFromUser(track);
    });
    erasHost.addEventListener('contextmenu', function (event) {
      var row = event.target.closest('.row');
      if (!row) return;
      var track = trackById[row.getAttribute('data-id')];
      if (!track) return;
      event.preventDefault();
      openDrawer(track, $('.row-more', row));
    });
  }
  if (cardsHost) cardsHost.addEventListener('click', function (event) {
    var playBtn = event.target.closest('.card-play');
    if (playBtn) {
      event.stopPropagation();
      var playCard = playBtn.closest('.card');
      if (playCard) playEra(playCard.getAttribute('data-era'));
      return;
    }
    var openEl = event.target.closest('.card-art, [data-card-open]');
    if (!openEl) return;
    var card = openEl.closest('.card');
    if (card) setFocusEra(card.getAttribute('data-era'));
  });
  if (latestHost) latestHost.addEventListener('click', function (event) {
    var btn = event.target.closest('[data-latest-id]');
    if (!btn) return;
    var track = trackById[btn.getAttribute('data-latest-id')];
    if (track) playTrackFromUser(track, queueForTrack(track));
  });
  if (producersHost) producersHost.addEventListener('click', function (event) {
    var btn = event.target.closest('[data-producer-filter]');
    if (btn) filterByProducer(btn.getAttribute('data-producer-filter'));
  });
  if (collabsHost) collabsHost.addEventListener('click', function (event) {
    var btn = event.target.closest('[data-collab-filter]');
    if (btn) filterByCollab(btn.getAttribute('data-collab-filter'));
  });

  /* ---------- Tiroir : actions ---------- */
  if (drawerBody) drawerBody.addEventListener('click', function (event) {
    var track = drawerTrack;
    if (!track) return;
    if (event.target.closest('[data-drawer-play]')) {
      closeDrawer({ noFocus: true });
      playTrackFromUser(track, queueForTrack(track));
      return;
    }
    if (event.target.closest('[data-drawer-fav]')) {
      toggleFavorite(track);
      return;
    }
    if (event.target.closest('[data-drawer-copy]')) {
      copyLink(baseUrl() + '#track-' + track.id, 'Lien du morceau copié');
    }
  });
  var drawerCloseBtn = $('[data-drawer-close]');
  if (drawerCloseBtn) drawerCloseBtn.addEventListener('click', function () { closeDrawer(); });
  if (drawerBackdrop) drawerBackdrop.addEventListener('click', function () { closeDrawer(); });

  /* ---------- Mini-lecteur : contrôles ---------- */
  if (playAllBtn) playAllBtn.addEventListener('click', onPlayAllClick);
  if (mpPlayBtn) mpPlayBtn.addEventListener('click', togglePlay);
  if (mpPrevBtn) mpPrevBtn.addEventListener('click', function () { stepQueue(-1, false); });
  if (mpNextBtn) mpNextBtn.addEventListener('click', function () { stepQueue(1, false); });
  if (mpSource) mpSource.addEventListener('click', function () { if (currentTrack) markListened(currentTrack); });
  if (embedCloseBtn) embedCloseBtn.addEventListener('click', function () {
    if (ytPlayer && ytReady && isPlaying) { try { ytPlayer.pauseVideo(); } catch (err) { /* rien */ } }
    if (playerEmbed) playerEmbed.hidden = true;
    updateBodyPlayerClasses();
    syncPlayerUI();
  });
  if (mpSeek) {
    mpSeek.addEventListener('input', function () {
      var progress = getEngineProgress();
      if (!(progress && progress.canSeek)) return;
      var value = Number(mpSeek.value) || 0;
      var max = Number(mpSeek.max) || 0;
      if (mpCurrent) mpCurrent.textContent = formatTime(value);
      setProgressBar(value, max);
    });
    mpSeek.addEventListener('change', function () {
      var progress = getEngineProgress();
      if (!(progress && progress.canSeek) || !currentTrack) return;
      var value = Number(mpSeek.value) || 0;
      if (currentTrack.playMode === 'youtube') {
        try { ytPlayer.seekTo(value, true); } catch (err) { /* seek ignoré */ }
      } else if (currentTrack.playMode === 'soundcloud') {
        scPosition = value;
        try { scWidget.seekTo(Math.round(value * 1000)); } catch (err) { /* seek ignoré */ }
        updateProgressUI();
      } else if (currentTrack.playMode === 'bandlab') {
        try { audioEl.currentTime = value; } catch (err) { /* seek ignoré */ }
        updateProgressUI();
      }
    });
  }

  /* ---------- Recherche instantanée & panneau filtres ---------- */
  var searchToggle = $('[data-search-toggle]');
  var searchPanel = $('#search-panel');
  var menuToggle = $('[data-menu-toggle]');
  var mobileNav = $('#mobile-nav');

  function setSearchOpen(open) {
    if (!searchPanel || !searchToggle) return;
    searchPanel.hidden = !open;
    searchToggle.setAttribute('aria-expanded', String(open));
    searchToggle.setAttribute('aria-label', open ? 'Fermer la recherche' : 'Rechercher');
  }
  function clearQuery() {
    state.query = '';
    if (searchInput) searchInput.value = '';
    applyFilters();
  }
  function closeSearch(clear) {
    if (!searchPanel || searchPanel.hidden) return;
    if (clear) clearQuery();
    setSearchOpen(false);
  }
  function closeMenu() {
    if (!mobileNav || !menuToggle || mobileNav.hidden) return;
    mobileNav.hidden = true;
    menuToggle.setAttribute('aria-expanded', 'false');
    menuToggle.setAttribute('aria-label', 'Ouvrir le menu');
    setIcon(menuToggle, 'menu');
  }
  if (searchToggle && searchPanel && searchInput) {
    searchToggle.addEventListener('click', function () {
      var open = searchPanel.hidden;
      if (open) {
        closeMenu();
        setSearchOpen(true);
        searchInput.focus();
      } else {
        closeSearch(true);
      }
    });
    searchInput.addEventListener('input', function () {
      state.query = searchInput.value;
      applyFilters();
    });
    if (searchClear) searchClear.addEventListener('click', function () {
      clearQuery();
      searchInput.focus();
    });
  }
  if (menuToggle && mobileNav) {
    menuToggle.addEventListener('click', function () {
      if (mobileNav.hidden) {
        closeSearch(true);
        mobileNav.hidden = false;
        menuToggle.setAttribute('aria-expanded', 'true');
        menuToggle.setAttribute('aria-label', 'Fermer le menu');
        setIcon(menuToggle, 'x');
      } else {
        closeMenu();
      }
    });
    $$('a', mobileNav).forEach(function (link) {
      link.addEventListener('click', closeMenu);
    });
    document.addEventListener('click', function (event) {
      if (mobileNav.hidden) return;
      if (event.target.closest('#mobile-nav') || event.target.closest('[data-menu-toggle]')) return;
      closeMenu();
    });
    window.addEventListener('resize', function () {
      if (window.innerWidth >= 768) closeMenu();
    });
  }
  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape') {
      if (drawerEl && !drawerEl.hidden) { closeDrawer(); return; }
      if (searchPanel && !searchPanel.hidden) {
        closeSearch(true);
        if (searchToggle) searchToggle.focus();
      } else if (mobileNav && !mobileNav.hidden) {
        closeMenu();
        if (menuToggle) menuToggle.focus();
      }
      return;
    }
    if (event.key === 'Tab' && drawerEl && !drawerEl.hidden) {
      var focusables = $$('button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])', drawerEl)
        .filter(function (el) { return el.offsetParent !== null; });
      if (!focusables.length) return;
      var first = focusables[0];
      var last = focusables[focusables.length - 1];
      var active = document.activeElement;
      if (event.shiftKey && (active === first || !drawerEl.contains(active))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (active === last || !drawerEl.contains(active))) {
        event.preventDefault();
        first.focus();
      }
    }
  });

  /* ---------- Ancres URL (#era-slug, #track-id) ---------- */
  function applyLocationHash(rawHash, initial) {
    var raw = String(rawHash || '').replace(/^#/, '');
    try { raw = decodeURIComponent(raw); } catch (err) { /* hash brut */ }
    if (raw.indexOf('era-') === 0) {
      var slug = raw.slice(4);
      var era = findEra(slug) || findEra(slugify(slug));
      if (!era) return false;
      if (drawerTrack) closeDrawer({ keepHash: true, noFocus: true });
      state.focusedEra = era.slug;
      applyFilters();
      syncHash();
      scrollToEra(era.slug, !!initial);
      return true;
    }
    if (raw.indexOf('track-') === 0) {
      var track = trackById[raw.slice(6)];
      if (!track) return false;
      state.focusedEra = track.eraSlug;
      applyFilters();
      openDrawer(track, null, { focus: false });
      scrollToEra(track.eraSlug, true);
      return true;
    }
    return false;
  }
  window.addEventListener('hashchange', function () {
    var raw = window.location.hash.replace(/^#/, '');
    if (!raw) {
      if (drawerTrack) closeDrawer({ keepHash: true, noFocus: true });
      if (state.focusedEra) { state.focusedEra = null; applyFilters(); }
      return;
    }
    if (raw.indexOf('era-') === 0 || raw.indexOf('track-') === 0) {
      if (!applyLocationHash(window.location.hash, false)) return;
      return;
    }
    if (drawerTrack) closeDrawer({ keepHash: true, noFocus: true });
    if (state.focusedEra) { state.focusedEra = null; applyFilters(); }
  });

  /* ---------- Ombre de la topbar au défilement ---------- */
  var topbar = $('.topbar');
  function updateTopbar() {
    if (topbar) topbar.classList.toggle('is-scrolled', window.scrollY > 4);
  }
  window.addEventListener('scroll', updateTopbar, { passive: true });

  /* ---------- Initialisation ---------- */
  populateFilterOptions();
  renderTracklist();
  renderCards();
  renderEraPills();
  renderDiscovery();
  setStat('tracks', tracks.length);
  setStat('eras', eras.length);
  setStat('links', linkCount);
  $$('[data-year]').forEach(function (el) { el.textContent = String(new Date().getFullYear()); });
  if (tracksCount) {
    tracksCount.dataset.default = tracks.length + ' ' + plural(tracks.length, 'morceau', 'morceaux');
    tracksCount.textContent = tracksCount.dataset.default;
  }
  var latestEra = eras[eras.length - 1];
  var heroCover = $('.hero-cover');
  if (heroCover && latestEra && latestEra.cover) {
    heroCover.classList.add('has-cover');
    heroCover.style.setProperty('--cover', 'url("' + latestEra.cover + '")');
    var caption = $('.hero-cover-caption');
    if (caption) caption.textContent = latestEra.name;
  }
  applyFollowUI();
  updateLibrarySummary();
  syncFilterControls();
  syncFocusControls();
  applyFilters();
  syncPlayerUI();
  if (!applyLocationHash(window.location.hash, true)) {
    var initialHash = window.location.hash.slice(1);
    if (initialHash) {
      var initialTarget = document.getElementById(initialHash);
      if (initialTarget) initialTarget.scrollIntoView();
    }
  }
  updateTopbar();
})();

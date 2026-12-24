(function (root) {
  'use strict';

  var BWO = root.BWO = root.BWO || {};
  var catalog = BWO.catalog;
  var library = BWO.library;
  var i18n = BWO.i18n;
  var t = i18n.t;

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function setIcon(host, name) {
    var use = host && host.querySelector('use');
    if (use) use.setAttribute('href', '#i-' + name);
  }
  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }
  function coverStyle(cover) {
    return cover ? ' style="--cover:url(\'' + esc(cover) + '\')"' : '';
  }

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

  function chipHtml(track) {
    var html = '';
    var typeClass = (track.type === 'Demo' || track.type === 'Open verse')
      ? 'chip chip-quiet'
      : (track.type === 'Single' ? 'chip chip-accent' : 'chip');
    if (track.type) html += '<span class="' + typeClass + '">' + esc(track.type) + '</span>';
    if (track.lost) html += '<span class="chip chip-lost">' + esc(t('Lost media')) + '</span>';
    if (catalog.isInline(track)) html += '<span class="chip chip-preview" title="' + esc(t('{source} · lecture intégrée', { source: track.source })) + '">' + esc(t('Aperçu dispo')) + '</span>';
    else if (track.playMode === 'external') html += '<span class="chip chip-external" title="' + esc(t('{source} · source externe', { source: track.source })) + '">' + esc(t('Externe ↗')) + '</span>';
    else html += '<span class="chip chip-quiet">' + esc(t('Sans lien')) + '</span>';
    return html;
  }
  function rowMetaHtml(track) {
    var parts = [];
    if (track.producerLabel) parts.push('<span class="row-prod">Prod. ' + esc(track.producerLabel) + '</span>');
    if (track.date.exact) {
      if (parts.length) parts.push('<span class="row-dot" aria-hidden="true">·</span>');
      parts.push('<span class="row-date">' + esc(track.date.label) + '</span>');
    } else if (!track.producerLabel) {
      parts.push('<span class="row-date">' + (track.lost ? esc(t('Lost media')) : esc(t('Année {year}', { year: track.year }))) + '</span>');
    }
    return parts.join('');
  }
  function renderTracklist() {
    if (!erasHost) return;
    erasHost.innerHTML = catalog.eras.map(function (era) {
      var pad = catalog.pad2(era.tracks.length);
      var coverClass = era.cover ? ' has-cover' : '';
      var yearsLabel = era.yearStart ? (era.yearStart === era.yearEnd ? era.yearStart : era.yearStart + '–' + era.yearEnd) : '—';
      var rowsHtml = era.tracks.map(function (track) {
        var hasLink = !!track.link;
        var dot = '';
        if (hasLink) {
          dot = '<span class="avail-dot ' + (catalog.isInline(track) ? 'is-preview' : 'is-external') + '" title="' + esc(catalog.isInline(track) ? t('Lecture intégrée disponible') : t('Source externe disponible')) + '"></span>';
        }
        var mainLabel = hasLink ? t('Lire {name} — {era}', { name: track.name, era: era.name }) : t('Ouvrir la fiche de {name}', { name: track.name });
        return '<div class="row" data-id="' + esc(track.id) + '">' +
          '<button class="row-play" type="button" aria-pressed="false" aria-label="' + esc(hasLink ? t('Lire {name}', { name: track.name }) : t('Pas de lien — ouvrir la fiche de {name}', { name: track.name })) + '">' +
            '<svg class="icon" aria-hidden="true"><use href="#i-play"/></svg></button>' +
          '<span class="row-art' + coverClass + '" aria-hidden="true"' + coverStyle(era.cover) + '>' +
            '<span class="row-marks">' + library.marksHtml(track) + '</span>' + dot +
          '</span>' +
          '<button class="row-main" type="button" aria-label="' + esc(mainLabel) + '">' +
            '<span class="row-title">' + esc(track.name) + '</span>' +
            '<span class="row-sub">' + rowMetaHtml(track) + '</span>' +
          '</button>' +
          '<span class="row-chips">' + chipHtml(track) + '</span>' +
          '<span class="row-duration">' + esc(track.year) + '</span>' +
          '<button class="row-more" type="button" data-open-track aria-label="' + esc(t('Fiche du morceau : {name}', { name: track.name })) + '" aria-haspopup="dialog">' +
            '<svg class="icon" aria-hidden="true"><use href="#i-info"/></svg></button>' +
        '</div>';
      }).join('');
      return '<details class="era-block" id="era-' + esc(era.slug) + '" data-era="' + esc(era.slug) + '" data-era-name="' + esc(era.name) + '">' +
        '<summary class="era-head">' +
          '<h3>' + esc(era.name) + '</h3>' +
          '<span class="era-count" data-total="' + pad + '">' + pad + '</span>' +
          '<span class="era-facts">' +
            '<span class="era-fact">' + esc(yearsLabel) + '</span>' +
            '<span class="era-fact era-fact-kind">' + esc(i18n.t(era.kind)) + '</span>' +
            '<span class="era-fact era-fact-links">' + era.links + '/' + era.tracks.length + ' ' + i18n.plural(era.links, 'lien', 'liens') + '</span>' +
          '</span>' +
          '<span class="era-toggle-icon" aria-hidden="true"><svg class="icon"><use href="#i-chevron"/></svg></span>' +
        '</summary>' +
        '<p class="era-summary">' + esc(era.summary) + '</p>' +
        '<div class="era-rows">' + rowsHtml + '</div>' +
      '</details>';
    }).join('');

    rowEls.clear();
    catalog.eras.forEach(function (era) {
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
    var latestEras = catalog.eras.slice(-8).reverse();
    cardsHost.innerHTML = latestEras.map(function (era, cardIndex) {
      var count = era.tracks.length;
      var no = catalog.pad2(cardIndex + 1);
      return '<article class="card" data-era="' + esc(era.slug) + '">' +
        '<div class="card-art' + (era.cover ? ' has-cover' : '') + '"' + coverStyle(era.cover) + '>' +
          '<span class="art-no" aria-hidden="true">' + no + '</span>' +
          '<button class="card-play" type="button" aria-pressed="false" aria-label="' + esc(t("Lire l'ère {name} ({no})", { name: era.name, no: no })) + '">' +
            '<svg class="icon" aria-hidden="true"><use href="#i-play"/></svg></button>' +
        '</div>' +
        '<div class="card-text">' +
          '<button class="card-title" type="button" data-card-open="' + esc(era.slug) + '" title="' + esc(t("Voir l'ère {name}", { name: era.name })) + '">' + esc(era.name) + '</button>' +
          '<div class="card-sub">' + esc(i18n.t(era.kind)) + ' · ' + count + ' ' + i18n.plural(count, 'titre', 'titres') + '</div>' +
        '</div>' +
      '</article>';
    }).join('');
    Object.keys(cardEls).forEach(function (key) { delete cardEls[key]; });
    latestEras.forEach(function (era) {
      var el = $('.card[data-era="' + era.slug + '"]', cardsHost);
      if (el) cardEls[era.slug] = el;
    });
    var cardsCountEl = $('[data-count="cards"]');
    if (cardsCountEl && latestEras.length) {
      cardsCountEl.dataset.default = latestEras.length + ' ' + i18n.plural(latestEras.length, 'élément', 'éléments');
      cardsCountEl.textContent = cardsCountEl.dataset.default;
    }
  }

  function renderEraPills() {
    if (!pillsHost) return;
    var html = '<button class="era-pill" type="button" data-era-pill="" aria-pressed="true">' +
      '<span>' + esc(t('Toutes')) + '</span><span class="era-pill-count" data-total="' + catalog.tracks.length + '">' + catalog.tracks.length + '</span></button>';
    catalog.eras.forEach(function (era) {
      html += '<button class="era-pill" type="button" data-era-pill="' + esc(era.slug) + '" aria-pressed="false">' +
        '<span>' + esc(era.name) + '</span><span class="era-pill-count" data-total="' + era.tracks.length + '">' + era.tracks.length + '</span></button>';
    });
    pillsHost.innerHTML = html;
  }

  function renderDiscovery() {
    if (latestHost) {
      var latest = catalog.tracks.filter(function (track) { return track.date.exact; })
        .slice()
        .sort(function (a, b) { return (b.date.timestamp - a.date.timestamp) || (b.eraIndex - a.eraIndex) || (b.indexInEra - a.indexInEra); })
        .slice(0, 8);
      latestHost.innerHTML = latest.map(function (track, index) {
        var sub = track.eraName + (track.producerLabel ? ' · Prod. ' + track.producerLabel : '');
        return '<li><button class="latest-item" type="button" data-latest-id="' + esc(track.id) + '">' +
          '<span class="latest-no">' + catalog.pad2(index + 1) + '</span>' +
          '<span class="latest-text"><span class="latest-title">' + esc(track.name) + '</span>' +
          '<span class="latest-sub">' + esc(sub) + '</span></span>' +
          '<span class="latest-date">' + esc(track.date.label) + '</span>' +
        '</button></li>';
      }).join('');
    }
    if (producersHost) {
      var topProducers = Object.keys(catalog.producerStats).map(function (key) { return catalog.producerStats[key]; })
        .sort(function (a, b) { return (b.count - a.count) || a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' }); })
        .slice(0, 7);
      producersHost.innerHTML = topProducers.map(function (producer, index) {
        return '<li><button class="rank-item" type="button" data-producer-filter="' + esc(producer.key) + '" title="' + esc(t('Filtrer les morceaux produits par {name}', { name: producer.name })) + '">' +
          '<span class="rank-no">' + catalog.pad2(index + 1) + '</span>' +
          '<span class="rank-text"><span class="rank-name">' + esc(producer.name) + '</span></span>' +
          '<span class="rank-count">' + producer.count + '</span>' +
        '</button></li>';
      }).join('');
    }
    if (collabsHost) {
      var topCollabs = Object.keys(catalog.collabStats).map(function (key) { return catalog.collabStats[key]; })
        .sort(function (a, b) { return (b.count - a.count) || a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' }); })
        .slice(0, 7);
      collabsHost.innerHTML = topCollabs.map(function (collab, index) {
        return '<li><button class="rank-item" type="button" data-collab-filter="' + esc(collab.name) + '" title="' + esc(t('Rechercher les morceaux avec {name}', { name: collab.name })) + '">' +
          '<span class="rank-no">' + catalog.pad2(index + 1) + '</span>' +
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
    toast(t(ok ? 'Lien copié dans le presse-papiers' : 'Copiez le lien depuis la barre d’adresse'));
  }
  function copyLink(url, message) {
    var done = function () { toast(message || t('Lien copié dans le presse-papiers')); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(done).catch(function () { fallbackCopy(url); });
      return;
    }
    fallbackCopy(url);
  }

  /* ---------- Tiroir « Fiche morceau » ---------- */
  var drawerEl = $('#track-drawer');
  var drawerBackdrop = $('#drawer-backdrop');
  var drawerBody = $('#drawer-body');
  var drawerTrack = null;
  var drawerOpener = null;

  function factsHtml(track) {
    var dateLabel = track.date.exact ? track.date.label : (track.year || t('Inconnue'));
    var sourceLabel = track.playMode === 'youtube'
      ? t('YouTube · aperçu intégré')
      : (track.playMode === 'soundcloud' || track.playMode === 'bandlab'
        ? track.source + ' · ' + t('lecture en arrière-plan')
        : (track.playMode === 'external' ? track.source + ' · ' + t('externe') : t('Sans lien')));
    var statusLabel = track.lost ? t('Lost media') : (track.link ? t('Disponible') : t('Sans lien'));
    var facts = [
      [t('Ère'), track.eraName + ' · ' + i18n.t(track.era.kind)],
      [t('Sortie'), dateLabel],
      [t('Producteur'), track.producerLabel || t('Non renseigné')],
      [t('Source'), sourceLabel],
      [t('Collaborateurs'), track.collabs.length ? track.collabs.join(', ') : '—'],
      [t('Statut'), statusLabel]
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
        esc(catalog.isInline(track) ? t('Lire dans le lecteur') : t('Charger dans le lecteur')) + '</span></button>';
      actions += '<a class="btn" href="' + esc(track.link) + '" target="_blank" rel="noopener">' +
        '<svg class="icon" aria-hidden="true"><use href="#i-external"/></svg><span>' + esc(t('Ouvrir la source ↗')) + '</span></a>';
    }
    var isFav = library.favSet.has(track.id);
    actions += '<button class="btn' + (isFav ? ' is-fav' : '') + '" type="button" data-drawer-fav aria-pressed="' + String(isFav) + '">' +
      '<svg class="icon" aria-hidden="true"><use href="#i-heart"/></svg><span>' + esc(isFav ? t('Retirer des favoris') : t('Ajouter aux favoris')) + '</span></button>';
    actions += '<button class="btn" type="button" data-drawer-copy>' +
      '<svg class="icon" aria-hidden="true"><use href="#i-copy"/></svg><span>' + esc(t('Copier le lien du morceau')) + '</span></button>';
    var notes = track.bodyNotes || t(track.lost ? 'Aucune note complémentaire : ce morceau est référencé comme lost media.' : 'Aucune note.');
    drawerBody.innerHTML =
      '<div class="drawer-cover' + (era.cover ? ' has-cover' : '') + '"' + coverStyle(era.cover) + '>' +
        '<span class="drawer-kicker">' + esc(era.name) + ' · ' + esc(i18n.t(era.kind)) + '</span>' +
        '<h3 id="drawer-title">' + esc(track.name) + '</h3>' +
        '<div class="drawer-badges">' + badges +
          (library.listenedSet.has(track.id) ? '<span class="chip chip-preview">' + esc(t('Déjà écouté')) + '</span>' : '') +
        '</div>' +
      '</div>' +
      '<div class="drawer-content">' +
        factsHtml(track) +
        '<section class="drawer-notes"><h4>' + esc(t('Notes complètes')) + '</h4><p>' + esc(notes) + '</p></section>' +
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
    if (!opts.keepHash) BWO.navigation.syncHash();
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
    if (!opts.keepHash) BWO.navigation.syncHash();
    if (!opts.noFocus && opener && document.contains(opener)) {
      try { opener.focus({ preventScroll: true }); } catch (err) { opener.focus(); }
    }
  }

  /* ---------- Bibliothèque : favoris & écoutes (interface) ---------- */
  var followBtn = $('[data-follow]');
  function applyFollowUI() {
    if (!followBtn) return;
    var on = !!library.data.following;
    followBtn.setAttribute('aria-pressed', String(on));
    followBtn.classList.toggle('is-active', on);
    setIcon(followBtn, on ? 'check' : 'plus');
    var label = $('span', followBtn);
    if (label) label.textContent = t(on ? 'Suivi' : 'Suivre');
  }
  function toggleFavorite(track) {
    if (!track) return;
    var on = !library.favSet.has(track.id);
    if (on) library.favSet.add(track.id); else library.favSet.delete(track.id);
    library.save();
    updateTrackMarks(track);
    if (drawerTrack === track && drawerBody) {
      var btn = $('[data-drawer-fav]', drawerBody);
      if (btn) {
        btn.classList.toggle('is-fav', on);
        btn.setAttribute('aria-pressed', String(on));
        var span = $('span', btn);
        if (span) span.textContent = t(on ? 'Retirer des favoris' : 'Ajouter aux favoris');
      }
    }
    if (BWO.filters.state.filters.fav) BWO.filters.applyFilters();
    toast(t(on ? 'Ajouté aux favoris' : 'Retiré des favoris'));
  }
  function markListened(track) {
    if (!track) return;
    var isNew = !library.listenedSet.has(track.id);
    library.listenedSet.add(track.id);
    library.data.history = [track.id].concat(library.data.history.filter(function (id) { return id !== track.id; })).slice(0, 60);
    library.save();
    updateTrackMarks(track);
    if (isNew && drawerTrack === track && drawerBody) {
      var badges = $('.drawer-badges', drawerBody);
      if (badges && !$('.chip-preview', badges)) {
        var mark = document.createElement('span');
        mark.className = 'chip chip-preview';
        mark.textContent = t('Déjà écouté');
        badges.appendChild(mark);
      }
    }
  }
  function updateTrackMarks(track) {
    if (!track) return;
    var row = rowEls.get(track.id);
    if (!row) return;
    var marks = $('.row-marks', row);
    if (marks) marks.innerHTML = library.marksHtml(track);
    row.classList.toggle('is-fav', library.favSet.has(track.id));
    row.classList.toggle('is-listened', library.listenedSet.has(track.id));
  }
  function refreshAllMarks() {
    catalog.tracks.forEach(function (track) { updateTrackMarks(track); });
    if (drawerTrack && drawerBody) {
      var btn = $('[data-drawer-fav]', drawerBody);
      var on = library.favSet.has(drawerTrack.id);
      if (btn) {
        btn.classList.toggle('is-fav', on);
        btn.setAttribute('aria-pressed', String(on));
        var span = $('span', btn);
        if (span) span.textContent = t(on ? 'Retirer des favoris' : 'Ajouter aux favoris');
      }
    }
  }

  /* ---------- Événements interface ---------- */
  function bindEvents() {
    if (erasHost) {
      erasHost.addEventListener('click', function (event) {
        var more = event.target.closest('[data-open-track]');
        if (more) {
          var moreRow = more.closest('.row');
          var moreTrack = moreRow ? catalog.trackById[moreRow.getAttribute('data-id')] : null;
          if (moreTrack) openDrawer(moreTrack, more);
          return;
        }
        var trigger = event.target.closest('.row-play, .row-main');
        if (!trigger) return;
        var row = trigger.closest('.row');
        var track = row ? catalog.trackById[row.getAttribute('data-id')] : null;
        if (track) BWO.player.playTrackFromUser(track);
      });
      erasHost.addEventListener('contextmenu', function (event) {
        var row = event.target.closest('.row');
        if (!row) return;
        var track = catalog.trackById[row.getAttribute('data-id')];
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
        if (playCard) BWO.player.playEra(playCard.getAttribute('data-era'));
        return;
      }
      var openEl = event.target.closest('.card-art, [data-card-open]');
      if (!openEl) return;
      var card = openEl.closest('.card');
      if (card) BWO.filters.setFocusEra(card.getAttribute('data-era'));
    });
    if (latestHost) latestHost.addEventListener('click', function (event) {
      var btn = event.target.closest('[data-latest-id]');
      if (!btn) return;
      var track = catalog.trackById[btn.getAttribute('data-latest-id')];
      if (track) BWO.player.playTrackFromUser(track, BWO.player.queueForTrack(track));
    });
    if (drawerBody) drawerBody.addEventListener('click', function (event) {
      var track = drawerTrack;
      if (!track) return;
      if (event.target.closest('[data-drawer-play]')) {
        closeDrawer({ noFocus: true });
        BWO.player.playTrackFromUser(track, BWO.player.queueForTrack(track));
        return;
      }
      if (event.target.closest('[data-drawer-fav]')) {
        toggleFavorite(track);
        return;
      }
      if (event.target.closest('[data-drawer-copy]')) {
        copyLink(BWO.navigation.baseUrl() + '#track-' + track.id, t('Lien du morceau copié'));
      }
    });
    var drawerCloseBtn = $('[data-drawer-close]');
    if (drawerCloseBtn) drawerCloseBtn.addEventListener('click', function () { closeDrawer(); });
    if (drawerBackdrop) drawerBackdrop.addEventListener('click', function () { closeDrawer(); });
  }

  var api = {
    $: $,
    $$: $$,
    setIcon: setIcon,
    esc: esc,
    coverStyle: coverStyle,
    toast: toast,
    fallbackCopy: fallbackCopy,
    copyLink: copyLink,
    rowEls: rowEls,
    rowHosts: rowHosts,
    cardEls: cardEls,
    erasHost: erasHost,
    cardsHost: cardsHost,
    pillsHost: pillsHost,
    latestHost: latestHost,
    producersHost: producersHost,
    collabsHost: collabsHost,
    drawerEl: drawerEl,
    drawerBody: drawerBody,
    renderTracklist: renderTracklist,
    renderCards: renderCards,
    renderEraPills: renderEraPills,
    renderDiscovery: renderDiscovery,
    renderDrawer: renderDrawer,
    setStat: setStat,
    openDrawer: openDrawer,
    closeDrawer: closeDrawer,
    getDrawerTrack: function () { return drawerTrack; },
    applyFollowUI: applyFollowUI,
    toggleFavorite: toggleFavorite,
    markListened: markListened,
    updateTrackMarks: updateTrackMarks,
    refreshAllMarks: refreshAllMarks,
    bindEvents: bindEvents
  };

  BWO.interface = api;
})(window);

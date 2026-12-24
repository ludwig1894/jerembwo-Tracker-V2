(function (root) {
  'use strict';

  var BWO = root.BWO = root.BWO || {};
  var catalog = BWO.catalog;
  var library = BWO.library;
  var i18n = BWO.i18n;
  var t = i18n.t;

  var state = {
    query: '',
    filters: { type: '', source: '', year: '', avail: '', producer: '', fav: false },
    sort: 'sheet',
    focusedEra: null
  };
  var searchInput = document.getElementById('search-input');
  var searchClear = document.querySelector('[data-search-clear]');
  var searchStatus = document.getElementById('search-status');
  var filterType = document.getElementById('filter-type');
  var filterSource = document.getElementById('filter-source');
  var filterYear = document.getElementById('filter-year');
  var filterAvail = document.getElementById('filter-avail');
  var filterProducer = document.getElementById('filter-producer');
  var filterFavBtn = document.getElementById('filter-fav');
  var filterResetBtn = document.getElementById('filter-reset');
  var linkedToggle = document.querySelector('[data-linked-only]');
  var linkedCountEl = document.querySelector('[data-linked-count]');
  var sortSelect = document.getElementById('sort-select');
  var focusToggle = document.querySelector('[data-focus-toggle]');
  var focusLabel = document.querySelector('[data-focus-label]');
  var tracksCount = document.querySelector('[data-count="tracks"]');
  var tracksEmpty = document.querySelector('[data-empty="tracks"]');

  function populateFilterOptions() {
    var typeOrder = ['Single', 'Album Track', 'Remix', 'Feature', 'Demo', 'Open verse'];
    var presentTypes = {};
    var years = {};
    catalog.tracks.forEach(function (track) {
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
      Object.keys(catalog.producerStats).map(function (key) { return catalog.producerStats[key]; })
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
    if (f.fav && !library.favSet.has(track.id)) return false;
    if (query && track.search.indexOf(query) === -1) return false;
    return true;
  }
  function syncFocusControls() {
    var focused = state.focusedEra;
    var pillsHost = BWO.interface.pillsHost;
    if (focusToggle) focusToggle.setAttribute('aria-pressed', String(!!focused));
    if (focusLabel) focusLabel.textContent = t(focused ? 'Tout déplier' : 'Focus');
    BWO.interface.$$('.era-pill', pillsHost).forEach(function (pill) {
      var slug = pill.getAttribute('data-era-pill');
      var active = slug ? slug === focused : !focused;
      pill.classList.toggle('is-active', active);
      pill.setAttribute('aria-pressed', String(active));
    });
  }
  function applyFilters() {
    var query = catalog.normalize(state.query);
    var active = hasActiveFilters();
    var focused = state.focusedEra;
    var eras = catalog.eras;
    var rowEls = BWO.interface.rowEls;
    var pillsHost = BWO.interface.pillsHost;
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
        var badge = BWO.interface.$('.era-count', block);
        if (badge) badge.textContent = active ? catalog.pad2(count) : (badge.dataset.total || '00');
      }
    });

    BWO.interface.$$('.era-pill', pillsHost).forEach(function (pill) {
      var slug = pill.getAttribute('data-era-pill');
      var countEl = BWO.interface.$('.era-pill-count', pill);
      if (!countEl) return;
      var total = countEl.dataset.total || '0';
      if (!slug) countEl.textContent = active ? String(rowVisible) : total;
      else countEl.textContent = active ? String(eraCounts[slug] || 0) : total;
      pill.classList.toggle('is-empty', active && slug && !eraCounts[slug]);
    });

    if (tracksCount) {
      if (active) tracksCount.textContent = rowVisible + ' ' + i18n.plural(rowVisible, 'résultat', 'résultats');
      else if (focused) tracksCount.textContent = rowVisible + ' ' + i18n.plural(rowVisible, 'morceau', 'morceaux');
      else tracksCount.textContent = tracksCount.dataset.default || '';
    }
    if (tracksEmpty) tracksEmpty.hidden = !(active || focused) || rowVisible > 0;
    if (searchStatus) searchStatus.textContent = active ? rowVisible + ' ' + i18n.plural(rowVisible, 'résultat', 'résultats') : '';
    if (linkedCountEl) linkedCountEl.textContent = active ? String(rowVisible) : String(catalog.linkCount);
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
  function setFocusEra(slug, opts) {
    opts = opts || {};
    var era = catalog.findEra(slug);
    var pillsHost = BWO.interface.pillsHost;
    state.focusedEra = era ? era.slug : null;
    applyFilters();
    BWO.navigation.syncHash();
    if (era && opts.scroll !== false) scrollToEra(era.slug, opts.instant);
    if (opts.focusPill !== false) {
      var activePill = null;
      BWO.interface.$$('.era-pill', pillsHost).forEach(function (pill) {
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
    if (!opts.keepHash) BWO.navigation.syncHash();
  }
  function clearFilterState(keepFocus) {
    state.query = '';
    if (searchInput) searchInput.value = '';
    state.filters = { type: '', source: '', year: '', avail: '', producer: '', fav: false };
    if (!keepFocus) state.focusedEra = null;
    applyFilters();
    if (!keepFocus) BWO.navigation.syncHash();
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
    var eras = catalog.eras;
    var rowHosts = BWO.interface.rowHosts;
    var rowEls = BWO.interface.rowEls;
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
  function filterByProducer(key) {
    var stat = catalog.producerStats[key];
    if (!stat) return;
    state.query = '';
    if (searchInput) searchInput.value = '';
    state.filters = { type: '', source: '', year: '', avail: '', producer: key, fav: false };
    state.focusedEra = null;
    applyFilters();
    BWO.navigation.syncHash();
    scrollToTracklist();
    BWO.interface.toast(t('Filtre producteur : {name}', { name: stat.name }));
  }
  function filterByCollab(name) {
    state.filters = { type: '', source: '', year: '', avail: '', producer: '', fav: false };
    state.focusedEra = null;
    state.query = name;
    if (searchInput) searchInput.value = name;
    applyFilters();
    BWO.navigation.syncHash();
    scrollToTracklist();
    BWO.interface.toast(t('Recherche : {name}', { name: name }));
  }
  function clearQuery() {
    state.query = '';
    if (searchInput) searchInput.value = '';
    applyFilters();
  }

  function bindEvents() {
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
      BWO.interface.toast(t('Filtres réinitialisés'));
    });
    if (linkedToggle) linkedToggle.addEventListener('click', function () {
      state.filters.avail = state.filters.avail === 'linked' ? '' : 'linked';
      applyFilters();
      if (state.filters.avail === 'linked') {
        var count = BWO.interface.$$('.era-rows .row', BWO.interface.erasHost).filter(function (row) { return !row.hidden; }).length;
        BWO.interface.toast(count ? t('Seuls les morceaux avec lien sont affichés ({n})', { n: count }) : t('Aucun morceau avec lien dans la sélection'));
      }
    });
    if (sortSelect) sortSelect.addEventListener('change', function () {
      state.sort = sortSelect.value;
      sortEraRows();
      BWO.player.syncPlayingUI();
    });
    var pillsHost = BWO.interface.pillsHost;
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
        BWO.interface.$$('.era-block', BWO.interface.erasHost).forEach(function (block) { block.open = true; });
        BWO.interface.toast(t('Toutes les ères sont affichées'));
        return;
      }
      var target = catalog.eras.filter(function (era) {
        var block = document.getElementById('era-' + era.slug);
        return block && !block.hidden;
      })[0] || catalog.eras[0];
      if (target) setFocusEra(target.slug);
    });
    if (BWO.interface.producersHost) BWO.interface.producersHost.addEventListener('click', function (event) {
      var btn = event.target.closest('[data-producer-filter]');
      if (btn) filterByProducer(btn.getAttribute('data-producer-filter'));
    });
    if (BWO.interface.collabsHost) BWO.interface.collabsHost.addEventListener('click', function (event) {
      var btn = event.target.closest('[data-collab-filter]');
      if (btn) filterByCollab(btn.getAttribute('data-collab-filter'));
    });
  }

  BWO.filters = {
    state: state,
    populateFilterOptions: populateFilterOptions,
    syncFilterControls: syncFilterControls,
    syncFocusControls: syncFocusControls,
    applyFilters: applyFilters,
    scrollToEra: scrollToEra,
    setFocusEra: setFocusEra,
    clearFocus: clearFocus,
    clearFilterState: clearFilterState,
    scrollToTracklist: scrollToTracklist,
    sortEraRows: sortEraRows,
    filterByProducer: filterByProducer,
    filterByCollab: filterByCollab,
    clearQuery: clearQuery,
    bindEvents: bindEvents
  };
})(window);

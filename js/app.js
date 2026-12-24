(function (root) {
  'use strict';

  var BWO = root.BWO = root.BWO || {};
  var catalog = BWO.catalog;
  var library = BWO.library;
  var iface = BWO.interface;
  var filters = BWO.filters;
  var navigation = BWO.navigation;
  var player = BWO.player;
  var i18n = BWO.i18n;

  function updateDefaultTrackCount() {
    var tracksCount = iface.$('[data-count="tracks"]');
    if (!tracksCount) return;
    tracksCount.dataset.default = i18n.t('{n} morceaux', { n: catalog.tracks.length });
    tracksCount.textContent = tracksCount.dataset.default;
  }

  function refreshI18n() {
    var openIds = iface.$$('.era-block').filter(function (block) { return block.open; }).map(function (block) { return block.id; });
    i18n.apply();
    iface.renderTracklist();
    openIds.forEach(function (id) { var block = document.getElementById(id); if (block) block.open = true; });
    iface.renderCards();
    iface.renderEraPills();
    iface.renderDiscovery();
    updateDefaultTrackCount();
    iface.applyFollowUI();
    library.updateSummary();
    filters.syncFilterControls();
    filters.syncFocusControls();
    filters.applyFilters();
    var drawerTrack = iface.getDrawerTrack();
    if (drawerTrack) iface.renderDrawer(drawerTrack);
    player.updateMiniPlayer();
    player.syncPlayerUI();
    navigation.refreshLabels();
  }

  /* ---------- Construction du catalogue et bibliothèque locale ---------- */
  i18n.init();
  catalog.build(root.JEREMBWO_CATALOG, root.BWOPlayerCore);
  library.load();

  /* ---------- Événements ---------- */
  library.bindEvents();
  filters.bindEvents();
  iface.bindEvents();
  player.bindEvents();
  navigation.bindEvents();
  i18n.bindToggle(refreshI18n);

  /* ---------- Initialisation ---------- */
  i18n.apply();
  filters.populateFilterOptions();
  iface.renderTracklist();
  iface.renderCards();
  iface.renderEraPills();
  iface.renderDiscovery();
  iface.setStat('tracks', catalog.tracks.length);
  iface.setStat('eras', catalog.eras.length);
  iface.setStat('links', catalog.linkCount);
  iface.$$('[data-year]').forEach(function (el) { el.textContent = String(new Date().getFullYear()); });
  updateDefaultTrackCount();
  var latestEra = catalog.eras[catalog.eras.length - 1];
  var heroCover = iface.$('.hero-cover');
  if (heroCover && latestEra && latestEra.cover) {
    heroCover.classList.add('has-cover');
    heroCover.style.setProperty('--cover', 'url("' + latestEra.cover + '")');
    var caption = iface.$('.hero-cover-caption');
    if (caption) caption.textContent = latestEra.name;
  }
  iface.applyFollowUI();
  library.updateSummary();
  filters.syncFilterControls();
  filters.syncFocusControls();
  filters.applyFilters();
  player.updateMiniPlayer();
  player.syncPlayerUI();
  if (!navigation.applyLocationHash(window.location.hash, true)) {
    var initialHash = window.location.hash.slice(1);
    if (initialHash) {
      var initialTarget = document.getElementById(initialHash);
      if (initialTarget) initialTarget.scrollIntoView();
    }
  }
  navigation.updateTopbar();
  library.checkNewTracks();
})(window);

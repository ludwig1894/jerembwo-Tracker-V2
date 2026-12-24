(function (root) {
  'use strict';

  var BWO = root.BWO = root.BWO || {};
  var catalog = BWO.catalog;
  var t = BWO.i18n.t;

  function baseUrl() { return window.location.href.split('#')[0]; }
  function replaceHash(hash) {
    var url = baseUrl() + (hash ? '#' + hash : '');
    try { window.history.replaceState(null, '', url); }
    catch (err) { if (hash) window.location.hash = hash; }
  }
  function syncHash() {
    var hash = '';
    var drawerTrack = BWO.interface.getDrawerTrack();
    if (drawerTrack) hash = 'track-' + drawerTrack.id;
    else if (BWO.filters.state.focusedEra) hash = 'era-' + BWO.filters.state.focusedEra;
    replaceHash(hash);
  }

  function applyLocationHash(rawHash, initial) {
    var raw = String(rawHash || '').replace(/^#/, '');
    try { raw = decodeURIComponent(raw); } catch (err) { /* hash brut */ }
    if (raw.indexOf('era-') === 0) {
      var slug = raw.slice(4);
      var era = catalog.findEra(slug) || catalog.findEra(catalog.slugify(slug));
      if (!era) return false;
      if (BWO.interface.getDrawerTrack()) BWO.interface.closeDrawer({ keepHash: true, noFocus: true });
      BWO.filters.state.focusedEra = era.slug;
      BWO.filters.applyFilters();
      syncHash();
      BWO.filters.scrollToEra(era.slug, !!initial);
      return true;
    }
    if (raw.indexOf('track-') === 0) {
      var track = catalog.trackById[raw.slice(6)];
      if (!track) return false;
      BWO.filters.state.focusedEra = track.eraSlug;
      BWO.filters.applyFilters();
      BWO.interface.openDrawer(track, null, { focus: false });
      BWO.filters.scrollToEra(track.eraSlug, true);
      return true;
    }
    return false;
  }

  /* ---------- Recherche instantanée & panneau filtres ---------- */
  var searchToggle = BWO.interface.$('[data-search-toggle]');
  var searchPanel = BWO.interface.$('#search-panel');
  var menuToggle = BWO.interface.$('[data-menu-toggle]');
  var mobileNav = BWO.interface.$('#mobile-nav');

  function setSearchOpen(open) {
    if (!searchPanel || !searchToggle) return;
    searchPanel.hidden = !open;
    searchToggle.setAttribute('aria-expanded', String(open));
    searchToggle.setAttribute('aria-label', t(open ? 'Fermer la recherche' : 'Rechercher'));
  }
  function closeSearch(clear) {
    if (!searchPanel || searchPanel.hidden) return;
    if (clear) BWO.filters.clearQuery();
    setSearchOpen(false);
  }
  function closeMenu() {
    if (!mobileNav || !menuToggle || mobileNav.hidden) return;
    mobileNav.hidden = true;
    menuToggle.setAttribute('aria-expanded', 'false');
    menuToggle.setAttribute('aria-label', t('Ouvrir le menu'));
    BWO.interface.setIcon(menuToggle, 'menu');
  }

  /* ---------- Ombre de la topbar au défilement ---------- */
  var topbar = BWO.interface.$('.topbar');
  function updateTopbar() {
    if (topbar) topbar.classList.toggle('is-scrolled', window.scrollY > 4);
  }
  function refreshLabels() {
    if (searchToggle && searchPanel) {
      var open = !searchPanel.hidden;
      searchToggle.setAttribute('aria-label', t(open ? 'Fermer la recherche' : 'Rechercher'));
    }
    if (menuToggle && mobileNav) {
      menuToggle.setAttribute('aria-label', t(mobileNav.hidden ? 'Ouvrir le menu' : 'Fermer le menu'));
    }
  }

  function bindEvents() {
    var $ = BWO.interface.$;
    var $$ = BWO.interface.$$;
    var searchInput = document.getElementById('search-input');
    var searchClear = $('[data-search-clear]');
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
        BWO.filters.state.query = searchInput.value;
        BWO.filters.applyFilters();
      });
      if (searchClear) searchClear.addEventListener('click', function () {
        BWO.filters.clearQuery();
        searchInput.focus();
      });
    }
    if (menuToggle && mobileNav) {
      menuToggle.addEventListener('click', function () {
        if (mobileNav.hidden) {
          closeSearch(true);
          mobileNav.hidden = false;
          menuToggle.setAttribute('aria-expanded', 'true');
          menuToggle.setAttribute('aria-label', t('Fermer le menu'));
          BWO.interface.setIcon(menuToggle, 'x');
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
      var drawerEl = BWO.interface.drawerEl;
      if (event.key === 'Escape') {
        if (drawerEl && !drawerEl.hidden) { BWO.interface.closeDrawer(); return; }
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
    window.addEventListener('hashchange', function () {
      var raw = window.location.hash.replace(/^#/, '');
      if (!raw) {
        if (BWO.interface.getDrawerTrack()) BWO.interface.closeDrawer({ keepHash: true, noFocus: true });
        if (BWO.filters.state.focusedEra) { BWO.filters.state.focusedEra = null; BWO.filters.applyFilters(); }
        return;
      }
      if (raw.indexOf('era-') === 0 || raw.indexOf('track-') === 0) {
        if (!applyLocationHash(window.location.hash, false)) return;
        return;
      }
      if (BWO.interface.getDrawerTrack()) BWO.interface.closeDrawer({ keepHash: true, noFocus: true });
      if (BWO.filters.state.focusedEra) { BWO.filters.state.focusedEra = null; BWO.filters.applyFilters(); }
    });
    window.addEventListener('scroll', updateTopbar, { passive: true });
  }

  BWO.navigation = {
    baseUrl: baseUrl,
    replaceHash: replaceHash,
    syncHash: syncHash,
    applyLocationHash: applyLocationHash,
    updateTopbar: updateTopbar,
    refreshLabels: refreshLabels,
    bindEvents: bindEvents
  };
})(window);

(function (root) {
  'use strict';

  var BWO = root.BWO = root.BWO || {};
  var catalog = BWO.catalog;
  var iface = BWO.interface;
  var playerCore = root.BWOPlayerCore;
  var t = BWO.i18n.t;

  /* ---------- Mini-lecteur & file d'attente ---------- */
  var playerDock = iface.$('#player-dock');
  var playerEmbed = iface.$('#player-embed');
  var embedLabel = iface.$('#player-embed-label');
  var embedCloseBtn = iface.$('[data-embed-close]');
  var ytFallback = iface.$('#yt-fallback');
  var ytFallbackText = iface.$('#yt-fallback-text');
  var ytFallbackLink = iface.$('#yt-fallback-link');
  var mpArt = iface.$('#mp-art');
  var mpTitle = iface.$('#mp-title');
  var mpBadge = iface.$('#mp-badge');
  var mpMeta = iface.$('#mp-meta');
  var mpPlayBtn = iface.$('[data-mp-play]');
  var mpPrevBtn = iface.$('[data-mp-prev]');
  var mpNextBtn = iface.$('[data-mp-next]');
  var mpSource = iface.$('#mp-source');
  var mpSeek = iface.$('#mp-seek');
  var mpCurrent = iface.$('#mp-current');
  var mpDuration = iface.$('#mp-duration');
  var playAllBtn = iface.$('[data-play-all]');
  var playAllLabel = playAllBtn ? iface.$('span', playAllBtn) : null;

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
    var row = iface.rowEls.get(currentTrack.id);
    var rowBtn = row && iface.$('.row-play', row);
    if (rowBtn) rowBtn.style.setProperty('--progress', value);
    var card = iface.cardEls[currentTrack.eraSlug];
    var cardBtn = card && iface.$('.card-play', card);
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
      ? ' ' + t('Ouvrez la page via un serveur local (prod/lancer.sh) ou en ligne.')
      : '';
    showYtFallback(track, t('Lecture intégrée bloquée ou indisponible pour ce titre.') + fileHint + ' ' + t('Ouvrez la source sur YouTube.'));
    updateMiniPlayer();
    updateProgressUI();
    syncPlayerUI();
    if (!track._fallbackToastShown) {
      track._fallbackToastShown = true;
      iface.toast(t('Aperçu intégré indisponible — ouvrez la source ↗'));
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
            iface.markListened(active);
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
    if (embedLabel) embedLabel.textContent = t('Aperçu YouTube · {name}', { name: track.name });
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
    iface.toast(t(reason === 'API indisponible' || reason === 'délai dépassé'
      ? 'SoundCloud indisponible — ouvrez la source ↗'
      : 'Lecture SoundCloud indisponible — ouvrez la source ↗'));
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
      iface.markListened(track);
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
      iframe.title = t('Lecteur SoundCloud');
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
    iface.toast(reason ? t('BandLab indisponible ({reason}) — ouvrez la source ↗', { reason: reason === 'délai dépassé' ? t(reason) : reason }) : t('Lecture BandLab indisponible — ouvrez la source ↗'));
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
      if (blTrack) iface.markListened(blTrack);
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
          iface.toast(t('Appuyez à nouveau sur Lecture pour démarrer'));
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
      if (mpTitle) mpTitle.textContent = t('Aucun morceau sélectionné');
      if (embedLabel) embedLabel.textContent = t('Aperçu YouTube');
      playerDock.hidden = true;
      updateBodyPlayerClasses();
      return;
    }
    playerDock.hidden = false;
    if (mpTitle) mpTitle.textContent = currentTrack.name;
    if (mpBadge) {
      var badgeText = t('Sans lien');
      var badgeClass = '';
      if (currentTrack.playMode === 'youtube') {
        badgeText = t('Aperçu YouTube');
        badgeClass = ytBlocked ? 'is-external' : 'is-preview';
      } else if (currentTrack.playMode === 'soundcloud') {
        badgeText = t(scFailed ? 'SoundCloud · indisponible' : (!scReady ? 'SoundCloud · chargement…' : 'SoundCloud'));
        badgeClass = scFailed ? 'is-external' : 'is-preview';
      } else if (currentTrack.playMode === 'bandlab') {
        badgeText = t(blFailed ? 'BandLab · indisponible' : (blLoading ? 'BandLab · chargement…' : 'BandLab'));
        badgeClass = blFailed ? 'is-external' : 'is-preview';
      } else if (currentTrack.playMode === 'external') {
        badgeText = currentTrack.source + ' · ' + t('externe');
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
        mpSource.setAttribute('aria-label', t('Ouvrir la source de {name} dans un nouvel onglet', { name: currentTrack.name }));
      } else {
        mpSource.hidden = true;
      }
    }
    updateProgressUI();
    updateBodyPlayerClasses();
  }
  function syncPlayingUI() {
    iface.rowEls.forEach(function (row, id) {
      var isCurrent = !!(currentTrack && currentTrack.id === id);
      var playingNow = isCurrent && isPlaying;
      row.classList.toggle('is-playing', isCurrent);
      row.classList.toggle('is-paused', isCurrent && !isPlaying);
      var btn = iface.$('.row-play', row);
      if (btn) {
        if (!isCurrent) btn.style.removeProperty('--progress');
        btn.setAttribute('aria-pressed', String(playingNow));
        btn.setAttribute('aria-label', playingNow ? t('Mettre en pause {name}', { name: catalog.trackById[id].name }) : (catalog.trackById[id].link ? t('Lire {name}', { name: catalog.trackById[id].name }) : t('Pas de lien — ouvrir la fiche de {name}', { name: catalog.trackById[id].name })));
        iface.setIcon(btn, playingNow ? 'pause' : 'play');
      }
    });
    catalog.eras.forEach(function (era) {
      var card = iface.cardEls[era.slug];
      if (!card) return;
      var isEraCurrent = !!(currentTrack && currentTrack.eraSlug === era.slug);
      card.classList.toggle('is-playing', isEraCurrent);
      var cardBtn = iface.$('.card-play', card);
      if (cardBtn) {
        if (!isEraCurrent) cardBtn.style.removeProperty('--progress');
        cardBtn.setAttribute('aria-pressed', String(isEraCurrent && isPlaying));
        iface.setIcon(cardBtn, isEraCurrent && isPlaying ? 'pause' : 'play');
        cardBtn.setAttribute('aria-label', t(isEraCurrent && isPlaying ? "Mettre en pause l'ère {name}" : "Lire l'ère {name}", { name: era.name }));
      }
    });
  }
  function syncPlayerUI() {
    if (mpPlayBtn) {
      iface.setIcon(mpPlayBtn, isPlaying ? 'pause' : 'play');
      var playLabel = t('Lire');
      if (isPlaying) playLabel = t('Mettre en pause');
      else if (currentTrack && (currentTrack.playMode === 'external' || isEngineFailed(currentTrack))) playLabel = t('Ouvrir la source externe');
      else if (currentTrack && currentTrack.playMode === 'none') playLabel = t('Aucun lien');
      mpPlayBtn.setAttribute('aria-label', playLabel);
      mpPlayBtn.setAttribute('aria-pressed', String(isPlaying));
    }
    if (mpPrevBtn) mpPrevBtn.disabled = catalog.linkCount === 0;
    if (mpNextBtn) mpNextBtn.disabled = catalog.linkCount === 0;
    var progress = getEngineProgress();
    if (mpSeek) mpSeek.disabled = !(progress && progress.canSeek);
    if (playAllBtn) {
      var hasLoadedAudio = !!(currentTrack && catalog.isInline(currentTrack) && !isEngineFailed(currentTrack));
      playAllBtn.setAttribute('aria-pressed', String(isPlaying));
      iface.setIcon(playAllBtn, isPlaying ? 'pause' : 'play');
      if (playAllLabel) playAllLabel.textContent = t(isPlaying ? 'Pause' : (hasLoadedAudio ? 'Reprendre' : 'Écouter tout'));
    }
    syncPlayingUI();
  }
  function getVisiblePlayableQueue(eraSlug) {
    var result = [];
    if (!iface.erasHost) return result;
    iface.$$('.era-rows .row', iface.erasHost).forEach(function (row) {
      if (row.hidden) return;
      var track = catalog.trackById[row.getAttribute('data-id')];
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
    catalog.eras.forEach(function (era) {
      if (era.slug !== track.eraSlug) return;
      era.tracks.forEach(function (item) {
        if (item.id !== track.id && item.link) result.push(item);
      });
    });
    return result;
  }
  function openExternal(track) {
    if (!track || !track.link) { iface.toast(t('Aucun lien d’écoute pour ce morceau')); return; }
    iface.markListened(track);
    try { window.open(track.link, '_blank', 'noopener'); } catch (err) { /* le lien direct reste dans le lecteur */ }
    if (currentTrack === track && track.playMode === 'external') iface.toast(t('Source externe ouverte dans un nouvel onglet'));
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
        if (track.playMode === 'external') iface.toast(t('Source externe : utilisez « Ouvrir la source ↗ »'));
        else iface.toast(t('Aucun lien d’écoute pour ce morceau'));
      }
      syncPlayerUI();
    }
  }
  function togglePlay() {
    if (!currentTrack) { startPlayAll(); return; }
    if (currentTrack.playMode === 'external') { openExternal(currentTrack); return; }
    if (currentTrack.playMode === 'none') { iface.toast(t('Aucun lien d’écoute pour ce morceau')); return; }
    if (currentTrack.playMode === 'youtube') {
      if (ytBlocked) { openExternal(currentTrack); return; }
      if (playerEmbed && playerEmbed.hidden) {
        playerEmbed.hidden = false;
        if (embedLabel) embedLabel.textContent = t('Aperçu YouTube · {name}', { name: currentTrack.name });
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
      if (blLoading || !blReady) { iface.toast(t('Chargement du morceau…')); return; }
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
      iface.toast(t('Aucun lien d’écoute — fiche du morceau ouverte'));
      iface.openDrawer(track, null);
      return;
    }
    if (currentTrack && currentTrack.id === track.id) {
      togglePlay();
      return;
    }
    selectTrack(track, { queue: queueOverride || queueForTrack(track), autoplay: true });
  }
  function pickInline(list) {
    for (var i = 0; i < list.length; i++) if (catalog.isInline(list[i])) return list[i];
    return null;
  }
  function playEra(eraSlug) {
    var era = catalog.findEra(eraSlug);
    if (!era) return;
    if (currentTrack && currentTrack.eraSlug === eraSlug && catalog.isInline(currentTrack) && isCurrentEngineUsable()) {
      togglePlay();
      return;
    }
    var q = getVisiblePlayableQueue(eraSlug);
    if (!q.length) {
      var allLinked = era.tracks.filter(function (track) { return !!track.link; });
      if (!allLinked.length) { iface.toast(t('Aucun morceau avec lien dans cette ère')); return; }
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
    if (!q.length) { iface.toast(t('Aucun morceau avec lien dans la sélection')); return; }
    var first = pickInline(q);
    if (first) { selectTrack(first, { queue: q, autoplay: true }); return; }
    selectTrack(q[0], { queue: q, autoplay: false });
    openExternal(q[0]);
  }
  function onPlayAllClick() {
    if (isPlaying) { togglePlay(); return; }
    if (currentTrack && catalog.isInline(currentTrack) && !isEngineFailed(currentTrack)) { togglePlay(); return; }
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
      if (auto && !catalog.isInline(candidate)) continue;
      selectTrack(candidate, { queue: q, autoplay: true });
      return;
    }
    if (auto) { isPlaying = false; stopProgressTimer(); updateProgressUI(); syncPlayerUI(); }
    else iface.toast(t('Aucun autre morceau avec lien dans la file'));
  }
  function handleTrackEnded() {
    if (queue.length > 1) stepQueue(1, true);
    else { isPlaying = false; updateProgressUI(); syncPlayerUI(); }
  }


  function bindEvents() {
  /* ---------- Mini-lecteur : contrôles ---------- */
  if (playAllBtn) playAllBtn.addEventListener('click', onPlayAllClick);
  if (mpPlayBtn) mpPlayBtn.addEventListener('click', togglePlay);
  if (mpPrevBtn) mpPrevBtn.addEventListener('click', function () { stepQueue(-1, false); });
  if (mpNextBtn) mpNextBtn.addEventListener('click', function () { stepQueue(1, false); });
  if (mpSource) mpSource.addEventListener('click', function () { if (currentTrack) iface.markListened(currentTrack); });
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

  }

  BWO.player = {
    bindEvents: bindEvents,
    playTrackFromUser: playTrackFromUser,
    playEra: playEra,
    togglePlay: togglePlay,
    stepQueue: stepQueue,
    queueForTrack: queueForTrack,
    updateMiniPlayer: updateMiniPlayer,
    syncPlayerUI: syncPlayerUI,
    syncPlayingUI: syncPlayingUI,
    updateBodyPlayerClasses: updateBodyPlayerClasses
  };
})(window);

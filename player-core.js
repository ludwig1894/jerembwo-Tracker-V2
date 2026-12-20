(function (root, factory) {
  var api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.BWOPlayerCore = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this), function (root) {
  'use strict';

  var BANDLAB_API = 'https://www.bandlab.com/api/v1.3/posts/';
  var SOUNDCLOUD_OEMBED = 'https://soundcloud.com/oembed?format=json&url=';
  var REVID_RE = /^[a-zA-Z0-9_-]{6,}$/;
  var YT_ID_RE = /^[A-Za-z0-9_-]{11}$/;
  var bandlabCache = Object.create(null);
  var bandlabInFlight = Object.create(null);
  var soundcloudCache = Object.create(null);
  var soundcloudInFlight = Object.create(null);

  function parseUrl(input) {
    if (typeof input !== 'string') return null;
    try { return new URL(input.trim()); } catch (err) { return null; }
  }
  function hostMatches(host, domain) {
    host = String(host || '').toLowerCase();
    return host === domain || host.slice(-(domain.length + 1)) === '.' + domain;
  }
  function isHttpUrl(input) {
    var u = parseUrl(input);
    return !!(u && (u.protocol === 'https:' || u.protocol === 'http:'));
  }
  function detectPlatform(input) {
    var u = parseUrl(input);
    if (!u || u.protocol !== 'https:') return 'unknown';
    var host = u.hostname.toLowerCase();
    if (host === 'youtu.be' || hostMatches(host, 'youtube.com') || hostMatches(host, 'youtube-nocookie.com')) return 'youtube';
    if (hostMatches(host, 'soundcloud.com')) return 'soundcloud';
    if (hostMatches(host, 'bandlab.com')) return 'bandlab';
    return 'unknown';
  }
  function extractYouTubeId(input) {
    var u = parseUrl(input);
    if (!u || !/^https?:$/.test(u.protocol)) return '';
    var host = u.hostname.toLowerCase();
    var id = '';
    if (host === 'youtu.be') {
      id = u.pathname.slice(1).split('/')[0];
    } else if (hostMatches(host, 'youtube.com') || hostMatches(host, 'youtube-nocookie.com')) {
      id = u.searchParams.get('v') || '';
      if (!id) {
        var match = /^\/(?:shorts|embed|live|v)\/([^/?#]+)/.exec(u.pathname);
        if (match) id = match[1];
      }
    }
    return YT_ID_RE.test(id) ? id : '';
  }
  function youtubeEmbedSrc(id, autoplay) {
    if (!YT_ID_RE.test(String(id || ''))) return '';
    return 'https://www.youtube.com/embed/' + id + '?autoplay=' + (autoplay === false ? '0' : '1') + '&rel=0';
  }
  function soundcloudEmbedSrc(input, autoplay) {
    if (!isHttpUrl(input)) return '';
    return 'https://w.soundcloud.com/player/?url=' + encodeURIComponent(input) +
      '&color=%236366f1&auto_play=' + (autoplay === false ? 'false' : 'true') +
      '&hide_related=true&show_comments=false&show_user=true&show_reposts=false&enable_api=true';
  }
  // Les liens secrets /s-xxxx ne passent plus directement dans le widget :
  // oEmbed fournit l'URL api.soundcloud.com/tracks/<id> et son secret_token.
  function parseSoundcloudOEmbed(text) {
    var json;
    try { json = JSON.parse(text); } catch (err) { return ''; }
    var html = json && json.html;
    if (typeof html !== 'string') return '';
    var match = /src="([^"]+)"/i.exec(html);
    if (!match) return '';
    var src = parseUrl(match[1].replace(/&amp;/g, '&'));
    if (!src || src.protocol !== 'https:' || src.hostname.toLowerCase() !== 'w.soundcloud.com') return '';
    var trackUrl = src.searchParams.get('url') || '';
    var track = parseUrl(trackUrl);
    if (!track || track.protocol !== 'https:') return '';
    if (!hostMatches(track.hostname, 'soundcloud.com')) return '';
    var token = src.searchParams.get('secret_token') || '';
    if (token) {
      if (!/^s-[A-Za-z0-9_-]+$/.test(token)) return '';
      track.searchParams.set('secret_token', token);
      trackUrl = track.href;
    }
    return trackUrl;
  }
  function resolveSoundcloud(input, opts) {
    opts = opts || {};
    if (detectPlatform(input) !== 'soundcloud') {
      return Promise.resolve({ error: 'bad-url', message: 'lien SoundCloud non reconnu' });
    }
    var key = input.trim();
    if (!opts.noCache && soundcloudCache[key]) return Promise.resolve(soundcloudCache[key]);
    if (!opts.noCache && soundcloudInFlight[key]) return soundcloudInFlight[key];
    var url = SOUNDCLOUD_OEMBED + encodeURIComponent(key);
    var promise = fetchText(url, opts.timeoutMs || 6000, opts.fetchImpl).then(function (res) {
      if (res.error) return { error: 'network', message: 'SoundCloud injoignable (' + res.message + ')' };
      if (res.status < 200 || res.status >= 300) {
        return { error: 'http', status: res.status, message: 'SoundCloud a répondu HTTP ' + res.status };
      }
      var trackUrl = parseSoundcloudOEmbed(res.text);
      if (!trackUrl) return { error: 'bad-response', status: res.status, message: 'réponse SoundCloud illisible' };
      return { trackUrl: trackUrl, source: 'oembed' };
    }).then(function (result) {
      delete soundcloudInFlight[key];
      if (result && result.trackUrl) soundcloudCache[key] = result;
      return result;
    });
    if (!opts.noCache) soundcloudInFlight[key] = promise;
    return promise;
  }
  function isValidRevId(value) {
    return typeof value === 'string' && REVID_RE.test(value);
  }
  function bandlabEmbedSrc(revId) {
    if (!isValidRevId(revId)) return '';
    return 'https://www.bandlab.com/embed/?id=' + encodeURIComponent(revId);
  }
  function safeBandlabAudioUrl(raw) {
    var u = parseUrl(raw);
    if (!u || u.protocol !== 'https:') return '';
    if (!hostMatches(u.hostname, 'bandlab.com')) return '';
    return u.href;
  }
  function parseBandlab(input) {
    if (detectPlatform(input) !== 'bandlab') return null;
    var u = parseUrl(input);
    var qRev = u.searchParams.get('revId') || '';
    if (isValidRevId(qRev)) return { postId: '', revId: qRev, source: 'url' };
    var under = /^\/(?:track|songs|post)\/[A-Za-z0-9]+_([A-Za-z0-9_-]+)/i.exec(u.pathname);
    if (under && isValidRevId(under[1])) return { postId: '', revId: under[1], source: 'url-underscore' };
    var post = /^\/(?:track|songs|post)\/([A-Za-z0-9_-]+)/i.exec(u.pathname);
    if (post) return { postId: post[1], revId: '', source: 'post' };
    return null;
  }
  function fetchText(url, timeoutMs, fetchImpl) {
    var fetchFn = fetchImpl || (root && typeof root.fetch === 'function' ? root.fetch.bind(root) : null);
    if (!fetchFn) return Promise.resolve({ error: true, message: 'fetch indisponible' });
    var Controller = root && root.AbortController;
    var controller = typeof Controller === 'function' ? new Controller() : null;
    var timer = root.setTimeout(function () {
      if (controller) controller.abort();
    }, timeoutMs);
    return Promise.resolve()
      .then(function () { return fetchFn(url, controller ? { signal: controller.signal } : undefined); })
      .then(function (response) {
        return response.text().then(function (text) { return { status: response.status, text: text }; });
      })
      .catch(function (err) {
        return {
          error: true,
          message: err && err.name === 'AbortError' ? 'délai dépassé' : ((err && err.message) || 'réseau indisponible')
        };
      })
      .then(function (result) {
        root.clearTimeout(timer);
        return result;
      });
  }
  function resolveBandlab(input, opts) {
    opts = opts || {};
    var parsed = parseBandlab(input);
    if (!parsed) return Promise.resolve({ error: 'bad-url', message: 'lien BandLab non reconnu' });
    if (parsed.revId && !parsed.postId) {
      return Promise.resolve({ revId: parsed.revId, source: parsed.source });
    }
    var postId = parsed.postId;
    if (!postId) return Promise.resolve({ error: 'bad-url', message: 'lien BandLab non reconnu' });
    if (!opts.noCache && bandlabCache[postId]) return Promise.resolve(bandlabCache[postId]);
    if (!opts.noCache && bandlabInFlight[postId]) return bandlabInFlight[postId];

    var url = BANDLAB_API + encodeURIComponent(postId);
    var promise = fetchText(url, opts.timeoutMs || 5000, opts.fetchImpl).then(function (res) {
      if (res.error) return { error: 'network', message: 'API BandLab injoignable (' + res.message + ')' };
      if (res.status < 200 || res.status >= 300) {
        return { error: 'http', status: res.status, message: 'BandLab a répondu HTTP ' + res.status };
      }
      var json;
      try { json = JSON.parse(res.text); } catch (err) {
        return { error: 'bad-response', status: res.status, message: 'réponse BandLab illisible (JSON attendu)' };
      }
      var revision = json && json.revision;
      var revId = revision && revision.id;
      if (!isValidRevId(revId)) {
        return { error: 'no-revid', status: res.status, message: 'revision.id absent ou invalide dans la réponse BandLab (HTTP ' + res.status + ')' };
      }
      var mixdown = revision.mixdown || {};
      var result = { revId: revId, source: 'api posts' };
      var audioUrl = safeBandlabAudioUrl(mixdown.file);
      if (audioUrl) result.audioUrl = audioUrl;
      var duration = Number(mixdown.duration);
      if (isFinite(duration) && duration > 0) result.duration = duration;
      return result;
    }).then(function (result) {
      delete bandlabInFlight[postId];
      if (result && result.revId) bandlabCache[postId] = result;
      return result;
    });
    if (!opts.noCache) bandlabInFlight[postId] = promise;
    return promise;
  }
  function resetCache() {
    bandlabCache = Object.create(null);
    bandlabInFlight = Object.create(null);
    soundcloudCache = Object.create(null);
    soundcloudInFlight = Object.create(null);
  }

  return {
    detectPlatform: detectPlatform,
    extractYouTubeId: extractYouTubeId,
    youtubeEmbedSrc: youtubeEmbedSrc,
    soundcloudEmbedSrc: soundcloudEmbedSrc,
    parseSoundcloudOEmbed: parseSoundcloudOEmbed,
    resolveSoundcloud: resolveSoundcloud,
    isValidRevId: isValidRevId,
    bandlabEmbedSrc: bandlabEmbedSrc,
    parseBandlab: parseBandlab,
    resolveBandlab: resolveBandlab,
    isHttpUrl: isHttpUrl,
    safeBandlabAudioUrl: safeBandlabAudioUrl,
    resetCache: resetCache
  };
});

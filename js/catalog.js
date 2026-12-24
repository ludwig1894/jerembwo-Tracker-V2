(function (root) {
  'use strict';

  var BWO = root.BWO = root.BWO || {};

  function normalize(value) {
    return String(value || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();
  }
  function plural(count, one, many) { return count > 1 ? many : one; }
  function pad2(value) { return String(value).padStart(2, '0'); }
  function isHttp(link) { return /^https?:\/\//i.test(link || ''); }
  function isInline(track) {
    if (!track) return false;
    return track.playMode === 'youtube' || track.playMode === 'soundcloud' || track.playMode === 'bandlab';
  }
  function slugify(value) {
    var text = normalize(value).replace(/\s*\+\+\s*/g, '-plus').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    return text || 'ere';
  }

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

  function sourceName(link, playerCore) {
    if (!isHttp(link)) return '';
    var platform = playerCore.detectPlatform(link);
    if (platform === 'youtube') return 'YouTube';
    if (platform === 'soundcloud') return 'SoundCloud';
    if (platform === 'bandlab') return 'BandLab';
    return 'Lien';
  }
  function youtubeId(link, playerCore) {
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

  function build(rawCatalog, playerCore) {
    var catalog = rawCatalog || { eras: [] };
    var rawEras = Array.isArray(catalog.eras) ? catalog.eras : [];
    var eras = [];
    var tracks = [];
    var trackById = Object.create(null);
    var usedSlugs = Object.create(null);
    var producerStats = Object.create(null);
    var collabStats = Object.create(null);
    var linkCount = 0;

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
        var source = sourceName(link, playerCore);
        var ytId = source === 'YouTube' ? youtubeId(link, playerCore) : '';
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
        if (link) {
          era.links++;
          linkCount++;
        }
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

    api.eras = eras;
    api.tracks = tracks;
    api.trackById = trackById;
    api.producerStats = producerStats;
    api.collabStats = collabStats;
    api.linkCount = linkCount;
    return api;
  }

  function findEra(slug) {
    var eras = api.eras || [];
    for (var i = 0; i < eras.length; i++) if (eras[i].slug === slug) return eras[i];
    return null;
  }

  var api = {
    build: build,
    findEra: findEra,
    normalize: normalize,
    plural: plural,
    pad2: pad2,
    isHttp: isHttp,
    isInline: isInline,
    slugify: slugify,
    eras: [],
    tracks: [],
    trackById: Object.create(null),
    producerStats: Object.create(null),
    collabStats: Object.create(null),
    linkCount: 0
  };

  BWO.catalog = api;
})(window);

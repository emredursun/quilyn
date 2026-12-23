/* Learning routes, study dashboard and module rendering. */
(function () {
  'use strict';

  var STATE_KEY = 'pega_lms_state';
  var REGISTRY_URL = 'data/registry.json';

  /** @type {QlRegistry | null} */
  var registry = null; // parsed registry.json
  // Set from the registry before anything renders, so it is typed as always present.
  var activeTrackId = /** @type {string} */ (/** @type {unknown} */ (null)); // e.g. "PBA"
  /** @type {string | null} */
  var selectedTrackId = null;
  var entrySequence = 0;
  var entryPrefix = String(Date.now());
  var renderedRoute = '';
  /** @type {Record<string, QuilynModuleData>} */
  var moduleCache = {}; // moduleId -> parsed JSON
  var moduleRequest = 0; // invalidates responses from previous routes
  /** @type {string[]} */
  var pendingInteractives = []; // HTML payloads for sandboxed iframes, set as srcdoc after inject

  /* State (localStorage) */
  /**
   * @returns {QuilynLmsState}
   */
  function loadState() {
    try {
      var raw = localStorage.getItem(STATE_KEY);
      if (window.QuilynProgress) return window.QuilynProgress.read(STATE_KEY, { userProgress: {} });
      if (raw) return JSON.parse(raw);
    } catch (e) {
      /* ignore corrupt state */
    }
    return { userProgress: {} };
  }
  /**
   * @param {QuilynLmsState} state
   */
  function saveState(state) {
    if (window.QuilynProgress) return window.QuilynProgress.write(STATE_KEY, state);
    try {
      localStorage.setItem(STATE_KEY, JSON.stringify(state));
    } catch (e) {}
  }
  /**
   * @param {string} trackId
   * @returns {Required<QuilynLmsState>}
   */
  function trackState(trackId) {
    var s = loadState();
    if (!s.userProgress) s.userProgress = {};
    if (!s.userProgress[trackId]) {
      s.userProgress[trackId] = { completedModules: [], quizRecords: {} };
    }
    return /** @type {Required<QuilynLmsState>} */ (s);
  }
  /**
   * @param {string} trackId
   * @param {string} moduleId
   */
  function isModuleComplete(trackId, moduleId) {
    var s = loadState();
    var tp = s.userProgress && s.userProgress[trackId];
    return !!(tp && tp.completedModules && tp.completedModules.indexOf(moduleId) >= 0);
  }
  /**
   * @param {string} trackId
   * @param {string} moduleId
   * @param {number} scorePercent
   * @param {boolean} [hasDomainCoverage]
   */
  function recordQuiz(trackId, moduleId, scorePercent, hasDomainCoverage) {
    var s = trackState(trackId);
    var recs = s.userProgress[trackId].quizRecords;
    /** @type {QlQuizRecord} */
    var prev = recs[moduleId] || { highScore: 0, attempts: 0, lastAttempted: null, scoreHistory: [] };
    var history = (prev.scoreHistory || []).slice();
    history.push(scorePercent);
    if (history.length > 5) history = history.slice(history.length - 5);
    recs[moduleId] = {
      highScore: Math.max(prev.highScore || 0, scorePercent),
      attempts: (prev.attempts || 0) + 1,
      lastAttempted: new Date().toISOString(),
      scoreHistory: history,
    };
    if (scorePercent >= 70 && hasDomainCoverage !== false) {
      var completed = s.userProgress[trackId].completedModules;
      if (completed.indexOf(moduleId) < 0) completed.push(moduleId);
    }
    saveState(s);
    if (window.QuilynProgress) window.QuilynProgress.activity('quiz', trackId, moduleId);
  }
  /**
   * @param {string} trackId
   * @param {string} moduleId
   */
  function quizRecord(trackId, moduleId) {
    var s = loadState();
    var tp = s.userProgress && s.userProgress[trackId];
    return (tp && tp.quizRecords && tp.quizRecords[moduleId]) || null;
  }

  /* Helpers */
  /**
   * @param {string | null} trackId
   */
  function getTrack(trackId) {
    if (!registry) return null;
    return (
      registry.tracks.filter(function (t) {
        return t.trackId === trackId;
      })[0] || null
    );
  }
  /**
   * @param {string} trackId
   * @param {string} moduleId
   */
  function getModuleMeta(trackId, moduleId) {
    var t = getTrack(trackId);
    if (!t) return null;
    return (
      t.modules.filter(function (m) {
        return m.id === moduleId;
      })[0] || null
    );
  }
  /**
   * @param {unknown} s
   */
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
  // Like esc() but wraps bare https:// URLs in clickable anchor tags.
  /**
   * @param {unknown} s
   */
  function linkify(s) {
    var safe = String(s == null ? '' : s);
    var urlRe = /(https?:\/\/[^\s<>"']+)/g;
    var parts = safe.split(urlRe);
    return parts
      .map(function (part, i) {
        if (i % 2 === 1) {
          var escaped = esc(part);
          return '<a href="' + escaped + '" target="_blank" rel="noopener noreferrer">' + escaped + '</a>';
        }
        return esc(part);
      })
      .join('');
  }
  function currentTheme() {
    return document.documentElement.getAttribute('data-theme') || 'dark';
  }
  // Re-push theme to live interactive iframes whenever the app theme toggles.
  function watchThemeForInteractives() {
    if (!window.MutationObserver) return;
    new MutationObserver(function () {
      var theme = currentTheme();
      /** @type {NodeListOf<HTMLIFrameElement>} */ (document.querySelectorAll('iframe.pa-interactive')).forEach(
        function (frame) {
          try {
            /** @type {Window} */ (frame.contentWindow).postMessage({ type: 'pa-theme', theme: theme }, '*');
          } catch (e) {}
        },
      );
    }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  }

  /* Sidebar */
  function renderSidebar() {
    var track = getTrack(selectedTrackId);
    var pathLink = document.querySelector('.drawer-links a[href^="#modules"]');
    if (pathLink) pathLink.setAttribute('href', track ? '#modules/' + encodeURIComponent(track.trackId) : '#modules');
  }

  /** @param {QlTrack} track */
  function showDirectory(track) {
    var c = /** @type {HTMLElement} */ (document.getElementById('paContent'));
    var request = moduleRequest;
    document.title = 'All modules — Quilyn';
    c.innerHTML =
      '<header class="directory-head"><a href="#' +
      esc(track.trackId) +
      '">' +
      lessonIcon('path') +
      esc(track.trackName) +
      '</a><h1>All modules</h1></header><ul class="pa-modlist" id="directory"></ul>';
    window.QuilynRuntime.personalization()
      .then(function (study) {
        if (request !== moduleRequest) return;
        var ul = /** @type {HTMLElement} */ (c.querySelector('#directory'));
        study.moduleNavigation(ul, track, (loadState().userProgress || {})[track.trackId] || {}, null);
        var lessons = track.modules.filter(function (m) {
          return m.studyEstimate !== 'Reference' && m.ready !== false;
        });
        var passed = lessons.filter(function (m) {
          return isModuleComplete(track.trackId, m.id);
        }).length;
        var progress = document.createElement('p');
        progress.className = 'module-completion';
        progress.textContent =
          passed +
          ' of ' +
          lessons.length +
          ' modules mastered' +
          (lessons.length < track.modules.length ? ' · Reference guides are optional.' : '');
        c.querySelector('.directory-head')?.appendChild(progress);
        var focus = buildWeakAreaPanel(track);
        if (focus) ul.insertAdjacentHTML('beforebegin', focus);
        var last = history.state?.module;
        var anchor = Array.from(ul.querySelectorAll('a')).find(function (a) {
          return a.hash === last;
        });
        if (anchor) {
          window.scrollTo(0, history.state.offset);
          anchor.focus({ preventScroll: true });
        } else {
          window.scrollTo(0, 0);
          c.focus({ preventScroll: true });
        }
        ul.addEventListener('click', function (e) {
          var link = e.target instanceof Element ? e.target.closest('a') : null;
          if (link) history.replaceState({ ...history.state, module: link.hash, offset: window.scrollY }, '');
        });
      })
      .catch(function () {
        if (request === moduleRequest)
          c.textContent = 'Could not load the module index. Reopen this track to try again.';
      });
  }

  /* Router */
  /**
   * @param {string} track
   * @param {QuilynAssessmentArea} area
   * @param {string} [suffix]
   */
  function assessmentHref(track, area, suffix) {
    return '#track/' + encodeURIComponent(track) + '/' + area + (suffix ? '/' + suffix : '');
  }

  window.QuilynRoutes = { assessment: assessmentHref };
  window.QuilynAssessmentRoute = null;

  /** @returns {QuilynRoute} */
  function parseHash() {
    var parts = location.hash.slice(1).split('/').filter(Boolean);
    if (parts[0] === 'track') {
      return {
        trackId: parts[2] === 'mock' || parts[2] === 'review' ? parts[2] : 'track',
        assessmentTrack: parts[1] || '',
        moduleId: parts[3] || null,
        tab: parts[4] || null,
        section: parts[5] || null,
      };
    }
    return {
      trackId: parts[0] || null,
      moduleId: parts[1] || null,
      tab: parts[2] || null,
      section: parts[3] || null,
    };
  }

  /** @param {QuilynRoute} hash */
  function completedMockRecord(hash) {
    if (hash.trackId !== 'history' || !hash.moduleId || hash.tab) return null;
    var id = hash.moduleId;
    try {
      id = decodeURIComponent(id);
    } catch (_) {}
    return (
      window.QuilynJournal?.read().attempts.find(function (attempt) {
        return attempt.id === id && attempt.kind === 'mock' && attempt.status === 'completed';
      }) || null
    );
  }

  /** @param {QuilynRoute} hash */
  function resolveNavigation(hash) {
    var id = hash.trackId;
    var shelf = !id || id === 'shelf';
    var directory = id === 'modules';
    var assessment = id === 'mock' || id === 'review' ? id : null;
    var exactResult = id === 'history' && !!hash.moduleId && !hash.tab;
    var record = exactResult ? completedMockRecord(hash) : null;
    var entryTrack = getTrack(history.state?.quilynTrack)?.trackId || null;
    var explicitId =
      hash.assessmentTrack ?? (directory ? hash.moduleId : exactResult ? record?.track || entryTrack : id);
    var explicitTrack = getTrack(explicitId);
    var mockResult = exactResult && !!explicitTrack;
    var area = shelf
      ? 'library'
      : mockResult
        ? 'mock'
        : assessment
          ? assessment
          : directory || id === 'home' || id === 'plan' || explicitTrack
            ? 'study'
            : '';
    var view = shelf
      ? 'folio'
      : directory
        ? 'directory'
        : assessment
          ? assessment
          : exactResult
            ? mockResult
              ? 'mock-result'
              : 'history'
            : explicitTrack && hash.moduleId
              ? hash.tab === 'overview'
                ? 'overview'
                : 'lesson'
              : explicitTrack || id === 'home'
                ? 'path'
                : id || 'folio';
    var trackBound = area === 'study' || area === 'review' || area === 'mock' || id === 'history' || id === 'mistakes';
    var track = exactResult
      ? explicitTrack?.trackId || null
      : trackBound
        ? explicitTrack?.trackId || entryTrack || selectedTrackId
        : selectedTrackId;
    var missing =
      (hash.assessmentTrack !== undefined && (!assessment || !explicitTrack)) ||
      (directory && !!hash.moduleId && !explicitTrack) ||
      (!shelf && !area && !['history', 'mistakes', 'library', 'updates'].includes(id || ''));
    return { area: area, view: view, track: track, trackBound: trackBound, missing: missing, exactResult: exactResult };
  }

  /**
   * @param {QuilynRoute} hash
   * @param {string} track
   * @param {QuilynAssessmentArea} area
   * @returns {QuilynAssessmentRoute}
   */
  function assessmentRoute(hash, track, area) {
    var setNumber = Number(hash.tab);
    var page = /** @type {QuilynAssessmentRoute['page']} */ ('unavailable');
    if (!hash.moduleId) page = 'lobby';
    else if (area === 'review' && hash.moduleId === 'progress' && !hash.tab) page = 'progress';
    else if (area === 'mock' && hash.moduleId === 'sets' && !hash.section) {
      if (!hash.tab) page = 'sets';
      else if (/^[1-9]\d*$/.test(hash.tab) && Number.isSafeInteger(setNumber)) page = 'setup';
    }
    return { trackId: track, area: area, page: page, setNumber: page === 'setup' ? setNumber : null };
  }

  /** @param {string} track */
  function rememberTrack(track) {
    activeTrackId = track;
    window.QuilynActiveTrackId = track;
    if (window.PegaStore && (selectedTrackId !== track || window.PegaStore.state.activeTrack !== track))
      window.PegaStore.state.activeTrack = track;
    selectedTrackId = track;
  }

  /**
   * @param {boolean} [refresh]
   * @param {boolean} [recordLoaded]
   */
  function route(refresh, recordLoaded) {
    if (!registry) return;
    var hash = parseHash();
    var navigation = resolveNavigation(hash);
    var target = '';
    if (!navigation.missing) {
      if (navigation.exactResult) target = '#history/' + hash.moduleId;
      else if (navigation.trackBound && !navigation.track) target = '#shelf';
      else if (navigation.track && hash.trackId === 'home') target = '#' + encodeURIComponent(navigation.track);
      else if (
        navigation.track &&
        hash.assessmentTrack === undefined &&
        (hash.trackId === 'mock' || hash.trackId === 'review')
      ) {
        target = assessmentHref(navigation.track, hash.trackId, location.hash.split('/').slice(1).join('/'));
      }
    }
    if (target && target !== location.hash) {
      history.replaceState(history.state, '', target);
      hash = parseHash();
      navigation = resolveNavigation(hash);
    }
    var entry = history.state?.quilynEntry || entryPrefix + '/' + ++entrySequence;
    var key = [entry, location.hash, navigation.track].join('|');
    if (!refresh && key === renderedRoute) return;
    renderedRoute = key;
    if (
      entry !== history.state?.quilynEntry ||
      (navigation.trackBound && navigation.track !== history.state?.quilynTrack)
    ) {
      history.replaceState(
        {
          ...history.state,
          quilynEntry: entry,
          ...(navigation.trackBound && navigation.track ? { quilynTrack: navigation.track } : {}),
        },
        '',
      );
    }

    if (window.QuilynStudy) window.QuilynStudy.leaveLesson();
    moduleRequest++;
    if (window.PegaQuiz) window.PegaQuiz.unmount();
    if (window._paCrumbObs) {
      window._paCrumbObs.disconnect();
      window._paCrumbObs = null;
    }
    window.QuilynAssessmentRoute =
      !navigation.missing && navigation.track && (hash.trackId === 'mock' || hash.trackId === 'review')
        ? assessmentRoute(hash, navigation.track, hash.trackId)
        : null;
    if (navigation.trackBound && navigation.track && !navigation.missing) rememberTrack(navigation.track);
    document.body.dataset.area = navigation.area;
    document.body.dataset.view = navigation.view;
    renderSidebar();
    closeSidebarMobile();

    /** @param {QuilynShellMode} mode */
    function setMode(mode) {
      var inTrack = navigation.trackBound && !navigation.missing && !!navigation.track;
      var track = getTrack(inTrack ? navigation.track : selectedTrackId);
      window.QuilynShell?.renderMode(mode, {
        trackId: track?.trackId || null,
        trackName: (track && (window.QuilynFolio?.trackLabel(track) || track.trackName)) || undefined,
        area: navigation.area,
        view: navigation.view,
        inTrack: inTrack,
      });
    }
    if (navigation.missing) {
      setMode('lms');
      var recovery = /** @type {HTMLElement} */ (document.getElementById('paContent'));
      document.title = 'Preparation track unavailable — Quilyn';
      setCrumbs('Preparation track unavailable', null);
      recovery.innerHTML =
        '<div class="pa-empty"><h1 tabindex="-1">Preparation track unavailable</h1><p><a href="#shelf">Choose a track in Library</a></p></div>';
      recovery.querySelector('h1')?.focus();
      return;
    }
    var request = moduleRequest;
    var content = /** @type {HTMLElement} */ (document.getElementById('paContent'));
    if (navigation.exactResult && !window.QuilynJournal && !recordLoaded) {
      setMode('lms');
      content.textContent = 'Loading completed result…';
      window.QuilynRuntime.learning().then(
        function () {
          if (request === moduleRequest) route(true, true);
        },
        function (/** @type {Error} */ error) {
          if (request === moduleRequest) content.textContent = error.message;
        },
      );
      return;
    }
    if (hash.trackId === 'mock' || hash.trackId === 'review') {
      setMode(hash.trackId);
      return;
    }
    setMode('lms');
    if (navigation.view === 'directory') {
      var directoryTrack = getTrack(activeTrackId);
      if (directoryTrack) showDirectory(directoryTrack);
      return;
    }

    /** @param {Error} error */
    function loadFailed(error) {
      if (request === moduleRequest) content.textContent = error.message;
    }
    if (hash.trackId === 'library' || hash.trackId === 'updates') {
      content.textContent = 'Loading library…';
      var title = hash.trackId === 'updates' ? 'What’s new' : 'Concepts';
      setCrumbs(title, null);
      document.title = title + ' — Quilyn';
      window.QuilynRuntime.library()
        .then(function (api) {
          if (request === moduleRequest)
            return api.mount(content, navigation.track || '', /** @type {string} */ (hash.trackId));
        })
        .catch(loadFailed);
      return;
    }
    if (hash.trackId === 'history' || hash.trackId === 'mistakes' || hash.trackId === 'plan') {
      content.textContent = 'Loading learning records…';
      window.QuilynRuntime.personalization()
        .then(function (study) {
          if (request !== moduleRequest) return;
          var title =
            hash.trackId === 'plan'
              ? hash.moduleId === 'bookmarks'
                ? 'Bookmarks'
                : 'Study plan'
              : hash.trackId === 'history'
                ? 'Attempt history'
                : 'Mistakes notebook';
          setCrumbs(title, null);
          document.title = title + ' — Quilyn';
          if (hash.trackId === 'plan')
            study.mount(
              content,
              /** @type {QlTrack} */ (getTrack(activeTrackId)),
              /** @type {string} */ (hash.moduleId),
            );
          else window.QuilynJournal.mount(content, navigation.track || '', /** @type {string} */ (hash.trackId));
        })
        .catch(loadFailed);
      return;
    }

    if (navigation.view === 'folio') {
      var tracks = registry.tracks;
      content.textContent = 'Loading your library…';
      setCrumbs('My library', null);
      document.title = 'My library — Quilyn';
      Promise.all([
        window.QuilynRuntime.folio(),
        window.QuilynRuntime.personalization().catch(function () {
          return null;
        }),
      ])
        .then(function (features) {
          if (request === moduleRequest) features[0].mount(content, tracks, navigation.track || '');
        })
        .catch(loadFailed);
      return;
    }
    if (hash.moduleId) {
      var meta = getModuleMeta(activeTrackId, hash.moduleId);
      if (!meta) {
        var track = /** @type {QlTrack} */ (getTrack(activeTrackId));
        setCrumbs(track.trackName, null);
        document.title = 'Module unavailable — Quilyn';
        content.innerHTML =
          '<div class="pa-empty"><h1 tabindex="-1">Module unavailable</h1><p><a href="#modules/' +
          encodeURIComponent(track.trackId) +
          '">Back to all modules</a></p></div>';
        content.querySelector('h1')?.focus();
        return;
      }
      if (meta.ready === false) {
        renderComingSoon(meta);
        return;
      }
      loadModule(meta);
    } else {
      renderHome();
    }
  }

  /* Home / Dashboard */
  /**
   * @param {QlQuizRecord} rec
   */
  function recentQuizScore(rec) {
    var values = (rec.scoreHistory || []).slice(-3);
    return values.length
      ? Math.round(
          values.reduce(function (a, b) {
            return a + b;
          }, 0) / values.length,
        )
      : rec.highScore;
  }
  /**
   * @param {QlTrack} track
   */
  function buildWeakAreaPanel(track) {
    /** @type {{ idx: number; m: QlModule; rec: QlQuizRecord }[]} */
    var attempted = [];
    track.modules.forEach(function (m, i) {
      var rec = quizRecord(activeTrackId, m.id);
      if (m.ready !== false && rec && rec.attempts > 0 && recentQuizScore(rec) < 70) {
        attempted.push({ idx: i, m: m, rec: rec });
      }
    });
    if (!attempted.length) return '';

    // Lowest recent averages, up to five modules.
    var weak = attempted
      .slice()
      .sort(function (a, b) {
        return recentQuizScore(a.rec) - recentQuizScore(b.rec);
      })
      .slice(0, 5);

    var rows = weak
      .map(function (entry) {
        var pct = recentQuizScore(entry.rec);
        var barColor = pct >= 70 ? 'var(--pa-ok)' : pct >= 50 ? 'var(--pa-brand)' : 'var(--pa-bad)';
        return (
          '<a class="pa-weak-row" href="#' +
          activeTrackId +
          '/' +
          entry.m.id +
          '">' +
          '<div class="pa-weak-info">' +
          '<span class="pa-weak-num">M' +
          (entry.idx + 1) +
          '</span>' +
          '<span class="pa-weak-name">' +
          esc(entry.m.name) +
          '</span>' +
          '</div>' +
          '<div class="pa-weak-bar-wrap">' +
          '<div class="pa-weak-bar" style="width:' +
          pct +
          '%;background:' +
          barColor +
          '"></div>' +
          '</div>' +
          '<span class="pa-weak-pct">' +
          pct +
          '%</span>' +
          '</a>'
        );
      })
      .join('');

    return (
      '<div class="pa-weak-panel">' +
      '<div class="pa-weak-head">Focus Areas <span class="pa-weak-sub">recent quiz averages</span></div>' +
      rows +
      '</div>'
    );
  }

  function renderHome() {
    var track = /** @type {QlTrack} */ (getTrack(activeTrackId));
    setCrumbs(track.trackName, null);
    var ready = track.modules.filter(function (m) {
      return m.ready !== false && m.studyEstimate !== 'Reference';
    });
    var done = ready.filter(function (m) {
      return isModuleComplete(activeTrackId, m.id);
    }).length;
    /** @type {{ track: string; kind: string; subject: string }[]} */
    var events = window.QuilynProgress.read('quilyn_activity', { version: 1, events: [] }).events;
    var last = events
      .slice()
      .reverse()
      .find(function (e) {
        return (
          e.track === activeTrackId &&
          e.kind === 'visit' &&
          ready.some(function (m) {
            return m.id === e.subject;
          })
        );
      });
    var completedIds = ready
      .filter(function (m) {
        return isModuleComplete(activeTrackId, m.id);
      })
      .map(function (m) {
        return m.id;
      });
    var next = selectNextModule(ready, completedIds, last && last.subject);
    var ts = window.PegaStore.state.tracks[activeTrackId] || {};
    var cardsDue = (ts.srs && ts.srs.cards) || {};
    var day = window.QuilynProgress.localDay(new Date());
    var due = Object.keys(cardsDue).filter(function (k) {
      return cardsDue[k].dueDate <= day;
    }).length;
    var mockScores = ts.mock || {};
    var scores = Object.values(mockScores);
    var c = /** @type {HTMLElement} */ (document.getElementById('paContent')),
      request = moduleRequest;
    c.textContent = 'Loading your learning workspace…';
    Promise.all([
      window.QuilynRuntime.home(),
      window.QuilynRuntime.folio().catch(function () {
        return null;
      }),
    ])
      .then(function ([home, folio]) {
        if (request !== moduleRequest) return;
        c.innerHTML = home.render({
          track: track,
          trackLabel: folio?.trackLabel(track),
          next: next,
          returning: !!last,
          resuming: !!(last && next && next.id === last.subject),
          done: done,
          total: ready.length,
          due: due,
          scores: scores,
        });
        window.scrollTo({ top: 0 });
        c.focus({ preventScroll: true });
      })
      .catch(function (/** @type {Error} */ e) {
        if (request === moduleRequest) c.textContent = e.message;
      });
  }

  /**
   * @param {QlModule[]} ready
   * @param {string[]} completed
   * @param {string | null | undefined} [lastId]
   */
  function selectNextModule(ready, completed, lastId) {
    return (
      ready.find(function (m) {
        return m.id === lastId && !completed.includes(m.id);
      }) ||
      ready.find(function (m) {
        return !completed.includes(m.id);
      }) ||
      ready[0]
    );
  }

  /**
   * @param {QlModule} meta
   */
  function renderComingSoon(meta) {
    setCrumbs(/** @type {QlTrack} */ (getTrack(activeTrackId)).trackName, meta.name);
    /** @type {HTMLElement} */ (document.getElementById('paContent')).innerHTML =
      '<h2 class="pa-h2">' +
      esc(meta.name) +
      '</h2>' +
      '<div class="pa-empty">This module is queued for the next content batch.<br>' +
      'Its deep-dive study guide and quiz are being authored.</div>';
    window.scrollTo({ top: 0 });
    /** @type {HTMLElement} */ (document.getElementById('paContent')).focus({ preventScroll: true });
  }

  /* Module loader */
  /**
   * @param {QlModule} meta
   */
  function loadModule(meta) {
    var request = moduleRequest;
    setCrumbs(/** @type {QlTrack} */ (getTrack(activeTrackId)).trackName, meta.name);
    var c = /** @type {HTMLElement} */ (document.getElementById('paContent'));
    c.innerHTML = '<div class="pa-empty">Loading module…</div>';

    /** @param {QuilynModuleData} data */
    var done = function (data) {
      moduleCache[meta.id] = data;
      if (request === moduleRequest) renderModule(meta, data);
    };

    Promise.all([
      moduleCache[meta.id] ? Promise.resolve(moduleCache[meta.id]) : window.QuilynRuntime.json(meta.file),
      window.QuilynRuntime.personalization(),
    ])
      .then(function (results) {
        done(results[0]);
      })
      .catch(function (err) {
        if (window.QuilynLog) window.QuilynLog('warn', 'module-load-failed', { module: meta.id }, err);
        if (request !== moduleRequest) return;
        c.innerHTML =
          '<h2 class="pa-h2">' +
          esc(meta.name) +
          '</h2><div class="pa-empty" role="alert">This module is unavailable. Connect to the internet or download this learning track in Settings for offline use.<br><button class="pa-btn" id="quilyn-retry-module">Try again</button></div>';
        /** @type {HTMLElement} */ (c.querySelector('#quilyn-retry-module')).onclick = function () {
          loadModule(meta);
        };
      });
  }

  /** @param {string} name */
  function lessonIcon(name) {
    return '<svg class="i" aria-hidden="true"><use href="#i-' + esc(name) + '"/></svg>';
  }

  /**
   * @param {string} view
   * @param {string} icon
   * @param {string} label
   * @param {string} compact
   */
  function lessonTab(view, icon, label, compact) {
    return (
      '<button type="button" data-v="' +
      esc(view) +
      '" aria-label="' +
      esc(label) +
      '"' +
      (view === 'guide' ? ' class="active"' : '') +
      '>' +
      lessonIcon(icon) +
      '<span class="tab-label-full tab-label-long">' +
      esc(label) +
      '</span><span class="tab-label-short" aria-hidden="true">' +
      esc(compact) +
      '</span></button>'
    );
  }

  /* Module view injector */
  /**
   * @param {QlModule} meta
   * @param {QuilynModuleData} data
   */
  function renderModule(meta, data) {
    var c = /** @type {HTMLElement} */ (document.getElementById('paContent'));
    var moduleTitle = data.moduleTitle || meta.name;
    var track = getTrack(activeTrackId);
    if (!track) return;
    var index =
      track.modules.findIndex(function (m) {
        return m.id === meta.id;
      }) + 1;
    var base = '#' + encodeURIComponent(activeTrackId) + '/' + encodeURIComponent(meta.id) + '/';
    var title = esc(moduleTitle);
    var resourceLink =
      meta.studyEstimate === 'Reference' && data.moduleUrl
        ? '<p class="resource-access">A Tricentis Academy account may be required. <a target="_blank" rel="noopener noreferrer" href="' +
          esc(data.moduleUrl) +
          '">Open in Tricentis Academy ' +
          lessonIcon('external') +
          '</a></p>'
        : '';
    var tab = parseHash().tab;
    var tabsAvailable = [
      { route: 'guide', icon: 'book', label: 'Study guide', count: data.studyGuide?.length || 0 },
      { route: 'pitfalls', icon: 'alert', label: 'Exam pitfalls', count: data.examPitfalls?.length || 0 },
      { route: 'quiz', icon: 'target', label: 'Practice quiz', count: data.practiceQuiz?.length || 0 },
      { route: 'recap', icon: 'layers', label: 'Quick recap', count: data.quickRecap?.length || 0 },
    ].filter(function (tab) {
      return tab.count > 0;
    });
    document.title = moduleTitle + ' — Quilyn';
    if (tab === 'overview') {
      document.body.dataset.view = 'overview';
      var saved = window.QuilynStudy?.read()?.tracks[activeTrackId]?.positions?.[meta.id];
      c.innerHTML =
        '<a class="route-back" href="#modules/' +
        esc(activeTrackId) +
        '">' +
        lessonIcon('shelf') +
        'All modules</a>' +
        '<article class="chapter-intro"><div><p>' +
        esc(track.trackName) +
        '</p><h1>' +
        title +
        '</h1><p>' +
        esc(meta.studyEstimate || data.estTime || '') +
        '</p>' +
        resourceLink +
        '<a class="route-action" href="' +
        base +
        (saved ? 'resume' : 'guide') +
        '">' +
        (meta.studyEstimate === 'Reference' ? 'Read access notes' : saved ? 'Continue learning' : 'Start reading') +
        lessonIcon('arrow-right') +
        '</a></div>' +
        '<div class="chapter-print" aria-hidden="true"><span>' +
        (meta.studyEstimate === 'Reference' ? lessonIcon('file') : String(index).padStart(2, '0')) +
        '</span></div></article>' +
        '<div class="chapter-spread"><section><h2>In this module</h2>' +
        tabsAvailable
          .map(function (t) {
            return (
              '<a class="chapter-line" href="' +
              base +
              t.route +
              '">' +
              lessonIcon(t.icon) +
              t.label +
              '<small>' +
              t.count +
              '</small>' +
              lessonIcon('arrow-right') +
              '</a>'
            );
          })
          .join('') +
        '</section><section><h2>What you’ll learn</h2>' +
        buildObjectives(data) +
        '</section></div>';
      c.focus({ preventScroll: true });
      window.scrollTo(0, 0);
      return;
    }
    window.QuilynProgress.activity('visit', activeTrackId, meta.id);
    var academyLabel =
      data.moduleId && /^CTFL-/.test(data.moduleId)
        ? 'ISTQB official syllabus'
        : data.moduleId && /^(TAS|TAPI|TDS|AE|TMOB|TESTIM)/.test(data.moduleId)
          ? 'Tricentis Academy'
          : 'Pega Academy';
    var moduleTitleHtml = data.moduleUrl
      ? '<h2 class="pa-h2">' +
        esc(moduleTitle) +
        ' <a class="pa-module-ext" href="' +
        esc(data.moduleUrl) +
        '" target="_blank" rel="noopener" title="View on ' +
        academyLabel +
        '">' +
        academyLabel +
        ' ' +
        lessonIcon('external') +
        '</a></h2>'
      : '<h2 class="pa-h2">' + esc(moduleTitle) + '</h2>';
    c.innerHTML =
      '<a class="route-back" href="' +
      base +
      'overview">' +
      lessonIcon('book') +
      'Module ' +
      index +
      ' · Overview</a>' +
      '<details class="quilyn-module-details"' +
      '><summary>Sources</summary>' +
      moduleTitleHtml +
      '<p class="quilyn-provenance">Independent study notes · ' +
      (data.platformVersion ? 'Version ' + esc(data.platformVersion) : 'Version not documented') +
      ' · ' +
      (data.sourceReviewedOn ? 'Reviewed ' + esc(data.sourceReviewedOn) : 'Review date not documented') +
      (meta.studyEstimate === 'Reference' ? '' : ' · Module mastery: 70% quiz score') +
      (data.practiceQuiz?.length &&
      data.practiceQuiz.every(function (q) {
        return q.examDomain;
      })
        ? ' and a correct answer in each exam domain'
        : '') +
      '</p>' +
      '<p class="quilyn-provenance"><a href="#library">Browse concepts</a> · <a target="_blank" rel="noopener noreferrer" href="https://github.com/emredursun/quilyn/issues/new?title=' +
      encodeURIComponent('Content feedback: ' + activeTrackId + '/' + meta.id) +
      '&amp;body=' +
      encodeURIComponent(
        'Lesson: https://quilyn.pages.dev/#' +
          activeTrackId +
          '/' +
          meta.id +
          '\n\nDescribe the issue and include an official reference if available.\nDo not include personal progress or private data.',
      ) +
      '">Report a content issue ' +
      lessonIcon('external') +
      '</a></p>' +
      '</details><div class="sp-section-bar"><div class="pa-tabs">' +
      lessonTab('guide', 'book', 'Study Guide', 'Study') +
      lessonTab('pitfalls', 'alert', 'Exam Pitfalls', 'Pitfalls') +
      lessonTab('quiz', 'target', 'Practice Quiz', 'Quiz') +
      lessonTab('recap', 'zap', 'Quick Recap', 'Recap') +
      '</div></div>' +
      '<section class="pa-view active" id="v-guide">' +
      resourceLink +
      buildStudyGuide(data) +
      '</section>' +
      '<section class="pa-view" id="v-pitfalls">' +
      buildPitfalls(data) +
      '</section>' +
      '<section class="pa-view" id="v-quiz">' +
      '<span class="pa-quiz-pill" hidden>' +
      '<span class="pqp-track"><span class="pqp-fill"></span></span>' +
      '<span><b class="pqp-g">0</b> of <span class="pqp-t">0</span> checked</span><span><b class="pqp-s">0</b> correct</span>' +
      '</span>' +
      '<div id="paQuizMount"></div></section>' +
      '<section class="pa-view" id="v-recap">' +
      buildRecap(data) +
      '</section>';

    // Hydrate sandboxed interactive iframes (srcdoc set via JS to avoid attribute escaping).
    // The active theme is injected via the __THEME__ token and re-pushed via postMessage on load.
    var theme = currentTheme();
    /** @type {NodeListOf<HTMLIFrameElement>} */ (c.querySelectorAll('iframe.pa-interactive')).forEach(
      function (frame) {
        var idx = parseInt(/** @type {string} */ (frame.getAttribute('data-int')), 10);
        if (isNaN(idx) || pendingInteractives[idx] == null) return;
        window.QuilynRuntime.interactive(String(pendingInteractives[idx]), theme)
          .then(function (/** @type {string} */ html) {
            if (frame.isConnected) frame.srcdoc = html;
          })
          .catch(function (/** @type {unknown} */ err) {
            if (window.QuilynLog) window.QuilynLog('warn', 'exercise-load-failed', {}, err);
            frame.title = 'Exercise unavailable. Connect and reload this module.';
          });
        frame.addEventListener('load', function () {
          try {
            /** @type {Window} */ (frame.contentWindow).postMessage({ type: 'pa-theme', theme: currentTheme() }, '*');
          } catch (e) {}
        });
      },
    );

    // Hydrate PDF libraries: clicking a list item swaps the shared viewer/toolbar.
    c.querySelectorAll('.pa-pdf-lib').forEach(function (lib) {
      var items = lib.querySelectorAll('.pa-pdf-lib-item');
      var frame = /** @type {HTMLIFrameElement} */ (lib.querySelector('.pa-pdf-frame'));
      var dlBtn = /** @type {HTMLAnchorElement} */ (lib.querySelector('.pa-pdf-btn:not(.pa-pdf-btn-ghost)'));
      var openBtn = /** @type {HTMLAnchorElement} */ (lib.querySelector('.pa-pdf-btn-ghost'));
      var titleEl = /** @type {HTMLElement} */ (lib.querySelector('.pa-pdf-lib-title-text'));
      var capEl = /** @type {HTMLElement} */ (lib.querySelector('.pa-pdf-lib-caption'));
      items.forEach(function (btn) {
        btn.addEventListener('click', function () {
          if (btn.classList.contains('active')) return;
          items.forEach(function (b) {
            b.classList.remove('active');
          });
          btn.classList.add('active');
          var src = /** @type {string} */ (btn.getAttribute('data-src'));
          frame.src = src;
          dlBtn.href = src;
          dlBtn.setAttribute('download', btn.getAttribute('data-filename') || '');
          openBtn.href = src;
          titleEl.textContent = btn.getAttribute('data-title') || '';
          capEl.textContent = btn.getAttribute('data-caption') || '';
        });
      });
    });

    if (meta.studyEstimate === 'Reference') {
      c.querySelectorAll('.pa-tabs button:not([data-v="guide"]),#v-quiz,#v-pitfalls,#v-recap').forEach(function (n) {
        n.remove();
      });
    }
    // Tab switching
    var tabs = /** @type {NodeListOf<HTMLButtonElement>} */ (c.querySelectorAll('.pa-tabs button'));
    var views = /** @type {NodeListOf<HTMLElement>} */ (c.querySelectorAll('.pa-view'));
    /** @type {HTMLElement} */ (c.querySelector('.pa-tabs')).setAttribute('role', 'tablist');
    /** @type {HTMLElement} */ (c.querySelector('.pa-tabs')).setAttribute('aria-label', 'Module sections');
    tabs.forEach(function (tab, index) {
      var panel = /** @type {HTMLElement} */ (document.getElementById('v-' + tab.dataset.v));
      tab.id = 'tab-' + tab.dataset.v;
      tab.setAttribute('role', 'tab');
      tab.setAttribute('aria-controls', panel.id);
      tab.setAttribute('aria-selected', String(index === 0));
      tab.tabIndex = index === 0 ? 0 : -1;
      panel.setAttribute('role', 'tabpanel');
      panel.setAttribute('aria-labelledby', tab.id);
      panel.hidden = index !== 0;
      tab.addEventListener('keydown', function (e) {
        var keys = ['ArrowLeft', 'ArrowRight', 'Home', 'End'];
        if (!keys.includes(e.key)) return;
        e.preventDefault();
        var next =
          e.key === 'Home'
            ? 0
            : e.key === 'End'
              ? tabs.length - 1
              : (index + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
        tabs[next].click();
        tabs[next].focus();
      });
    });
    var lessonReady = false;
    var quizMounted = false;
    var pill = /** @type {HTMLElement} */ (c.querySelector('.pa-quiz-pill'));
    tabs.forEach(function (b) {
      b.addEventListener('click', function () {
        tabs.forEach(function (x) {
          x.classList.remove('active');
          x.setAttribute('aria-selected', String(x === b));
          x.tabIndex = x === b ? 0 : -1;
        });
        views.forEach(function (x) {
          x.classList.remove('active');
          x.hidden = true;
        });
        b.classList.add('active');
        if (lessonReady) {
          history.replaceState(history.state, '', base + b.dataset.v);
          renderedRoute = [history.state?.quilynEntry, location.hash, activeTrackId].join('|');
        }
        /** @type {HTMLElement} */ (document.getElementById('v-' + b.getAttribute('data-v'))).classList.add('active');
        /** @type {HTMLElement} */ (document.getElementById('v-' + b.getAttribute('data-v'))).hidden = false;
        if (pill) pill.hidden = b.getAttribute('data-v') !== 'quiz';
        if (b.getAttribute('data-v') === 'quiz' && !quizMounted) {
          mountQuiz(meta, data, pill);
          quizMounted = true;
        }
      });
    });
    window.scrollTo({ top: 0 });
    /** @type {HTMLElement} */ (document.getElementById('paContent')).focus({ preventScroll: true });

    // Activate scroll-aware breadcrumb: shows track only when H2 is visible,
    // expands to "Track / Module" when user has scrolled past the title.
    activateCrumbObserver(moduleTitle);
    if (window.QuilynStudy) window.QuilynStudy.attachLesson(c, activeTrackId, meta.id, parseHash().tab);
    if (parseHash().tab === 'resume') {
      var resume = /** @type {HTMLButtonElement | null} */ (c.querySelector('#sp-resume'));
      if (resume && !resume.hidden) resume.click();
    }
    lessonReady = true;
    var targetSection = parseHash().section;
    if (targetSection && parseHash().tab === 'guide') {
      var target = Array.from(c.querySelectorAll('#v-guide [data-section-id]')).find(function (el) {
        return el.getAttribute('data-section-id') === targetSection;
      });
      if (target) {
        var heading = /** @type {HTMLElement} */ (target.querySelector('h3'));
        heading.focus({ preventScroll: true });
        heading.scrollIntoView({ block: 'start' });
      } else {
        var notice = document.createElement('p');
        notice.className = 'jl-meta';
        notice.setAttribute('role', 'status');
        notice.textContent = 'This lesson section is no longer available. The current study guide is shown.';
        /** @type {HTMLElement} */ (c.querySelector('.pa-tabs')).before(notice);
      }
    }
  }

  /**
   * @param {QuilynModuleData} data
   */
  function buildObjectives(data) {
    var obj = data.learningObjectives || [];
    if (!obj.length) return '';
    var topicsAcademyLabel =
      data.moduleId && /^CTFL-/.test(data.moduleId)
        ? 'ISTQB official syllabus'
        : data.moduleId && /^(TAS|TAPI|TDS|AE|TMOB|TESTIM)/.test(data.moduleId)
          ? 'Tricentis Academy'
          : 'Pega Academy';
    var topicsHtml = '';
    if (data.topics && data.topics.length) {
      topicsHtml =
        '<div class="pa-topics">' +
        '<div class="pa-topics-head"><svg class="i" aria-hidden="true"><use href="#i-book"/></svg> ' +
        topicsAcademyLabel +
        ' Topics</div>' +
        '<div class="pa-topics-links">' +
        data.topics
          .map(function (t) {
            if (!t.url) return '<span class="pa-topic-link">' + esc(t.title) + ' · HTTPS source unavailable</span>';
            return (
              '<a class="pa-topic-link" href="' +
              esc(t.url) +
              '" target="_blank" rel="noopener">' +
              esc(t.title) +
              (t.duration ? ' <span class="pa-topic-dur">· ' + esc(t.duration) + '</span>' : '') +
              ' ' +
              lessonIcon('external') +
              '</a>'
            );
          })
          .join('') +
        (data.moduleQuizUrl
          ? '<a class="pa-topic-link pa-quiz-ext" href="' +
            esc(data.moduleQuizUrl) +
            '" target="_blank" rel="noopener">Module Quiz ' +
            lessonIcon('external') +
            '</a>'
          : '') +
        '</div></div>';
    }
    return (
      '<div class="pa-objectives"><div class="pa-obj-head"><svg class="i" aria-hidden="true"><use href="#i-target"/></svg> By the end of this module, you can:</div>' +
      '<ul>' +
      obj
        .map(function (o) {
          return '<li>' + esc(o) + '</li>';
        })
        .join('') +
      '</ul>' +
      (data.estTime ? '<div class="pa-obj-meta">' + lessonIcon('clock') + ' ' + esc(data.estTime) + '</div>' : '') +
      topicsHtml +
      '</div>'
    );
  }

  /**
   * @param {QuilynModuleData} data
   */
  function buildStudyGuide(data) {
    pendingInteractives = []; // reset per render; iframes are hydrated in renderModule
    var sg = data.studyGuide || [];
    var header = '';
    if (!sg.length) return header || '<div class="pa-empty">No study guide content.</div>';
    return (
      header +
      sg
        .map(function (sec) {
          var inner = '';
          (sec.elements || []).forEach(function (el) {
            if (el.type === 'concept') {
              var cItemsHtml = '';
              if (el.items && el.items.length) {
                cItemsHtml =
                  '<ul class="pa-concept-items">' +
                  el.items
                    .map(function (i) {
                      return '<li>' + esc(i) + '</li>';
                    })
                    .join('') +
                  '</ul>';
              }
              inner +=
                '<div class="pa-concept"><span class="pa-tag">Core concept</span>' +
                '<span class="term">' +
                esc(el.term) +
                '</span>' +
                (el.description ? '<span class="desc">' + esc(el.description) + '</span>' : '') +
                cItemsHtml +
                '</div>';
            } else if (el.type === 'analogy') {
              inner += '<div class="pa-analogy"><span class="pa-tag">Analogy</span>' + esc(el.text) + '</div>';
            } else if (el.type === 'text') {
              inner += '<p>' + esc(el.text) + '</p>';
            } else if (el.type === 'steps') {
              inner +=
                '<div class="pa-steps">' +
                (el.title ? '<div class="pa-steps-title">' + esc(el.title) + '</div>' : '') +
                '<ol class="pa-steps-list">' +
                (el.items || [])
                  .map(function (i) {
                    return '<li>' + esc(i) + '</li>';
                  })
                  .join('') +
                '</ol></div>';
            } else if (el.type === 'exercise') {
              inner +=
                '<div class="pa-exercise"><span class="pa-tag">Try first</span>' +
                (el.title ? '<div class="pa-exercise-title">' + esc(el.title) + '</div>' : '') +
                '<p>' +
                esc(el.prompt) +
                '</p>' +
                '<details class="pa-exercise-solution"><summary>Show solution</summary><p>' +
                esc(el.solution) +
                '</p></details></div>';
            } else if (el.type === 'list') {
              inner +=
                '<div class="pa-list">' +
                (el.title ? '<div class="pa-list-title">' + esc(el.title) + '</div>' : '') +
                '<ul class="pa-list-items">' +
                (el.items || [])
                  .map(function (i) {
                    return '<li>' + esc(i) + '</li>';
                  })
                  .join('') +
                '</ul></div>';
            } else if (el.type === 'table') {
              var tHead = el.headers
                ? '<thead><tr>' +
                  el.headers
                    .map(function (h) {
                      return '<th scope="col">' + esc(h) + '</th>';
                    })
                    .join('') +
                  '</tr></thead>'
                : '';
              var tBody =
                '<tbody>' +
                (el.rows || [])
                  .map(function (row) {
                    return (
                      '<tr>' +
                      row
                        .map(function (cell) {
                          return '<td>' + esc(cell) + '</td>';
                        })
                        .join('') +
                      '</tr>'
                    );
                  })
                  .join('') +
                '</tbody>';
              inner +=
                '<div class="pa-table-wrap" tabindex="0"><table class="pa-inline-table">' +
                tHead +
                tBody +
                '</table></div>';
            } else if (el.type === 'note') {
              inner += '<div class="pa-note">' + linkify(el.text) + '</div>';
            } else if (el.type === 'warning') {
              inner += '<div class="pa-warning">' + linkify(el.text) + '</div>';
            } else if (el.type === 'links') {
              var linksHtml =
                '<div class="pa-links">' +
                (el.title ? '<div class="pa-links-title">' + esc(el.title) + '</div>' : '') +
                '<ul class="pa-links-list">' +
                (el.items || [])
                  .map(function (item) {
                    return (
                      '<li><a href="' +
                      esc(item.url) +
                      '" target="_blank" rel="noopener noreferrer">' +
                      esc(item.label) +
                      '</a>' +
                      (item.note ? '<span class="pa-links-note"> — ' + esc(item.note) + '</span>' : '') +
                      '</li>'
                    );
                  })
                  .join('') +
                '</ul></div>';
              inner += linksHtml;
            } else if (el.type === 'diagram') {
              // Authored, trusted inline SVG — injected raw so it renders as a figure.
              inner +=
                '<figure class="pa-figure" tabindex="0" aria-label="Lesson diagram" title="On narrow screens, scroll horizontally to explore the diagram.">' +
                (el.svg || '') +
                (el.caption ? '<figcaption>' + esc(el.caption) + '</figcaption>' : '') +
                '</figure>';
            } else if (el.type === 'pdf') {
              // Embedded PDF, rendered natively by the browser's built-in viewer.
              inner +=
                '<div class="pa-pdf-wrap">' +
                (el.title ? '<div class="pa-pdf-title">' + lessonIcon('file') + ' ' + esc(el.title) + '</div>' : '') +
                '<div class="pa-pdf-toolbar">' +
                '<a class="pa-pdf-btn" href="' +
                esc(el.src) +
                '" download="' +
                esc(el.filename || '') +
                '">' +
                lessonIcon('download') +
                ' Download PDF</a>' +
                '<a class="pa-pdf-btn pa-pdf-btn-ghost" href="' +
                esc(el.src) +
                '" target="_blank" rel="noopener noreferrer">' +
                lessonIcon('external') +
                ' Open in new tab</a>' +
                '</div>' +
                '<iframe class="pa-pdf-frame" src="' +
                esc(el.src) +
                '" ' +
                'style="height:' +
                (parseInt(/** @type {string} */ (/** @type {unknown} */ (el.height)), 10) || 900) +
                'px" loading="lazy" ' +
                'title="' +
                esc(el.title || 'PDF document') +
                '"></iframe>' +
                (el.caption ? '<div class="pa-pdf-caption">' + esc(el.caption) + '</div>' : '') +
                '</div>';
            } else if (el.type === 'pdf-library') {
              // One shared PDF viewer; clicking a list item swaps the iframe/toolbar (hydrated in renderModule).
              var libItems = el.items || [];
              var firstDoc = libItems[0] || {};
              inner +=
                '<div class="pa-pdf-lib">' +
                '<div class="pa-pdf-lib-list">' +
                libItems
                  .map(function (it, i) {
                    return (
                      '<button type="button" class="pa-pdf-lib-item' +
                      (i === 0 ? ' active' : '') +
                      '" ' +
                      'data-src="' +
                      esc(it.src || '') +
                      '" data-filename="' +
                      esc(it.filename || '') +
                      '" ' +
                      'data-title="' +
                      esc(it.title || '') +
                      '" data-caption="' +
                      esc(it.caption || '') +
                      '">' +
                      lessonIcon('file') +
                      ' ' +
                      esc(it.title || '') +
                      '</button>'
                    );
                  })
                  .join('') +
                '</div>' +
                '<div class="pa-pdf-lib-viewer">' +
                '<div class="pa-pdf-lib-title">' +
                lessonIcon('file') +
                ' <span class="pa-pdf-lib-title-text">' +
                esc(firstDoc.title || '') +
                '</span></div>' +
                '<div class="pa-pdf-toolbar">' +
                '<a class="pa-pdf-btn" href="' +
                esc(firstDoc.src || '') +
                '" download="' +
                esc(firstDoc.filename || '') +
                '">' +
                lessonIcon('download') +
                ' Download PDF</a>' +
                '<a class="pa-pdf-btn pa-pdf-btn-ghost" href="' +
                esc(firstDoc.src || '') +
                '" target="_blank" rel="noopener noreferrer">' +
                lessonIcon('external') +
                ' Open in new tab</a>' +
                '</div>' +
                '<iframe class="pa-pdf-frame" src="' +
                esc(firstDoc.src || '') +
                '" ' +
                'style="height:' +
                (parseInt(/** @type {string} */ (/** @type {unknown} */ (el.height)), 10) || 900) +
                'px" loading="lazy" ' +
                'title="PDF document"></iframe>' +
                '<div class="pa-pdf-lib-caption">' +
                esc(firstDoc.caption || '') +
                '</div>' +
                '</div>' +
                '</div>';
            } else if (el.type === 'interactive') {
              // Self-contained HTML exercise rendered in a sandboxed iframe.
              var idx = pendingInteractives.push(el.html || '') - 1;
              inner +=
                '<div class="pa-interactive-wrap">' +
                (el.title ? '<div class="pa-int-title">' + esc(el.title) + '</div>' : '') +
                '<iframe class="pa-interactive" data-int="' +
                idx +
                '" ' +
                'sandbox="allow-scripts" loading="lazy" ' +
                'style="height:' +
                (parseInt(/** @type {string} */ (/** @type {unknown} */ (el.height)), 10) || 360) +
                'px"' +
                ' title="' +
                esc(el.title || 'Interactive exercise') +
                '"></iframe>' +
                '</div>';
            }
          });
          if (sec.bulletPoints && sec.bulletPoints.length) {
            inner +=
              '<ul class="pa-bullets">' +
              sec.bulletPoints
                .map(function (b) {
                  return '<li>' + linkify(b) + '</li>';
                })
                .join('') +
              '</ul>';
          }
          return (
            '<div class="pa-section"' +
            (sec.sectionId ? ' data-section-id="' + esc(sec.sectionId) + '"' : '') +
            '><h3 tabindex="-1">' +
            esc(sec.sectionTitle) +
            '</h3>' +
            inner +
            '</div>'
          );
        })
        .join('')
    );
  }

  /**
   * @param {QuilynModuleData} data
   */
  function buildPitfalls(data) {
    var ps = data.examPitfalls || [];
    if (!ps.length) return '<div class="pa-empty">No exam pitfalls listed.</div>';
    var cards = ps
      .map(function (p, i) {
        var num = i + 1 < 10 ? '0' + (i + 1) : '' + (i + 1);
        return (
          '<div class="pa-pitfall">' +
          '<div class="pa-pf-hd">' +
          '<span class="pa-pf-num">' +
          num +
          '</span>' +
          '<span class="pa-pf-title-text">' +
          esc(p.title) +
          '</span>' +
          '</div>' +
          '<div class="pa-pf-trap">' +
          '<div class="pa-pf-lbl"><span class="pa-pf-icon">' +
          lessonIcon('alert') +
          '</span> Common mistake</div>' +
          '<p>' +
          esc(p.trapDescription) +
          '</p>' +
          '</div>' +
          '<div class="pa-pf-fix">' +
          '<div class="pa-pf-lbl"><span class="pa-pf-icon">' +
          lessonIcon('check') +
          '</span> Best practice</div>' +
          '<p>' +
          esc(p.bestPractice) +
          '</p>' +
          '</div>' +
          '</div>'
        );
      })
      .join('');
    return '<div class="pa-pitfalls-wrap">' + cards + '</div>';
  }

  /**
   * @param {QuilynModuleData} data
   */
  function buildRecap(data) {
    var r = data.quickRecap || [];
    if (!r.length) return '<div class="pa-empty">No quick recap available.</div>';
    return (
      '<table class="pa-recap" aria-label="Quick recap"><tbody>' +
      r
        .map(function (row) {
          if (typeof row === 'string') return '<tr><td colspan="2">' + esc(row) + '</td></tr>';
          return '<tr><th scope="row">' + esc(row.key) + '</th><td>' + esc(row.value) + '</td></tr>';
        })
        .join('') +
      '</tbody></table>'
    );
  }

  /**
   * @param {QlModule} meta
   * @param {QuilynModuleData} data
   * @param {HTMLElement} pill
   */
  function mountQuiz(meta, data, pill) {
    var mount = /** @type {HTMLElement} */ (document.getElementById('paQuizMount'));
    var questions = data.practiceQuiz || [];
    if (!questions.length) {
      mount.innerHTML = '<div class="pa-empty">No quiz for this module.</div>';
      return;
    }
    var quizRoot = mount;
    var topics = data.quizTopics || [];
    /** @type {HTMLSelectElement | null} */
    var selector = null;
    if (topics.length) {
      mount.innerHTML =
        '<label for="paQuizScope">Practice scope</label> <select id="paQuizScope"><option value="">Full chapter quiz (' +
        questions.length +
        ' questions)</option>' +
        topics
          .map(function (topic) {
            return '<option value="' + esc(topic.id) + '">' + esc(topic.id + ' · ' + topic.title) + '</option>';
          })
          .join('') +
        '</select><p class="quilyn-provenance">Topic practice starts fresh when you switch. Chapter answers stay saved. Only a full chapter quiz updates module mastery; topic attempts appear in your history.</p><div id="paQuizQuestions"></div>';
      quizRoot = /** @type {HTMLElement} */ (mount.querySelector('#paQuizQuestions'));
      selector = /** @type {HTMLSelectElement} */ (mount.querySelector('#paQuizScope'));
    }
    function drawQuiz() {
      var scope = selector ? selector.value : '';
      var selected = scope
        ? questions.filter(function (question) {
            return question.learningObjectiveId === scope;
          })
        : questions;
      PegaQuiz.render(
        quizRoot,
        selected,
        scope
          ? null
          : function (pct, _score, _total, hasDomainCoverage) {
              recordQuiz(activeTrackId, meta.id, pct, hasDomainCoverage);
              renderSidebar(); // reflect completion immediately
            },
        pill,
        Boolean(scope),
        {
          track: activeTrackId,
          moduleId: meta.id,
          name: scope ? meta.name + ' · ' + scope : meta.name,
          practiceScope: scope ? 'topic' : 'chapter',
          domain: data.examDomain || meta.examDomain || 'General',
        },
      );
    }
    if (selector) selector.addEventListener('change', drawQuiz);
    drawQuiz();
  }

  /* Chrome */
  /**
   * @param {string} track
   * @param {string | null} module
   */
  function setCrumbs(track, module) {
    var el = /** @type {QuilynCrumbsElement} */ (document.getElementById('paCrumbs'));
    // Store context for the scroll-aware observer
    el._paTrack = track;
    el._paModule = module || null;
    el.title = module ? track + ' / ' + module : track;
    // On initial call always show track only.
    // activateCrumbObserver() will expand to "Track / Module" once H2 scrolls away.
    el.innerHTML = '<b>' + esc(track) + '</b>';
    // Tear down any previous observer so stale modules don't pollute new navigation.
    if (window._paCrumbObs) {
      window._paCrumbObs.disconnect();
      window._paCrumbObs = null;
    }
  }

  /**
   * Scroll-aware breadcrumb using IntersectionObserver.
   * - H2 visible  → breadcrumb shows only track name  (no duplication with the on-screen title)
   * - H2 scrolled away → breadcrumb expands to "Track / Module" (provides context)
   * @param {string} moduleName
   */
  function activateCrumbObserver(moduleName) {
    if (!window.IntersectionObserver || !moduleName) return;
    var h2 = document.querySelector('.pa-h2');
    var el = /** @type {QuilynCrumbsElement} */ (document.getElementById('paCrumbs'));
    if (!h2 || !el) return;
    var trackName = el._paTrack;

    window._paCrumbObs = new IntersectionObserver(
      function (entries) {
        var visible = entries[0].isIntersecting;
        if (visible) {
          // Title on screen — breadcrumb shows only track (clean, no duplicate)
          el.innerHTML = '<b>' + esc(trackName) + '</b>';
        } else {
          // Title scrolled away — breadcrumb provides full navigation context
          el.innerHTML = esc(trackName) + ' / <b>' + esc(moduleName) + '</b>';
        }
      },
      {
        threshold: 0,
        rootMargin: '-60px 0px 0px 0px', // offset for the sticky topbar height
      },
    );

    window._paCrumbObs.observe(h2);
  }
  function closeSidebarMobile() {
    window.QuilynMobileNav.close();
  }

  /* Boot */
  function boot() {
    window.QuilynMobileNav.init();
    window.addEventListener('hashchange', function () {
      route();
    });
    window.addEventListener('popstate', function () {
      route();
    });
    window.addEventListener('quilyn-progress-external', function (e) {
      if (!registry) return;
      var current = parseHash();
      if (e.detail.key === 'pega_theme') {
        var theme = window.QuilynProgress.read('pega_theme', 'light');
        document.documentElement.setAttribute('data-theme', theme);
        var icon = document.querySelector('#paThemeIcon use');
        if (icon) icon.setAttribute('href', theme === 'light' ? '#i-sun' : '#i-moon');
      }
      if (
        ['plan', 'history', 'mistakes'].includes(/** @type {string} */ (current.trackId)) ||
        (!current.moduleId &&
          (!current.trackId || current.trackId === 'home' || current.trackId === 'shelf' || getTrack(current.trackId)))
      ) {
        if (current.trackId === 'plan' && document.activeElement && document.activeElement.matches('input,select'))
          return;
        // Store receives its storage event after Progress dispatches this one.
        Promise.resolve().then(function () {
          if (
            ['pega_lms_state', 'pega_universal_state', 'quilyn_study', 'quilyn_learning', null].includes(e.detail.key)
          )
            route(true);
        });
      } else if (e.detail.key === 'pega_lms_state' && current.trackId !== 'mock' && current.trackId !== 'review')
        renderSidebar();
    });
    watchThemeForInteractives();

    window.QuilynRuntime.json(REGISTRY_URL)
      .then(function (/** @type {QlRegistry} */ data) {
        registry = data;
        window.QuilynRegistry = data;
        var stored = /** @type {StoredUniversalState | null} */ (
          window.QuilynProgress.read('pega_universal_state', null)
        );
        selectedTrackId = getTrack(stored?.activeTrack || null)?.trackId || null;
        window.QuilynActiveTrackId = selectedTrackId || '';
        route();
      })
      .catch(function (/** @type {Error} */ err) {
        if (window.QuilynLog) window.QuilynLog('error', 'registry-load-failed', { from: 'engine' }, err);
        /** @type {HTMLElement} */ (document.getElementById('paContent')).innerHTML =
          '<div class="pa-empty">Could not load <code>data/registry.json</code>.<br>' +
          'Browsers block local <code>fetch()</code> from <code>file://</code>. Run a local server:<br><br>' +
          '<code>python3 -m http.server</code><br>then open <code>http://localhost:8000</code><br><br>' +
          '<small>' +
          esc(err.message) +
          '</small></div>';
      });
  }

  document.addEventListener('DOMContentLoaded', boot);
})();

/* =====================================================================
   app-shell.js — Application chrome, theme and view mounting
   engine.js is the sole route dispatcher.
   Manages: theme toggle, nav active state, mock/review view mount/unmount,
   LMS chrome show/hide.
   Never touches engine.js, quiz-engine.js, or data/*.
   ===================================================================== */
(function (global) {
  'use strict';

  var THEME_KEY = 'pega_theme';
  var htmlEl = document.documentElement;
  /** @type {QuilynShellMode | null} */
  var currentMode = null;
  /** @type {QuilynShellContext | undefined} */
  var currentContext;

  /* ── Theme ──────────────────────────────────────────────────────────── */
  function currentTheme() {
    return htmlEl.getAttribute('data-theme') || 'dark';
  }

  /** @param {string} t */
  function applyTheme(t) {
    htmlEl.setAttribute('data-theme', t);
    global.QuilynProgress.write(THEME_KEY, t);
    syncThemeIcon(t);
  }

  /** @param {string} t */
  function syncThemeIcon(t) {
    /* Engine's topbar icon (index.html) */
    var iconUse = document.querySelector('#paThemeIcon use');
    if (iconUse) iconUse.setAttribute('href', t === 'light' ? '#i-sun' : '#i-moon');
  }

  /* ── Engine DOM references (engine.js owns these, we borrow them) ───── */
  function getContent() {
    return document.getElementById('paContent');
  }
  function getSidebar() {
    return document.getElementById('paModList');
  }
  function getCrumbs() {
    return document.getElementById('paCrumbs');
  }

  /* ── LMS chrome helpers ─────────────────────────────────────────────── */
  /** @param {boolean} visible */
  function setLmsChrome(visible) {
    ['.pa-progress-mini', '#paTrackSelect'].forEach(function (sel) {
      var el = /** @type {HTMLElement | null} */ (document.querySelector(sel));
      if (el) el.style.display = visible ? '' : 'none';
    });
  }

  /* ── Global and track navigation ────────────────────────────────────── */
  function setWorkspaceLinks() {
    var context = currentContext;
    var track = context?.trackId || '';
    var inside = Boolean(context?.inTrack && track);
    var workspace = document.getElementById('paWorkspace');
    var shortcut = document.getElementById('paNavHome');
    var studyHref = '#' + encodeURIComponent(track);
    if (shortcut) {
      shortcut.hidden = inside || !track;
      if (track) shortcut.setAttribute('href', studyHref);
      else shortcut.removeAttribute('href');
    }
    ['paBookmarksLink', 'paTrackTools'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.hidden = !track;
    });
    if (!workspace) return;
    workspace.hidden = !inside;
    if (!inside) return;

    document.getElementById('paTrackStudy')?.setAttribute('href', studyHref);
    document.getElementById('paNavReview')?.setAttribute('href', global.QuilynRoutes.assessment(track, 'review'));
    document.getElementById('paNavMock')?.setAttribute('href', global.QuilynRoutes.assessment(track, 'mock'));
    const name = document.getElementById('paWorkspaceName');
    if (!name) return;
    const book = global.QuilynRegistry?.tracks.find(function (item) {
      return item.trackId === track;
    });
    name.textContent = (book && global.QuilynFolio?.trackLabel(book)) || context?.trackName || track;
    if (book && !global.QuilynFolio)
      global.QuilynRuntime.folio()
        .then(function (folio) {
          if (currentContext === context) name.textContent = folio.trackLabel(book);
        })
        .catch(function () {
          /* Keep the registry label when the Library feature is unavailable. */
        });
  }

  /** @param {QuilynShellMode} mode */
  function setNavActive(mode) {
    var view = currentContext?.view || '';
    var area = currentContext?.area || '';
    var hash = global.location?.hash.toLowerCase().replace(/\/+$/, '') || '';
    var childAssessment =
      mode === 'mock'
        ? document.querySelector('#mv-results:not(.v-hide), #mv-exam:not(.v-hide)')
        : mode === 'review' && document.querySelector('#rv-session:not(.v-hide), #rv-summary:not(.v-hide)');
    document.querySelectorAll('.pa-nav a[data-nav-area], .track-nav a[data-nav-area]').forEach(function (a) {
      var active = a.getAttribute('data-nav-area') === area && (area === 'library' || currentContext?.inTrack === true);
      a.classList.toggle('active', active);
      if (!active) {
        a.removeAttribute('aria-current');
        return;
      }
      var exact =
        view === 'folio' || view === 'path' || (a.getAttribute('href')?.toLowerCase() === hash && !childAssessment);
      a.setAttribute('aria-current', exact ? 'page' : 'location');
    });
    document.querySelectorAll('.drawer-links a, .pa-topbar-tools a').forEach(function (a) {
      var href = a.getAttribute('href')?.toLowerCase();
      var exact =
        (href === hash && href !== '#shelf') || (view === 'directory' && /^#modules(?:\/|$)/.test(href || ''));
      if (exact) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
  }

  /* ── Crumbs ─────────────────────────────────────────────────────────── */
  /** @param {string} label */
  function setCrumbs(label) {
    var el = /** @type {QuilynCrumbsElement | null} */ (getCrumbs());
    if (!el || !label) return;
    if (global._paCrumbObs) {
      global._paCrumbObs.disconnect();
      global._paCrumbObs = null;
    }
    el._paTrack = label;
    el._paModule = null;
    el.title = label;
    el.innerHTML = '<span class="pa-crumb pa-crumb--app">' + label + '</span>';
  }

  /* ── Mode transitions ───────────────────────────────────────────────── */
  function enterLms() {
    currentMode = 'lms';
    setLmsChrome(true);
    document.title = 'Quilyn — Free Certification Exam Prep (ISTQB, Pega, Tosca & Testim)';
  }

  function enterMock() {
    if (currentMode === 'mock') return; /* already mounted — idempotent */
    if (currentMode === 'review' && global.ReviewView) global.ReviewView.unmount();

    var contentEl = getContent();
    if (!contentEl) return;

    currentMode = 'mock';
    setLmsChrome(false);
    setCrumbs('Mock Exams');
    document.title = 'Mock Exams — Quilyn';
    contentEl.innerHTML = '<pega-mock-view></pega-mock-view>';
  }

  function enterReview() {
    if (currentMode === 'review') return; /* already mounted — idempotent */
    if (currentMode === 'mock' && global.MockView) global.MockView.unmount();

    var contentEl = getContent();
    if (!contentEl) return;

    currentMode = 'review';
    setLmsChrome(false);
    setCrumbs('Smart Review');
    document.title = 'Smart Review — Quilyn';
    contentEl.innerHTML = '<pega-review-view>Loading Smart Review…</pega-review-view>';
    var view = contentEl.querySelector('pega-review-view');
    if (global.QuilynRuntime && global.QuilynRuntime.review)
      global.QuilynRuntime.review().catch(function (/** @type {Error} */ err) {
        if (view?.isConnected) view.textContent = err.message;
      });
  }

  /* ── Boot (runs after DOMContentLoaded, after engine.js registered) ─── */
  function boot() {
    /* ── Theme toggle ─────── */
    var toggleBtn = document.getElementById('paThemeToggle');
    if (toggleBtn) {
      toggleBtn.addEventListener('click', function () {
        applyTheme(currentTheme() === 'light' ? 'dark' : 'light');
      });
    }
    syncThemeIcon(currentTheme());

    /* ── Search button ─────── */
    var searchBtn = document.getElementById('paSearchBtn');
    if (searchBtn) {
      searchBtn.addEventListener('click', function () {
        if (global.PegaSearch) global.PegaSearch.show();
      });
    }

    /* ── Settings button ───── */
    var settingsBtn = document.getElementById('paSettingsBtn');
    if (settingsBtn) {
      settingsBtn.addEventListener('click', function () {
        global.QuilynMobileNav.close();
        if (global.PegaSettings) global.PegaSettings.show();
      });
    }

    /** @type {NodeListOf<HTMLAnchorElement>} */ (
      document.querySelectorAll('.track-nav [data-nav-area="mock"], .track-nav [data-nav-area="review"]')
    ).forEach(function (link) {
      link.addEventListener('click', function (event) {
        if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button) return;
        if (
          (currentMode === 'mock' || currentMode === 'review') &&
          link.getAttribute('href') === location.hash &&
          link.getAttribute('aria-current') === 'location' &&
          !document.querySelector('[data-assessment-focus]:not(.v-hide)')
        ) {
          event.preventDefault();
          global.QuilynShell.renderMode(currentMode, currentContext);
        }
      });
    });
    global.addEventListener?.('quilyn-assessment-phase', function () {
      if (currentMode) setNavActive(currentMode);
    });

    /* Tear down the previous view before inserting its replacement. Custom
       element connection callbacks can run before the old node disconnects. */
    global.QuilynShell = {
      renderMode: function (mode, context) {
        currentContext = context;
        setWorkspaceLinks();
        if (global.MockView) global.MockView.unmount();
        if (global.ReviewView) global.ReviewView.unmount();
        var sidebar = getSidebar();
        if (sidebar && (mode === 'mock' || mode === 'review')) sidebar.textContent = 'Loading…';
        if (mode === 'mock') {
          currentMode = null;
          enterMock();
        } else if (mode === 'review') {
          currentMode = null;
          enterReview();
        } else enterLms();
        setNavActive(mode);
      },
    };

    /* Initial dispatch */
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})(window);

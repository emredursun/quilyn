/* =====================================================================
   Quilyn — search.js
   On-demand learning content search overlay.
   Exposes window.PegaSearchView = { show, hide }
   ===================================================================== */
(function (global) {
  'use strict';

  /** @type {QlRegistry | null} */
  var registry = null;
  /** @type {QlCatalogue | null} */
  var catalogue = null;
  /** @type {HTMLDivElement | null} */
  var overlay = null;
  /** @type {number | null} */
  var debounceTimer = null;
  /** @type {Promise<QlRegistry | null> | null} */
  var registryPromise = null;
  /** @type {HTMLElement | null} */
  var returnFocus = null;
  var currentTrack = global.QuilynActiveTrackId ?? global.PegaStore?.state.activeTrack ?? '',
    opening = 0;

  function loadRegistry() {
    if (registry && catalogue) return Promise.resolve(registry);
    if (registryPromise) return registryPromise;
    registryPromise = Promise.all([
      global.QuilynRuntime.json('data/registry.json'),
      global.QuilynRuntime.json('data/library-index.json').catch(function () {
        return null;
      }),
      global.QuilynRuntime.library(),
    ])
      .then(function (values) {
        registry = values[0];
        catalogue = values[1];
        registryPromise = null;
        return registry;
      })
      .catch(function (err) {
        registryPromise = null;
        throw err;
      });
    return registryPromise;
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

  /**
   * @param {string} text
   * @param {string} query
   */
  function highlight(text, query) {
    if (!query) return esc(text);
    var lo = text.toLowerCase();
    var idx = lo.indexOf(query.toLowerCase());
    if (idx < 0) return esc(text);
    return (
      esc(text.slice(0, idx)) +
      '<mark class="pa-srch-hl">' +
      esc(text.slice(idx, idx + query.length)) +
      '</mark>' +
      esc(text.slice(idx + query.length))
    );
  }

  /**
   * @param {string} query
   */
  function search(query) {
    var needle = query.trim().toLowerCase();
    if (!needle) return [];
    var tracks = (registry?.tracks || [])
      .map(function (track) {
        return {
          track: track.trackId,
          title: global.QuilynFolio?.trackLabel(track) || track.trackName,
          officialName: track.trackName,
          href: '#' + encodeURIComponent(track.trackId),
          kind: 'Preparation track',
          moduleTitle: '',
        };
      })
      .filter(function (item) {
        return [item.title, item.officialName, item.track].some(function (text) {
          return text.toLowerCase().includes(needle);
        });
      })
      .sort(function (a, b) {
        return Number(b.track === currentTrack) - Number(a.track === currentTrack);
      });
    var content = global.QuilynLibrary ? global.QuilynLibrary.search(registry, catalogue, currentTrack, query) : [];
    return [...tracks, ...content].slice(0, 20);
  }

  /**
   * @param {string} query
   * @param {Element} resultsEl
   */
  function renderResults(query, resultsEl) {
    if (!query.trim()) {
      resultsEl.innerHTML = '<div class="pa-srch-hint">Search preparation tracks, modules, topics and concepts.</div>';
      return;
    }
    if (!registry) {
      resultsEl.innerHTML = '<div class="pa-srch-hint">Loading…</div>';
      return;
    }
    var found = search(query);
    if (!found.length) {
      resultsEl.innerHTML = '<div class="pa-srch-hint">No learning content found for "<b>' + esc(query) + '</b>"</div>';
      return;
    }
    resultsEl.innerHTML =
      (catalogue
        ? ''
        : '<div class="pa-srch-hint">Topics and concepts are unavailable. Showing preparation tracks and modules.</div>') +
      found
        .map(function (item) {
          var track = /** @type {QlRegistry} */ (registry).tracks.find(function (t) {
            return t.trackId === item.track;
          });
          return (
            '<a class="pa-srch-item" href="' +
            esc(item.href) +
            '">' +
            '<span class="pa-srch-badge">' +
            esc(item.track) +
            '</span>' +
            '<span class="pa-srch-name">' +
            highlight(item.title, query.trim()) +
            '</span>' +
            '<span class="pa-srch-track">' +
            esc(
              item.kind === 'Preparation track'
                ? item.kind
                : item.kind + ' · ' + (item.moduleTitle || (track && track.trackName) || item.track),
            ) +
            '</span></a>'
          );
        })
        .join('');
  }

  /** @param {PegaSearchReturn} [restored] */
  function show(restored) {
    var started = ++opening;
    currentTrack = restored?.track ?? global.QuilynActiveTrackId ?? global.PegaStore?.state.activeTrack ?? '';
    if (!overlay || overlay.style.display === 'none')
      returnFocus = restored
        ? document.getElementById('paSearchBtn')
        : /** @type {HTMLElement | null} */ (document.activeElement);
    if (!overlay) mount();
    var dialog = /** @type {HTMLDivElement} */ (overlay);
    var input = /** @type {HTMLInputElement} */ (dialog.querySelector('#pa-srch-input'));
    var results = /** @type {HTMLElement} */ (dialog.querySelector('#pa-srch-results'));

    dialog.style.display = 'flex';
    global.QuilynRuntime.dialog(dialog, dismiss, 'Search learning content');
    input.value = restored?.query || '';
    renderResults(input.value, results);
    input.focus();
    loadRegistry()
      .then(function () {
        if (started !== opening) return;
        renderResults(input.value, results);
        if (!restored || input.value !== restored.query) return;
        results.scrollTop = restored.offset;
        Array.from(/** @type {NodeListOf<HTMLAnchorElement>} */ (results.querySelectorAll('.pa-srch-item')))
          .find(function (link) {
            return link.hash === restored.href && link.querySelector('.pa-srch-name')?.textContent === restored.title;
          })
          ?.focus({ preventScroll: true });
      })
      .catch(function () {
        if (started === opening) results.textContent = 'Search is unavailable. Check your connection and try again.';
      });
  }

  function mount() {
    overlay = document.createElement('div');
    overlay.id = 'pa-search-overlay';
    overlay.innerHTML =
      '<div class="pa-srch-dialog">' +
      '<div class="pa-srch-header">' +
      '<svg class="pa-srch-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>' +
      '<input type="search" id="pa-srch-input" class="pa-srch-input" aria-label="Search learning content" placeholder="Search Quilyn" autocomplete="off" spellcheck="false" />' +
      '<button type="button" class="pa-srch-close" aria-label="Esc, close search">Esc</button>' +
      '</div>' +
      '<div id="pa-srch-results" class="pa-srch-results" aria-live="polite">' +
      '<div class="pa-srch-hint">Search preparation tracks, modules, topics and concepts.</div>' +
      '</div>' +
      '</div>';

    document.body.appendChild(overlay);
    var input = /** @type {HTMLInputElement} */ (overlay.querySelector('#pa-srch-input'));
    var results = /** @type {HTMLElement} */ (overlay.querySelector('#pa-srch-results'));
    overlay.addEventListener('click', function (e) {
      if (e.target === overlay) dismiss();
    });
    overlay.querySelector('.pa-srch-close')?.addEventListener('click', dismiss);
    input.addEventListener('input', function () {
      clearTimeout(/** @type {number} */ (debounceTimer));
      debounceTimer = setTimeout(function () {
        renderResults(input.value, results);
      }, 140);
    });
    results.addEventListener('click', function (event) {
      var link = /** @type {HTMLAnchorElement | null} */ (
        event.target instanceof Element ? event.target.closest('.pa-srch-item') : null
      );
      if (!link || event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      if (link.hash && link.hash !== global.location.hash) {
        /** @type {PegaSearchReturn} */
        var state = {
          source: global.location.hash,
          query: input.value,
          href: link.hash,
          title: link.querySelector('.pa-srch-name')?.textContent || '',
          offset: results.scrollTop,
          track: currentTrack,
        };
        global.history.replaceState({ ...global.history.state, quilynSearch: state }, '');
        hide();
      } else dismiss();
    });
  }

  function dismiss() {
    var entry = global.history?.state;
    if (entry?.quilynSearch) {
      var rest = { ...entry };
      delete rest.quilynSearch;
      global.history.replaceState(rest, '');
    }
    hide();
  }

  function hide() {
    if (!overlay || overlay.style.display === 'none') return;
    opening++;
    clearTimeout(/** @type {number} */ (debounceTimer));
    overlay.style.display = 'none';
    global.QuilynRuntime.closeDialog(overlay);
    if (returnFocus && returnFocus.isConnected) returnFocus.focus();
  }

  global.PegaSearchView = { show: show, hide: hide };
})(window);

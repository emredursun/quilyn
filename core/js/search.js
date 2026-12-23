/* Keep the search UI and catalogue work outside the initial shell. */
(function (global) {
  'use strict';
  var /** @type {Promise<void> | null} */ pending = null,
    wanted = false;
  /** @type {PegaSearchReturn | undefined} */
  var restored;

  function assessmentFocused() {
    return !!document.querySelector?.('[data-assessment-focus]:not(.v-hide)');
  }

  /** @param {PegaSearchReturn} [state] */
  function show(state) {
    if (assessmentFocused()) return Promise.resolve();
    wanted = true;
    restored = state;
    if (global.PegaSearchView) {
      global.PegaSearchView.show(restored);
      return Promise.resolve();
    }
    if (pending) return pending;
    pending = global.QuilynRuntime.search()
      .then(function (/** @type {PegaSearchViewApi} */ view) {
        if (wanted && !assessmentFocused()) view.show(restored);
      })
      .catch(function () {
        if (wanted) global.alert('Search is unavailable. Check your connection and try again.');
      })
      .finally(function () {
        pending = null;
      });
    return /** @type {Promise<void>} */ (pending);
  }
  function hide() {
    wanted = false;
    if (global.PegaSearchView) global.PegaSearchView.hide();
  }
  document.addEventListener('keydown', function (e) {
    if ((e.metaKey || e.ctrlKey) && e.key === 'k' && !assessmentFocused()) {
      e.preventDefault();
      show();
    }
  });
  global.addEventListener?.('quilyn-assessment-phase', function () {
    if (assessmentFocused()) hide();
  });
  global.addEventListener?.('popstate', function (event) {
    var state = event.state?.quilynSearch;
    hide();
    if (!state || state.source !== global.location.hash) return;
    global.requestAnimationFrame(function () {
      var current = global.history.state?.quilynSearch;
      if (current?.source === global.location.hash && current.href === state.href) show(current);
    });
  });
  global.PegaSearch = { show: show, hide: hide };
})(window);

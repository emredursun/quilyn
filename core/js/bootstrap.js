var localDiagnostics =
  !!window.QuilynConfig &&
  window.QuilynConfig.environment === 'development' &&
  new URLSearchParams(location.search).get('diagnostics') === '1';
if (localDiagnostics) {
  var diagnosticsScript = document.createElement('script');
  diagnosticsScript.src = 'tools/diagnostics.js';
  document.head.appendChild(diagnosticsScript);
}
if (window.location.protocol === 'file:') {
  document.addEventListener('DOMContentLoaded', function () {
    document.body.innerHTML =
      '<main class="local-start"><h1>Open Quilyn on a local server</h1>' +
      '<p>Your browser needs a local web address to load the study material. In the Quilyn folder, run <code>python3 -m http.server 5500 --bind 127.0.0.1</code> in a terminal.</p>' +
      '<a class="pa-btn primary" href="http://127.0.0.1:5500">Open Quilyn</a></main>';
  });
}

(function () {
  try {
    var t = localStorage.getItem('pega_theme') === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', t);
  } catch (e) {
    document.documentElement.setAttribute('data-theme', 'light');
  }
})();

(function () {
  function setStickyVars() {
    var t = /** @type {HTMLElement | null} */ (document.querySelector('.pa-topbar'));
    var tabs = /** @type {HTMLElement | null} */ (document.querySelector('.pa-tabs'));
    if (t)
      document.documentElement.style.setProperty(
        '--pa-topbar-h',
        (getComputedStyle(t).position === 'sticky' ? t.offsetHeight : 0) + 'px',
      );
    if (tabs) document.documentElement.style.setProperty('--pa-tabs-h', tabs.offsetHeight + 'px');
  }
  window.addEventListener('load', setStickyVars);
  document.addEventListener('DOMContentLoaded', function () {
    setStickyVars();
    var topbar = document.querySelector('.pa-topbar');
    if (topbar && 'ResizeObserver' in window) new ResizeObserver(setStickyVars).observe(topbar);
  });
  window.addEventListener('resize', setStickyVars);
  window.addEventListener('hashchange', function () {
    setTimeout(setStickyVars, 120);
  });
  setTimeout(setStickyVars, 300);
})();

if ('serviceWorker' in navigator && window.location.protocol !== 'file:' && !localDiagnostics) {
  window.addEventListener('load', function () {
    navigator.serviceWorker.register('sw.js').then(
      function (registration) {
        function offerUpdate() {
          if (!registration.waiting || document.getElementById('quilyn-update')) return;
          var notice = document.createElement('div');
          notice.id = 'quilyn-update';
          notice.className = 'quilyn-update';
          notice.innerHTML =
            '<span>An app update is ready. Finish your exam before updating.</span><button class="pa-btn" type="button">Update app</button>';
          /** @type {HTMLElement} */ (document.querySelector('.pa-app')).appendChild(notice);
          /** @type {HTMLButtonElement} */ (notice.querySelector('button')).onclick = function () {
            var exam = document.getElementById('mv-exam');
            if (exam?.hasAttribute('data-assessment-focus') && !exam.classList.contains('v-hide')) {
              /** @type {HTMLSpanElement} */ (notice.querySelector('span')).textContent =
                'Return to the exam list before updating. Your answers are saved.';
              return;
            }
            if (window.PegaStore) window.PegaStore.flush();
            if (window.MockView) window.MockView.flush();
            navigator.serviceWorker.addEventListener(
              'controllerchange',
              function () {
                location.reload();
              },
              { once: true },
            );
            // Another tab may already have activated the update.
            if (registration.waiting) registration.waiting.postMessage({ type: 'ACTIVATE_UPDATE' });
            else location.reload();
          };
        }
        // On first install, displayed art may have arrived before the worker took control.
        if (!navigator.serviceWorker.controller && typeof performance.getEntriesByType === 'function') {
          navigator.serviceWorker.addEventListener(
            'controllerchange',
            function () {
              const folder = new URL('assets/design/', document.baseURI).href;
              for (const resource of performance.getEntriesByType('resource')) {
                if (resource.name.startsWith(folder) && /\.(webp|woff2)$/.test(resource.name)) {
                  fetch(resource.name, { cache: 'force-cache' }).catch(function () {});
                }
              }
            },
            { once: true },
          );
        }
        offerUpdate();
        registration.addEventListener('updatefound', function () {
          var worker = registration.installing;
          if (worker)
            worker.addEventListener('statechange', function () {
              if (/** @type {ServiceWorker} */ (worker).state === 'installed' && navigator.serviceWorker.controller)
                offerUpdate();
            });
        });
      },
      function (err) {
        if (window.QuilynLog) window.QuilynLog('warn', 'sw-registration-failed', {}, err);
      },
    );
  });
}

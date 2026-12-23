(function (global) {
  'use strict';
  var META_CACHE = 'quilyn-package-index';
  var INDEX_URL = new URL('data/offline-packages', document.baseURI).href;
  var busy = false;
  /** @returns {Promise<OfflineIndex>} packages whose files are all still cached */
  async function readIndex() {
    var cache = await caches.open(META_CACHE),
      saved = await cache.match(INDEX_URL);
    var index = /** @type {OfflineIndex} */ (saved ? await saved.json() : {});
    for (var id of Object.keys(index)) {
      if (!index[id].files) continue;
      var packageCache = await caches.open(index[id].cache);
      for (var path of /** @type {string[]} */ (index[id].files))
        if (!(await packageCache.match(new URL(path, document.baseURI).href))) {
          delete index[id];
          break;
        }
    }
    return index;
  }
  /** @param {OfflineIndex} index */
  async function commit(index) {
    var cache = await caches.open(META_CACHE);
    await cache.put(
      INDEX_URL,
      new Response(JSON.stringify(index), { headers: { 'Content-Type': 'application/json' } }),
    );
  }
  /** @param {string} id */
  async function removePackage(id) {
    async function removeLocked() {
      var latest = await readIndex(),
        previous = latest[id];
      if (!previous) return;
      delete latest[id];
      await commit(latest);
      await caches.delete(previous.cache);
    }
    if (navigator.locks) return navigator.locks.request('quilyn-offline-packages', removeLocked);
    return removeLocked();
  }
  /**
   * @param {OfflineTrack} track
   * @param {(message: string) => void} report
   * @param {AbortSignal} signal
   * @returns {Promise<void>}
   */
  function download(track, report, signal) {
    if (typeof navigator !== 'undefined' && navigator.locks)
      return navigator.locks.request('quilyn-offline-packages', function () {
        return downloadLocked(track, report, signal);
      });
    return downloadLocked(track, report, signal);
  }
  /**
   * @param {OfflineTrack} track
   * @param {(message: string) => void} report
   * @param {AbortSignal} signal
   */
  async function downloadLocked(track, report, signal) {
    var name = 'quilyn-package-' + track.id + '-' + track.version;
    var index = await readIndex(),
      previous = index[track.id];
    if (previous && previous.version === track.version) {
      report('Already up to date.');
      return;
    }
    var cache = await caches.open(name);
    var committed = false;
    try {
      for (var i = 0; i < track.files.length; i++) {
        var f = track.files[i];
        report('Downloading ' + (i + 1) + ' / ' + track.files.length);
        var response = await fetch(f.path, { cache: 'no-store', signal: signal });
        if (!response.ok) throw new Error('Download unavailable. Connect and try again.');
        var bytes = await response.arrayBuffer();
        var digest = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))]
          .map(function (b) {
            return b.toString(16).padStart(2, '0');
          })
          .join('');
        if (digest !== f.sha256) throw new Error('Content changed during download. Reload the app and try again.');
        if (f.path.endsWith('.json')) JSON.parse(new TextDecoder().decode(bytes));
        await cache.put(
          new URL(f.path, document.baseURI).href,
          new Response(bytes, {
            headers: {
              'Content-Type': f.path.endsWith('.webp')
                ? 'image/webp'
                : f.path.endsWith('.woff2')
                  ? 'font/woff2'
                  : f.path.endsWith('.js')
                    ? 'text/javascript'
                    : 'application/json',
            },
          }),
        );
      }
      if (signal.aborted) throw new Error('Download cancelled.');
      index = await readIndex();
      index[track.id] = {
        cache: name,
        version: track.version,
        bytes: track.bytes,
        modules: track.modules,
        files: track.files.map(function (f) {
          return f.path;
        }),
      };
      await commit(index);
      committed = true;
      if (previous && previous.cache !== name) await caches.delete(previous.cache).catch(function () {});
      report('Offline ready: ' + track.modules + ' modules, mock bank and review questions.');
    } catch (e) {
      if (!committed && (!previous || previous.cache !== name)) await caches.delete(name);
      throw e;
    }
  }
  /** @param {HTMLElement} panel */
  async function render(panel) {
    if (!('caches' in global) || !navigator.serviceWorker || !global.isSecureContext) {
      panel.textContent = 'Offline downloads require HTTPS or localhost and service worker support.';
      return;
    }
    panel.textContent = 'Checking offline content…';
    try {
      var manifest = /** @type {OfflineManifest} */ (await global.QuilynRuntime.json('data/content-manifest.json'));
      var index = await readIndex();
      panel.innerHTML =
        '<label for="quilyn-offline-track">Learning track</label><select id="quilyn-offline-track"></select><p id="quilyn-offline-info"></p><p id="quilyn-offline-storage"></p>' +
        '<button class="pa-settings-btn primary" id="quilyn-offline-download">Download track</button><button class="pa-settings-btn" id="quilyn-offline-remove">Remove download</button><button class="pa-settings-btn" id="quilyn-offline-cancel" hidden>Cancel</button><p role="status" aria-live="polite" id="quilyn-offline-status"></p>';
      var select = /** @type {HTMLSelectElement} */ (panel.querySelector('select')),
        info = /** @type {HTMLElement} */ (panel.querySelector('#quilyn-offline-info')),
        status = /** @type {HTMLElement} */ (panel.querySelector('#quilyn-offline-status'));
      manifest.tracks.forEach(function (t) {
        var option = document.createElement('option');
        option.value = t.id;
        option.textContent = t.name;
        select.appendChild(option);
      });
      select.value = global.PegaStore.state.activeTrack;
      if (!select.value) select.value = manifest.tracks[0].id;
      var dl = /** @type {HTMLButtonElement} */ (panel.querySelector('#quilyn-offline-download')),
        remove = /** @type {HTMLButtonElement} */ (panel.querySelector('#quilyn-offline-remove')),
        cancel = /** @type {HTMLButtonElement} */ (panel.querySelector('#quilyn-offline-cancel'));
      function update() {
        var track = /** @type {OfflineTrack} */ (
            manifest.tracks.find(function (t) {
              return t.id === select.value;
            })
          ),
          saved = index[track.id];
        info.textContent =
          track.modules +
          ' modules · ' +
          (track.bytes / 1000000).toFixed(2) +
          ' MB content · ' +
          (manifest.artwork && index[manifest.artwork.id]?.version !== manifest.artwork.version
            ? (manifest.artwork.bytes / 1000000).toFixed(2) + ' MB shared illustrations · '
            : '') +
          (!saved ? 'Not downloaded' : saved.version === track.version ? 'Offline ready' : 'Update available');
        remove.disabled = !saved || busy;
        dl.disabled = busy;
        select.disabled = busy;
      }
      select.onchange = update;
      update();
      if (navigator.storage && navigator.storage.estimate) {
        var space = /** @type {Required<StorageEstimate>} */ (await navigator.storage.estimate());
        /** @type {HTMLElement} */ (panel.querySelector('#quilyn-offline-storage')).textContent =
          'Browser storage: ' +
          (space.usage / 1000000).toFixed(1) +
          ' MB used of approximately ' +
          (space.quota / 1000000).toFixed(0) +
          ' MB. Your browser may evict offline content.';
      }
      dl.onclick = async function () {
        if (busy) return;
        busy = true;
        update();
        cancel.hidden = false;
        var controller = new AbortController();
        cancel.onclick = function () {
          controller.abort();
        };
        try {
          await navigator.serviceWorker.ready;
          await download(
            /** @type {OfflineTrack} */ (
              manifest.tracks.find(function (t) {
                return t.id === select.value;
              })
            ),
            function (msg) {
              status.textContent = msg;
            },
            controller.signal,
          );
          if (manifest.artwork) {
            try {
              await download(manifest.artwork, function () {}, controller.signal);
            } catch (_) {
              status.textContent += ' Illustrations could not be saved. Download again to retry.';
            }
          }
          if (manifest.search)
            try {
              await download(manifest.search, function () {}, controller.signal);
            } catch (e) {
              status.textContent += ' Search is not available offline yet: download again to retry.';
            }
        } catch (e) {
          status.textContent =
            /** @type {Error} */ (e).name === 'AbortError' ? 'Download cancelled.' : /** @type {Error} */ (e).message;
        } finally {
          busy = false;
          cancel.hidden = true;
          try {
            index = await readIndex();
          } catch (e) {
            status.textContent = /** @type {Error} */ (e).message;
          }
          update();
        }
      };
      remove.onclick = async function () {
        if (busy) return;
        try {
          await removePackage(select.value);
          index = await readIndex();
          status.textContent =
            'Downloaded package removed. Learning progress is kept. Previously visited pages may remain cached.';
          update();
        } catch (e) {
          status.textContent = 'The download could not be removed. Try again.';
        }
      };
    } catch (e) {
      panel.textContent =
        'Offline settings unavailable. Connect and reopen Settings. ' + /** @type {Error} */ (e).message;
    }
  }
  global.QuilynOffline = { render: render, download: download, readIndex: readIndex };
})(window);

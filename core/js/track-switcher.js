/* core/js/track-switcher.js */
(function (global) {
  'use strict';
  /** @param {unknown} value */
  const escapeHtml = (value) =>
    String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  /** @param {string} id */
  function trackIcon(id) {
    const paths =
      id === 'PBA'
        ? '<rect x="3" y="7" width="18" height="14" rx="2"/><path d="M8 7V3h8v4M3 12h18M10 12v3h4v-3"/>'
        : id === 'PSA'
          ? '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/><path d="M10 6h8v8M6 10v8h8"/>'
          : id === 'PSSA'
            ? '<path d="m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5M3 16l9 5 9-5"/>'
            : id === 'CTFL'
              ? '<path d="m12 3 8 4v5c0 5-8 9-8 9s-8-4-8-9V7l8-4Z"/><path d="m8 12 3 3 5-6"/>'
              : id === 'TESTIM'
                ? '<path d="m8 6-6 6 6 6m8-12 6 6-6 6m-3-14-2 16"/>'
                : '<path d="M9 3h6m-5 0v6l-6 9a2 2 0 0 0 2 3h12a2 2 0 0 0 2-3l-6-9V3M8 14h8"/>';
    return (
      '<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">' +
      paths +
      '</svg>'
    );
  }

  class PegaTrackSwitcher extends HTMLElement {
    constructor() {
      super();
      this.attachShadow({ mode: 'open' });
      /** @type {QlTrack[]} */
      this.tracks = [];
      this.activeTrackId = 'PSA';
      this.isOpen = false;
    }

    connectedCallback() {
      // Sync initial state from PegaStore
      if (global.PegaStore && global.PegaStore.state.activeTrack) {
        this.activeTrackId = global.PegaStore.state.activeTrack;
      }

      // Load registry
      global.QuilynRuntime.json('data/registry.json')
        .then((/** @type {QlRegistry} */ data) => {
          this.tracks = data.tracks || [];
          this.render();
        })
        .catch((/** @type {unknown} */ err) => {
          if (global.QuilynLog) global.QuilynLog('error', 'registry-load-failed', { from: 'track-switcher' }, err);
        });

      // Close dropdown on outside click
      /** @type {((e: Event) => void) | undefined} */
      this._outsideClickListener = (e) => {
        const path = e.composedPath();
        if (!path.includes(this)) {
          this.isOpen = false;
          this.updateDropdown();
        }
      };
      document.addEventListener('click', this._outsideClickListener);
      /** @type {((event: Event) => void) | undefined} */
      this._escapeListener = (event) => {
        if (/** @type {KeyboardEvent} */ (event).key === 'Escape' && this.isOpen) {
          event.preventDefault();
          event.stopPropagation();
          this.isOpen = false;
          this.updateDropdown();
          /** @type {HTMLElement | null | undefined} */ (
            /** @type {ShadowRoot} */ (this.shadowRoot).querySelector('.trigger')
          )?.focus();
        }
      };
      /** @type {ShadowRoot} */ (this.shadowRoot).addEventListener('keydown', this._escapeListener);

      // Listen to PegaStore changes in case track changes elsewhere
      if (global.PegaStore) {
        this._unsubscribe = global.PegaStore.watch((/** @type {{ activeTrack?: string }} */ state) => {
          if (state.activeTrack && state.activeTrack !== this.activeTrackId) {
            this.activeTrackId = state.activeTrack;
            this.render();
          }
        });
      }
    }

    disconnectedCallback() {
      if (this._unsubscribe) this._unsubscribe();
      if (this._outsideClickListener) {
        document.removeEventListener('click', this._outsideClickListener);
      }
      if (this._escapeListener)
        /** @type {ShadowRoot} */ (this.shadowRoot).removeEventListener('keydown', this._escapeListener);
    }

    /** @param {string} id */
    selectTrack(id) {
      if (this.activeTrackId === id) {
        this.isOpen = false;
        this.updateDropdown();
        /** @type {HTMLElement | null | undefined} */ (
          /** @type {ShadowRoot} */ (this.shadowRoot).querySelector('.trigger')
        )?.focus();
        return;
      }
      global.QuilynMobileNav?.close();
      this.activeTrackId = id;
      this.isOpen = false;
      if (global.PegaStore) {
        global.PegaStore.state.activeTrack = id;
      }
      // If we are in lms mode (hash has track id or is home), change hash to the new track
      const mode = location.hash.replace('#', '').split('/')[0];
      if (!['mock', 'review', 'history', 'mistakes', 'plan'].includes(mode)) {
        location.hash = '#' + id;
      } else {
        // We are in mock/review view. Since mock-view reads on mount, fire a custom event
        window.dispatchEvent(new CustomEvent('pega-track-changed', { detail: id }));
      }
      this.render();
      if (this.closest('[inert]')) return;
      /** @type {HTMLElement | null | undefined} */ (
        /** @type {ShadowRoot} */ (this.shadowRoot).querySelector('.trigger')
      )?.focus();
    }

    toggleDropdown() {
      this.isOpen = !this.isOpen;
      this.updateDropdown();
    }

    updateDropdown() {
      const dropdown = /** @type {ShadowRoot} */ (this.shadowRoot).querySelector('.dropdown-menu');
      if (dropdown) {
        dropdown.classList.toggle('open', this.isOpen);
      }
      const trigger = /** @type {ShadowRoot} */ (this.shadowRoot).querySelector('.trigger');
      if (trigger) trigger.setAttribute('aria-expanded', String(this.isOpen));
    }

    render() {
      const activeTrack = this.tracks.find((t) => t.trackId === this.activeTrackId) || this.tracks[0];
      if (!activeTrack) return;

      /** @type {ShadowRoot} */ (this.shadowRoot).innerHTML = `
        <style>
:host{display:flex;flex-direction:column;font-family:var(--pa-font);color:var(--pa-ink)}
button{display:flex;align-items:center;gap:12px;min-height:48px;color:inherit;background:none;font:inherit;border:none;text-align:left;cursor:pointer;padding:12px}
button:focus-visible{outline:2px solid var(--pa-brand);outline-offset:-3px}
.trigger{order:-1;background:var(--pa-surface-2);border-radius:12px;width:100%;justify-content:space-between}
.label{display:block;color:var(--pa-muted);font-size:.85rem}
.name{font-weight:700}
svg{width:20px;height:20px;flex-shrink:0}
.trigger[aria-expanded=true] .chevron{transform:rotate(180deg)}
.dropdown-menu{display:none;max-height:42dvh;overflow:auto;border-bottom:1px solid var(--q-line)}
.dropdown-menu.open{display:grid}
.track-option{width:100%;font-size:.96rem;border-bottom:1px solid var(--q-line)}
.track-option.active{color:var(--pa-brand);font-weight:700}
button:hover{background:var(--pa-nav-hover-bg)}
.track-icon{display:flex;flex-shrink:0}
.track-id{display:block;font-size:.82rem;color:var(--pa-muted)}
</style>

        <div class="dropdown-menu" id="track-options">
          ${this.tracks
            .map(
              (t) => `
            <button type="button" class="track-option ${t.trackId === this.activeTrackId ? 'active' : ''}" data-id="${escapeHtml(t.trackId)}" ${t.trackId === this.activeTrackId ? 'aria-current="true"' : ''}>
              <span class="track-icon">${trackIcon(t.trackId)}</span>
              <span>
                <span>${escapeHtml(t.trackName)}</span>
                <span class="track-id">${escapeHtml(t.trackId)} Track</span>
              </span>
            </button>
          `,
            )
            .join('')}
        </div>

        <button type="button" class="trigger" aria-label="Learning track: ${escapeHtml(activeTrack.trackName)}" aria-controls="track-options" aria-expanded="${this.isOpen}">
          <span class="info">
            <span class="label">Learning track</span>
            <span class="name">
              ${escapeHtml(activeTrack.trackName)}
            </span>
          </span>
          <svg class="chevron" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="6 9 12 15 18 9"></polyline>
          </svg>
        </button>
      `;

      /** @type {HTMLElement} */ (
        /** @type {ShadowRoot} */ (this.shadowRoot).querySelector('.trigger')
      ).addEventListener('click', () => this.toggleDropdown());
      /** @type {ShadowRoot} */ (this.shadowRoot).querySelectorAll('.track-option').forEach((el) => {
        el.addEventListener('click', () => this.selectTrack(/** @type {string} */ (el.getAttribute('data-id'))));
      });
      this.updateDropdown();
    }
  }

  customElements.define('pega-track-switcher', PegaTrackSwitcher);
})(window);

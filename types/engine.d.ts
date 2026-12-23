// Globals published by core/js/engine.js. Owned by that module.
// Data shapes are in engine-data.d.ts.

/** The #paCrumbs element, carrying context for the scroll-aware breadcrumb. */
interface QuilynCrumbsElement extends HTMLElement {
  _paTrack?: string;
  _paModule?: string | null;
}

interface Window {
  _paCrumbObs: IntersectionObserver | null;
  QuilynActiveTrackId: string;
  QuilynRegistry?: QlRegistry;
}

interface WindowEventMap {
  /** Request a track selection in the current navigation context. */
  'pega-track-changed': CustomEvent<string>;
}

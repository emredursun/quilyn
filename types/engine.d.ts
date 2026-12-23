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
  QuilynRoutes: {
    assessment(trackId: string, area: QuilynAssessmentArea, suffix?: string): string;
  };
  QuilynAssessmentRoute: QuilynAssessmentRoute | null;
}

type QuilynAssessmentArea = 'review' | 'mock';

interface QuilynAssessmentRoute {
  trackId: string;
  area: QuilynAssessmentArea;
  page: 'lobby' | 'progress' | 'sets' | 'setup' | 'unavailable';
  setNumber: number | null;
}

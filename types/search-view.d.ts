// Globals published by core/js/search-view.js. Owned by that module.
interface PegaSearchReturn {
  source: string;
  query: string;
  href: string;
  title: string;
  offset: number;
  track: string;
}

interface PegaSearchViewApi {
  show(restored?: PegaSearchReturn): void;
  hide(): void;
}
interface Window {
  PegaSearchView: PegaSearchViewApi;
}

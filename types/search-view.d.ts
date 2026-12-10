// Globals published by core/js/search-view.js. Owned by that module.
interface PegaSearchViewApi {
  show(): void;
  hide(): void;
}
interface Window {
  PegaSearchView: PegaSearchViewApi;
}

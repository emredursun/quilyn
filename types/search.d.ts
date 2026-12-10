// Globals published by core/js/search.js. Owned by that module.
interface PegaSearchApi {
  show(): Promise<void>;
  hide(): void;
}
interface Window {
  PegaSearch: PegaSearchApi;
}

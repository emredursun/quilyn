// Globals published by core/js/mock-view.js. Owned by that module.
interface MockViewApi {
  /** Tears the view down. Saves a live exam first unless `skipSave` is true. */
  unmount(skipSave?: boolean): void;
  /** Tears the view down without saving. */
  discard(): void;
  /** Saves a live exam now. */
  flush(): void;
}
interface Window {
  MockView: MockViewApi;
}

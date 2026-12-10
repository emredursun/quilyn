// Globals published by core/js/store.js. Owned by that module.
interface PegaStoreApi {
  // A proxy: assigning to any nested field schedules a save.
  state: StoredUniversalState;
  flush(): void;
  discard(): void;
  // Calls back immediately and after every save; returns the unsubscribe function.
  watch(callback: (state: StoredUniversalState) => void): () => void;
}
interface Window {
  PegaStore: PegaStoreApi;
}

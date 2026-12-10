// Globals published by core/js/offline.js. Owned by that module.
interface QuilynOfflineApi {
  render(panel: HTMLElement): Promise<void>;
  download(track: OfflineTrack, report: (message: string) => void, signal: AbortSignal): Promise<void>;
  readIndex(): Promise<OfflineIndex>;
}
interface Window {
  QuilynOffline: QuilynOfflineApi;
}

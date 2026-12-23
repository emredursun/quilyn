// Globals published by core/js/home-view.js. Owned by that module.
interface QlHomeData {
  track: QlTrack;
  trackLabel?: string;
  /** The module to suggest, if any is available. */
  next?: QlModule | null;
  returning: boolean;
  resuming: boolean;
  done: number;
  total: number;
  due: number;
  /** Best mock-exam results, in percent. */
  scores: number[];
}
interface QuilynHomeApi {
  render(data: QlHomeData): string;
}
interface Window {
  QuilynHome: QuilynHomeApi;
}

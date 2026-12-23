interface QuilynFolioApi {
  mount(container: HTMLElement, tracks: QlTrack[], activeId: string): void;
  trackLabel(track: QlTrack): string;
}
interface Window {
  QuilynFolio: QuilynFolioApi;
}

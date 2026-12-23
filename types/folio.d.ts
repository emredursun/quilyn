interface QuilynFolioApi {
  mount(container: HTMLElement, tracks: QlTrack[], activeId: string): void;
}
interface Window {
  QuilynFolio: QuilynFolioApi;
}

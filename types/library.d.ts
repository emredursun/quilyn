// Globals published by core/js/library.js. Owned by that module.
interface QuilynLibraryApi {
  topicTrack(entries: QlLibraryEntry[], track: string, area?: string): string;
  search(registry: QlRegistry | null, catalogue: QlCatalogue | null, track: string, query: string): QlLibraryEntry[];
  find(entries: QlLibraryEntry[], track: string, kind: string, query: string, area?: string): QlLibraryEntry[];
  mount(el: HTMLElement, track: string, mode?: string): Promise<void>;
  reportLink(track: string, module: string, section?: string | null): string;
}
interface Window {
  QuilynLibrary: QuilynLibraryApi;
}

// Globals published by core/js/runtime.js. Owned by that module.
interface QuilynRuntimeApi {
  search(): Promise<PegaSearchViewApi>;
  // Content files are dynamic JSON: pass the expected shape, e.g. json<ExamRegistry>().
  json<T = any>(path: string): Promise<T>;
  folio(): Promise<QuilynFolioApi>;
  home(): Promise<QuilynHomeApi>;
  learning(): Promise<QuilynJournalApi>;
  personalization(): Promise<QuilynStudyApi>;
  library(): Promise<QuilynLibraryApi>;
  review(): Promise<ReviewViewApi>;
  // Returns '' for anything that is not https or same-origin.
  safeUrl(value: string | URL): string;
  // Sanitises URL fields in place and returns the same value.
  cleanContent<T>(value: T): T;
  interactive(html: string, theme: string): Promise<string>;
  dialog(element: HTMLElement, onEscape?: (() => void) | null, label?: string): void;
  closeDialog(element: Element): void;
  enhance(root: ParentNode): void;
}
interface Window {
  QuilynRuntime: QuilynRuntimeApi;
}

// Globals published by core/js/review-view.js. Owned by that module.
interface ReviewViewApi {
  mount(contentEl: HTMLElement, sidebarEl?: HTMLElement | null): void;
  unmount(): void;
}
interface Window {
  ReviewView: ReviewViewApi;
}

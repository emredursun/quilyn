// Globals published by core/js/app-shell.js. Owned by that module.
type QuilynShellMode = 'lms' | 'mock' | 'review';

interface QuilynShellApi {
  renderMode(mode: QuilynShellMode): void;
}
interface Window {
  QuilynShell: QuilynShellApi;
}

// The <pega-track-switcher> element defined by core/js/track-switcher.js.
interface PegaTrackSwitcherElement extends HTMLElement {
  activeTrackId: string;
  render(): void;
}
interface HTMLElementTagNameMap {
  'pega-track-switcher': PegaTrackSwitcherElement;
}

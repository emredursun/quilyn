// Globals published by core/js/app-shell.js. Owned by that module.
type QuilynShellMode = 'lms' | 'mock' | 'review';

interface QuilynShellContext {
  trackId: string | null;
  trackName?: string;
  area: string;
  view: string;
  inTrack: boolean;
}

interface QuilynShellApi {
  renderMode(mode: QuilynShellMode, context?: QuilynShellContext): void;
}
interface Window {
  QuilynShell: QuilynShellApi;
}

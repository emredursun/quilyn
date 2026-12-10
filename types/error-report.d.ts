// Globals published by core/js/error-report.js.
interface Window {
  QuilynErrors?: {
    report(error: unknown): boolean;
    render(host: HTMLElement | null): void;
    enabled(): boolean;
    setEnabled(on: boolean): void;
  };
}

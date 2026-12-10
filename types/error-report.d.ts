// Globals published by core/js/error-report.js.
interface Window {
  QuilynLog?(level: 'warn' | 'error', event: string, context?: Record<string, string>, error?: unknown): void;
  QuilynErrors?: {
    report(error: unknown, name?: string): boolean;
    render(host: HTMLElement | null): void;
    enabled(): boolean;
    setEnabled(on: boolean): void;
  };
}

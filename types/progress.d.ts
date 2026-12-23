// Globals published by core/js/progress.js. Owned by that module.
interface QuilynProgressApi {
  activityKey: string;
  moduleId(track: string, id: string): string;
  beginReset(): void;
  validEntry(key: string, value: unknown): boolean;
  read(key: 'quilyn_activity', fallback: StoredActivityLog): StoredActivityLog;
  // With a null fallback, name the expected shape at the call site.
  read<T = unknown>(key: string, fallback: null): T | null;
  read<T>(key: string, fallback: T): T;
  sessionChanged(key: string): boolean;
  write(key: string, value: unknown): boolean;
  remove(key: string): boolean;
  // Returns the bundle's storage keys; throws when the bundle is invalid.
  validateBundle(bundle: unknown): string[];
  applyBundle(bundle: unknown): void;
  quizState(saved: object, questions: ExamQuizQuestion[]): ExamQuizState;
  quizSignature(question: Pick<ExamQuizQuestion, 'type' | 'scenario' | 'options' | 'correctOptions'>): string;
  archive(key: string, value: unknown): boolean;
  // Returns the saved entries that no longer match any published content.
  validateReferences(bundle: unknown): Promise<string[]>;
  activity(kind: 'quiz' | 'mock' | 'review' | 'visit', track: string, subject: string, id?: string): void;
  localDay(date: Date): string;
}
interface Window {
  QuilynProgress: QuilynProgressApi;
  // Last storage problem, kept so the runtime can show it once the page is ready.
  QuilynStorageNotice?: string;
}

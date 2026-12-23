// Globals published by core/js/learning-history.js. Owned by that module.
interface QlRecordMeta {
  id: string;
  track: string;
  name: string;
  kind: string;
  total: number;
  mode?: string;
  status?: string;
  startedAt?: string;
  elapsedSeconds?: number;
}
/** The saved mock-exam fields that option-order migration reads or sets. */
interface QlMockSaved {
  answers: number[][];
  optionOrderVersion?: number;
  signature?: string;
  requiresContentReview?: boolean;
}
interface QlRevisionTopic {
  title: string;
  count: number;
  href: string;
  specific: boolean;
  objectives?: { id: string; count: number; href: string }[];
}
interface QlRevisionPlan {
  unanswered: number;
  topics: QlRevisionTopic[];
}
interface QlExamConfig {
  view: string;
  index: number;
  answers: number[][];
  flags: boolean[];
  disabled?: boolean;
  save(config: QlExamConfig): void;
}
interface QlNavigationControls {
  refresh(): void;
  disable(): void;
}
interface QuilynJournalApi {
  objectiveHTML(track: QlTrack | null | undefined, question: QlMockQuestion): string;
  mountRevision(
    target: Element | null,
    track: QlTrack | null | undefined,
    questions: QlMockQuestion[],
    answers: number[][],
  ): void;
  revisionPlan(track: QlTrack, questions: QlMockQuestion[], answers: number[][]): QlRevisionPlan;
  revisionHTML(plan: QlRevisionPlan): string;
  practiceControls(
    wrap: Element,
    questions: { questionId: string }[],
    answers: Record<string, { graded?: boolean; selected?: string[] }>,
    activate: (index: number) => void,
    lastQuestion?: string,
  ): QlNavigationControls;
  migrateMockState<T extends QlMockSaved | null | undefined>(
    saved: T,
    questions: QlMockQuestion[],
    bankSignature?: ((questions: QlMockQuestion[]) => string) | null,
  ): T;
  id(): string;
  abandon(attemptId: string | null | undefined): boolean;
  valid(state: unknown): boolean;
  record(meta: QlRecordMeta, rows: QlAnswerRow[]): boolean;
  read(): QlJournal;
  quizQuestion(track: string, moduleId: string, question: QlQuizQuestion, domain?: string): QlSnapshot;
  mockQuestion(track: string, name: string, question: QlMockQuestion, index: number): QlSnapshot;
  bankSignature(track: string, name: string, questions: QlMockQuestion[]): string;
  feedbackHTML(snapshot: QlSnapshot): string;
  validFeedback(question: QlFeedback, optionIds: string[]): boolean;
  mount(el: Element, track: string, view: string): void;
  examControls(root: ParentNode, config: QlExamConfig): QlNavigationControls & { config: QlExamConfig };
}
interface Window {
  QuilynJournal: QuilynJournalApi;
}

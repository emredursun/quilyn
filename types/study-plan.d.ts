// Globals published by core/js/study-plan.js. Owned by that module.
interface QlStudyAction {
  id: string;
  title: string;
  url: string;
  minutes: number;
  reason: string;
  moduleEstimate: string | null;
  topic: string | null;
}
interface QlStudyPlan {
  actions: QlStudyAction[];
  due: number;
  mistakes: number;
  unfinished: number;
  available: number;
  weak: number;
  workload: number;
  days: number | null;
  capacity: number | null;
  used: number;
}
interface QlModuleRow {
  meta: QlModule;
  number: number;
  active: boolean;
  done: boolean;
  weak: boolean;
  started: boolean;
}
interface QuilynStudyApi {
  validateSavedReferences(state: QlStudyState, registry: QlRegistry): Promise<string[]>;
  readingKey(item: QlSavedReading): string;
  toggleReading(track: string, item: QlSavedReading): boolean;
  readingHref(track: string, item: QlSavedReading): string;
  moduleRows(
    track: QlTrack,
    progress: QlTrackProgress,
    positions: Record<string, unknown>,
    activeId?: string | null,
    practice?: Record<string, boolean>,
  ): QlModuleRow[];
  moduleNavigation(root: Element, track: QlTrack, progress: QlTrackProgress, activeId?: string | null): void;
  valid(state: unknown): boolean;
  read(): QlStudyState;
  preferences(track: string): QlStudyPreferences;
  change(track: string, update: (preferences: QlStudyPreferences) => void): boolean;
  recommend(
    track: QlTrack,
    user: QlUserState,
    journal: { mistakes?: Record<string, QlMistake> },
    preferences: QlStudyPreferences,
    date: string,
  ): QlStudyPlan;
  mount(el: HTMLElement, track: QlTrack, section?: string): void;
  attachLesson(root: Element, track: string, moduleId: string, requestedTab?: string | null): void;
  leaveLesson(): void;
  discardLesson(): void;
}
interface Window {
  QuilynStudy: QuilynStudyApi;
}

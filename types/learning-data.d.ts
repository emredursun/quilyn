// Data shapes read from data/*.json and from browser storage.

/* ---- Course content (data/registry.json, module files, mock banks) ---- */
interface QlModule {
  id: string;
  name: string;
  file: string;
  ready?: boolean;
  studyArea?: string;
  studyEstimate?: string;
  examDomain?: string;
}
interface QlTrack {
  trackId: string;
  trackName: string;
  missionUrl?: string;
  modules: QlModule[];
  exam?: { timeMinutes?: number };
  plannedModuleCount?: number;
}
interface QlRegistry {
  tracks: QlTrack[];
}
/** The parts of a module file that saved-reading checks look at. */
interface QlStudyGuideSection {
  sectionId: string;
  elements?: { type: string; term?: string }[];
}
interface QlOption {
  id: string;
  text: string;
}
/** Optional per-question feedback, shared by banks and stored snapshots. */
interface QlFeedback {
  lessonSection?: string;
  optionExplanations?: Record<string, string>;
  explanationReviewedOn?: string;
}
/** A practice quiz question from a module file. */
interface QlQuizQuestion extends QlFeedback {
  questionId: string;
  examDomain?: string;
  type: string;
  scenario: string;
  options: QlOption[];
  correctOptions: string[];
  rationale?: string;
  sourceUrl?: string;
  src?: string;
  /** Set on retries: the question exactly as it was first recorded. */
  learningSnapshot?: QlSnapshot;
}
/** A question from data/mock-exams.json; answers are option indexes. */
interface QlMockQuestion extends QlFeedback {
  q: string;
  o: string[];
  a: number[];
  d?: string;
  r?: string;
  src?: string;
  questionId?: string;
  sourceModuleId?: string;
  sourceQuestionId?: string;
  learningObjectiveId?: string;
  kLevel?: string;
  previousOrder?: number[];
  answerReviewVersion?: number;
}

/* ---- Library catalogue (data/library-index.json) ---- */
interface QlLibraryEntry {
  track: string;
  module: string;
  title: string;
  text: string;
  kind: string;
  href: string;
  trackName?: string;
  moduleTitle?: string;
  studyArea?: string;
  source?: string;
  version?: string;
  reviewedOn?: string;
}
interface QlCatalogue {
  tracks: { id: string; name: string }[];
  entries: QlLibraryEntry[];
}

/* ---- Learning journal (storage key quilyn_learning) ---- */
/** A self-contained copy of a question as the learner saw it. */
interface QlSnapshot extends QlFeedback {
  key: string;
  track: string;
  moduleId: string;
  questionId: string;
  domain: string;
  type: string;
  scenario: string;
  options: QlOption[];
  correct: string[];
  rationale: string;
  source: string;
  signature: string;
}
interface QlAnswerRow {
  slot?: string;
  snapshot: QlSnapshot;
  selected: string[];
  /** null, 'guess', 'unsure' or 'sure'. */
  conf: string | null;
}
interface QlAttempt {
  id: string;
  track: string;
  name: string;
  /** 'quiz', 'mock', 'review' or 'retry'. */
  kind: string;
  /** 'practice' or 'simulation'. */
  mode: string;
  /** 'in-progress', 'completed' or 'abandoned'. */
  status: string;
  startedAt: string;
  updatedAt: string;
  total: number;
  elapsedSeconds: number;
  rows: QlAnswerRow[];
}
interface QlMistake extends QlAnswerRow {
  kind: string;
  lastAt: string;
  failures: number;
  resolved: boolean;
}
interface QlJournal {
  version: number;
  attempts: QlAttempt[];
  mistakes: Record<string, QlMistake>;
}

/* ---- Study preferences (storage key quilyn_study) ---- */
interface QlSavedReading {
  module: string;
  section: string;
  title: string;
  concept?: string;
}
interface QlLessonPosition {
  tab: string;
  section: string | null;
  at: string;
}
interface QlStudyPreferences {
  examDate: string | null;
  minutes: number;
  bookmarks: string[];
  positions: Record<string, QlLessonPosition>;
  skipped: { day: string | null; ids: string[] };
  savedSections?: QlSavedReading[];
}
interface QlStudyState {
  version: number;
  tracks: Record<string, QlStudyPreferences>;
}

/* ---- Progress (storage key pega_universal_state) ---- */
interface QlQuizRecord {
  highScore: number;
  attempts: number;
  scoreHistory?: number[];
  lastAttempted?: string | null;
}
interface QlTrackProgress {
  completedModules?: string[];
  quizRecords?: Record<string, QlQuizRecord>;
}
/** The parts of the user state that study recommendations read. */
interface QlUserState {
  activeTrack?: string;
  lms?: { userProgress?: Record<string, QlTrackProgress> };
  tracks?: Record<string, { srs?: { cards?: Record<string, { dueDate: string }> } }>;
}

// Globals published by core/js/mobile-nav.js.
interface QuilynMobileNavApi {
  close(): void;
  init(): void;
}
interface Window {
  QuilynMobileNav: QuilynMobileNavApi;
}

// Dispatched by core/js/progress.js when another tab changes saved data.
interface WindowEventMap {
  'quilyn-progress-external': CustomEvent<{ key: string | null }>;
}

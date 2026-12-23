// Data shapes kept in localStorage and Cache Storage, owned by progress.js,
// store.js and offline.js. Quiz, mock exam and review shapes are in exam-data.d.ts.

// `quilyn_activity`
interface StoredActivityEvent {
  id: string;
  at: string;
  day: string;
  kind: string;
  track: string;
  subject: string;
}

interface StoredActivityLog {
  version: number;
  events: StoredActivityEvent[];
}

// `pega_lms_state`, also nested in `pega_universal_state`.
interface StoredQuizRecord {
  highScore: number;
  attempts: number;
  lastAttempted?: string | null;
  scoreHistory: number[];
}

interface StoredTrackProgress {
  completedModules: string[];
  quizRecords: Record<string, StoredQuizRecord>;
}

interface StoredLms {
  userProgress: Record<string, StoredTrackProgress>;
}

// `pega_universal_state`
interface StoredTrackState {
  mock?: Record<string, number>;
  srs?: Partial<ExamReviewState>;
}

interface StoredUniversalState {
  lms?: StoredLms;
  activeTrack: string;
  tracks: Record<string, StoredTrackState>;
  quiz?: Record<string, unknown>;
}

// A progress export file. Every `state` value is checked by validEntry()
// according to its key, so it stays `unknown` until the key is known.
interface StoredBundle {
  version: number;
  exportedAt?: string;
  state: Record<string, unknown>;
  // Raw text of records that could not be read; never imported.
  recovery?: Record<string, string | null>;
}

// One track in data/content-manifest.json.
interface OfflineTrack {
  id: string;
  name: string;
  version: string;
  bytes: number;
  modules: number;
  files: { path: string; bytes?: number; sha256: string }[];
}

interface OfflineManifest {
  tracks: OfflineTrack[];
  // Shared by all tracks; downloaded with the first one.
  search?: OfflineTrack;
  artwork?: OfflineTrack;
}

// One downloaded package, as recorded in the `quilyn-package-index` cache.
interface OfflinePackage {
  cache: string;
  version: string;
  bytes: number;
  modules: number;
  files?: string[];
}

type OfflineIndex = Record<string, OfflinePackage>;

// The parts of `quilyn_study` that progress.js reads when checking an import.
interface SavedStudy {
  tracks: Record<string, { bookmarks: string[]; positions: Record<string, unknown> }>;
}

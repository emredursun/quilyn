// Data shapes used by the quiz, mock exam and Smart Review views.

// These extend the shared Ql* shapes in learning-data.d.ts with the fields
// that only the views read.

// One entry of a module file's `practiceQuiz`.
interface ExamQuizQuestion extends QlQuizQuestion {
  selectCount?: number;
  hint?: string;
  courseKeyReviewVersion?: number;
}

// One question in data/mock-exams.json.
interface ExamMockQuestion extends QlMockQuestion {
  d: string;
  r: string;
  t: string;
  n?: number;
  chapter?: number;
}

// data/mock-exams.json: track id -> exam name -> questions.
type ExamBank = Record<string, Record<string, ExamMockQuestion[]>>;

// A track in data/registry.json, with its exam settings.
interface ExamTrack extends QlTrack {
  exam?: {
    passPercent?: number;
    timeMinutes?: number;
    extendedTimeMinutes?: number;
    bankDisclosure?: string;
  };
}

interface ExamRegistry {
  tracks: ExamTrack[];
}

// A module JSON file, as far as Smart Review reads it.
interface ExamModuleFile {
  moduleId?: string;
  moduleTitle?: string;
  examDomain?: string;
  practiceQuiz?: ExamQuizQuestion[];
}

// An unfinished mock exam as saved in localStorage. The fields after
// `durationMinutes` exist only when the learning journal was available.
interface ExamSavedMock {
  name: string;
  optionOrderVersion?: number;
  answers: number[][];
  checked: boolean[];
  remaining: number;
  durationMinutes?: number;
  mode?: string;
  attemptId?: string;
  startedAt?: string;
  deadline?: number;
  signature?: string;
  flags?: boolean[];
  index?: number;
  view?: string;
  requiresContentReview?: boolean;
}

// Saved progress of one lesson quiz.
interface ExamQuizAnswer {
  selected: string[];
  graded?: boolean;
  correct?: boolean;
  signature?: string;
}

interface ExamQuizState {
  version?: number;
  answers: Record<string, ExamQuizAnswer>;
  attemptId?: string;
  startedAt?: string;
}

// Optional description of where a lesson quiz is shown.
interface ExamQuizContext {
  track?: string;
  moduleId?: string;
  domain?: string;
  name?: string;
  practiceScope?: string;
}

// Spaced-repetition record for one track.
interface ExamReviewCard {
  box: number;
  dueDate: string;
  totalSeen?: number;
  totalCorrect?: number;
  surpriseCount?: number;
}

interface ExamReviewState {
  cards: Record<string, ExamReviewCard>;
  streak?: number;
  lastStudyDate?: string | null;
  surpriseIds?: string[];
}

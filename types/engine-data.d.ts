// Data shapes read by core/js/engine.js: module JSON, the LMS state and routes.
// Registry, track, module and quiz record shapes are in learning-data.d.ts.

interface QuilynModuleData {
  moduleId?: string;
  moduleTitle?: string;
  moduleUrl?: string;
  moduleQuizUrl?: string;
  platformVersion?: string;
  sourceReviewedOn?: string;
  reviewScope?: string;
  examDomain?: string;
  estTime?: string;
  learningObjectives?: string[];
  topics?: { title: string; url?: string; duration?: string }[];
  studyGuide?: QuilynStudySection[];
  examPitfalls?: { title: string; trapDescription: string; bestPractice: string }[];
  quickRecap?: (string | { key: string; value: string })[];
  quizTopics?: { id: string; title: string }[];
  practiceQuiz?: (ExamQuizQuestion & { learningObjectiveId?: string })[];
}

interface QuilynStudySection {
  sectionId?: string;
  sectionTitle: string;
  elements?: QuilynStudyElement[];
  bulletPoints?: string[];
}

interface QuilynPdfDocument {
  src?: string;
  filename?: string;
  title?: string;
  caption?: string;
}

/** One block inside a study guide section, discriminated by `type`. */
type QuilynStudyElement =
  | { type: 'concept'; term: string; description?: string; items?: string[] }
  | { type: 'analogy' | 'text' | 'note' | 'warning'; text: string }
  | { type: 'steps' | 'list'; title?: string; items?: string[] }
  | { type: 'exercise'; title?: string; prompt: string; solution: string }
  | { type: 'table'; headers?: string[]; rows?: string[][] }
  | { type: 'links'; title?: string; items?: { label: string; url: string; note?: string }[] }
  | { type: 'diagram'; svg?: string; caption?: string }
  | { type: 'pdf'; src: string; title?: string; filename?: string; caption?: string; height?: number }
  | { type: 'pdf-library'; items?: QuilynPdfDocument[]; height?: number }
  | { type: 'interactive'; html?: string; title?: string; height?: number };

interface QuilynTrackProgress {
  completedModules: string[];
  quizRecords: Record<string, QlQuizRecord>;
}

/** localStorage key `pega_lms_state`. */
interface QuilynLmsState {
  userProgress?: Record<string, QuilynTrackProgress>;
}

/** Parsed `#track/module/tab/section` route. */
interface QuilynRoute {
  trackId: string | null;
  moduleId: string | null;
  tab?: string | null;
  section?: string | null;
  assessmentTrack?: string;
}

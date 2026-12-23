// Globals published by core/js/quiz-engine.js. Owned by that module.
interface PegaQuizApi {
  render(
    container: HTMLElement,
    questions: ExamQuizQuestion[],
    onComplete?: ((pct: number, score: number, total: number, hasDomainCoverage: boolean) => void) | null,
    pill?: HTMLElement | null,
    transient?: boolean,
    context?: ExamQuizContext,
    unsaved?: boolean,
  ): void;
  unmount(): void;
}
interface Window {
  PegaQuiz: PegaQuizApi;
}
// engine.js also uses it as a bare identifier.
declare var PegaQuiz: PegaQuizApi;

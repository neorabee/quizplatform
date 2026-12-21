import {
  ANSWER_GRACE_MS,
  calculateAnswerScore,
  type QuizQuestion,
  type ScoreCalculationResult,
} from "@quizblast/shared";

export { ANSWER_GRACE_MS };

export function evaluateQuestionSubmission(params: {
  question: QuizQuestion;
  choice: number[];
  questionStartedAt: number;
  receivedAt: number;
  currentStreak: number;
}): { responseMs: number; score: ScoreCalculationResult } {
  const responseMs = Math.max(0, params.receivedAt - params.questionStartedAt);
  const timeLimitMs = params.question.timeLimitS * 1000;

  const score = calculateAnswerScore({
    questionType: params.question.type,
    correctOptions: params.question.correct,
    choice: params.choice,
    responseMs,
    timeLimitMs,
    currentStreak: params.currentStreak,
  });

  return { responseMs, score };
}

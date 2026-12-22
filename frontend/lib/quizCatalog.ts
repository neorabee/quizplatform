import type { QuizGenre, QuizType } from "@quizblast/shared";

export interface QuizTypeOption {
  value: QuizType;
  label: string;
  description: string;
}

export interface QuizGenreOption {
  value: QuizGenre;
  label: string;
}

export const QUIZ_TYPE_OPTIONS: ReadonlyArray<QuizTypeOption> = [
  {
    value: "trivia",
    label: "Trivia",
    description: "Classic quiz rounds with mixed questions.",
  },
  {
    value: "exam",
    label: "Exam",
    description: "Test-style questions with a focused pace.",
  },
  {
    value: "speedrun",
    label: "Speed Run",
    description: "Fast-paced quickfire rounds.",
  },
  {
    value: "icebreaker",
    label: "Icebreaker",
    description: "Light social warm-up questions.",
  },
];

export const QUIZ_GENRE_OPTIONS: ReadonlyArray<QuizGenreOption> = [
  { value: "general", label: "General" },
  { value: "politics", label: "Politics" },
  { value: "history", label: "History" },
  { value: "geography", label: "Geography" },
  { value: "science", label: "Science" },
  { value: "technology", label: "Technology" },
  { value: "sports", label: "Sports" },
  { value: "entertainment", label: "Entertainment" },
  { value: "music", label: "Music" },
  { value: "food", label: "Food" },
  { value: "other", label: "Other" },
];

export function quizTypeLabel(value: string): string {
  return QUIZ_TYPE_OPTIONS.find((option) => option.value === value)?.label ?? value;
}

export function genreLabel(value: string): string {
  return QUIZ_GENRE_OPTIONS.find((option) => option.value === value)?.label ?? value;
}

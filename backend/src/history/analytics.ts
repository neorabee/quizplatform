import type {
  HardestQuestionStat,
  HistoryGameAnalytics,
  HistoryGameSummary,
  HistoryPlayerStats,
} from "@quizblast/shared";

export interface HistoryGamePlayerInput {
  id: string;
  name: string;
  avatarSeed: string;
  finalScore: number;
  finalRank: number;
  /** SHA-256 of the player's reconnect token, used to authorize player history reads. */
  historyTokenHash?: string;
}

export interface HistoryGameAnswerInput {
  playerId: string;
  questionIdx: number;
  choice: number[];
  correct: boolean;
  /** -1 indicates the player did not answer this question */
  responseMs: number;
  points: number;
}

export interface SaveGameInput {
  ownerKey: string;
  quizId: string;
  quizTitle: string;
  code: string;
  startedAt: number;
  endedAt: number;
  totalQuestions: number;
  questionPrompts: string[];
  players: HistoryGamePlayerInput[];
  answers: HistoryGameAnswerInput[];
}

export interface HistoryGameRecord extends SaveGameInput {
  gameId: string;
}

function isAnswered(answer: HistoryGameAnswerInput | undefined): answer is HistoryGameAnswerInput {
  return Boolean(answer && answer.responseMs >= 0 && answer.choice.length > 0);
}

export function buildGameSummary(record: HistoryGameRecord): HistoryGameSummary {
  const totalQuestions = Math.max(0, record.totalQuestions);
  const playerCount = record.players.length;
  const sortedPlayers = [...record.players].sort((a, b) => a.finalRank - b.finalRank);
  const winner = sortedPlayers[0];

  const allAnswered = record.answers.filter(isAnswered);
  const avgResponseMs =
    allAnswered.length > 0
      ? Math.round(allAnswered.reduce((sum, a) => sum + a.responseMs, 0) / allAnswered.length)
      : null;

  const totalCorrect = record.answers.filter((a) => a.correct).length;
  const totalSlots = playerCount * totalQuestions;
  const averageAccuracy = totalSlots > 0 ? totalCorrect / totalSlots : 0;

  return {
    id: record.gameId,
    quizId: record.quizId,
    quizTitle: record.quizTitle,
    code: record.code,
    startedAt: record.startedAt,
    endedAt: record.endedAt,
    playerCount,
    totalQuestions,
    winnerName: winner?.name ?? null,
    winningScore: winner?.finalScore ?? null,
    averageAccuracy,
    averageResponseMs: avgResponseMs,
  };
}

export function computeGameAnalytics(record: HistoryGameRecord): HistoryGameAnalytics {
  const totalQuestions = Math.max(0, record.totalQuestions);
  const answerMap = new Map<string, HistoryGameAnswerInput>();
  for (const answer of record.answers) {
    answerMap.set(`${answer.playerId}:${answer.questionIdx}`, answer);
  }

  const players: HistoryPlayerStats[] = record.players
    .map((player) => {
      const rows: HistoryGameAnswerInput[] = [];
      for (let qIdx = 0; qIdx < totalQuestions; qIdx++) {
        const answer = answerMap.get(`${player.id}:${qIdx}`);
        if (answer) rows.push(answer);
      }
      const answered = rows.filter(isAnswered);
      const correctCount = rows.filter((row) => row.correct).length;
      const avgResponseMs =
        answered.length > 0
          ? Math.round(answered.reduce((sum, row) => sum + row.responseMs, 0) / answered.length)
          : null;

      return {
        playerId: player.id,
        name: player.name,
        avatarSeed: player.avatarSeed || "fun-emoji:player",
        rank: player.finalRank,
        score: player.finalScore,
        correctCount,
        totalQuestions,
        accuracy: totalQuestions > 0 ? correctCount / totalQuestions : 0,
        averageResponseMs: avgResponseMs,
        answeredCount: answered.length,
      };
    })
    .sort((a, b) => a.rank - b.rank);

  const hardestQuestions: HardestQuestionStat[] = [];
  for (let qIdx = 0; qIdx < totalQuestions; qIdx++) {
    let correctCount = 0;
    let answeredCount = 0;
    let responseSum = 0;

    for (const player of record.players) {
      const answer = answerMap.get(`${player.id}:${qIdx}`);
      if (!answer) continue;
      if (answer.correct) correctCount += 1;
      if (isAnswered(answer)) {
        answeredCount += 1;
        responseSum += answer.responseMs;
      }
    }

    const totalPlayers = record.players.length;
    hardestQuestions.push({
      questionIdx: qIdx,
      prompt: record.questionPrompts[qIdx] ?? `Question ${qIdx + 1}`,
      correctCount,
      totalPlayers,
      accuracy: totalPlayers > 0 ? correctCount / totalPlayers : 0,
      averageResponseMs: answeredCount > 0 ? Math.round(responseSum / answeredCount) : null,
    });
  }

  hardestQuestions.sort((a, b) => {
    if (a.accuracy !== b.accuracy) return a.accuracy - b.accuracy;
    const aTime = a.averageResponseMs ?? Number.MAX_SAFE_INTEGER;
    const bTime = b.averageResponseMs ?? Number.MAX_SAFE_INTEGER;
    if (aTime !== bTime) return bTime - aTime;
    return a.questionIdx - b.questionIdx;
  });

  return {
    game: buildGameSummary(record),
    players,
    hardestQuestions,
  };
}

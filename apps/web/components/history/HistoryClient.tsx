"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { motion } from "motion/react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ArrowLeft,
  History as HistoryIcon,
  Home,
  Percent,
  RefreshCw,
  Skull,
  Timer,
  Trophy,
  Users,
} from "lucide-react";
import {
  formatRoomCode,
  type HistoryGameAnalytics,
  type HistoryGameSummary,
  type PlayerHistoryResponse,
} from "@quizblast/shared";
import { getHistoryGame, getHistoryGames, getPlayerHistory } from "@/lib/api";
import { getOwnerKey } from "@/lib/owner";
import { getPlayedGames, type PlayedGameEntry } from "@/lib/playedGames";
import { useReducedMotionPreference } from "@/lib/motion";
import { Avatar } from "@/components/game/Avatar";
import { LottieSlot } from "@/components/fx/LottieSlot";
import { FloatingShapes } from "@/components/fx/FloatingShapes";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/cn";

const CHART_COLORS = ["#FF3D81", "#FFD400", "#B6F23A", "#22D3EE", "#7B3FF2", "#FF7A1A"];

const TOOLTIP_STYLE: React.CSSProperties = {
  border: "3px solid #0F0A1E",
  borderRadius: "12px",
  boxShadow: "4px 4px 0 #0F0A1E",
  backgroundColor: "#FFF3DC",
  color: "#0F0A1E",
  fontFamily: "var(--font-dm-sans)",
  fontWeight: 700,
  fontSize: 12,
};

const AXIS_TICK = {
  fill: "#0F0A1E",
  fontSize: 11,
  fontFamily: "var(--font-space-mono)",
  fontWeight: 700,
};

const CARD_TONES = [
  "bg-sun text-ink",
  "bg-sky text-ink",
  "bg-lime text-ink",
  "bg-tangerine text-ink",
] as const;

function formatWhen(epochMs: number): string {
  const d = new Date(epochMs);
  if (Number.isNaN(d.getTime())) return "Recently";
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

function formatSeconds(ms: number | null | undefined): string {
  if (ms === null || ms === undefined) return "—";
  return `${(ms / 1000).toFixed(2)}s`;
}

type Tab = "hosted" | "played";
type PlayerHistoryMap = Record<string, PlayerHistoryResponse | null | "loading">;

export function HistoryClient() {
  const reduced = useReducedMotionPreference();
  const [tab, setTab] = useState<Tab>("hosted");
  const [refreshKey, setRefreshKey] = useState(0);

  const [games, setGames] = useState<HistoryGameSummary[]>([]);
  const [loadingGames, setLoadingGames] = useState(true);
  const [gamesError, setGamesError] = useState<string | null>(null);
  const [selectedGameId, setSelectedGameId] = useState<string | null>(null);

  const [analytics, setAnalytics] = useState<HistoryGameAnalytics | null>(null);
  const [loadingAnalytics, setLoadingAnalytics] = useState(false);
  const [analyticsError, setAnalyticsError] = useState<string | null>(null);

  const [playedEntries, setPlayedEntries] = useState<PlayedGameEntry[]>([]);
  const [playedHistories, setPlayedHistories] = useState<PlayerHistoryMap>({});
  const [playedRefreshKey, setPlayedRefreshKey] = useState(0);

  const loadGames = useCallback(async (autoSelectFirst: boolean) => {
    setLoadingGames(true);
    setGamesError(null);
    try {
      const items = await getHistoryGames(getOwnerKey());
      setGames(items);
      setSelectedGameId((prev) => {
        if (prev && items.some((game) => game.id === prev)) return prev;
        if (autoSelectFirst) return items[0]?.id ?? null;
        return prev ?? items[0]?.id ?? null;
      });
      if (items.length === 0 && getPlayedGames().length > 0) {
        setTab("played");
      }
    } catch (err) {
      setGamesError(err instanceof Error ? err.message : "Couldn't load game history.");
    } finally {
      setLoadingGames(false);
    }
  }, []);

  useEffect(() => {
    void loadGames(true);
  }, [loadGames, refreshKey]);

  // Load local "games you played" entries and enrich them from the server
  useEffect(() => {
    const entries = getPlayedGames();
    setPlayedEntries(entries);
    let cancelled = false;

    if (entries.length === 0) {
      setPlayedHistories({});
      return;
    }

    setPlayedHistories((prev) => {
      const next: PlayerHistoryMap = { ...prev };
      for (const entry of entries) {
        if (!(entry.playerId in next)) next[entry.playerId] = "loading";
      }
      return next;
    });

    void Promise.all(
      entries.map(async (entry) => {
        try {
          const result = await getPlayerHistory(entry.playerId);
          if (cancelled) return;
          setPlayedHistories((prev) => ({ ...prev, [entry.playerId]: result }));
        } catch {
          if (cancelled) return;
          setPlayedHistories((prev) => ({ ...prev, [entry.playerId]: null }));
        }
      }),
    );

    return () => {
      cancelled = true;
    };
  }, [playedRefreshKey]);

  useEffect(() => {
    if (!selectedGameId) {
      setAnalytics(null);
      return;
    }
    let active = true;
    setLoadingAnalytics(true);
    setAnalyticsError(null);
    void getHistoryGame(selectedGameId, getOwnerKey())
      .then((result) => {
        if (!active) return;
        setAnalytics(result);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setAnalytics(null);
        setAnalyticsError(err instanceof Error ? err.message : "Couldn't load game analytics.");
      })
      .finally(() => {
        if (active) setLoadingAnalytics(false);
      });
    return () => {
      active = false;
    };
  }, [selectedGameId, refreshKey]);

  const scoreChartData = useMemo(
    () => (analytics?.players ?? []).map((player) => ({ name: player.name, score: player.score })),
    [analytics],
  );

  const hardestChartData = useMemo(
    () =>
      (analytics?.hardestQuestions ?? []).map((question) => ({
        name: `Q${question.questionIdx + 1}`,
        accuracy: Math.round(question.accuracy * 100),
        prompt: question.prompt,
      })),
    [analytics],
  );

  const handleRefresh = () => {
    setRefreshKey((k) => k + 1);
    setPlayedRefreshKey((k) => k + 1);
  };

  const selectedGame = games.find((game) => game.id === selectedGameId) ?? null;

  return (
    <div className="min-h-screen bg-paper">
      <header className="relative overflow-hidden border-b-4 border-ink bg-sun px-4 py-4 text-ink md:px-8">
        <FloatingShapes className="opacity-40" />
        <div className="relative z-10 mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3 md:gap-4">
            <Link
              href="/"
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border-[3px] border-ink bg-paper px-3.5 py-2 font-display text-sm tracking-wider uppercase"
              style={{ boxShadow: "3px 3px 0px var(--ink)" }}
            >
              <ArrowLeft className="h-4 w-4" strokeWidth={2.75} />
              Home
            </Link>
            <h1 className="flex items-center gap-2 font-display text-3xl tracking-tight md:text-4xl">
              <HistoryIcon className="h-8 w-8" strokeWidth={2.75} />
              Game History
            </h1>
            <Badge tone="hot-pink" tilt={-2}>
              Stats &amp; Analytics
            </Badge>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Button variant="paper" size="sm" onClick={handleRefresh} disabled={loadingGames}>
              <RefreshCw
                className={cn("h-4 w-4", loadingGames && !reduced && "animate-spin")}
                strokeWidth={2.75}
              />
              Refresh
            </Button>
            <Link href="/host/library">
              <Button variant="primary" size="sm">
                Host Vault
              </Button>
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 md:px-8 md:py-8">
        <div
          className="inline-flex rounded-2xl border-4 border-ink bg-paper p-1.5"
          style={{ boxShadow: "5px 5px 0px var(--ink)" }}
          role="tablist"
          aria-label="History view"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === "hosted"}
            aria-pressed={tab === "hosted"}
            onClick={() => setTab("hosted")}
            className={cn(
              "inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border-[3px] border-ink px-4 font-display text-sm tracking-wide uppercase transition-colors",
              tab === "hosted"
                ? "bg-ink text-paper"
                : "border-transparent bg-paper text-ink hover:bg-sun",
            )}
          >
            <Trophy className="h-4 w-4" strokeWidth={2.75} />
            Hosted Games
            {games.length > 0 ? (
              <span className="rounded-full border-2 border-ink bg-sun px-1.5 font-mono text-[10px] font-bold text-ink">
                {games.length}
              </span>
            ) : null}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "played"}
            aria-pressed={tab === "played"}
            onClick={() => setTab("played")}
            className={cn(
              "inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border-[3px] border-ink px-4 font-display text-sm tracking-wide uppercase transition-colors",
              tab === "played"
                ? "bg-ink text-paper"
                : "border-transparent bg-paper text-ink hover:bg-sun",
            )}
          >
            <HistoryIcon className="h-4 w-4" strokeWidth={2.75} />
            Games You Played
            {playedEntries.length > 0 ? (
              <span className="rounded-full border-2 border-ink bg-sky px-1.5 font-mono text-[10px] font-bold text-ink">
                {playedEntries.length}
              </span>
            ) : null}
          </button>
        </div>

        <div className="mt-6">
          {tab === "hosted" ? (
            <HostedHistory
              games={games}
              loadingGames={loadingGames}
              gamesError={gamesError}
              selectedGameId={selectedGameId}
              selectedGame={selectedGame}
              analytics={analytics}
              loadingAnalytics={loadingAnalytics}
              analyticsError={analyticsError}
              scoreChartData={scoreChartData}
              hardestChartData={hardestChartData}
              reduced={reduced}
              onSelectGame={setSelectedGameId}
              onRetry={() => {
                setRefreshKey((k) => k + 1);
              }}
            />
          ) : (
            <PlayedHistory
              entries={playedEntries}
              histories={playedHistories}
              onRefresh={() => setPlayedRefreshKey((k) => k + 1)}
            />
          )}
        </div>
      </main>
    </div>
  );
}

function HostedHistory({
  games,
  loadingGames,
  gamesError,
  selectedGameId,
  selectedGame,
  analytics,
  loadingAnalytics,
  analyticsError,
  scoreChartData,
  hardestChartData,
  reduced,
  onSelectGame,
  onRetry,
}: {
  games: HistoryGameSummary[];
  loadingGames: boolean;
  gamesError: string | null;
  selectedGameId: string | null;
  selectedGame: HistoryGameSummary | null;
  analytics: HistoryGameAnalytics | null;
  loadingAnalytics: boolean;
  analyticsError: string | null;
  scoreChartData: Array<{ name: string; score: number }>;
  hardestChartData: Array<{ name: string; accuracy: number; prompt: string }>;
  reduced: boolean;
  onSelectGame: (gameId: string) => void;
  onRetry: () => void;
}) {
  if (loadingGames && games.length === 0) {
    return (
      <div className="flex min-h-64 flex-col items-center justify-center gap-4 rounded-2xl border-4 border-ink bg-paper p-8">
        <LottieSlot name="loading-dots" size={72} />
        <p className="font-display text-2xl">Flipping through the stat sheets…</p>
      </div>
    );
  }

  if (gamesError) {
    return (
      <div
        className="mx-auto flex max-w-lg flex-col items-center gap-3 rounded-2xl border-4 border-ink bg-wrong p-6 text-center text-paper"
        style={{ boxShadow: "6px 6px 0px var(--ink)" }}
      >
        <Badge tone="paper" tilt={-2}>
          History Hiccup
        </Badge>
        <p className="text-lg font-extrabold">{gamesError}</p>
        <Button variant="paper" size="sm" onClick={onRetry}>
          Try Again
        </Button>
      </div>
    );
  }

  if (games.length === 0) {
    return (
      <div
        className="mx-auto max-w-2xl rounded-3xl border-4 border-ink bg-paper p-6 text-center md:p-10"
        style={{ boxShadow: "8px 8px 0px var(--ink)" }}
      >
        <Badge tone="sky" tilt={-2}>
          Fresh stat book
        </Badge>
        <div className="mt-4 flex justify-center">
          <LottieSlot name="waiting-lobby" size={92} />
        </div>
        <h2 className="mt-3 font-display text-3xl md:text-4xl">No finished games yet.</h2>
        <p className="mx-auto mt-2 max-w-md text-base font-bold text-ink/80">
          Host a room, play it through to the podium, and every score, response time, and hardest
          question will land right here.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link href="/host/library">
            <Button variant="sun" size="lg">
              Open the Vault
            </Button>
          </Link>
          <Link href="/host/new">
            <Button variant="paper" size="lg">
              Forge a Quiz
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[320px_minmax(0,1fr)]">
      <section className="space-y-3">
        <h2 className="font-display text-xl tracking-wide uppercase">Past Games</h2>
        {games.map((game, idx) => {
          const selected = game.id === selectedGameId;
          return (
            <motion.button
              key={game.id}
              type="button"
              layout
              initial={
                reduced ? { opacity: 0 } : { opacity: 0, y: 12, rotate: idx % 2 === 0 ? -1 : 1 }
              }
              animate={{ opacity: 1, y: 0, rotate: 0 }}
              transition={{
                type: "spring",
                stiffness: 380,
                damping: 24,
                delay: reduced ? 0 : Math.min(idx * 0.05, 0.3),
              }}
              whileHover={reduced ? undefined : { y: -2 }}
              onClick={() => onSelectGame(game.id)}
              aria-pressed={selected}
              className={cn(
                "block w-full cursor-pointer rounded-2xl border-4 border-ink p-3.5 text-left transition-colors",
                selected ? "bg-sun" : "bg-paper hover:bg-sun/60",
              )}
              style={{
                boxShadow: selected ? "7px 7px 0px var(--violet)" : "5px 5px 0px var(--ink)",
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs font-bold tracking-wider">
                  {formatRoomCode(game.code)}
                </span>
                <span className="font-mono text-[10px] font-bold text-ink/60 uppercase">
                  {formatWhen(game.endedAt)}
                </span>
              </div>
              <p className="mt-1.5 font-display text-xl leading-tight break-words">
                {game.quizTitle}
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <Badge tone="paper" tilt={-1}>
                  {game.playerCount} {game.playerCount === 1 ? "player" : "players"}
                </Badge>
                {game.winnerName ? (
                  <Badge tone={selected ? "hot-pink" : "lime"} tilt={1}>
                    <Trophy className="h-3 w-3" strokeWidth={3} />
                    {game.winnerName}
                  </Badge>
                ) : null}
              </div>
            </motion.button>
          );
        })}
      </section>

      <section className="min-w-0">
        {loadingAnalytics && !analytics ? (
          <div className="flex min-h-64 flex-col items-center justify-center gap-4 rounded-2xl border-4 border-ink bg-paper p-8">
            <LottieSlot name="loading-dots" size={72} />
            <p className="font-display text-2xl">Crunching the numbers…</p>
          </div>
        ) : analyticsError ? (
          <div
            className="rounded-2xl border-4 border-ink bg-wrong p-6 text-center font-bold text-paper"
            style={{ boxShadow: "5px 5px 0px var(--ink)" }}
          >
            {analyticsError}
          </div>
        ) : analytics && selectedGame ? (
          <div className="space-y-5">
            <div
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-4 border-ink bg-paper p-4"
              style={{ boxShadow: "6px 6px 0px var(--ink)" }}
            >
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="violet" tilt={-2}>
                    Game Report
                  </Badge>
                  <span className="font-mono text-xs font-bold">
                    {formatRoomCode(selectedGame.code)}
                  </span>
                </div>
                <h2 className="mt-2 font-display text-3xl leading-none break-words md:text-4xl">
                  {selectedGame.quizTitle}
                </h2>
                <p className="mt-1 text-sm font-bold text-ink/65">
                  Played {formatWhen(selectedGame.endedAt)} ·{" "}
                  {selectedGame.winnerName
                    ? `Winner: ${selectedGame.winnerName} (${selectedGame.winningScore ?? 0} pts)`
                    : "No players finished this one."}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <StatCard
                tone="bg-sky text-ink"
                icon={<Users className="h-5 w-5" strokeWidth={2.75} />}
                label="Players"
                value={String(analytics.game.playerCount)}
              />
              <StatCard
                tone="bg-lime text-ink"
                icon={<Percent className="h-5 w-5" strokeWidth={2.75} />}
                label="Avg accuracy"
                value={`${Math.round(analytics.game.averageAccuracy * 100)}%`}
              />
              <StatCard
                tone="bg-sun text-ink"
                icon={<Timer className="h-5 w-5" strokeWidth={2.75} />}
                label="Avg response"
                value={formatSeconds(analytics.game.averageResponseMs)}
              />
              <StatCard
                tone="bg-tangerine text-ink"
                icon={<Trophy className="h-5 w-5" strokeWidth={2.75} />}
                label="Questions"
                value={String(analytics.game.totalQuestions)}
              />
            </div>

            <div className="grid gap-5 xl:grid-cols-2">
              <section
                className="min-w-0 rounded-2xl border-4 border-ink bg-paper p-4"
                style={{ boxShadow: "6px 6px 0px var(--ink)" }}
              >
                <h3 className="font-display text-xl tracking-wide uppercase">Final Scores</h3>
                <p className="mb-3 text-xs font-bold text-ink/60">
                  Every player, ranked by the points they banked.
                </p>
                <div className="h-64 w-full min-w-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={scoreChartData}
                      margin={{
                        top: 16,
                        right: 12,
                        left: -16,
                        bottom: scoreChartData.length > 6 ? 42 : 8,
                      }}
                    >
                      <CartesianGrid
                        strokeDasharray="4 6"
                        stroke="#0F0A1E"
                        strokeOpacity={0.18}
                        vertical={false}
                      />
                      <XAxis
                        dataKey="name"
                        tick={AXIS_TICK}
                        tickLine={false}
                        axisLine={{ stroke: "#0F0A1E", strokeWidth: 3 }}
                        interval={0}
                        angle={scoreChartData.length > 6 ? -25 : 0}
                        textAnchor={scoreChartData.length > 6 ? "end" : "middle"}
                      />
                      <YAxis
                        tick={AXIS_TICK}
                        tickLine={false}
                        axisLine={{ stroke: "#0F0A1E", strokeWidth: 3 }}
                        allowDecimals={false}
                      />
                      <Tooltip
                        contentStyle={TOOLTIP_STYLE}
                        labelStyle={{ color: "#0F0A1E", fontWeight: 800 }}
                        itemStyle={{ color: "#0F0A1E", fontWeight: 700 }}
                        cursor={{ fill: "rgba(15,10,30,0.06)" }}
                      />
                      <Bar
                        dataKey="score"
                        name="Score"
                        stroke="#0F0A1E"
                        strokeWidth={3}
                        radius={[8, 8, 0, 0]}
                        isAnimationActive={!reduced}
                      >
                        {scoreChartData.map((entry, idx) => (
                          <Cell key={entry.name} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </section>

              <section
                className="min-w-0 rounded-2xl border-4 border-ink bg-paper p-4"
                style={{ boxShadow: "6px 6px 0px var(--ink)" }}
              >
                <h3 className="font-display text-xl tracking-wide uppercase">
                  Hardest Questions — Accuracy
                </h3>
                <p className="mb-3 text-xs font-bold text-ink/60">
                  Lower bars mean the room struggled. Sorted hardest first.
                </p>
                <div className="h-64 w-full min-w-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={hardestChartData}
                      margin={{ top: 16, right: 12, left: -12, bottom: 8 }}
                    >
                      <CartesianGrid
                        strokeDasharray="4 6"
                        stroke="#0F0A1E"
                        strokeOpacity={0.18}
                        vertical={false}
                      />
                      <XAxis
                        dataKey="name"
                        tick={AXIS_TICK}
                        tickLine={false}
                        axisLine={{ stroke: "#0F0A1E", strokeWidth: 3 }}
                        interval={0}
                      />
                      <YAxis
                        domain={[0, 100]}
                        tick={AXIS_TICK}
                        tickLine={false}
                        axisLine={{ stroke: "#0F0A1E", strokeWidth: 3 }}
                        tickFormatter={(value: number) => `${value}%`}
                      />
                      <Tooltip
                        contentStyle={TOOLTIP_STYLE}
                        labelStyle={{ color: "#0F0A1E", fontWeight: 800 }}
                        itemStyle={{ color: "#0F0A1E", fontWeight: 700 }}
                        cursor={{ fill: "rgba(15,10,30,0.06)" }}
                      />
                      <Bar
                        dataKey="accuracy"
                        name="Accuracy %"
                        stroke="#0F0A1E"
                        strokeWidth={3}
                        radius={[8, 8, 0, 0]}
                        isAnimationActive={!reduced}
                      >
                        {hardestChartData.map((entry, idx) => (
                          <Cell
                            key={entry.name}
                            fill={CHART_COLORS[(idx + 2) % CHART_COLORS.length]}
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </section>
            </div>

            <section
              className="rounded-2xl border-4 border-ink bg-paper p-4"
              style={{ boxShadow: "6px 6px 0px var(--ink)" }}
            >
              <div className="flex items-center gap-2">
                <Skull className="h-5 w-5" strokeWidth={2.75} />
                <h3 className="font-display text-xl tracking-wide uppercase">Hardest Questions</h3>
              </div>
              <ol className="mt-3 space-y-2.5">
                {analytics.hardestQuestions.map((question, idx) => (
                  <li
                    key={question.questionIdx}
                    className="flex flex-wrap items-center gap-3 rounded-xl border-[3px] border-ink bg-white p-3"
                    style={{ boxShadow: "3px 3px 0px var(--ink)" }}
                  >
                    <span
                      className={cn(
                        "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border-[3px] border-ink font-mono text-sm font-bold",
                        idx === 0 ? "bg-hot-pink text-paper" : "bg-sun text-ink",
                      )}
                    >
                      #{idx + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone={idx === 0 ? "wrong" : "paper"} tilt={-1}>
                          Q{question.questionIdx + 1}
                        </Badge>
                        <span className="font-display text-base leading-tight break-words md:text-lg">
                          {question.prompt}
                        </span>
                      </div>
                      <p className="mt-1 font-mono text-[11px] font-bold text-ink/60 uppercase">
                        {question.correctCount}/{question.totalPlayers} correct · avg response{" "}
                        {formatSeconds(question.averageResponseMs)}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full border-[3px] border-ink bg-paper px-3 py-1 font-mono text-sm font-bold">
                      {Math.round(question.accuracy * 100)}%
                    </span>
                  </li>
                ))}
              </ol>
            </section>

            <section
              className="rounded-2xl border-4 border-ink bg-paper p-4"
              style={{ boxShadow: "6px 6px 0px var(--ink)" }}
            >
              <h3 className="font-display text-xl tracking-wide uppercase">Per-Player Stats</h3>
              <div className="mt-3 overflow-x-auto rounded-xl border-[3px] border-ink bg-white">
                <table className="w-full min-w-[600px] text-left text-sm">
                  <thead className="border-b-4 border-ink bg-sun font-display text-xs tracking-wide uppercase">
                    <tr>
                      <th className="px-3 py-2.5">#</th>
                      <th className="px-3 py-2.5">Player</th>
                      <th className="px-3 py-2.5">Score</th>
                      <th className="px-3 py-2.5">Correct</th>
                      <th className="px-3 py-2.5">Accuracy</th>
                      <th className="px-3 py-2.5">Avg time</th>
                    </tr>
                  </thead>
                  <tbody>
                    {analytics.players.map((player) => (
                      <tr
                        key={player.playerId}
                        className="border-b-[3px] border-ink/15 last:border-b-0"
                      >
                        <td className="px-3 py-2.5 font-mono text-base font-bold">
                          #{player.rank}
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="flex items-center gap-2">
                            <Avatar
                              seed={player.avatarSeed}
                              name={player.name}
                              size={32}
                              selected={player.rank === 1}
                            />
                            <span className="font-display text-base leading-none">
                              {player.name}
                            </span>
                          </div>
                        </td>
                        <td className="px-3 py-2.5 font-mono font-bold">{player.score}</td>
                        <td className="px-3 py-2.5 font-mono font-bold">
                          {player.correctCount}/{player.totalQuestions}
                        </td>
                        <td className="px-3 py-2.5">
                          <span className="inline-flex rounded-full border-2 border-ink bg-lime px-2 py-0.5 font-mono text-xs font-bold">
                            {Math.round(player.accuracy * 100)}%
                          </span>
                        </td>
                        <td className="px-3 py-2.5 font-mono text-xs font-bold">
                          {formatSeconds(player.averageResponseMs)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        ) : null}
      </section>
    </div>
  );
}

function StatCard({
  tone,
  icon,
  label,
  value,
}: {
  tone: string;
  icon: React.ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div
      className={cn("rounded-2xl border-4 border-ink p-3.5", tone)}
      style={{ boxShadow: "4px 4px 0px var(--ink)" }}
    >
      <div className="flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase opacity-75">
        {icon}
        {label}
      </div>
      <p className="mt-1.5 font-display text-3xl leading-none md:text-4xl">{value}</p>
    </div>
  );
}

function PlayedHistory({
  entries,
  histories,
  onRefresh,
}: {
  entries: PlayedGameEntry[];
  histories: PlayerHistoryMap;
  onRefresh: () => void;
}) {
  if (entries.length === 0) {
    return (
      <div
        className="mx-auto max-w-2xl rounded-3xl border-4 border-ink bg-paper p-6 text-center md:p-10"
        style={{ boxShadow: "8px 8px 0px var(--ink)" }}
      >
        <Badge tone="violet" tilt={-2}>
          Your tape reel
        </Badge>
        <div className="mt-4 flex justify-center">
          <LottieSlot name="rocket" size={88} />
        </div>
        <h2 className="mt-3 font-display text-3xl md:text-4xl">No games played on this device.</h2>
        <p className="mx-auto mt-2 max-w-md text-base font-bold text-ink/80">
          Slam a room code, play through to the podium, and your placement, accuracy, and response
          time will show up right here.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link href="/">
            <Button variant="sun" size="lg">
              <Home className="h-5 w-5" strokeWidth={2.75} />
              Enter a Room Code
            </Button>
          </Link>
          <Link href="/browse">
            <Button variant="paper" size="lg">
              Browse Public Rooms
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-2xl tracking-wide uppercase">Games You Played</h2>
        <Button variant="paper" size="sm" onClick={onRefresh}>
          <RefreshCw className="h-4 w-4" strokeWidth={2.75} />
          Refresh Stats
        </Button>
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        {entries.map((entry, idx) => {
          const history = histories[entry.playerId];
          return (
            <PlayedGameCard key={entry.playerId} entry={entry} history={history} index={idx} />
          );
        })}
      </div>
    </div>
  );
}

function PlayedGameCard({
  entry,
  history,
  index,
}: {
  entry: PlayedGameEntry;
  history: PlayerHistoryResponse | null | "loading" | undefined;
  index: number;
}) {
  const tone = CARD_TONES[index % CARD_TONES.length] ?? "bg-sun text-ink";

  if (history === "loading" || history === undefined) {
    return (
      <div
        className="flex min-h-48 flex-col items-center justify-center gap-3 rounded-2xl border-4 border-ink bg-paper p-5"
        style={{ boxShadow: "6px 6px 0px var(--ink)" }}
      >
        <LottieSlot name="loading-dots" size={48} />
        <p className="font-display text-xl">{entry.quizTitle}</p>
        <p className="font-mono text-[10px] font-bold text-ink/55 uppercase">Loading your stats…</p>
      </div>
    );
  }

  if (history === null) {
    return (
      <div
        className={cn("rounded-2xl border-4 border-ink p-5", tone)}
        style={{ boxShadow: "6px 6px 0px var(--ink)" }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Badge tone="paper" tilt={-2}>
            Played
          </Badge>
          <span className="font-mono text-xs font-bold">{formatRoomCode(entry.code)}</span>
        </div>
        <h3 className="mt-2 font-display text-2xl leading-tight break-words">{entry.quizTitle}</h3>
        <p className="mt-1 text-sm font-bold text-ink/75">
          {entry.name} · finished #{entry.placement} with {entry.score} pts
        </p>
        <p className="mt-4 rounded-xl border-[3px] border-ink bg-paper p-3 text-xs font-bold text-ink/70">
          Detailed stats aren&apos;t on the server for this game anymore — here&apos;s what this
          device remembers.
        </p>
      </div>
    );
  }

  const { player, game, hardestQuestions } = history;
  const hardest = hardestQuestions?.[0];

  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        type: "spring",
        stiffness: 380,
        damping: 24,
        delay: Math.min(index * 0.05, 0.25),
      }}
      className={cn("rounded-2xl border-4 border-ink p-5", tone)}
      style={{ boxShadow: "6px 6px 0px var(--ink)" }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Badge tone="paper" tilt={-2}>
          Played · {formatWhen(game.endedAt)}
        </Badge>
        <span className="font-mono text-xs font-bold">{formatRoomCode(game.code)}</span>
      </div>

      <h3 className="mt-2 font-display text-2xl leading-tight break-words md:text-3xl">
        {game.quizTitle}
      </h3>
      <p className="mt-1 text-sm font-bold text-ink/75">
        {player.name} · {game.playerCount} {game.playerCount === 1 ? "player" : "players"}
      </p>

      <div className="mt-4 flex flex-wrap items-end gap-3">
        <div
          className="rounded-2xl border-[3px] border-ink bg-paper px-4 py-3 text-ink"
          style={{ boxShadow: "4px 4px 0px var(--ink)" }}
        >
          <p className="font-mono text-[10px] font-bold uppercase opacity-65">Your placement</p>
          <p className="font-display text-4xl leading-none">#{player.rank}</p>
        </div>
        <div
          className="rounded-2xl border-[3px] border-ink bg-paper px-4 py-3 text-ink"
          style={{ boxShadow: "4px 4px 0px var(--ink)" }}
        >
          <p className="font-mono text-[10px] font-bold uppercase opacity-65">Final score</p>
          <p className="font-mono text-3xl font-bold leading-none">{player.score}</p>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-3 gap-2">
        <div className="rounded-xl border-[3px] border-ink bg-paper/85 p-2.5 text-ink">
          <p className="font-mono text-[9px] font-bold uppercase opacity-65">Accuracy</p>
          <p className="font-display text-xl leading-tight">{Math.round(player.accuracy * 100)}%</p>
        </div>
        <div className="rounded-xl border-[3px] border-ink bg-paper/85 p-2.5 text-ink">
          <p className="font-mono text-[9px] font-bold uppercase opacity-65">Avg response</p>
          <p className="font-display text-xl leading-tight">
            {formatSeconds(player.averageResponseMs)}
          </p>
        </div>
        <div className="rounded-xl border-[3px] border-ink bg-paper/85 p-2.5 text-ink">
          <p className="font-mono text-[9px] font-bold uppercase opacity-65">Correct</p>
          <p className="font-display text-xl leading-tight">
            {player.correctCount}/{player.totalQuestions}
          </p>
        </div>
      </div>

      {hardest ? (
        <p className="mt-3 rounded-xl border-[3px] border-ink bg-paper/85 p-2.5 text-xs font-bold text-ink">
          <span className="font-mono uppercase opacity-70">Hardest question:</span> {hardest.prompt}{" "}
          <span className="font-mono">({Math.round(hardest.accuracy * 100)}% got it)</span>
        </p>
      ) : null}
    </motion.div>
  );
}

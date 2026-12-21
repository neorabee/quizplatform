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
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { UserMenu } from "@/components/auth/UserMenu";
import { cn } from "@/lib/cn";

const CHART_COLORS = ["#f472b6", "#a78bfa", "#38bdf8", "#34d399", "#fbbf24", "#fb923c"];

const TOOLTIP_STYLE: React.CSSProperties = {
  border: "1px solid rgba(255, 255, 255, 0.16)",
  borderRadius: "14px",
  boxShadow: "var(--shadow-card)",
  backgroundColor: "rgba(13, 10, 30, 0.96)",
  color: "#f5f2ff",
  fontFamily: "var(--font-figtree)",
  fontWeight: 600,
  fontSize: 12,
};

const AXIS_TICK = {
  fill: "#c9c2e8",
  fontSize: 11,
  fontFamily: "var(--font-space-mono)",
  fontWeight: 700,
};

const CARD_TONES = [
  "bg-[linear-gradient(145deg,#fde047_0%,#fbbf24_100%)] text-[#2a1637]",
  "bg-[linear-gradient(145deg,#7dd3fc_0%,#38bdf8_100%)] text-[#0c2a44]",
  "bg-[linear-gradient(145deg,#bef264_0%,#34d399_100%)] text-[#10291c]",
  "bg-[linear-gradient(145deg,#fdba74_0%,#fb923c_100%)] text-[#3d1a0d]",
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
    <div className="min-h-screen">
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#070511]/75 px-4 py-4 text-white backdrop-blur-xl md:px-8">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3 md:gap-4">
            <Link
              href="/"
              className="inline-flex min-h-11 items-center gap-2 rounded-[0.9rem_1.2rem_0.85rem_1.25rem/1.15rem_0.85rem_1.25rem_0.95rem] border-2 border-[#fff4dc]/60 bg-[#1a1238]/75 px-3.5 py-2 font-display text-sm font-extrabold text-[#fff4dc] transition-colors hover:border-[#fff4dc] hover:bg-[#241a4e]"
              style={{ boxShadow: "var(--shadow-xs)" }}
            >
              <ArrowLeft className="h-4 w-4" strokeWidth={2.75} />
              Home
            </Link>
            <h1
              className="flex items-center gap-2 font-display text-3xl font-extrabold tracking-tight md:text-4xl"
              style={{ textShadow: "3px 4px 0 rgba(10, 4, 22, 0.45)" }}
            >
              <span className="flex h-10 w-10 -rotate-3 items-center justify-center rounded-[0.8rem_1.05rem_0.75rem_1.1rem/1rem_0.75rem_1.1rem_0.85rem] border-2 border-[#2b1947] bg-[#ff8fc4] text-[#34102a] shadow-[2px_3px_0_rgba(10,4,22,0.35)]">
                <HistoryIcon className="h-6 w-6" strokeWidth={2.9} />
              </span>
              Game History
            </h1>
            <Badge tone="hot-pink" tilt={-2}>
              Stats &amp; Analytics
            </Badge>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <UserMenu />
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
        <div className="flex flex-wrap items-center gap-3" role="tablist" aria-label="History view">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "hosted"}
            aria-pressed={tab === "hosted"}
            onClick={() => setTab("hosted")}
            className={cn(
              "inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-[1rem_1.4rem_0.95rem_1.45rem/1.3rem_0.95rem_1.45rem_1.05rem] border-[2.5px] px-4 font-display text-base font-extrabold transition-all duration-200",
              tab === "hosted"
                ? "-rotate-1 border-[#2b1947] bg-[#fde047] text-[#2a1637] shadow-[3px_4px_0_rgba(10,4,22,0.42)]"
                : "border-[#fff4dc]/45 bg-[#1a1238]/70 text-[#fff4dc]/85 hover:border-[#fff4dc]/85 hover:text-[#fff4dc]",
            )}
          >
            <Trophy className="h-4 w-4" strokeWidth={2.9} />
            Hosted Games
            {games.length > 0 ? (
              <span className="rounded-full border-2 border-[#2b1947] bg-[#ff8fc4] px-2 py-0.5 font-mono text-[11px] font-bold text-[#34102a]">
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
              "inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-[1rem_1.4rem_0.95rem_1.45rem/1.3rem_0.95rem_1.45rem_1.05rem] border-[2.5px] px-4 font-display text-base font-extrabold transition-all duration-200",
              tab === "played"
                ? "rotate-1 border-[#2b1947] bg-[#7dd3fc] text-[#0c2a44] shadow-[3px_4px_0_rgba(10,4,22,0.42)]"
                : "border-[#fff4dc]/45 bg-[#1a1238]/70 text-[#fff4dc]/85 hover:border-[#fff4dc]/85 hover:text-[#fff4dc]",
            )}
          >
            <HistoryIcon className="h-4 w-4" strokeWidth={2.9} />
            Games You Played
            {playedEntries.length > 0 ? (
              <span className="rounded-full border-2 border-[#2b1947] bg-[#bef264] px-2 py-0.5 font-mono text-[11px] font-bold text-[#17301c]">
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
      <div className="flex min-h-64 flex-col items-center justify-center gap-4 p-8">
        <LottieSlot name="loading-dots" size={72} />
        <p className="font-display text-2xl font-extrabold">Flipping through the stat sheets…</p>
      </div>
    );
  }

  if (gamesError) {
    return (
      <div className="mx-auto flex max-w-lg flex-col items-center gap-3 rounded-[1.2rem_1.6rem_1.15rem_1.65rem/1.5rem_1.1rem_1.65rem_1.25rem] border-[2.5px] border-[#2b1947] bg-[#fda4af] p-6 text-center font-display font-extrabold text-[#3d0a1c] shadow-[4px_5px_0_rgba(10,4,22,0.42)]">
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
      <div className="paper-card relative mx-auto max-w-2xl rotate-[-0.6deg] p-6 text-center md:p-10">
        <span aria-hidden="true" className="tape -top-3 left-1/2 -ml-9 !w-18 !bg-[#7dd3fc]/80" />
        <Badge tone="sky" tilt={-2}>
          Fresh stat book
        </Badge>
        <div className="mt-4 flex justify-center">
          <LottieSlot name="waiting-lobby" size={92} />
        </div>
        <h2 className="mt-3 font-display text-3xl font-extrabold text-[#24143f] md:text-4xl">
          No finished games yet.
        </h2>
        <p className="mx-auto mt-2 max-w-md font-sans text-base font-bold text-[#24143f]/80">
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
        <h2 className="font-display text-2xl font-extrabold">Past Games</h2>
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
                "block w-full cursor-pointer rounded-[1.5rem_1.9rem_1.6rem_2rem/1.8rem_1.5rem_2rem_1.6rem] border-[2.5px] p-4 text-left backdrop-blur-md transition-all duration-300",
                selected
                  ? "-rotate-1 border-[#fff4dc] bg-[radial-gradient(80%_80%_at_10%_0%,rgba(255,255,255,0.2)_0%,transparent_55%),linear-gradient(130deg,#be185d_0%,#6d28d9_100%)] text-[#fff7e8] shadow-[0_6px_0_rgba(10,4,22,0.42)]"
                  : "border-[#fff4dc]/35 bg-[#1a1238]/72 text-[#fff7e8] hover:border-[#fff4dc]/65 hover:bg-[#241a4e]/80",
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-sm font-bold tracking-wider">
                  {formatRoomCode(game.code)}
                </span>
                <span className="font-display text-sm font-bold text-[#fff4dc]/80">
                  {formatWhen(game.endedAt)}
                </span>
              </div>
              <p className="mt-2 font-display text-2xl leading-tight font-extrabold break-words">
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
          <div className="flex min-h-64 flex-col items-center justify-center gap-4 p-8">
            <LottieSlot name="loading-dots" size={72} />
            <p className="font-display text-2xl font-extrabold">Crunching the numbers…</p>
          </div>
        ) : analyticsError ? (
          <div className="rounded-[1.2rem_1.6rem_1.15rem_1.65rem/1.5rem_1.1rem_1.65rem_1.25rem] border-[2.5px] border-[#2b1947] bg-[#fda4af] p-6 text-center font-display font-extrabold text-[#3d0a1c] shadow-[4px_5px_0_rgba(10,4,22,0.42)]">
            {analyticsError}
          </div>
        ) : analytics && selectedGame ? (
          <div className="space-y-5">
            <div className="doodle-panel p-5">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="violet" tilt={-2}>
                    Game Report
                  </Badge>
                  <span className="paper-card rotate-1 px-2.5 py-0.5 font-mono text-xs font-bold">
                    {formatRoomCode(selectedGame.code)}
                  </span>
                </div>
                <h2 className="mt-3 font-display text-4xl leading-none font-extrabold break-words text-[#fff7e8] md:text-5xl">
                  {selectedGame.quizTitle}
                </h2>
                <p className="mt-2 font-sans text-sm font-bold text-[#fff4dc]/80">
                  Played {formatWhen(selectedGame.endedAt)} ·{" "}
                  {selectedGame.winnerName
                    ? `Winner: ${selectedGame.winnerName} (${selectedGame.winningScore ?? 0} pts)`
                    : "No players finished this one."}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <StatCard
                tone="bg-[linear-gradient(135deg,#7dd3fc_0%,#38bdf8_100%)] text-[#0c2a44]"
                icon={<Users className="h-5 w-5" strokeWidth={2.75} />}
                label="Players"
                value={String(analytics.game.playerCount)}
              />
              <StatCard
                tone="bg-[linear-gradient(135deg,#bef264_0%,#34d399_100%)] text-[#10291c]"
                icon={<Percent className="h-5 w-5" strokeWidth={2.75} />}
                label="Avg accuracy"
                value={`${Math.round(analytics.game.averageAccuracy * 100)}%`}
              />
              <StatCard
                tone="bg-[linear-gradient(135deg,#fde047_0%,#fbbf24_100%)] text-[#2a1637]"
                icon={<Timer className="h-5 w-5" strokeWidth={2.75} />}
                label="Avg response"
                value={formatSeconds(analytics.game.averageResponseMs)}
              />
              <StatCard
                tone="bg-[linear-gradient(135deg,#fdba74_0%,#fb923c_100%)] text-[#3d1a0d]"
                icon={<Trophy className="h-5 w-5" strokeWidth={2.75} />}
                label="Questions"
                value={String(analytics.game.totalQuestions)}
              />
            </div>

            <div className="grid gap-5 xl:grid-cols-2">
              <section className="doodle-panel min-w-0 p-4">
                <h3 className="font-display text-2xl font-extrabold text-[#fff7e8]">
                  Final Scores
                </h3>
                <p className="mb-3 font-sans text-sm font-bold text-[#fff4dc]/75">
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
                        stroke="#ffffff"
                        strokeOpacity={0.08}
                        vertical={false}
                      />
                      <XAxis
                        dataKey="name"
                        tick={AXIS_TICK}
                        tickLine={false}
                        axisLine={{ stroke: "rgba(255,255,255,0.16)", strokeWidth: 1 }}
                        interval={0}
                        angle={scoreChartData.length > 6 ? -25 : 0}
                        textAnchor={scoreChartData.length > 6 ? "end" : "middle"}
                      />
                      <YAxis
                        tick={AXIS_TICK}
                        tickLine={false}
                        axisLine={{ stroke: "rgba(255,255,255,0.16)", strokeWidth: 1 }}
                        allowDecimals={false}
                      />
                      <Tooltip
                        contentStyle={TOOLTIP_STYLE}
                        labelStyle={{ color: "#f5f2ff", fontWeight: 700 }}
                        itemStyle={{ color: "#f5f2ff", fontWeight: 600 }}
                        cursor={{ fill: "rgba(255,255,255,0.045)" }}
                      />
                      <Bar
                        dataKey="score"
                        name="Score"
                        stroke="rgba(255,255,255,0.28)"
                        strokeWidth={1}
                        radius={[8, 8, 2, 2]}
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

              <section className="doodle-panel min-w-0 p-4">
                <h3 className="font-display text-2xl font-extrabold text-[#fff7e8]">
                  Hardest Questions — Accuracy
                </h3>
                <p className="mb-3 font-sans text-sm font-bold text-[#fff4dc]/75">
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
                        stroke="#ffffff"
                        strokeOpacity={0.08}
                        vertical={false}
                      />
                      <XAxis
                        dataKey="name"
                        tick={AXIS_TICK}
                        tickLine={false}
                        axisLine={{ stroke: "rgba(255,255,255,0.16)", strokeWidth: 1 }}
                        interval={0}
                      />
                      <YAxis
                        domain={[0, 100]}
                        tick={AXIS_TICK}
                        tickLine={false}
                        axisLine={{ stroke: "rgba(255,255,255,0.16)", strokeWidth: 1 }}
                        tickFormatter={(value: number) => `${value}%`}
                      />
                      <Tooltip
                        contentStyle={TOOLTIP_STYLE}
                        labelStyle={{ color: "#f5f2ff", fontWeight: 700 }}
                        itemStyle={{ color: "#f5f2ff", fontWeight: 600 }}
                        cursor={{ fill: "rgba(255,255,255,0.045)" }}
                      />
                      <Bar
                        dataKey="accuracy"
                        name="Accuracy %"
                        stroke="rgba(255,255,255,0.28)"
                        strokeWidth={1}
                        radius={[8, 8, 2, 2]}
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

            <section className="doodle-panel p-4">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 -rotate-3 items-center justify-center rounded-[0.7rem_0.95rem_0.65rem_1rem/0.9rem_0.65rem_1rem_0.75rem] border-2 border-[#2b1947] bg-[#fda4af] text-[#3d0a1c] shadow-[2px_2px_0_rgba(10,4,22,0.35)]">
                  <Skull className="h-5 w-5" strokeWidth={2.9} />
                </span>
                <h3 className="font-display text-2xl font-extrabold text-[#fff7e8]">
                  Hardest Questions
                </h3>
              </div>
              <ol className="mt-3 space-y-2.5">
                {analytics.hardestQuestions.map((question, idx) => (
                  <li
                    key={question.questionIdx}
                    className="flex flex-wrap items-center gap-3 rounded-[1.1rem_1.4rem_1.15rem_1.5rem/1.35rem_1.05rem_1.5rem_1.2rem] border-2 border-[#fff4dc]/30 bg-[#241a4e]/70 p-3"
                  >
                    <span
                      className={cn(
                        "flex h-9 w-9 shrink-0 -rotate-3 items-center justify-center rounded-[0.7rem_0.95rem_0.65rem_1rem/0.9rem_0.65rem_1rem_0.75rem] border-2 border-[#2b1947] font-mono text-sm font-bold shadow-[2px_2px_0_rgba(10,4,22,0.32)]",
                        idx === 0 ? "bg-[#ff8fc4] text-[#34102a]" : "bg-[#fde047] text-[#2a1637]",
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
                      <p className="mt-1 font-sans text-xs font-bold text-[#fff4dc]/75">
                        {question.correctCount}/{question.totalPlayers} correct · avg response{" "}
                        {formatSeconds(question.averageResponseMs)}
                      </p>
                    </div>
                    <span className="paper-card shrink-0 rotate-2 px-3 py-1 font-mono text-sm font-bold">
                      {Math.round(question.accuracy * 100)}%
                    </span>
                  </li>
                ))}
              </ol>
            </section>

            <section className="doodle-panel p-4">
              <h3 className="font-display text-2xl font-extrabold text-[#fff7e8]">
                Per-Player Stats
              </h3>
              <div className="mt-3 overflow-x-auto rounded-[1.2rem_1.5rem_1.25rem_1.6rem/1.4rem_1.15rem_1.6rem_1.3rem] border-2 border-[#fff4dc]/35 bg-[#120c2c]/80">
                <table className="w-full min-w-[600px] text-left text-sm">
                  <thead className="border-b-2 border-[#2b1947] bg-[#fde047] font-display text-sm font-extrabold text-[#2b1947]">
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
                        className="border-b-2 border-dashed border-[#fff4dc]/15 text-[#fff7e8] last:border-b-0"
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
                          <span className="inline-flex rounded-[0.6rem_0.8rem_0.55rem_0.85rem/0.75rem_0.55rem_0.85rem_0.65rem] border-2 border-[#2b1947] bg-[#bef264] px-2 py-0.5 font-mono text-xs font-bold text-[#17301c]">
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
      className={cn(
        "rounded-[1.2rem_1.6rem_1.3rem_1.7rem/1.5rem_1.2rem_1.7rem_1.3rem] border-[2.5px] border-[#2b1947] p-3.5 shadow-[0_4px_0_rgba(10,4,22,0.38)]",
        tone,
      )}
    >
      <div className="flex items-center gap-1.5 font-display text-sm font-extrabold opacity-85">
        {icon}
        {label}
      </div>
      <p className="mt-1.5 font-display text-4xl leading-none font-extrabold md:text-5xl">
        {value}
      </p>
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
      <div className="paper-card relative mx-auto max-w-2xl rotate-[0.6deg] p-6 text-center md:p-10">
        <span aria-hidden="true" className="tape -top-3 left-1/2 -ml-9 !w-18 !bg-[#c4b5fd]/80" />
        <Badge tone="violet" tilt={-2}>
          Your tape reel
        </Badge>
        <div className="mt-4 flex justify-center">
          <LottieSlot name="rocket" size={88} />
        </div>
        <h2 className="mt-3 font-display text-3xl font-extrabold text-[#24143f] md:text-4xl">
          No games played on this device.
        </h2>
        <p className="mx-auto mt-2 max-w-md font-sans text-base font-bold text-[#24143f]/80">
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
        <h2 className="font-display text-3xl font-extrabold">Games You Played</h2>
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
  const tone = CARD_TONES[index % CARD_TONES.length] ?? CARD_TONES[0];

  if (history === "loading" || history === undefined) {
    return (
      <div className="doodle-panel flex min-h-48 flex-col items-center justify-center gap-3 p-5 text-[#fff7e8]">
        <LottieSlot name="loading-dots" size={48} />
        <p className="font-display text-2xl font-extrabold">{entry.quizTitle}</p>
        <p className="font-display text-sm font-bold text-[#fff4dc]/80">Loading your stats…</p>
      </div>
    );
  }

  if (history === null) {
    return (
      <div
        className={cn(
          "relative rotate-[-0.6deg] rounded-[1.8rem_2.3rem_2rem_2.5rem/2.2rem_1.8rem_2.5rem_2rem] border-[2.5px] border-[#2b1947] p-5 shadow-[0_7px_0_rgba(10,4,22,0.42)]",
          tone,
        )}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Badge tone="paper" tilt={-2}>
            Played
          </Badge>
          <span className="paper-card rotate-1 px-2.5 py-0.5 font-mono text-xs font-bold">
            {formatRoomCode(entry.code)}
          </span>
        </div>
        <h3 className="mt-2 font-display text-2xl leading-tight font-extrabold break-words md:text-3xl">
          {entry.quizTitle}
        </h3>
        <p className="mt-1 font-sans text-sm font-bold opacity-85">
          {entry.name} · finished #{entry.placement} with {entry.score} pts
        </p>
        <p
          className="mt-4 rounded-[1rem_1.3rem_0.95rem_1.35rem/1.25rem_0.95rem_1.35rem_1.05rem] border-2 border-[#2b1947] bg-[#fffdf7]/80 p-3 font-sans text-xs font-bold
"
        >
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
      className={cn(
        "relative rotate-[0.6deg] rounded-[1.8rem_2.3rem_2rem_2.5rem/2.2rem_1.8rem_2.5rem_2rem] border-[2.5px] border-[#2b1947] p-5 shadow-[0_7px_0_rgba(10,4,22,0.42)]",
        index % 2 === 1 && "-rotate-[0.6deg]",
        tone,
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Badge tone="paper" tilt={-2}>
          Played · {formatWhen(game.endedAt)}
        </Badge>
        <span className="paper-card rotate-1 px-2.5 py-0.5 font-mono text-xs font-bold">
          {formatRoomCode(game.code)}
        </span>
      </div>

      <h3 className="mt-2 font-display text-2xl leading-tight font-extrabold break-words md:text-3xl">
        {game.quizTitle}
      </h3>
      <p className="mt-1 font-sans text-sm font-bold opacity-85">
        {player.name} · {game.playerCount} {game.playerCount === 1 ? "player" : "players"}
      </p>

      <div className="mt-4 flex flex-wrap items-end gap-3">
        <div className="rounded-[1rem_1.3rem_0.95rem_1.35rem/1.25rem_0.95rem_1.35rem_1.05rem] border-2 border-[#2b1947] bg-[#fffdf7]/85 px-4 py-3 shadow-[2px_3px_0_rgba(10,4,22,0.25)]">
          <p className="font-display text-sm font-extrabold opacity-80">Your placement</p>
          <p className="font-display text-4xl leading-none font-extrabold">#{player.rank}</p>
        </div>
        <div className="rounded-[1rem_1.3rem_0.95rem_1.35rem/1.25rem_0.95rem_1.35rem_1.05rem] border-2 border-[#2b1947] bg-[#fffdf7]/85 px-4 py-3 shadow-[2px_3px_0_rgba(10,4,22,0.25)]">
          <p className="font-display text-sm font-extrabold opacity-80">Final score</p>
          <p className="font-mono text-3xl leading-none font-bold">{player.score}</p>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-3 gap-2.5">
        <div className="rounded-[0.9rem_1.2rem_0.85rem_1.25rem/1.15rem_0.85rem_1.25rem_0.95rem] border-2 border-[#2b1947] bg-[#fffdf7]/70 p-2.5">
          <p className="font-display text-xs font-extrabold opacity-80">Accuracy</p>
          <p className="font-display text-xl leading-tight font-extrabold">
            {Math.round(player.accuracy * 100)}%
          </p>
        </div>
        <div className="rounded-[0.9rem_1.2rem_0.85rem_1.25rem/1.15rem_0.85rem_1.25rem_0.95rem] border-2 border-[#2b1947] bg-[#fffdf7]/70 p-2.5">
          <p className="font-display text-xs font-extrabold opacity-80">Avg response</p>
          <p className="font-display text-xl leading-tight font-extrabold">
            {formatSeconds(player.averageResponseMs)}
          </p>
        </div>
        <div className="rounded-[0.9rem_1.2rem_0.85rem_1.25rem/1.15rem_0.85rem_1.25rem_0.95rem] border-2 border-[#2b1947] bg-[#fffdf7]/70 p-2.5">
          <p className="font-display text-xs font-extrabold opacity-80">Correct</p>
          <p className="font-display text-xl leading-tight font-extrabold">
            {player.correctCount}/{player.totalQuestions}
          </p>
        </div>
      </div>

      {hardest ? (
        <p className="mt-3 rounded-[1rem_1.3rem_0.95rem_1.35rem/1.25rem_0.95rem_1.35rem_1.05rem] border-2 border-[#2b1947] bg-[#fffdf7]/80 p-2.5 font-sans text-xs font-bold">
          <span className="font-display text-sm font-extrabold">Hardest question:</span>{" "}
          {hardest.prompt}{" "}
          <span className="font-mono">({Math.round(hardest.accuracy * 100)}% got it)</span>
        </p>
      ) : null}
    </motion.div>
  );
}

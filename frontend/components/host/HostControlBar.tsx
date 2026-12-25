"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowRight,
  BarChart3,
  Flag,
  Lock,
  LockOpen,
  Pause,
  Play,
  SkipForward,
  Trophy,
  UserX,
  Users,
  X,
} from "lucide-react";
import { SOCKET_EVENTS } from "@quizblast/shared";
import { SPRING_BOUNCY, useReducedMotionPreference } from "@/lib/motion";
import { getSocketClient } from "@/lib/socket";
import { sound } from "@/lib/sound";
import { useRoomStore } from "@/lib/store";
import { useDialogFocusTrap } from "@/lib/useDialogFocusTrap";
import { Avatar } from "@/components/game/Avatar";
import { Button } from "@/components/ui/Button";

type ConfirmAction = "skip" | "end" | null;
const ROSTER_PAGE_SIZE = 20;

export function HostControlBar() {
  const reduced = useReducedMotionPreference();
  const phase = useRoomStore((s) => s.phase);
  const paused = useRoomStore((s) => s.paused);
  const locked = useRoomStore((s) => s.locked);
  const connected = useRoomStore((s) => s.connected);
  const players = useRoomStore((s) => s.players);
  const totalPlayers = useRoomStore((s) => s.totalPlayers);
  const lastResult = useRoomStore((s) => s.lastResult);
  const currentQuestion = useRoomStore((s) => s.currentQuestion);
  const settings = useRoomStore((s) => s.settings);

  const [confirmAction, setConfirmAction] = useState<ConfirmAction>(null);
  const [rosterOpen, setRosterOpen] = useState(false);
  const [rosterPage, setRosterPage] = useState(0);
  const [kickConfirmId, setKickConfirmId] = useState<string | null>(null);
  const rosterRef = useDialogFocusTrap<HTMLDivElement>(rosterOpen, () => setRosterOpen(false));

  useEffect(() => {
    if (!phase || phase === "PODIUM" || phase === "ENDED") {
      setRosterOpen(false);
    }
  }, [phase]);

  if (!phase || phase === "PODIUM" || phase === "ENDED") {
    return null;
  }

  const canPause = phase === "COUNTDOWN" || phase === "QUESTION_ACTIVE" || paused;
  const canSkip = phase === "COUNTDOWN" || phase === "QUESTION_ACTIVE";
  const canLock = phase === "LOBBY";
  const canAdvancePhase = phase === "QUESTION_RESULT" || phase === "LEADERBOARD";
  const questionNumber = lastResult?.questionIndex ?? currentQuestion?.index ?? 0;
  const totalQuestions = currentQuestion?.total ?? Math.max(1, questionNumber + 1);
  const isLastQuestion = questionNumber >= totalQuestions - 1;
  const showLeaderboardNext =
    phase === "QUESTION_RESULT" && settings?.showLeaderboardEachRound !== false;
  const advanceLabel = showLeaderboardNext
    ? "Show Leaderboard"
    : isLastQuestion
      ? "To the Podium"
      : "Next Question";
  const rosterPageCount = Math.max(1, Math.ceil(players.length / ROSTER_PAGE_SIZE));
  const safeRosterPage = Math.min(rosterPage, rosterPageCount - 1);
  const rosterSlice = players.slice(
    safeRosterPage * ROSTER_PAGE_SIZE,
    (safeRosterPage + 1) * ROSTER_PAGE_SIZE,
  );

  const socket = getSocketClient();
  const emit = (event: string, payload?: unknown) => {
    if (!connected) return;
    socket.emit(event, payload);
  };

  const handlePauseResume = () => {
    sound.play("answer-lock", 0.4);
    if (paused) {
      emit(SOCKET_EVENTS.HOST_RESUME);
    } else {
      emit(SOCKET_EVENTS.HOST_PAUSE);
    }
  };

  const confirmPop = reduced
    ? {
        initial: { opacity: 0 },
        animate: { opacity: 1, scale: 1, rotate: 0 },
        exit: { opacity: 0 },
      }
    : {
        initial: { opacity: 0, scale: 0.8, rotate: -2 },
        animate: { opacity: 1, scale: 1, rotate: 0 },
        exit: { opacity: 0, scale: 0.85 },
      };

  return (
    <>
      <motion.div
        role="toolbar"
        aria-label="Host controls"
        initial={reduced ? { opacity: 0 } : { opacity: 0, y: 26, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={reduced ? { duration: 0.14 } : SPRING_BOUNCY}
        className="fixed bottom-[max(1rem,env(safe-area-inset-bottom,0px))] left-[max(1rem,env(safe-area-inset-left,0px))] z-[70] flex max-w-[calc(100vw_-_5.5rem_-_env(safe-area-inset-left,0px)_-_env(safe-area-inset-right,0px))] flex-wrap items-center gap-2 rounded-[1.2rem_1.6rem_1.3rem_1.7rem/1.5rem_1.2rem_1.7rem_1.3rem] border-[2.5px] border-[#b9a3f0] bg-[#1a1238]/95 p-2.5 text-[#ece4fb] shadow-[0_2px_0_rgba(3,2,8,0.5)] backdrop-blur-xl"
      >
        <span className="hidden px-1.5 font-display text-sm font-extrabold text-[#a78bfa] sm:inline">
          Host
        </span>

        {canPause ? (
          <Button
            variant={paused ? "lime" : "sun"}
            size="sm"
            onClick={handlePauseResume}
            disabled={!connected}
          >
            {paused ? (
              <Play className="h-4 w-4" strokeWidth={3} />
            ) : (
              <Pause className="h-4 w-4" strokeWidth={3} />
            )}
            {paused ? "Resume" : "Pause"}
          </Button>
        ) : null}

        {canSkip ? (
          <AnimatePresence mode="wait" initial={false}>
            {confirmAction === "skip" ? (
              <motion.div
                key="confirm-skip"
                {...confirmPop}
                transition={SPRING_BOUNCY}
                className="flex items-center gap-1.5"
              >
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() => {
                    setConfirmAction(null);
                    sound.play("whoosh", 0.45);
                    emit(SOCKET_EVENTS.HOST_SKIP);
                  }}
                >
                  Yes, Skip
                </Button>
                <Button variant="paper" size="sm" onClick={() => setConfirmAction(null)}>
                  Cancel
                </Button>
              </motion.div>
            ) : (
              <motion.div
                key="skip"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
              >
                <Button
                  variant="paper"
                  size="sm"
                  onClick={() => setConfirmAction("skip")}
                  disabled={!connected}
                >
                  <SkipForward className="h-4 w-4" strokeWidth={3} />
                  Skip Question
                </Button>
              </motion.div>
            )}
          </AnimatePresence>
        ) : null}

        {canLock ? (
          <Button
            variant={locked ? "danger" : "paper"}
            size="sm"
            onClick={() => {
              sound.play("answer-lock", 0.4);
              emit(SOCKET_EVENTS.HOST_LOCK, { locked: !locked });
            }}
            disabled={!connected}
          >
            {locked ? (
              <LockOpen className="h-4 w-4" strokeWidth={3} />
            ) : (
              <Lock className="h-4 w-4" strokeWidth={3} />
            )}
            {locked ? "Unlock Room" : "Lock Room"}
          </Button>
        ) : null}

        {canAdvancePhase ? (
          <Button
            variant={phase === "LEADERBOARD" ? "sun" : "primary"}
            size="sm"
            onClick={() => {
              if (!connected) return;
              sound.play("whoosh", 0.5);
              emit(SOCKET_EVENTS.HOST_NEXT);
            }}
            disabled={!connected}
          >
            {showLeaderboardNext ? (
              <BarChart3 className="h-4 w-4" strokeWidth={3} />
            ) : isLastQuestion ? (
              <Trophy className="h-4 w-4" strokeWidth={2.9} />
            ) : null}
            {advanceLabel}
            {!showLeaderboardNext && !isLastQuestion ? (
              <ArrowRight className="h-4 w-4" strokeWidth={3} />
            ) : null}
          </Button>
        ) : null}

        <Button
          variant="paper"
          size="sm"
          aria-label="Players"
          onClick={() => {
            setRosterOpen(true);
            setRosterPage(0);
            setKickConfirmId(null);
          }}
          disabled={!connected}
        >
          <Users className="h-4 w-4" strokeWidth={3} />
          Players
          {totalPlayers > 0 ? (
            <span
              aria-hidden="true"
              className="rounded-full border-2 border-[#8b5cf6]/60 bg-[#1b1238]/90 px-1.5 font-mono text-[10px] font-bold text-[#e6dcfb]"
            >
              {totalPlayers}
            </span>
          ) : null}
        </Button>

        <AnimatePresence mode="wait" initial={false}>
          {confirmAction === "end" ? (
            <motion.div
              key="confirm-end"
              {...confirmPop}
              transition={SPRING_BOUNCY}
              className="flex items-center gap-1.5"
            >
              <Button
                variant="danger"
                size="sm"
                onClick={() => {
                  setConfirmAction(null);
                  setRosterOpen(false);
                  sound.play("wrong", 0.45);
                  emit(SOCKET_EVENTS.HOST_END);
                }}
              >
                Yes, End
              </Button>
              <Button variant="paper" size="sm" onClick={() => setConfirmAction(null)}>
                Cancel
              </Button>
            </motion.div>
          ) : (
            <motion.div
              key="end"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
            >
              <Button
                variant="danger"
                size="sm"
                onClick={() => setConfirmAction("end")}
                disabled={!connected}
              >
                <Flag className="h-4 w-4" strokeWidth={3} />
                End Game
              </Button>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>

      <AnimatePresence>
        {rosterOpen ? (
          <motion.div
            key="roster-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={(event) => {
              if (event.target === event.currentTarget) setRosterOpen(false);
            }}
            className="fixed inset-0 z-[80] flex items-center justify-center bg-[#05040c]/75 px-4 backdrop-blur-sm"
          >
            <motion.div
              ref={rosterRef}
              tabIndex={-1}
              role="dialog"
              aria-modal="true"
              aria-labelledby="host-roster-title"
              initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.9, y: 16, rotate: -1 }}
              animate={{ opacity: 1, scale: 1, y: 0, rotate: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 10 }}
              transition={reduced ? { duration: 0.14 } : SPRING_BOUNCY}
              className="doodle-panel w-full max-w-md p-5 text-[#ece4fb]"
            >
              <div className="flex items-center justify-between gap-2">
                <h2 id="host-roster-title" className="font-display text-2xl font-extrabold">
                  Players in room
                </h2>
                <button
                  type="button"
                  onClick={() => setRosterOpen(false)}
                  aria-label="Close players list"
                  className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-[0.8rem_1.05rem_0.75rem_1.1rem/1rem_0.75rem_1.1rem_0.85rem] border-2 border-[#b9a3f0]/60 bg-[#1a1238] text-[#ece4fb] transition-colors hover:bg-[#241a4e] active:translate-x-0.5 active:translate-y-0.5"
                >
                  <X className="h-5 w-5" strokeWidth={3} />
                </button>
              </div>
              <p className="mt-1 font-sans text-sm font-bold text-[#ece4fb]/80">
                Kick someone out - they&apos;ll get a friendly goodbye screen.
              </p>

              {players.length === 0 ? (
                <p className="mt-4 rounded-[1.2rem_1.6rem_1.3rem_1.7rem/1.5rem_1.2rem_1.7rem_1.3rem] border-2 border-solid border-[#b9a3f0]/30 p-4 text-center font-display font-bold text-[#ece4fb]/75">
                  Nobody in the room yet.
                </p>
              ) : (
                <>
                  {totalPlayers > players.length ? (
                    <p className="mt-3 font-sans text-xs font-bold text-[#ece4fb]/75">
                      Showing the first {players.length} of {totalPlayers} players.
                    </p>
                  ) : null}
                  <ul className="mt-4 max-h-72 space-y-2 overflow-y-auto pr-1">
                    <AnimatePresence initial={false}>
                      {rosterSlice.map((player) => {
                        const confirming = kickConfirmId === player.id;
                        return (
                          <motion.li
                            key={player.id}
                            layout={!reduced}
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, x: -24, scale: 0.9 }}
                            transition={reduced ? { duration: 0.12 } : SPRING_BOUNCY}
                            className="flex items-center gap-3 rounded-[1.2rem_1.5rem_1.25rem_1.6rem/1.4rem_1.15rem_1.6rem_1.3rem] border-2 border-[#b9a3f0]/30 bg-[#241a4e]/70 p-2"
                          >
                            <Avatar
                              seed={player.avatarSeed}
                              name={player.name}
                              size={40}
                              connected={player.connected}
                            />
                            <div className="min-w-0 flex-1">
                              <p className="truncate font-display text-base leading-none">
                                {player.name}
                              </p>
                              <p className="mt-1 font-display text-xs font-bold text-[#ece4fb]/75">
                                {player.connected ? "Connected" : "Offline"}
                              </p>
                            </div>

                            {confirming ? (
                              <motion.div
                                key="kick-confirm"
                                initial={
                                  reduced ? { opacity: 0 } : { opacity: 0, scale: 0.8, rotate: 2 }
                                }
                                animate={{ opacity: 1, scale: 1, rotate: 0 }}
                                transition={SPRING_BOUNCY}
                                className="flex items-center gap-1.5"
                              >
                                <Button
                                  variant="danger"
                                  size="sm"
                                  onClick={() => {
                                    setKickConfirmId(null);
                                    sound.play("whoosh", 0.4);
                                    emit(SOCKET_EVENTS.HOST_KICK, { playerId: player.id });
                                  }}
                                >
                                  Yes, kick
                                </Button>
                                <Button
                                  variant="paper"
                                  size="sm"
                                  onClick={() => setKickConfirmId(null)}
                                >
                                  Cancel
                                </Button>
                              </motion.div>
                            ) : (
                              <Button
                                variant="paper"
                                size="sm"
                                aria-label={`Kick ${player.name}`}
                                onClick={() => setKickConfirmId(player.id)}
                              >
                                <UserX className="h-4 w-4" strokeWidth={2.75} />
                                Kick
                              </Button>
                            )}
                          </motion.li>
                        );
                      })}
                    </AnimatePresence>
                  </ul>
                  {rosterPageCount > 1 ? (
                    <div className="mt-3 flex items-center justify-between gap-2">
                      <Button
                        variant="paper"
                        size="sm"
                        onClick={() => {
                          setKickConfirmId(null);
                          setRosterPage(Math.max(0, safeRosterPage - 1));
                        }}
                        disabled={safeRosterPage === 0}
                      >
                        Previous
                      </Button>
                      <span className="font-mono text-xs font-bold text-[#ece4fb]/80">
                        Page {safeRosterPage + 1} of {rosterPageCount}
                      </span>
                      <Button
                        variant="paper"
                        size="sm"
                        onClick={() => {
                          setKickConfirmId(null);
                          setRosterPage(Math.min(rosterPageCount - 1, safeRosterPage + 1));
                        }}
                        disabled={safeRosterPage >= rosterPageCount - 1}
                      >
                        Next
                      </Button>
                    </div>
                  ) : null}
                </>
              )}
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </>
  );
}

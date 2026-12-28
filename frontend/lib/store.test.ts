import { beforeEach, describe, expect, it } from "vitest";
import { useRoomStore } from "./store";

describe("room store incremental progress and optimistic lock rollback", () => {
  beforeEach(() => {
    useRoomStore.getState().reset();
  });

  it("merges incremental newlyAnsweredIds into the existing answered set", () => {
    useRoomStore.setState({ answeredIds: ["player_a"] });
    useRoomStore.getState().applyProgress({
      answeredCount: 2,
      totalPlayers: 5,
      newlyAnsweredIds: ["player_b", "player_a"],
    });
    expect(useRoomStore.getState().answeredIds).toEqual(["player_a", "player_b"]);
    expect(useRoomStore.getState().answeredCount).toBe(2);

    useRoomStore.getState().applyProgress({
      answeredCount: 3,
      totalPlayers: 5,
      newlyAnsweredIds: ["player_c"],
    });
    expect(useRoomStore.getState().answeredIds).toEqual(["player_a", "player_b", "player_c"]);
  });

  it("can clear an optimistic answer lock after a rejected or timed-out ack", () => {
    useRoomStore.getState().markAnsweredLocally([1]);
    expect(useRoomStore.getState().hasAnswered).toBe(true);
    expect(useRoomStore.getState().submittedChoice).toEqual([1]);

    useRoomStore.getState().clearAnsweredLocally();
    expect(useRoomStore.getState().hasAnswered).toBe(false);
    expect(useRoomStore.getState().submittedChoice).toBeUndefined();
  });

  it("preserves the full player count when only a capped player preview is sent", () => {
    useRoomStore.setState({ players: [], totalPlayers: 0 });
    useRoomStore.getState().applyLobbyUpdate({
      players: [],
      totalPlayers: 500,
      spectatorCount: 12,
      locked: false,
      settings: {
        autoAdvance: false,
        showLeaderboardEachRound: true,
        isPublic: true,
        shuffleOptions: false,
        hasPassword: false,
      },
    });
    expect(useRoomStore.getState().totalPlayers).toBe(500);
    expect(useRoomStore.getState().spectatorCount).toBe(12);
  });
});

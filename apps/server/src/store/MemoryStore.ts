import type { Room } from "../game/Room.js";
import type { PublicRoomListing, RoomStore } from "./RoomStore.js";

export interface MemoryStoreOptions {
  /** Ended rooms expire after this duration (default: 15 min) */
  endedTtlMs?: number;
  /** Empty inactive lobby rooms expire after this duration (default: 30 min) */
  idleEmptyTtlMs?: number;
}

export class MemoryStore implements RoomStore {
  private rooms = new Map<string, Room>();
  private readonly endedTtlMs: number;
  private readonly idleEmptyTtlMs: number;

  constructor(options: MemoryStoreOptions = {}) {
    this.endedTtlMs = options.endedTtlMs ?? 15 * 60 * 1000;
    this.idleEmptyTtlMs = options.idleEmptyTtlMs ?? 30 * 60 * 1000;
  }

  hasSync(code: string): boolean {
    return this.rooms.has(code);
  }

  getSync(code: string): Room | undefined {
    return this.rooms.get(code);
  }

  async get(code: string): Promise<Room | undefined> {
    return this.rooms.get(code);
  }

  async has(code: string): Promise<boolean> {
    return this.rooms.has(code);
  }

  async set(code: string, room: Room): Promise<void> {
    this.rooms.set(code, room);
  }

  async delete(code: string): Promise<boolean> {
    const existing = this.rooms.get(code);
    if (existing) {
      existing.dispose();
    }
    return this.rooms.delete(code);
  }

  async values(): Promise<Room[]> {
    return Array.from(this.rooms.values());
  }

  async listPublicRooms(): Promise<PublicRoomListing[]> {
    const items: PublicRoomListing[] = [];
    for (const room of this.rooms.values()) {
      const settings = room.getPublicSettings();
      if (!settings.isPublic) continue;
      if (room.phase === "ENDED" || room.phase === "PODIUM") continue;
      items.push({
        code: room.code,
        quizTitle: room.quiz.title,
        phase: room.phase,
        playerCount: room.getPlayerCount(),
        spectatorCount: room.getSpectatorCount(),
        locked: room.locked,
        hasPassword: settings.hasPassword,
        createdAt: room.createdAt,
      });
    }
    return items.sort((a, b) => b.createdAt - a.createdAt);
  }

  async gc(nowMs = Date.now()): Promise<string[]> {
    const removed: string[] = [];

    for (const [code, room] of this.rooms.entries()) {
      const isEndedExpired =
        room.phase === "ENDED" && room.endedAt !== null && nowMs - room.endedAt >= this.endedTtlMs;

      const isEmptyIdleExpired =
        !room.hostConnected &&
        room.getConnectedParticipantCount() === 0 &&
        nowMs - room.lastActivityAt >= this.idleEmptyTtlMs;

      if (isEndedExpired || isEmptyIdleExpired) {
        room.dispose();
        this.rooms.delete(code);
        removed.push(code);
      }
    }

    return removed;
  }
}

import type { RoomPhase } from "@quizblast/shared";
import type { Room } from "../game/Room.js";

export interface PublicRoomListing {
  code: string;
  quizTitle: string;
  phase: RoomPhase;
  playerCount: number;
  spectatorCount: number;
  locked: boolean;
  hasPassword: boolean;
  createdAt: number;
}

export interface RoomStore {
  get(code: string): Promise<Room | undefined>;
  has(code: string): Promise<boolean>;
  set(code: string, room: Room): Promise<void>;
  delete(code: string): Promise<boolean>;
  values(): Promise<Room[]>;
  listPublicRooms(): Promise<PublicRoomListing[]>;
  gc(nowMs?: number): Promise<string[]>;
}

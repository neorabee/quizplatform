"use client";

import { useEffect, useState } from "react";
import { SOCKET_EVENTS, type RoomRejoinAck, type RoomRejoinPayload } from "@quizblast/shared";
import { wireRoomEvents } from "./roomEvents";
import { emitWithAck, ensureSocketConnected, getSocketClient } from "./socket";
import { useRoomStore } from "./store";

export interface UseRoomRejoinParams {
  code: string;
  hostToken?: string | null;
  playerId?: string | null;
  reconnectToken?: string | null;
  enabled?: boolean;
}

export function useRoomRejoin({
  code,
  hostToken = null,
  playerId = null,
  reconnectToken = null,
  enabled = true,
}: UseRoomRejoinParams): { status: "connecting" | "ready" | "error"; error: string | null } {
  const [status, setStatus] = useState<"connecting" | "ready" | "error">("connecting");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled) {
      return;
    }
    if (!hostToken && !(playerId && reconnectToken)) {
      setStatus("error");
      setError("No room session saved on this device yet.");
      return;
    }

    const socket = getSocketClient();
    wireRoomEvents(socket);
    let cancelled = false;
    let inFlight = false;

    const doRejoin = async () => {
      if (cancelled || inFlight) return;
      inFlight = true;
      try {
        await ensureSocketConnected(socket);
        if (cancelled) return;
        const payload: RoomRejoinPayload = hostToken
          ? { code, hostToken }
          : { code, playerId: playerId as string, reconnectToken: reconnectToken as string };
        const ack = await emitWithAck<RoomRejoinAck>(socket, SOCKET_EVENTS.ROOM_REJOIN, payload);
        if (cancelled) return;
        if (ack.ok) {
          setStatus("ready");
          setError(null);
        } else {
          setStatus("error");
          setError(ack.error.message);
        }
      } catch (err) {
        if (cancelled) return;
        setStatus("error");
        setError(err instanceof Error ? err.message : "Couldn't connect to the room.");
      } finally {
        inFlight = false;
      }
    };

    const onConnect = () => {
      void doRejoin();
    };
    socket.on("connect", onConnect);
    void doRejoin();

    return () => {
      cancelled = true;
      socket.off("connect", onConnect);
      socket.emit(SOCKET_EVENTS.ROOM_LEAVE);
      socket.disconnect();
      useRoomStore.getState().reset();
    };
  }, [code, hostToken, playerId, reconnectToken, enabled]);

  return { status, error };
}

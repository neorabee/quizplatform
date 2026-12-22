"use client";

import { io, type Socket } from "socket.io-client";
import { getAuthToken } from "./auth";
import { getServerUrl } from "./config";
import { getOwnerKey } from "./owner";

let sharedSocket: Socket | null = null;

export function getSocketClient(): Socket {
  if (!sharedSocket) {
    sharedSocket = io(getServerUrl(), {
      autoConnect: true,
      reconnection: true,
      transports: ["websocket", "polling"],
      // Re-read auth on every (re)connect so sign-in/out and owner changes take effect.
      auth: (cb) => {
        const token = getAuthToken();
        cb({
          ...(token ? { token } : {}),
          ownerKey: getOwnerKey(),
        });
      },
    });
  }
  return sharedSocket;
}

/** Drop the shared socket after auth changes so the next connection authenticates fresh. */
export function resetSocketClient(): void {
  if (sharedSocket) {
    sharedSocket.disconnect();
    sharedSocket = null;
  }
}

export function ensureSocketConnected(socket: Socket, timeoutMs = 7000): Promise<void> {
  if (socket.connected) {
    return Promise.resolve();
  }

  return new Promise((resolve, reject) => {
    const cleanup = () => {
      clearTimeout(timer);
      socket.off("connect", onConnect);
      socket.off("connect_error", onError);
    };
    const onConnect = () => {
      cleanup();
      resolve();
    };
    const onError = (err: Error) => {
      cleanup();
      reject(new Error(err?.message || "Couldn't connect to the game server."));
    };
    const timer = setTimeout(() => {
      cleanup();
      reject(new Error("Connecting to the game server timed out."));
    }, timeoutMs);

    socket.once("connect", onConnect);
    socket.once("connect_error", onError);
    if (!socket.active) {
      socket.connect();
    }
  });
}

export function emitWithAck<T>(
  socket: Socket,
  event: string,
  payload: unknown,
  timeoutMs = 8000,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`Server didn't respond to ${event}. Try again?`));
    }, timeoutMs);
    socket.emit(event, payload, (response: T) => {
      clearTimeout(timer);
      resolve(response);
    });
  });
}

"use client";

import { io, type Socket } from "socket.io-client";
import { getServerUrl } from "./config";

let sharedSocket: Socket | null = null;

export function getSocketClient(): Socket {
  if (!sharedSocket) {
    sharedSocket = io(getServerUrl(), {
      autoConnect: true,
      reconnection: true,
      transports: ["websocket", "polling"],
    });
  }
  return sharedSocket;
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

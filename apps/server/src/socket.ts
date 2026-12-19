import type { Server as HttpServer } from "node:http";
import { Server as SocketIOServer } from "socket.io";

export function attachSocketServer(httpServer: HttpServer, corsOrigin: string | string[]) {
  const io = new SocketIOServer(httpServer, {
    cors: {
      origin: corsOrigin,
      methods: ["GET", "POST"],
    },
  });

  io.on("connection", (socket) => {
    socket.on("time:ping", (payload: { t0?: number }) => {
      if (payload && typeof payload.t0 === "number") {
        socket.emit("time:pong", {
          t0: payload.t0,
          serverNow: Date.now(),
        });
      }
    });
  });

  return io;
}

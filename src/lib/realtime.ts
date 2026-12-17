// src/lib/realtime.ts
// WebSocket channel telling clients (website + mobile app) that the availability of a
// barber changed. It only carries a signal: clients reload the slots through the
// normal availability endpoint, so no reservation data travels over the socket.
import type { Server } from "http";
import { WebSocketServer, WebSocket } from "ws";

type LiveSocket = WebSocket & { isAlive?: boolean };

const HEARTBEAT_MS = 30_000;

let wss: WebSocketServer | null = null;

export function initRealtime(server: Server) {
  wss = new WebSocketServer({ server, path: "/ws", maxPayload: 1024 });

  wss.on("connection", (socket: LiveSocket) => {
    socket.isAlive = true;
    socket.on("pong", () => {
      socket.isAlive = true;
    });
    // Clients have nothing to tell us; an error must never crash the process
    socket.on("error", () => socket.terminate());
  });

  // Drop dead connections; the ping also keeps idle ones open through the proxy
  const heartbeat = setInterval(() => {
    wss?.clients.forEach((client) => {
      const socket = client as LiveSocket;
      if (socket.isAlive === false) return socket.terminate();
      socket.isAlive = false;
      socket.ping();
    });
  }, HEARTBEAT_MS);

  wss.on("close", () => clearInterval(heartbeat));
}

/** Tell every connected client that the slots of this barber changed. Never throws. */
export function broadcastAvailabilityChanged(employeeId: string, date: Date) {
  if (!wss) return;
  try {
    const message = JSON.stringify({
      type: "availability:changed",
      employeeId,
      date: date.toISOString(),
    });
    wss.clients.forEach((client) => {
      if (client.readyState === WebSocket.OPEN) client.send(message);
    });
  } catch (e) {
    console.warn("Realtime broadcast failed:", e);
  }
}

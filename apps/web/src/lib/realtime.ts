import * as React from "react";
import { io, type Socket } from "socket.io-client";
import { getRealtimeBaseUrl } from "./api";

let sharedSocket: Socket | null = null;
let currentTenantId: string | null = null;

function getSocket(tenantId?: string): Socket {
  const resolvedTenant = tenantId || "tenant-brasa-aguachica";
  if (sharedSocket && currentTenantId === resolvedTenant) {
    return sharedSocket;
  }
  if (sharedSocket) {
    sharedSocket.disconnect();
  }
  currentTenantId = resolvedTenant;
  sharedSocket = io(getRealtimeBaseUrl(), {
    query: { tenantId: resolvedTenant },
    withCredentials: true,
    transports: ["websocket", "polling"],
    reconnectionAttempts: 10,
    reconnectionDelay: 1500,
  });
  return sharedSocket;
}

/**
 * Subscribes a React view to real-time NestJS Socket.IO events for instant KDS/Waiter/Cashier updates.
 */
export function useRealtimeEvents(
  events: string[],
  onEvent: () => void,
  tenantId?: string
): void {
  const callbackRef = React.useRef(onEvent);
  callbackRef.current = onEvent;
  const eventsKey = events.join(",");

  React.useEffect(() => {
    const socket = getSocket(tenantId);
    const handler = () => {
      callbackRef.current();
    };
    const eventList = eventsKey.split(",").filter(Boolean);
    for (const ev of eventList) {
      socket.on(ev, handler);
    }
    return () => {
      for (const ev of eventList) {
        socket.off(ev, handler);
      }
    };
  }, [eventsKey, tenantId]);
}

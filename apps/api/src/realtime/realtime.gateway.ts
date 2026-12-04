import {
  WebSocketGateway,
  WebSocketServer,
  OnGatewayConnection,
} from "@nestjs/websockets";
import { OnEvent } from "@nestjs/event-emitter";
import type { Server, Socket } from "socket.io";
import type { DomainEventPayload } from "../core/db/store.service";

/**
 * Real-time Socket.IO Gateway for live Kitchen KDS, Waiter Board, Cashier & Customer Turns.
 */
@WebSocketGateway({
  cors: {
    origin: true,
    credentials: true,
  },
  transports: ["websocket", "polling"],
})
export class RealtimeGateway implements OnGatewayConnection {
  @WebSocketServer()
  server!: Server;

  handleConnection(client: Socket): void {
    const tenantId =
      typeof client.handshake.query.tenantId === "string"
        ? client.handshake.query.tenantId
        : "default";
    void client.join(`tenant:${tenantId}`);
  }

  private emitToTenant(tenantId: string, event: string, payload: unknown): void {
    if (!this.server) return;
    this.server.to(`tenant:${tenantId}`).emit(event, payload);
  }

  @OnEvent("order.created")
  onOrderCreated(payload: DomainEventPayload): void {
    this.emitToTenant(payload.tenantId, "order:created", payload);
  }

  @OnEvent("order.status_changed")
  onOrderStatusChanged(payload: DomainEventPayload): void {
    this.emitToTenant(payload.tenantId, "order:status_changed", payload);
  }

  @OnEvent("order.paid")
  onOrderPaid(payload: DomainEventPayload): void {
    this.emitToTenant(payload.tenantId, "order:paid", payload);
  }

  @OnEvent("product.updated")
  onProductUpdated(payload: DomainEventPayload): void {
    this.emitToTenant(payload.tenantId, "menu:updated", payload);
  }
}

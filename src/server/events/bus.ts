import { EventEmitter } from "node:events";

export type AppEventType =
  | "order.created"
  | "order.updated"
  | "order.canceled"
  | "order.paid"
  | "kds.updated"
  | "table.updated"
  | "store.updated"
  | "reservation.created"
  | "cake.created";

export interface AppEventPayload {
  type: AppEventType;
  orderCode?: string;
  channel?: string;
  tableNumber?: number;
  summary?: string;
  timestamp: string;
}

type EventListener = (event: AppEventPayload) => void;

const globalForBus = globalThis as unknown as {
  __fornoEventBus?: EventEmitter;
};

function getEmitter(): EventEmitter {
  if (!globalForBus.__fornoEventBus) {
    const emitter = new EventEmitter();
    emitter.setMaxListeners(200);
    globalForBus.__fornoEventBus = emitter;
  }
  return globalForBus.__fornoEventBus;
}

export const eventBus = {
  publish(event: Omit<AppEventPayload, "timestamp">) {
    const full: AppEventPayload = {
      ...event,
      timestamp: new Date().toISOString(),
    };
    getEmitter().emit("app-event", full);
  },
  subscribe(listener: EventListener): () => void {
    const emitter = getEmitter();
    emitter.on("app-event", listener);
    return () => {
      emitter.off("app-event", listener);
    };
  },
};

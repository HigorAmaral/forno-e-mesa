import { requireOperatorSession } from "@/server/auth/session";
import { eventBus, type AppEventPayload } from "@/server/events/bus";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request) {
  const auth = await requireOperatorSession();
  if (auth.error) return auth.error;

  const encoder = new TextEncoder();
  let cleanup: (() => void) | null = null;

  const stream = new ReadableStream({
    start(controller) {
      const send = (event: string, data: unknown) => {
        try {
          controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
        } catch {
          // stream closed
        }
      };

      try {
        controller.enqueue(encoder.encode(`:${" ".repeat(2048)}\n\n`));
        controller.enqueue(encoder.encode("retry: 3000\n\n"));
      } catch {
        // stream closed
      }
      send("connected", { ok: true, role: auth.session.role, ts: new Date().toISOString() });

      const unsubscribe = eventBus.subscribe((payload: AppEventPayload) => {
        send("update", payload);
      });

      const heartbeat = setInterval(() => {
        try {
          controller.enqueue(encoder.encode(`: ping ${Date.now()}\n\n`));
        } catch {
          // stream closed
        }
      }, 20_000);

      cleanup = () => {
        clearInterval(heartbeat);
        unsubscribe();
        try {
          controller.close();
        } catch {
          // already closed
        }
      };

      request.signal.addEventListener("abort", () => {
        cleanup?.();
      });
    },
    cancel() {
      cleanup?.();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}

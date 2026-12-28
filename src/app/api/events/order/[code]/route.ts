import { prisma } from "@/server/db/prisma";
import { safeEqualString } from "@/server/auth/crypto";
import { eventBus, type AppEventPayload } from "@/server/events/bus";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(
  request: Request,
  context: { params: Promise<{ code: string }> },
) {
  const { code } = await context.params;
  const { searchParams } = new URL(request.url);
  const token = searchParams.get("t")?.trim() ?? "";

  const normalizedCode = code.trim().toUpperCase();
  const order = await prisma.order.findUnique({
    where: { code: normalizedCode },
    select: { code: true, trackingToken: true },
  });

  if (!order || !order.trackingToken || !token || !safeEqualString(order.trackingToken, token)) {
    return new Response("Não autorizado", { status: 403 });
  }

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
      send("connected", { ok: true, code: normalizedCode });

      const unsubscribe = eventBus.subscribe((payload: AppEventPayload) => {
        if (payload.orderCode === normalizedCode) {
          send("order-update", payload);
        }
      });

      const heartbeat = setInterval(() => {
        try {
          controller.enqueue(encoder.encode(`: ping ${Date.now()}\n\n`));
        } catch {
          // closed
        }
      }, 20_000);

      cleanup = () => {
        clearInterval(heartbeat);
        unsubscribe();
        try {
          controller.close();
        } catch {
          // closed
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

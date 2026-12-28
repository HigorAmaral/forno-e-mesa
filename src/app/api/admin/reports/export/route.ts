import { prisma, toNum } from "@/server/db/prisma";
import { csvCell } from "@/lib/domain";
import { requireOperatorSession } from "@/server/auth/session";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireOperatorSession(["ADMIN", "GERENTE"]);
  if (auth.error) return auth.error;

  const { searchParams } = new URL(request.url);
  const kind = searchParams.get("kind") ?? "orders";

  if (kind === "finance") {
    const entries = await prisma.financialEntry.findMany({ orderBy: { dueDate: "desc" } });
    const header = ["ID", "Tipo", "Categoria", "Descricao", "Contraparte", "Vencimento", "Status", "Pagamento", "Valor"].join(",");
    const lines = entries.map((e) =>
      [e.id, e.type, e.category, e.description, e.counterparty ?? "", e.dueDate, e.status, e.paymentMethod ?? "", toNum(e.amount).toFixed(2)]
        .map(csvCell)
        .join(","),
    );
    return new Response([header, ...lines].join("\n"), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="forno-e-mesa-financeiro.csv"`,
      },
    });
  }

  const orders = await prisma.order.findMany({ orderBy: { createdAt: "desc" }, take: 500 });
  const header = ["Codigo", "Canal", "Status", "PagamentoStatus", "FormaPagamento", "Cliente", "Telefone", "Subtotal", "Desconto", "TaxaEntrega", "TaxaServico", "Total", "CriadoEm"].join(",");
  const lines = orders.map((o) =>
    [
      o.code,
      o.channel,
      o.status,
      o.paymentStatus,
      o.paymentMethod ?? "",
      o.customerName ?? "",
      o.customerPhone ?? "",
      toNum(o.subtotal).toFixed(2),
      toNum(o.discount).toFixed(2),
      toNum(o.deliveryFee).toFixed(2),
      toNum(o.serviceFee).toFixed(2),
      toNum(o.total).toFixed(2),
      o.createdAt.toISOString(),
    ]
      .map(csvCell)
      .join(","),
  );
  return new Response([header, ...lines].join("\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="forno-e-mesa-pedidos.csv"`,
    },
  });
}

import { prisma, toNum } from "../db/prisma.ts";
import { getOrCreateSettings } from "./serializers.ts";

export interface FiscalEmitResult {
  ok: boolean;
  status: "EMITIDA" | "ERRO" | "NAO_CONFIGURADO";
  number?: string | null;
  url?: string | null;
  error?: string | null;
}

export async function emitOrderNfce(orderId: number): Promise<FiscalEmitResult> {
  const [settings, order] = await Promise.all([
    getOrCreateSettings(),
    prisma.order.findUnique({ where: { id: orderId }, include: { items: true } }),
  ]);
  if (!order) throw new Error("Pedido não encontrado.");
  if (order.paymentStatus !== "PAGO") {
    throw new Error("Apenas pedidos pagos podem emitir NFC-e.");
  }
  if (order.fiscalStatus === "EMITIDA") {
    return {
      ok: true,
      status: "EMITIDA",
      number: order.fiscalNumber,
      url: order.fiscalUrl,
    };
  }

  const provider = settings.fiscalProvider;
  if (!provider || provider === "NENHUM") {
    return {
      ok: false,
      status: "NAO_CONFIGURADO",
      error: "Selecione um provedor fiscal (Focus NFe ou Nuvem Fiscal) em Configurações.",
    };
  }

  const cnpj = (settings.cnpj ?? "").replace(/\D+/g, "");
  if (cnpj.length !== 14) {
    return {
      ok: false,
      status: "NAO_CONFIGURADO",
      error: "Informe um CNPJ válido (14 dígitos) em Configurações antes de emitir NFC-e.",
    };
  }

  if (provider === "FOCUS_NFE") {
    const token = process.env.FOCUS_NFE_TOKEN?.trim();
    if (!token) {
      return {
        ok: false,
        status: "NAO_CONFIGURADO",
        error: "Defina a variável de ambiente FOCUS_NFE_TOKEN para emitir NFC-e pela Focus NFe.",
      };
    }

    const host =
      settings.fiscalEnvironment === "PRODUCAO"
        ? "https://api.focusnfe.com.br"
        : "https://homologacao.focusnfe.com.br";
    const ref = `fm-${order.code.toLowerCase()}-${order.id}`;

    try {
      const res = await fetch(`${host}/v2/nfce?ref=${encodeURIComponent(ref)}`, {
        method: "POST",
        headers: {
          Authorization: `Basic ${Buffer.from(`${token}:`).toString("base64")}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          natureza_operacao: "Venda de mercadoria",
          cnpj_emitente: cnpj,
          data_emissao: new Date().toISOString(),
          presenca_comprador: order.channel === "DELIVERY" ? "4" : "1",
          modalidade_frete: "9",
          valor_total: toNum(order.total).toFixed(2),
          items: order.items
            .filter((i) => i.itemStatus !== "CANCELADO")
            .map((i, idx) => ({
              numero_item: String(idx + 1),
              codigo_produto: String(i.productId ?? i.id),
              descricao: i.productName.slice(0, 120),
              quantidade_comercial: toNum(i.qty).toFixed(3),
              valor_unitario_comercial: toNum(i.unitPrice).toFixed(2),
              valor_bruto: toNum(i.totalPrice).toFixed(2),
            })),
        }),
        signal: AbortSignal.timeout(12_000),
      });

      const payload = (await res.json().catch(() => ({}))) as {
        status?: string;
        numero?: string | number;
        caminho_danfe?: string;
        mensagem?: string;
        mensagem_sefaz?: string;
      };

      if (!res.ok) {
        const msg = payload.mensagem_sefaz || payload.mensagem || `HTTP ${res.status}`;
        await prisma.order.update({
          where: { id: orderId },
          data: { fiscalStatus: "ERRO", fiscalError: msg.slice(0, 240) },
        });
        return { ok: false, status: "ERRO", error: msg };
      }

      const num = payload.numero ? String(payload.numero) : ref;
      const url = payload.caminho_danfe ? `${host}${payload.caminho_danfe}` : null;
      await prisma.order.update({
        where: { id: orderId },
        data: { fiscalStatus: "EMITIDA", fiscalNumber: num, fiscalUrl: url, fiscalError: null },
      });
      return { ok: true, status: "EMITIDA", number: num, url };
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Erro ao comunicar com Focus NFe.";
      await prisma.order.update({
        where: { id: orderId },
        data: { fiscalStatus: "ERRO", fiscalError: msg.slice(0, 240) },
      });
      return { ok: false, status: "ERRO", error: msg };
    }
  }

  // Nuvem Fiscal scaffold
  const clientId = process.env.NUVEM_FISCAL_CLIENT_ID?.trim();
  const clientSecret = process.env.NUVEM_FISCAL_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) {
    return {
      ok: false,
      status: "NAO_CONFIGURADO",
      error: "Defina NUVEM_FISCAL_CLIENT_ID e NUVEM_FISCAL_CLIENT_SECRET para emitir NFC-e pela Nuvem Fiscal.",
    };
  }
  return {
    ok: false,
    status: "NAO_CONFIGURADO",
    error: "Integração Nuvem Fiscal pronta para configuração final (certificado A1 + série NFC-e).",
  };
}

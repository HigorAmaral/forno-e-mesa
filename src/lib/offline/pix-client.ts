import QRCode from "qrcode";
import { buildPixBrCode } from "../domain/pix";
import type { PixQrPayloadDto, StoreSettingsDto } from "../types";

export async function generateOfflinePixQr(params: {
  amount: number;
  storeSettings: Pick<StoreSettingsDto, "pixKey" | "pixMerchantName" | "pixMerchantCity">;
  txid?: string;
  description?: string;
}): Promise<PixQrPayloadDto> {
  const pixKey = params.storeSettings.pixKey?.trim();
  if (!pixKey) {
    throw new Error("Chave PIX não configurada no cache da loja.");
  }

  const pixPayload = buildPixBrCode({
    key: pixKey,
    merchantName: params.storeSettings.pixMerchantName,
    merchantCity: params.storeSettings.pixMerchantCity,
    amount: params.amount,
    txid: params.txid,
    description: params.description,
  });

  const qrDataUrl = await QRCode.toDataURL(pixPayload, {
    width: 280,
    margin: 1,
    errorCorrectionLevel: "M",
    color: {
      dark: "#171717",
      light: "#FFFFFF",
    },
  });

  return {
    pixPayload,
    qrDataUrl,
    merchantName: params.storeSettings.pixMerchantName,
    pixKey,
    amount: params.amount,
    generatedOffline: true,
  };
}

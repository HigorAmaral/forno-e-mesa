/**
 * Generates real EMVCo / Banco Central do Brasil PIX BR Code ("Copia e Cola")
 * with CRC-16/CCITT-FALSE checksum verification.
 */

function stripDiacritics(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9 @._\-/]/g, "")
    .trim();
}

function tlv(id: string, value: string): string {
  const len = String(value.length).padStart(2, "0");
  return `${id}${len}${value}`;
}

export function computePixCrc16(payload: string): string {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i += 1) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let bit = 0; bit < 8; bit += 1) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

export interface PixBrCodeInput {
  key: string;
  merchantName: string;
  merchantCity: string;
  amount?: number | null;
  txid?: string;
  description?: string;
}

export function buildPixBrCode(input: PixBrCodeInput): string {
  const cleanKey = input.key.trim();
  if (!cleanKey) {
    throw new Error("Chave PIX obrigatória.");
  }

  const merchantName = (stripDiacritics(input.merchantName).toUpperCase() || "FORNO E MESA").slice(0, 25);
  const merchantCity = (stripDiacritics(input.merchantCity).toUpperCase() || "SAO PAULO").slice(0, 15);
  const txidRaw = (input.txid ?? "***").replace(/[^A-Za-z0-9]/g, "").slice(0, 25);
  const txid = txidRaw || "***";

  let merchantAccount = tlv("00", "br.gov.bcb.pix") + tlv("01", cleanKey);
  if (input.description?.trim()) {
    const desc = stripDiacritics(input.description).slice(0, 40);
    if (desc) {
      merchantAccount += tlv("02", desc);
    }
  }

  let body = "";
  body += tlv("00", "01"); // Payload Format Indicator
  body += tlv("26", merchantAccount); // Merchant Account Information
  body += tlv("52", "0000"); // Merchant Category Code
  body += tlv("53", "986"); // Currency BRL

  if (input.amount !== undefined && input.amount !== null && input.amount > 0) {
    body += tlv("54", input.amount.toFixed(2));
  }

  body += tlv("58", "BR");
  body += tlv("59", merchantName);
  body += tlv("60", merchantCity);
  body += tlv("62", tlv("05", txid));
  body += "6304";

  const crc = computePixCrc16(body);
  return `${body}${crc}`;
}

export function verifyPixBrCodeCrc(brCode: string): boolean {
  if (!brCode || brCode.length < 12) return false;
  const idx = brCode.lastIndexOf("6304");
  if (idx < 0 || idx + 8 !== brCode.length) return false;
  const payloadWithoutCrc = brCode.slice(0, idx + 4);
  const givenCrc = brCode.slice(idx + 4).toUpperCase();
  return computePixCrc16(payloadWithoutCrc) === givenCrc;
}

export function roundMoney(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function toCents(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100);
}

export function fromCents(cents: number): number {
  if (!Number.isFinite(cents)) return 0;
  return roundMoney(cents / 100);
}

export function formatBRL(value: number): string {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(Number.isFinite(value) ? value : 0);
}

export function calculateCashChange(total: number, amountReceived: number): number {
  return roundMoney(Math.max(0, amountReceived - Math.max(0, total)));
}

export function splitBillAmount(total: number, peopleCount: number): number {
  const safePeople = Math.max(1, Math.floor(peopleCount));
  return roundMoney(Math.max(0, total) / safePeople);
}

export function formatQty(value: number, unit: string): string {
  const upper = unit.toUpperCase();
  if (upper === "KG" || upper === "L") {
    return `${Number(value.toFixed(3)).toLocaleString("pt-BR")} ${upper.toLowerCase()}`;
  }
  return `${Number(value.toFixed(2)).toLocaleString("pt-BR")} ${upper === "UN" ? "un" : upper.toLowerCase()}`;
}

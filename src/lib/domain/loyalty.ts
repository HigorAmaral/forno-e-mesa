export type LoyaltyTier = "BRONZE" | "PRATA" | "OURO" | "DIAMANTE";

export function calculateLoyaltyPointsEarned(
  paidTotal: number,
  pointsPerReal = 0.1,
): number {
  if (!Number.isFinite(paidTotal) || paidTotal <= 0) return 0;
  return Math.max(0, Math.floor(paidTotal * Math.max(0, pointsPerReal)));
}

export function getLoyaltyTier(points: number): LoyaltyTier {
  if (points >= 100) return "DIAMANTE";
  if (points >= 40) return "OURO";
  if (points >= 15) return "PRATA";
  return "BRONZE";
}

export const LOYALTY_TIER_META: Record<
  LoyaltyTier,
  { label: string; nextAt: number | null; perk: string }
> = {
  BRONZE: { label: "Bronze", nextAt: 15, perk: "Acumula pontos a cada pedido" },
  PRATA: { label: "Prata", nextAt: 40, perk: "Resgate R$ 15 OFF a cada 10 pontos" },
  OURO: { label: "Ouro", nextAt: 100, perk: "Prioridade em fornadas e encomendas" },
  DIAMANTE: { label: "Diamante", nextAt: null, perk: "Benefícios exclusivos da casa" },
};

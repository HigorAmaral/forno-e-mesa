import type { StaffRole } from "./types.ts";

export type { StaffRole };

export type AdminSectionId =
  | "dashboard"
  | "pedidos"
  | "pdv"
  | "kds"
  | "mesas"
  | "cardapio"
  | "producao"
  | "estoque"
  | "financeiro"
  | "clientes"
  | "configuracoes";

export const ALL_STAFF_ROLES: StaffRole[] = [
  "ADMIN",
  "GERENTE",
  "CAIXA",
  "GARCOM",
  "COZINHA",
];

export const ROLE_LABELS: Record<StaffRole, string> = {
  ADMIN: "Administrador",
  GERENTE: "Gerente",
  CAIXA: "Caixa / PDV",
  GARCOM: "Garçom / Salão",
  COZINHA: "Cozinha / Forno",
};

export const ROLE_ALLOWED_SECTIONS: Record<StaffRole, AdminSectionId[]> = {
  ADMIN: [
    "dashboard",
    "pedidos",
    "pdv",
    "kds",
    "mesas",
    "cardapio",
    "producao",
    "estoque",
    "financeiro",
    "clientes",
    "configuracoes",
  ],
  GERENTE: [
    "dashboard",
    "pedidos",
    "pdv",
    "kds",
    "mesas",
    "cardapio",
    "producao",
    "estoque",
    "financeiro",
    "clientes",
    "configuracoes",
  ],
  CAIXA: ["dashboard", "pedidos", "pdv", "mesas", "estoque", "clientes"],
  GARCOM: ["dashboard", "mesas", "pdv", "kds"],
  COZINHA: ["kds", "producao", "pedidos"],
};

export const ADMIN_SECTION_ROUTES: Record<AdminSectionId, string> = {
  dashboard: "/admin",
  pedidos: "/admin/pedidos",
  pdv: "/admin/pdv",
  kds: "/admin/kds",
  mesas: "/admin/mesas",
  cardapio: "/admin/cardapio",
  producao: "/admin/producao",
  estoque: "/admin/estoque",
  financeiro: "/admin/financeiro",
  clientes: "/admin/clientes",
  configuracoes: "/admin/configuracoes",
};

export function isValidStaffRole(role: string | null | undefined): role is StaffRole {
  if (!role) return false;
  return ALL_STAFF_ROLES.includes(role as StaffRole);
}

export function hasAnyRole(
  role: StaffRole | string | null | undefined,
  allowedRoles?: StaffRole[],
): boolean {
  if (!role || !isValidStaffRole(role)) return false;
  if (!allowedRoles || allowedRoles.length === 0) return true;
  return allowedRoles.includes(role);
}

export function canAccessSection(
  role: StaffRole | string | null | undefined,
  section: AdminSectionId,
): boolean {
  if (!role || !isValidStaffRole(role)) return false;
  return ROLE_ALLOWED_SECTIONS[role].includes(section);
}

export function defaultRouteForRole(role: StaffRole | string | null | undefined): string {
  if (!role || !isValidStaffRole(role)) return "/admin";
  const first = ROLE_ALLOWED_SECTIONS[role][0] ?? "dashboard";
  return ADMIN_SECTION_ROUTES[first];
}

export function sectionFromAdminPath(pathname: string): AdminSectionId | null {
  const clean = pathname.length > 1 && pathname.endsWith("/") ? pathname.slice(0, -1) : pathname;
  if (clean === "/admin") return "dashboard";
  if (clean.startsWith("/admin/pedidos")) return "pedidos";
  if (clean.startsWith("/admin/pdv")) return "pdv";
  if (clean.startsWith("/admin/kds")) return "kds";
  if (clean.startsWith("/admin/mesas")) return "mesas";
  if (clean.startsWith("/admin/cardapio")) return "cardapio";
  if (clean.startsWith("/admin/producao")) return "producao";
  if (clean.startsWith("/admin/estoque")) return "estoque";
  if (clean.startsWith("/admin/financeiro")) return "financeiro";
  if (clean.startsWith("/admin/clientes")) return "clientes";
  if (clean.startsWith("/admin/configuracoes")) return "configuracoes";
  return null;
}

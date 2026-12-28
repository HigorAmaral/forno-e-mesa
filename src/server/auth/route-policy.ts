import { ALL_STAFF_ROLES, type StaffRole } from "../../lib/rbac.ts";

export type RouteAccessDecision =
  | { access: "public" }
  | { access: "operator"; allowedRoles?: StaffRole[]; isApi: boolean };

const ADMIN_GERENTE: StaffRole[] = ["ADMIN", "GERENTE"];
const POS_ROLES: StaffRole[] = ["ADMIN", "GERENTE", "CAIXA"];
const SALAO_ROLES: StaffRole[] = ["ADMIN", "GERENTE", "CAIXA", "GARCOM"];
const ORDERS_OPS_ROLES: StaffRole[] = ["ADMIN", "GERENTE", "CAIXA", "GARCOM", "COZINHA"];
const KITCHEN_ROLES: StaffRole[] = ["ADMIN", "GERENTE", "COZINHA"];

function normalizePath(pathname: string): string {
  if (!pathname) return "/";
  if (pathname.length > 1 && pathname.endsWith("/")) {
    return pathname.slice(0, -1);
  }
  return pathname;
}

export function resolveRoutePolicy(
  rawPathname: string,
  rawMethod = "GET",
): RouteAccessDecision {
  const pathname = normalizePath(rawPathname);
  const method = rawMethod.toUpperCase();

  // Public storefront pages & redirects
  if (
    pathname === "/" ||
    pathname === "/admin/login" ||
    pathname === "/login" ||
    pathname === "/erp" ||
    pathname === "/delivery" ||
    pathname === "/conta" ||
    /^\/entregador\/[^/]+$/.test(pathname) ||
    pathname === "/encomendas" ||
    pathname === "/offline.html" ||
    pathname === "/manifest.webmanifest" ||
    /^\/mesa\/[^/]+$/.test(pathname) ||
    /^\/acompanhar\/[^/]+$/.test(pathname) ||
    /^\/delivery\/acompanhar\/[^/]+$/.test(pathname)
  ) {
    return { access: "public" };
  }

  // Protected admin pages
  if (pathname === "/admin" || pathname.startsWith("/admin/")) {
    if (pathname.startsWith("/admin/financeiro") || pathname.startsWith("/admin/configuracoes") || pathname.startsWith("/admin/cardapio")) {
      return { access: "operator", allowedRoles: ADMIN_GERENTE, isApi: false };
    }
    if (pathname.startsWith("/admin/clientes") || pathname.startsWith("/admin/estoque")) {
      return { access: "operator", allowedRoles: POS_ROLES, isApi: false };
    }
    if (pathname.startsWith("/admin/producao")) {
      return { access: "operator", allowedRoles: KITCHEN_ROLES, isApi: false };
    }
    if (pathname.startsWith("/admin/mesas")) {
      return { access: "operator", allowedRoles: SALAO_ROLES, isApi: false };
    }
    if (pathname.startsWith("/admin/pdv")) {
      return { access: "operator", allowedRoles: SALAO_ROLES, isApi: false };
    }
    return { access: "operator", allowedRoles: ALL_STAFF_ROLES, isApi: false };
  }

  // APIs
  if (pathname === "/api" || pathname.startsWith("/api/")) {
    // Public APIs
    if (
      (pathname === "/api/health" && method === "GET") ||
      pathname === "/api/auth/operator" ||
      pathname === "/api/auth/customer" ||
      pathname === "/api/auth/customer/addresses" ||
      pathname === "/api/storefront" ||
      /^\/api\/cep\/[^/]+$/.test(pathname) ||
      (pathname === "/api/orders" && method === "POST") ||
      (pathname === "/api/orders/track" && method === "GET") ||
      (pathname === "/api/payments/sync" && method === "POST") ||
      pathname === "/api/webhooks/mercadopago" ||
      (pathname === "/api/reviews" && method === "POST") ||
      (pathname === "/api/cakes/public" && method === "POST") ||
      /^\/api\/courier\/[^/]+$/.test(pathname) ||
      /^\/api\/events\/order\/[^/]+$/.test(pathname)
    ) {
      return { access: "public" };
    }

    if (/^\/api\/tables\/[^/]+$/.test(pathname) && (method === "GET" || method === "PATCH")) {
      return { access: "public" };
    }

    // SSE admin stream
    if (pathname === "/api/events/stream") {
      return { access: "operator", allowedRoles: ALL_STAFF_ROLES, isApi: true };
    }

    // Admin PDV offline snapshot
    if (pathname === "/api/admin/pdv/snapshot") {
      return { access: "operator", allowedRoles: SALAO_ROLES, isApi: true };
    }

    // Admin payment routes
    if (pathname === "/api/admin/payments/pix-qr") {
      return { access: "operator", allowedRoles: SALAO_ROLES, isApi: true };
    }
    if (pathname === "/api/admin/payments/test-gateway") {
      return { access: "operator", allowedRoles: ADMIN_GERENTE, isApi: true };
    }

    if (pathname === "/api/admin/orders/fiscal") {
      return { access: "operator", allowedRoles: POS_ROLES, isApi: true };
    }

    // Admin APIs (strict RBAC)
    if (
      pathname.startsWith("/api/admin/uploads") ||
      pathname.startsWith("/api/admin/finance") ||
      pathname.startsWith("/api/admin/staff") ||
      pathname.startsWith("/api/admin/settings") ||
      pathname.startsWith("/api/admin/reports") ||
      pathname.startsWith("/api/admin/audit")
    ) {
      return { access: "operator", allowedRoles: ADMIN_GERENTE, isApi: true };
    }

    if (pathname.startsWith("/api/admin/menu")) {
      return {
        access: "operator",
        allowedRoles: method === "GET" ? ALL_STAFF_ROLES : ADMIN_GERENTE,
        isApi: true,
      };
    }

    if (pathname.startsWith("/api/admin/delivery")) {
      return {
        access: "operator",
        allowedRoles: method === "GET" ? ORDERS_OPS_ROLES : ADMIN_GERENTE,
        isApi: true,
      };
    }

    if (pathname.startsWith("/api/admin/cash")) {
      return { access: "operator", allowedRoles: POS_ROLES, isApi: true };
    }

    if (pathname.startsWith("/api/admin/inventory")) {
      return {
        access: "operator",
        allowedRoles: method === "DELETE" ? ADMIN_GERENTE : POS_ROLES,
        isApi: true,
      };
    }

    if (pathname.startsWith("/api/admin/customers") || pathname.startsWith("/api/admin/coupons")) {
      return {
        access: "operator",
        allowedRoles: method === "GET" ? SALAO_ROLES : POS_ROLES,
        isApi: true,
      };
    }

    if (pathname.startsWith("/api/admin/reviews")) {
      return {
        access: "operator",
        allowedRoles: method === "GET" ? POS_ROLES : ADMIN_GERENTE,
        isApi: true,
      };
    }

    if (pathname.startsWith("/api/admin/batches")) {
      return {
        access: "operator",
        allowedRoles: method === "GET" ? ORDERS_OPS_ROLES : KITCHEN_ROLES,
        isApi: true,
      };
    }

    if (pathname.startsWith("/api/admin/cakes")) {
      return {
        access: "operator",
        allowedRoles:
          method === "GET"
            ? ORDERS_OPS_ROLES
            : method === "PATCH"
              ? ["ADMIN", "GERENTE", "CAIXA", "COZINHA"]
              : KITCHEN_ROLES,
        isApi: true,
      };
    }

    if (pathname.startsWith("/api/admin/tables")) {
      return {
        access: "operator",
        allowedRoles: method === "POST" || method === "DELETE" ? ADMIN_GERENTE : SALAO_ROLES,
        isApi: true,
      };
    }

    if (pathname.startsWith("/api/admin/reservations")) {
      return { access: "operator", allowedRoles: SALAO_ROLES, isApi: true };
    }

    if (/^\/api\/admin\/orders\/[^/]+\/checkout$/.test(pathname)) {
      return { access: "operator", allowedRoles: SALAO_ROLES, isApi: true };
    }

    if (pathname.startsWith("/api/admin/orders")) {
      return { access: "operator", allowedRoles: ORDERS_OPS_ROLES, isApi: true };
    }

    if (pathname.startsWith("/api/admin/dashboard") || pathname.startsWith("/api/admin/notes")) {
      return { access: "operator", allowedRoles: ALL_STAFF_ROLES, isApi: true };
    }

    // Fail-closed for any unknown /api/* path
    return { access: "operator", allowedRoles: ADMIN_GERENTE, isApi: true };
  }

  return { access: "public" };
}

export function sanitizeNextPath(raw: string | null | undefined): string {
  if (!raw) return "/admin";
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) return "/admin";
  if (trimmed === "/admin/login" || trimmed === "/login") return "/admin";
  return trimmed;
}

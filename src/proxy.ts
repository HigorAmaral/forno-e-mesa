import { NextResponse, type NextRequest } from "next/server";
import { hasAnyRole } from "./lib/rbac";
import { verifySessionPayload } from "./server/auth/crypto";
import { resolveRoutePolicy } from "./server/auth/route-policy";
import type { OperatorSessionDto } from "./lib/types";

const OPERATOR_COOKIE_NAME = "fm_operator_session";

function applySecurityHeaders(response: NextResponse): NextResponse {
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  response.headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  return response;
}

export function proxy(request: NextRequest) {
  const decision = resolveRoutePolicy(request.nextUrl.pathname, request.method);

  if (decision.access === "operator") {
    const token = request.cookies.get(OPERATOR_COOKIE_NAME)?.value;
    const session = verifySessionPayload<OperatorSessionDto & { exp?: number }>(token);

    if (!session || !session.role) {
      if (decision.isApi) {
        return applySecurityHeaders(
          NextResponse.json(
            { error: "Autenticação obrigatória para acessar esta rota." },
            { status: 401 },
          ),
        );
      }

      const loginUrl = new URL("/admin/login", request.url);
      const target = `${request.nextUrl.pathname}${request.nextUrl.search}`;
      if (target && target !== "/admin/login") {
        loginUrl.searchParams.set("next", target);
      }
      loginUrl.searchParams.set("reason", "auth");
      return applySecurityHeaders(NextResponse.redirect(loginUrl));
    }

    if (decision.allowedRoles && !hasAnyRole(session.role, decision.allowedRoles)) {
      if (decision.isApi) {
        return applySecurityHeaders(
          NextResponse.json(
            { error: "Acesso negado. Seu perfil não tem permissão para esta rota." },
            { status: 403 },
          ),
        );
      }

      const fallbackUrl = new URL("/admin", request.url);
      fallbackUrl.searchParams.set("reason", "forbidden");
      return applySecurityHeaders(NextResponse.redirect(fallbackUrl));
    }
  }

  return applySecurityHeaders(NextResponse.next());
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|offline\\.html|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|css|js|map)$).*)",
  ],
};

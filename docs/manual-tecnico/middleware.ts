// middleware.ts
// ============================================================
// Control de acceso por ruta y rol.
// Usa getToken (en vez del wrapper auth) para poder capturar
// cookies firmadas con un secreto anterior y destruirlas sin 500.
// ============================================================

import { getToken } from "next-auth/jwt";
import { NextRequest, NextResponse } from "next/server";

/**
 * Auth.js v5 escribe la cookie de sesión con prefijo __Secure- cuando la app
 * corre sobre https (Vercel) y usa el NOMBRE de la cookie como "salt" del JWE.
 * `getToken()` de esta versión NO deduce el prefijo por sí solo: sin
 * `cookieName` busca "authjs.session-token", no la encuentra, y el middleware
 * interpreta "cookie presente pero token nulo" como sesión corrupta: la borra
 * y devuelve a /login. Ese es el rebote del login en producción.
 */
const SESSION_COOKIE_NAMES = [
  "__Secure-authjs.session-token",
  "authjs.session-token",
  "__Secure-next-auth.session-token",
  "next-auth.session-token",
];

type SessionCookie = { name: string; secure: boolean };

/** Devuelve la cookie de sesión realmente presente, con su prefijo real. */
function readSessionCookie(req: NextRequest): SessionCookie | null {
  for (const name of SESSION_COOKIE_NAMES) {
    if (req.cookies.get(name)?.value) {
      return { name, secure: name.startsWith("__Secure-") };
    }
  }
  return null;
}

function clearSessionCookies(response: NextResponse): NextResponse {
  for (const name of SESSION_COOKIE_NAMES) {
    response.cookies.set(name, "", {
      maxAge: 0,
      path: "/",
      secure: name.startsWith("__Secure-"),
    });
  }
  return response;
}

function noStore(response: NextResponse): NextResponse {
  response.headers.set("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0");
  response.headers.set("Pragma", "no-cache");
  return response;
}

function loginRedirect(req: NextRequest, callbackUrl?: string): NextResponse {
  const url = new URL("/login", req.nextUrl);
  if (callbackUrl) url.searchParams.set("callbackUrl", callbackUrl);
  return noStore(NextResponse.redirect(url));
}

/**
 * Solo rutas internas seguras: evita open-redirect (//evil.com), /api y
 * /login (que crearía un bucle login -> login).
 */
function isSafeInternalPath(path: string): boolean {
  if (!path.startsWith("/") || path.startsWith("//") || path.startsWith("/\\")) {
    return false;
  }
  if (path === "/login" || path.startsWith("/login?") || path.startsWith("/login/")) {
    return false;
  }
  return !path.startsWith("/api/");
}

/** Panel propio de cada rol: redirige sin pasar por /login. */
function panelForRole(role: string | undefined): string {
  switch (role) {
    case "SUPERADMIN":
      return "/admin";
    case "COORDINATOR":
      return "/coordinador";
    case "SCANNER":
      return "/scanner";
    case "WAITER":
      return "/mozos";
    case "CONSUMER":
      return "/mi-cuenta";
    default:
      return "/mi-cuenta";
  }
}

/**
 * Extrae el rol del token sin depender de una única forma del JWT.
 * Soporta token.role, token.user.role, token.role.name, etc.
 */
function extractRole(token: unknown): string | undefined {
  const candidates: unknown[] = [
    (token as any)?.role,
    (token as any)?.user?.role,
    (token as any)?.roleName,
    (token as any)?.user?.roleName,
  ];

  for (const candidate of candidates) {
    if (typeof candidate === "string" && candidate.trim()) {
      return candidate.trim().toUpperCase();
    }
    if (
      candidate &&
      typeof candidate === "object" &&
      typeof (candidate as any).name === "string"
    ) {
      return (candidate as any).name.trim().toUpperCase();
    }
  }

  return undefined;
}

/** Un rol solo puede entrar a las rutas de su propio portal. */
function canRoleAccessPath(role: string | undefined, pathname: string): boolean {
  if (pathname.startsWith("/admin")) return role === "SUPERADMIN";
  if (pathname.startsWith("/coordinador")) {
    return role === "COORDINATOR" || role === "SUPERADMIN";
  }
  if (pathname.startsWith("/scanner")) return role === "SCANNER";
  if (pathname.startsWith("/mozos")) {
    return role === "WAITER" || role === "SUPERADMIN";
  }
  if (pathname.startsWith("/mi-cuenta")) return role === "CONSUMER";
  return true;
}


function panelRedirect(req: NextRequest, role: string | undefined): NextResponse {
  return noStore(NextResponse.redirect(new URL(panelForRole(role), req.nextUrl)));
}

export default async function middleware(req: NextRequest) {
  const { nextUrl } = req;
  const secret = process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET;

  const sessionCookie = readSessionCookie(req);

  let token: Awaited<ReturnType<typeof getToken>> = null;
  let invalidCookie = false;

  if (sessionCookie) {
    try {
      // cookieName + salt deben ser EXACTAMENTE el nombre de la cookie:
      // es el salt con el que Auth.js cifró el token al iniciar sesión.
      token = await getToken({
        req,
        secret,
        cookieName: sessionCookie.name,
        salt: sessionCookie.name,
        secureCookie: sessionCookie.secure,
      });
    } catch {
      token = null;
    }

    // Solo es cookie inválida si EXISTE y no se pudo decodificar
    // (secreto rotado, cookie corrupta de otro entorno).
    invalidCookie = !token;
  }

  // Cookie de una sesión anterior / secreto distinto: se destruye y se
  // manda al login (salvo que ya esté en /login).
  if (invalidCookie) {
    const response =
      nextUrl.pathname === "/login"
        ? noStore(NextResponse.next())
        : loginRedirect(req, `${nextUrl.pathname}${nextUrl.search}`);
    return clearSessionCookies(response);
  }

  const isLoggedIn = !!token;
  const userRole = extractRole(token);

  const isAdminRoute = nextUrl.pathname.startsWith("/admin");
  const isCoordinadorRoute = nextUrl.pathname.startsWith("/coordinador");
  const isScannerRoute = nextUrl.pathname.startsWith("/scanner");
  const isMozosRoute = nextUrl.pathname.startsWith("/mozos");
  const isAccountRoute = nextUrl.pathname.startsWith("/mi-cuenta");
  const isAccesoRoute = nextUrl.pathname === "/acceso";

  // 1. /admin (SOLO SUPERADMIN)
  if (isAdminRoute) {
    if (!isLoggedIn) return loginRedirect(req, nextUrl.pathname);
    if (userRole !== "SUPERADMIN") return panelRedirect(req, userRole);
  }

  // 2. /coordinador (COORDINATOR y SUPERADMIN)
  if (isCoordinadorRoute) {
    if (!isLoggedIn) return loginRedirect(req, nextUrl.pathname);
    if (userRole !== "COORDINATOR" && userRole !== "SUPERADMIN") {
      return panelRedirect(req, userRole);
    }
  }

  // 3. /scanner (SOLO SCANNER; SUPERADMIN va a /admin)
  if (isScannerRoute) {
    if (!isLoggedIn) return loginRedirect(req, nextUrl.pathname);
    if (userRole !== "SCANNER") return panelRedirect(req, userRole);
  }

  // 4. /mozos (WAITER y SUPERADMIN)
  if (isMozosRoute) {
    if (!isLoggedIn) return loginRedirect(req, nextUrl.pathname);
    if (userRole !== "WAITER" && userRole !== "SUPERADMIN") {
      return panelRedirect(req, userRole);
    }
  }

  // 5. /mi-cuenta (SOLO CONSUMER)
  if (isAccountRoute) {
    if (!isLoggedIn) {
      return loginRedirect(req, "/mi-cuenta");
    }

    if (userRole !== "CONSUMER") {
      const panel = panelForRole(userRole);

      // Rol desconocido o ilegible: nunca permitir el portal de cliente.
      // Se destruye la sesión en lugar de arriesgar un bucle de redirección.
      if (panel === nextUrl.pathname) {
        return clearSessionCookies(loginRedirect(req, "/mi-cuenta"));
      }

      return noStore(NextResponse.redirect(new URL(panel, req.nextUrl)));
    }
  }

  // 5b. /acceso: si ya hay sesión, no se muestran las tarjetas.
  if (isAccesoRoute && isLoggedIn) {
    return panelRedirect(req, userRole);
  }

  // 6. Si ya está logueado y va a /login, lo mandamos al destino pedido
  //    solo si su rol puede entrar; si no, a su panel.
  if (nextUrl.pathname === "/login" && isLoggedIn) {
    const requested = nextUrl.searchParams.get("callbackUrl");
    if (
      requested &&
      isSafeInternalPath(requested) &&
      canRoleAccessPath(userRole, requested)
    ) {
      return noStore(NextResponse.redirect(new URL(requested, req.nextUrl)));
    }
    return panelRedirect(req, userRole);
  }

  return noStore(NextResponse.next());
}

export const config = {
  matcher: [
    "/admin/:path*",
    "/coordinador/:path*",
    "/scanner/:path*",
    "/mozos/:path*",
    "/mi-cuenta/:path*",
    "/login",
    "/acceso",
  ],
};

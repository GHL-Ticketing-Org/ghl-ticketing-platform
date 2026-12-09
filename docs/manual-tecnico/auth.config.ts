// auth.config.ts
import type { NextAuthConfig } from "next-auth";

/**
 * En producción (Vercel) las cookies de sesión deben viajar SIEMPRE por HTTPS
 * con el flag Secure y los prefijos __Secure-/__Host-. En local (http) no.
 */
const isProduction = process.env.NODE_ENV === "production";

export const useSecureCookies = isProduction;

const cookiePrefix = useSecureCookies ? "__Secure-" : "";
// El prefijo __Host- exige Secure + Path=/ y ningún Domain (justo lo que exige Vercel).
const hostPrefix = useSecureCookies ? "__Host-" : "";

const baseCookieOptions = {
  httpOnly: true,
  sameSite: "lax" as const,
  path: "/",
  secure: useSecureCookies,
};

export const authConfig = {
  pages: {
    signIn: "/login",
  },
  session: { strategy: "jwt" },
  // Vercel está detrás de un proxy: confiamos en X-Forwarded-Host/Proto.
  trustHost: true,
  // Soportamos ambos nombres de variable (Auth.js v5 -> AUTH_SECRET, v4 -> NEXTAUTH_SECRET).
  secret: process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET,
  useSecureCookies,
  cookies: {
    sessionToken: {
      name: `${cookiePrefix}authjs.session-token`,
      options: baseCookieOptions,
    },
    callbackUrl: {
      name: `${cookiePrefix}authjs.callback-url`,
      options: baseCookieOptions,
    },
    csrfToken: {
      name: `${hostPrefix}authjs.csrf-token`,
      options: baseCookieOptions,
    },
    pkceCodeVerifier: {
      name: `${cookiePrefix}authjs.pkce.code_verifier`,
      options: { ...baseCookieOptions, maxAge: 60 * 15 },
    },
    state: {
      name: `${cookiePrefix}authjs.state`,
      options: { ...baseCookieOptions, maxAge: 60 * 15 },
    },
    nonce: {
      name: `${cookiePrefix}authjs.nonce`,
      options: baseCookieOptions,
    },
  },
  callbacks: {
    async jwt({ token, user, trigger, session }) {
      if (user) {
        token.id = user.id;
        // @ts-ignore
        token.role = user.role;
        // @ts-ignore
        token.phone = (user as any).phone;
        // @ts-ignore
        token.documentId = (user as any).documentId;
      }
      // Refresco explícito tras cambios confirmados en /mi-cuenta/perfil
      if (trigger === "update" && session) {
        const data = session as {
          name?: unknown;
          documentId?: unknown;
          phone?: unknown;
        };
        if (typeof data.name === "string" && data.name.trim()) {
          token.name = data.name.trim();
        }
        if (typeof data.documentId === "string" && data.documentId.trim()) {
          // @ts-ignore
          token.documentId = data.documentId.trim();
        }
        if (typeof data.phone === "string" && data.phone.trim()) {
          // @ts-ignore
          token.phone = data.phone.trim();
        }
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.id as string;
        // @ts-ignore
        session.user.role = token.role as any;
        // @ts-ignore
        session.user.phone = token.phone as any;
        // @ts-ignore
        session.user.documentId = token.documentId as any;
      }
      return session;
    },
  },
  providers: [], // Los providers se cargan en auth.ts para que no vayan al Edge
} satisfies NextAuthConfig;
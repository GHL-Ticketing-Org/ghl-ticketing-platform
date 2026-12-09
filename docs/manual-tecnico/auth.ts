// auth.ts
import { prisma } from "@/lib/prisma";
import bcrypt from "bcryptjs";
import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { authConfig } from "./auth.config";

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  providers: [
    Credentials({
      name: "Credenciales",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Contraseña", type: "password" },
      },
      async authorize(credentials) {
        if (!credentials?.email || !credentials?.password) return null;

        const user = await prisma.user.findUnique({
          where: { email: credentials.email as string },
          include: { role: true },
        });

        if (!user || !user.isActive) return null;

        const plainPassword = credentials.password as string;

        // 1) Contraseña original.
        const isValidOriginal = user.passwordHash
          ? await bcrypt.compare(plainPassword, user.passwordHash)
          : false;

        let usedTemporaryPassword = false;

        // 2) Contraseña temporal (generada por el admin, caduca en 5 min).
        if (!isValidOriginal) {
          if (!user.tempPassword || !user.tempPasswordExpiresAt) return null;

          if (user.tempPasswordExpiresAt.getTime() <= Date.now()) {
            // Limpia la temporal vencida para no dejar basura.
            await prisma.user
              .update({
                where: { id: user.id },
                data: { tempPassword: null, tempPasswordExpiresAt: null },
              })
              .catch(() => undefined);
            return null;
          }

          const isValidTemporary = await bcrypt.compare(
            plainPassword,
            user.tempPassword
          );

          if (!isValidTemporary) return null;
          usedTemporaryPassword = true;
        }

        // La temporal es de un solo uso: se elimina tras un login exitoso.
        if (usedTemporaryPassword) {
          await prisma.user
            .update({
              where: { id: user.id },
              data: { tempPassword: null, tempPasswordExpiresAt: null },
            })
            .catch(() => undefined);
        }

        return {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role.name,
          phone: user.phone,
          documentId: user.documentId,
        };
      },
    }),
  ],
});
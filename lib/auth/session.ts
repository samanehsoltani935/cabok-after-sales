import { cookies } from "next/headers";
import { prisma } from "@/lib/db/prisma";
import { AUTH_COOKIE } from "./policy";
import { sessionLifetime, signToken, verifyToken, type JwtPayload } from "./jwt";

export { getDashboardPath } from "./policy";

export const publicUser = {
  id: true, fullName: true, email: true, phone: true, role: true,
} as const;

export async function resolveSession(token?: string) {
  const claims = token && await verifyToken(token);
  if (!claims) return null;
  const user = await prisma.user.findUnique({
    where: { id: claims.userId },
    select: { ...publicUser, isActive: true, updatedAt: true },
  });
  if (!user?.isActive || user.role !== claims.role ||
      user.updatedAt.getTime() !== claims.version) return null;
  const { id, fullName, email, phone, role } = user;
  return { ...claims, fullName, user: { id, fullName, email, phone, role } };
}

export function getSession() {
  return resolveSession(cookies().get(AUTH_COOKIE)?.value);
}

export async function createSession(payload: JwtPayload) {
  const token = await signToken(payload);
  cookies().set(AUTH_COOKIE, token, {
    httpOnly: true, secure: process.env.NODE_ENV === "production",
    sameSite: "lax", path: "/", maxAge: sessionLifetime(),
  });
}

export async function logout() {
  try {
    const session = await getSession();
    // Invalidate all outstanding tokens without storing a token or adding a table.
    if (session) await prisma.user.updateMany({
      where: { id: session.userId, updatedAt: new Date(session.version) },
      data: { updatedAt: new Date(Math.max(Date.now(), session.version + 1)) },
    });
  } finally {
    cookies().delete(AUTH_COOKIE);
    cookies().delete("cabok_session");
  }
}

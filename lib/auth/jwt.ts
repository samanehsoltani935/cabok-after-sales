import { SignJWT, jwtVerify } from "jose";
import type { UserRole } from "@prisma/client";
import { roles } from "./policy";

export type JwtPayload = { userId: string; role: UserRole; version: number };
const issuer = "cabok";
const audience = "cabok-panel";

function secret() {
  const value = process.env.JWT_SECRET?.trim();
  if (!value || value.length < 32) throw new Error("Invalid session configuration");
  return new TextEncoder().encode(value);
}

export function sessionLifetime() {
  const match = /^(\d+)([smhd]?)$/.exec(process.env.JWT_EXPIRES_IN ?? "7d");
  if (!match) throw new Error("Invalid session duration");
  const units: Record<string, number> = { s: 1, m: 60, h: 3600, d: 86400 };
  const seconds = Number(match[1]) * units[match[2] || "s"];
  if (seconds < 1 || seconds > 30 * 86400) throw new Error("Invalid session duration");
  return seconds;
}

export function checkSessionConfig() {
  secret();
  sessionLifetime();
}

export function signToken({ userId, role, version }: JwtPayload) {
  return new SignJWT({ role, version })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(userId)
    .setIssuer(issuer)
    .setAudience(audience)
    .setIssuedAt()
    .setExpirationTime(Math.floor(Date.now() / 1000) + sessionLifetime())
    .sign(secret());
}

export async function verifyToken(token: string): Promise<JwtPayload | null> {
  try {
    const { payload } = await jwtVerify(token, secret(), {
      algorithms: ["HS256"], issuer, audience, requiredClaims: ["exp", "iat", "sub"],
      maxTokenAge: sessionLifetime(),
    });
    const { sub, role, version } = payload;
    if (!sub || typeof sub !== "string" || typeof version !== "number" ||
        !roles.some(value => value === role)) return null;
    return { userId: sub, role: role as UserRole, version };
  } catch {
    return null;
  }
}

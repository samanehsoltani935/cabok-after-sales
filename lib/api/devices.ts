import { Prisma, type UserRole } from "@prisma/client";
import type { NextRequest } from "next/server";
import type { z } from "zod";
import { getApiSession } from "@/lib/auth/api-session";
import type { JwtPayload } from "@/lib/auth/jwt";
import { apiError, requireRole } from "./helpers";

export class DeviceError extends Error {
  constructor(message: string, readonly status = 400) { super(message); }
}

export async function deviceBody<T>(req: NextRequest, schema: z.ZodType<T>): Promise<T> {
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    const message = parsed.error.issues[0]?.message;
    throw new DeviceError(message && /^[آ-ی]/.test(message) ? message : "اطلاعات ارسالی معتبر نیست.");
  }
  return parsed.data;
}

export function deviceRoute(roles: UserRole[],
  handler: (request: NextRequest, actor: JwtPayload) => Promise<Response>) {
  return async (request: NextRequest) => {
    try {
      const session = await getApiSession(request);
      const denied = requireRole(session, roles);
      if (denied) return denied;
      return await handler(request, session!);
    } catch (error) {
      if (error instanceof DeviceError) return apiError(error.message, error.status);
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === "P2002") return apiError("کد مدل یا شماره سریال تکراری است.", 409);
        if (error.code === "P2025") return apiError("رکورد پیدا نشد.", 404);
        if (error.code === "P2034") return apiError("اطلاعات تغییر کرد. دوباره تلاش کنید.", 409);
      }
      return apiError("عملیات دستگاه انجام نشد. دوباره تلاش کنید.", 500);
    }
  };
}

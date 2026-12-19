import type { NextRequest } from "next/server";
import type { UserRole } from "@prisma/client";
import type { z } from "zod";
import { getApiSession } from "@/lib/auth/api-session";
import type { JwtPayload } from "@/lib/auth/jwt";
import { apiError, requireRole } from "./helpers";

export class RequestError extends Error {
  constructor(message: string, readonly status = 400) { super(message); }
}

export function parse<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) {
    const message = result.error.issues[0]?.message;
    throw new RequestError(message && /^[آ-ی]/.test(message) ? message : "اطلاعات ارسالی معتبر نیست.");
  }
  return result.data;
}

export async function authorized(request: NextRequest, roles: UserRole[],
  operation: (session: JwtPayload) => Promise<Response>) {
  try {
    const actor = await getApiSession(request);
    const denied = requireRole(actor, roles);
    if (denied) return denied;
    return await operation(actor!);
  } catch (error) {
    if (error instanceof RequestError) return apiError(error.message, error.status);
    return apiError("عملیات انجام نشد. دوباره تلاش کنید.", 500);
  }
}

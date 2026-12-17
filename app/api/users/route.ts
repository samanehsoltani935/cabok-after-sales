import type { NextRequest } from "next/server";
import { z } from "zod";
import { apiError, apiSuccess, requireRole } from "@/lib/api/helpers";
import { getApiSession } from "@/lib/auth/api-session";
import { publicUser } from "@/lib/auth/session";
import { roles } from "@/lib/auth/policy";
import { prisma } from "@/lib/db/prisma";

const select = { ...publicUser, isActive: true };
const role = z.enum(roles);
const change = z.strictObject({
  id: z.string().min(1), role: role.optional(), isActive: z.boolean().optional(),
}).refine(value => value.role || value.isActive !== undefined);

export async function GET(request: NextRequest) {
  const session = await getApiSession(request);
  const denied = requireRole(session, ["MANAGER", "SUPPORT"]);
  if (denied) return denied;
  const filter = role.nullable().safeParse(request.nextUrl.searchParams.get("role"));
  if (!filter.success) return apiError("نقش نامعتبر است.");
  if (session?.role === "SUPPORT") {
    if (filter.data !== "TECHNICIAN") return apiError("دسترسی غیرمجاز است.", 403);
    return apiSuccess(await prisma.user.findMany({
      where: { role: "TECHNICIAN", isActive: true }, select: { id: true, fullName: true },
    }));
  }
  return apiSuccess(await prisma.user.findMany({
    where: filter.data ? { role: filter.data } : undefined,
    select, orderBy: { createdAt: "desc" },
  }));
}

export async function PUT(request: NextRequest) {
  const session = await getApiSession(request);
  const denied = requireRole(session, ["MANAGER"]);
  if (denied) return denied;
  const parsed = change.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return apiError("اطلاعات کاربر معتبر نیست.");
  const { id, ...data } = parsed.data;
  if (id === session?.userId) return apiError("تغییر حساب خودتان مجاز نیست.", 403);
  try {
    return apiSuccess(await prisma.user.update({
      where: { id }, select,
      data: { ...data, ...(data.role === "TECHNICIAN" && {
        technicianProfile: { upsert: { create: {}, update: {} } },
      }) },
    }));
  } catch {
    return apiError("تغییر حساب انجام نشد.", 409);
  }
}

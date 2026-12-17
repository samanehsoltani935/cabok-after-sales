import type { NextRequest } from "next/server";
import { getApiSession } from "@/lib/auth/api-session";
import { requestScope } from "@/lib/auth/request-access";
import { apiError, apiSuccess, unauthorized } from "@/lib/api/helpers";
import { prisma } from "@/lib/db/prisma";
import { messageSchema } from "@/lib/validations/schemas";

const select = {
  id: true, body: true, createdAt: true,
  sender: { select: { id: true, fullName: true, role: true } },
} as const;

export async function GET(request: NextRequest) {
  const session = await getApiSession(request);
  if (!session) return unauthorized();
  const requestId = request.nextUrl.searchParams.get("requestId");
  if (!requestId) return apiError("شناسه درخواست الزامی است.");
  return apiSuccess(await prisma.message.findMany({
    where: { requestId, request: requestScope(session) }, select, orderBy: { createdAt: "asc" },
  }));
}

export async function POST(request: NextRequest) {
  const session = await getApiSession(request);
  if (!session) return unauthorized();
  const parsed = messageSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return apiError("شناسه درخواست و متن پیام الزامی است.");
  const { requestId, body } = parsed.data;
  try {
    const result = await prisma.serviceRequest.update({
      where: { id: requestId, AND: requestScope(session) },
      data: { messages: { create: { senderId: session.userId, body } } },
      select: { id: true },
    });
    return apiSuccess(result, 201);
  } catch {
    return apiError("ارسال پیام ممکن نیست.", 404);
  }
}

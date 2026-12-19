import type { NextRequest } from "next/server";
import { apiError, unauthorized } from "@/lib/api/helpers";
import { getApiSession } from "@/lib/auth/api-session";
import { requestScope } from "@/lib/auth/request-access";
import { prisma } from "@/lib/db/prisma";
import { readAttachment } from "@/lib/services/upload.service";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest, { params }: { params: { name: string } }) {
  const session = await getApiSession(request);
  if (!session) return unauthorized();
  const scope = requestScope(session);
  const match = await prisma.attachment.findFirst({
    where: {
      ...(session.role === "CUSTOMER" && { serviceReportId: null }),
      fileUrl: "/uploads/attachments/" + params.name,
      OR: [{ request: scope }, { requestId: null, serviceReport: { request: scope } }],
    },
    select: { id: true, content: true },
  });
  if (!match) return apiError("فایل یافت نشد.", 404);
  try {
    return new Response(new Uint8Array(match.content ?? await readAttachment(params.name)), {
      headers: {
        "Content-Type": "application/octet-stream", "Content-Disposition": "attachment",
        "X-Content-Type-Options": "nosniff", "Cache-Control": "private, no-store",
      },
    });
  } catch {
    return apiError("فایل یافت نشد.", 404);
  }
}

import { requestScope } from "@/lib/auth/request-access";
import { NextRequest } from "next/server";
import { apiError, apiSuccess, requireRole } from "@/lib/api/helpers";
import { getApiSession } from "@/lib/auth/api-session";
import { saveUploadedFile } from "@/lib/services/upload.service";
import { prisma } from "@/lib/db/prisma";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const session = await getApiSession(request);
  const denied = requireRole(session, [
    "CUSTOMER",
    "TECHNICIAN",
    "MANAGER",
    "SUPPORT",
  ]);
  if (denied) return denied;

  const formData = await request.formData();
  const file = formData.get("file");
  const requestId = formData.get("requestId");
  const serviceReportId = formData.get("serviceReportId");

  if (!file || typeof file === "string" || !file.size || file.size > 10 * 1024 * 1024) {
    return apiError("فایل معتبر تا حجم ۱۰ مگابایت انتخاب کنید.");
  }
  if ((!requestId && !serviceReportId) || (requestId !== null && typeof requestId !== "string") ||
      (serviceReportId !== null && typeof serviceReportId !== "string")) {
    return apiError("شناسه درخواست معتبر نیست.");
  }
  const target = await prisma.serviceRequest.findFirst({
    where: {
      ...requestScope(session!), id: requestId || undefined,
      serviceReports: serviceReportId ? { some: { id: serviceReportId } } : undefined,
    },
    select: { id: true },
  });
  if (!target) return apiError("درخواست یافت نشد.", 404);

  try {
    const saved = await saveUploadedFile(file);
    const attachment = await prisma.attachment.create({
      data: {
        requestId: target.id,
        serviceReportId: serviceReportId || undefined,
        uploadedById: session!.userId,
        fileName: saved.fileName,
        fileUrl: saved.fileUrl,
        fileType: saved.fileType,
      },
    });
    return apiSuccess(attachment, 201);
  } catch (e) {
    return apiError("خطا در آپلود", 500);
  }
}

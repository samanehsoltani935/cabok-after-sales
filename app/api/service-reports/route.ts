import { authorized, parse } from "@/lib/api/requests";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
import { NextRequest } from "next/server";
import { apiSuccess, requireRole } from "@/lib/api/helpers";
import { getApiSession } from "@/lib/auth/api-session";
import { serviceReportSchema } from "@/lib/validations/schemas";
import { updateRequest } from "@/lib/services/request.service";
import { prisma } from "@/lib/db/prisma";


export async function GET(request: NextRequest) {
  const session = await getApiSession(request);
  const denied = requireRole(session, ["TECHNICIAN", "MANAGER"]);
  if (denied) return denied;

  const reports = await prisma.serviceReport.findMany({
    where: session!.role === "TECHNICIAN"
      ? { technicianId: session!.userId, request: { assignedTechnicianId: session!.userId } }
      : undefined,
    include: {
      request: { select: { id: true, trackingCode: true, device: { select: { model: true, serialNumber: true } }, customer: { select: { clinicName: true } } } },
      technician: { select: { fullName: true } },
      usedSpareParts: { include: { sparePart: true } },
    },
    orderBy: { createdAt: "desc" },
  });

  return apiSuccess(reports);
}

export async function POST(request: NextRequest) {
  return authorized(request, ["TECHNICIAN"], async actor => {
    const report = parse(serviceReportSchema, await request.json().catch(() => null));
    return apiSuccess(await updateRequest(report.requestId, actor, { kind: "report", report }), 201);
  });
}

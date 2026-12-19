import { createHash, randomUUID } from "node:crypto";
import { Prisma, RequestStatus, type RequestPriority, UserRole } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { requestScope } from "@/lib/auth/request-access";
import type { JwtPayload } from "@/lib/auth/jwt";
import { RequestError } from "@/lib/api/requests";
import { generateTrackingCode } from "@/lib/domain/tracking-code";
import { defaultSlaDue } from "@/lib/domain/sla";
import { transitions, terminal, isStaff } from "@/lib/domain/request-workflow";
import { REQUEST_PRIORITY_LABELS, REQUEST_STATUS_LABELS } from "@/lib/constants/labels";
import type { ServiceRequestInput, serviceReportSchema } from "@/lib/validations/schemas";
import type { z } from "zod";
import { notifyRequest } from "./notification.service";

type Tx = Prisma.TransactionClient;
const customer = { select: { userId: true } } as const;
const receipt = { id: true, trackingCode: true, createdAt: true } as const;
export type DocumentInput = { fileName: string; fileType: string; content: Buffer };

export async function createServiceRequest(userId: string, input: ServiceRequestInput, file?: DocumentInput) {
  const device = await prisma.device.findFirst({
    where: { id: input.deviceId, customer: { userId },
      OR: [{ registration: null }, { registration: { status: "APPROVED" } }] },
    select: { customerId: true },
  });
  if (!device) throw new RequestError("دستگاه تأییدشده برای این حساب پیدا نشد.");
  const { customerId } = device;
  const submissionHash = createHash("sha256").update(JSON.stringify([input, file?.fileName, file?.fileType]))
    .update(file?.content ?? "").digest("hex");
  // A unique customer/key constraint serializes identical simultaneous submissions.
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      return await prisma.$transaction(async tx => {
        const createdAt = new Date();
        const request = await tx.serviceRequest.create({
          data: {
            ...input, customerId, submissionHash, createdAt, trackingCode: generateTrackingCode(),
            requestedPriority: input.priority, slaDueAt: defaultSlaDue(input.priority, createdAt),
            status: "NEW",
            statusHistory: { create: { changedById: userId, newStatus: "NEW", isInternal: false, note: "درخواست ثبت شد" } },
            attachments: file ? { create: { ...file, uploadedById: userId,
              fileUrl: "/uploads/attachments/" + randomUUID() } } : undefined,
          },
          select: { ...receipt, customer, assignedTechnicianId: true },
        });
        await notifyRequest(tx, request, "درخواست خدمات جدید");
        const { id, trackingCode, createdAt: time } = request;
        return { id, trackingCode, createdAt: time, replay: false };
      });
    } catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") throw error;
      const prior = await prisma.serviceRequest.findUnique({
        where: { customerId_submissionKey: { customerId, submissionKey: input.submissionKey } },
        select: { ...receipt, submissionHash: true },
      });
      if (prior) {
        if (submissionHash !== prior.submissionHash) throw new RequestError("این فرم قبلاً ثبت شده است. فهرست درخواست‌ها را بررسی کنید.", 409);
        const { id, trackingCode, createdAt } = prior;
        return { id, trackingCode, createdAt, replay: true };
      }
      // A tracking-code collision rolls back the complete transaction. Retry with a fresh code.
    }
  }
  throw new RequestError("تولید کد رهگیری ممکن نشد. دوباره تلاش کنید.", 503);
}

type Change =
  | { kind: "assign"; technicianId: string; note?: string }
  | { kind: "status"; status: RequestStatus; note?: string }
  | { kind: "followup"; priority?: RequestPriority; note?: string }
  | { kind: "report"; report: z.infer<typeof serviceReportSchema> };

export function updateRequest(id: string, actor: JwtPayload, change: Change) {
  const staff = isStaff(actor.role);
  if ((!staff && actor.role !== "TECHNICIAN") || (!staff && ["assign", "followup"].includes(change.kind)) ||
      (change.kind === "report" && actor.role !== "TECHNICIAN")) {
    throw new RequestError("دسترسی غیرمجاز است.", 403);
  }
  return prisma.$transaction(async tx => {
    // Re-read status and owner after acquiring a row lock. Assignment, completion and
    // history must agree even if another reviewer acts at the same time.
    await tx.$queryRaw`SELECT id FROM "ServiceRequest" WHERE id = ${id} FOR UPDATE`;
    const current = await tx.serviceRequest.findFirst({
      where: { id, ...requestScope(actor) },
      include: { customer, assignedTechnician: { select: { fullName: true } } },
    });
    if (!current) throw new RequestError("درخواست پیدا نشد.", 404);
    const oldStatus = current.status;
    if (terminal.includes(oldStatus) && !(change.kind === "status" && change.status === "CLOSED" && oldStatus === "COMPLETED")) {
      throw new RequestError("درخواست نهایی شده است.", 409);
    }
    const data: Prisma.ServiceRequestUncheckedUpdateInput = {};
    let next = oldStatus;
    let note: string;
    let isInternal = false;
    let reportId: string | undefined;
    switch (change.kind) {
      case "assign": {
        if (current.assignedTechnicianId === change.technicianId) throw new RequestError("این کارشناس قبلاً تعیین شده است.", 409);
        const tech = await tx.user.findFirst({
          where: { id: change.technicianId, isActive: true, role: "TECHNICIAN" },
          select: { id: true, fullName: true },
        });
        if (!tech) throw new RequestError("تکنسین فعال پیدا نشد.");
        data.assignedTechnicianId = tech.id;
        next = "TECHNICIAN_ASSIGNED";
        note = ["ارجاع از " + (current.assignedTechnician?.fullName ?? "بدون کارشناس") + " به " + tech.fullName, change.note].filter(Boolean).join(" · ");
        isInternal = true;
        break;
      }
      case "status":
        if (!transitions(oldStatus, actor.role, !!current.assignedTechnicianId).includes(change.status)) {
          throw new RequestError("این تغییر وضعیت مجاز نیست.", 409);
        }
        next = change.status;
        if (["CANCELLED", "REJECTED", "NEED_MORE_INFO"].includes(next) && !change.note) {
          throw new RequestError("دلیل یا اطلاعات مورد نیاز را برای مشتری بنویسید.");
        }
        note = change.note ?? REQUEST_STATUS_LABELS[next];
        break;
      case "followup": {
        const priority = change.priority;
        const summary = priority ? "اولویت: " + REQUEST_PRIORITY_LABELS[current.priority] + " ← " + REQUEST_PRIORITY_LABELS[priority] : "";
        note = [summary, change.note].filter(Boolean).join(" · ");
        if (!note) throw new RequestError("یادداشت یا اولویت الزامی است.");
        if (priority) {
          data.requestedPriority = current.requestedPriority ?? current.priority;
          data.priority = priority;
          data.slaDueAt = defaultSlaDue(priority, current.createdAt);
        }
        isInternal = true;
        break;
      }
      case "report": {
        if (oldStatus !== "IN_PROGRESS") throw new RequestError("گزارش نهایی فقط در وضعیت در حال انجام مجاز است.", 409);
        const { actionsDone, technicalNotes, spareParts } = change.report;
        const report = await tx.serviceReport.create({
          data: { requestId: id, technicianId: actor.userId, actionsDone, technicalNotes, finalStatus: "COMPLETED" },
          select: { id: true },
        });
        reportId = report.id;
        for (const part of spareParts ?? []) {
          const used = await tx.sparePart.updateMany({
            where: { id: part.sparePartId, stockQuantity: { gte: part.quantity } },
            data: { stockQuantity: { decrement: part.quantity } },
          });
          if (!used.count) throw new RequestError("موجودی قطعه کافی نیست.", 409);
          await tx.usedSparePart.create({ data: { serviceReportId: report.id, ...part } });
        }
        note = "نتیجه خدمات در گزارش فنی ثبت شد.";
        next = "COMPLETED";
        break;
      }
    }
    const updated = await tx.serviceRequest.update({
      where: { id }, data: { ...data, status: next },
      select: { id: true, status: true, trackingCode: true, assignedTechnicianId: true, customer },
    });
    await tx.requestStatusHistory.create({
      data: { requestId: id, changedById: actor.userId, oldStatus, newStatus: next, note, isInternal,
        previousTechnicianId: current.assignedTechnicianId, technicianId: updated.assignedTechnicianId },
    });
    if (change.kind !== "followup") {
      const assign = change.kind === "assign";
      await notifyRequest(tx, updated, assign ? "تغییر کارشناس درخواست" : REQUEST_STATUS_LABELS[next],
        assign ? "ASSIGNMENT" : "STATUS_CHANGE", current.assignedTechnicianId);
    }
    return { id: reportId ?? id, status: next };
  });
}

export function technicians(includeInactive = false) {
  return prisma.user.findMany({ where: { role: "TECHNICIAN", isActive: includeInactive ? undefined : true },
    select: { id: true, fullName: true, isActive: true }, orderBy: { fullName: "asc" } });
}

export async function getRequestById(id: string, actor: JwtPayload) {
  const personal = actor.role === "CUSTOMER";
  const request = await prisma.serviceRequest.findFirst({
    where: { id, ...requestScope(actor) },
    include: {
      device: { select: { model: true, serialNumber: true, warrantyStartDate: true, warrantyEndDate: true,
        catalogModel: { select: { name: true, code: true } } } },
      customer: { select: { userId: true, clinicName: true, user: { select: { fullName: true } } } },
      assignedTechnician: { select: { id: true, fullName: true } },
      statusHistory: {
        orderBy: { createdAt: "desc" },
        include: { changedBy: { select: { fullName: true, role: true } } },
      },
      serviceReports: {
        select: {
          id: true, createdAt: true, actionsDone: true, technicalNotes: !personal,
          technician: { select: { fullName: true } },
          usedSpareParts: { select: { quantity: true, sparePart: { select: { name: true } } } },
        },
      },
      attachments: { where: { serviceReportId: null }, select: { id: true, fileName: true, fileUrl: true } },
      messages: {
        orderBy: { createdAt: "asc" },
        include: { sender: { select: { id: true, fullName: true, role: true } } },
      },
    },
  });
  if (!request) return null;
  const { submissionKey, submissionHash, statusHistory, ...safe } = request;
  return { ...safe,
    serviceReports: request.serviceReports.map(r => ({ ...r, technicalNotes: personal ? null : r.technicalNotes })),
    statusHistory: statusHistory
      .filter(h => !personal || !h.isInternal || h.oldStatus !== h.newStatus)
      .map(h => ({
        id: h.id, oldStatus: h.oldStatus, newStatus: h.newStatus, createdAt: h.createdAt,
        note: personal && h.isInternal ? null : h.note, isInternal: !personal && h.isInternal,
        changedBy: personal ? { fullName: "", role: h.changedBy.role } : h.changedBy,
      })),
  };
}

export type Filters = {
  status?: RequestStatus; priority?: RequestPriority; technician?: string;
  from?: string; to?: string; q?: string; overdue?: string;
};

export function listRequests(actor: JwtPayload, filters: Filters) {
  const search = filters.q?.trim();
  const contains = { contains: search, mode: "insensitive" as const };
  const filter: Prisma.ServiceRequestWhereInput = {
    ...requestScope(actor),
    status: filters.status,
    priority: filters.priority,
    createdAt: {
      gte: filters.from ? new Date(filters.from + "T00:00:00+03:30") : undefined,
      lte: filters.to ? new Date(filters.to + "T23:59:59.999+03:30") : undefined,
    },
    AND: filters.overdue === "1" ? { status: { notIn: terminal }, slaDueAt: { lt: new Date() } } : undefined,
    OR: search ? [
      { trackingCode: contains }, { title: contains }, { clinicName: contains }, { customerName: contains },
      { customer: { clinicName: contains } }, { customer: { user: { fullName: contains } } },
      { device: { serialNumber: contains } }, { device: { model: contains } },
      { device: { catalogModel: { name: contains } } }, { device: { catalogModel: { code: contains } } },
    ] : undefined,
  };
  if (isStaff(actor.role) && filters.technician) {
    filter.assignedTechnicianId = filters.technician === "none" ? null : filters.technician;
  }
  return prisma.serviceRequest.findMany({
    where: filter,
    select: {
      id: true, trackingCode: true, title: true, status: true, priority: true, serviceType: true,
      clinicName: true, createdAt: true, slaDueAt: true,
      device: { select: { model: true, serialNumber: true, catalogModel: { select: { name: true } } } },
      customer: { select: { clinicName: true } }, assignedTechnician: { select: { fullName: true } },
    },
    orderBy: { createdAt: "desc" },
  });
}

export async function getManagerKpis() {
  const warrantyDay = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Tehran", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(new Date());
  const [
    total,
    newCount,
    active,
    completed,
    requests,
    reports,
    warrantyRequests,
    technicians,
  ] = await Promise.all([
    prisma.serviceRequest.count(),
    prisma.serviceRequest.count({ where: { status: RequestStatus.NEW } }),
    prisma.serviceRequest.count({
      where: {
        status: {
          notIn: terminal,
        },
      },
    }),
    prisma.serviceRequest.count({
      where: { status: { in: [RequestStatus.COMPLETED, RequestStatus.CLOSED] } },
    }),
    prisma.serviceRequest.findMany({
      select: { createdAt: true, statusHistory: { orderBy: { createdAt: "asc" },
        select: { oldStatus: true, newStatus: true, createdAt: true } } },
    }),
    prisma.serviceReport.findMany({ select: { usedSpareParts: { select: { quantity: true } } } }),
    prisma.serviceRequest.count({
      where: { device: { warrantyEndDate: { lt: new Date(warrantyDay) } } },
    }),
    prisma.user.findMany({
      where: { role: UserRole.TECHNICIAN, isActive: true },
      select: { id: true, fullName: true,
        assignedRequests: {
          select: { id: true }, where: { status: { in: ["COMPLETED", "CLOSED"] } },
        },
      },
    }),
  ]);

  let totalResponseHours = 0;
  let responseCount = 0;
  let totalRepairHours = 0;
  let repairCount = 0;

  for (const req of requests) {
    const firstChange = req.statusHistory.find(
      (h) => h.newStatus !== RequestStatus.NEW && h.oldStatus !== h.newStatus
    );
    if (firstChange) {
      totalResponseHours +=
        (firstChange.createdAt.getTime() - req.createdAt.getTime()) /
        (1000 * 60 * 60);
      responseCount++;
    }
    const completedHistory = req.statusHistory.find(
      (h) => h.newStatus === RequestStatus.COMPLETED
    );
    if (completedHistory) {
      totalRepairHours +=
        (completedHistory.createdAt.getTime() - req.createdAt.getTime()) /
        (1000 * 60 * 60);
      repairCount++;
    }
  }

  const consumedParts = reports.reduce(
    (sum, r) =>
      sum + r.usedSpareParts.reduce((s, p) => s + p.quantity, 0),
    0
  );

  return {
    totalRequests: total,
    newRequests: newCount,
    activeRequests: active,
    completedRequests: completed,
    averageResponseTimeHours: responseCount
      ? Math.round(totalResponseHours / responseCount)
      : 0,
    mttrHours: repairCount ? Math.round(totalRepairHours / repairCount) : 0,
    warrantyRequests,
    consumedSpareParts: consumedParts,
    activeTechnicians: technicians.length,
    technicianPerformance: technicians.map((t) => ({
      id: t.id,
      name: t.fullName,
      completed: t.assignedRequests.length,
    })),
  };
}

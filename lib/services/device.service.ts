import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { DeviceError } from "@/lib/api/devices";
import { coverage, warrantyDates } from "@/lib/domain/device-warranty";
import type { Claim, Assignment, Review } from "@/lib/validations/devices";

type Tx = Prisma.TransactionClient;

export const modelFields = {
  id: true, name: true, code: true, image: true, warrantyMonths: true, isActive: true,
} as const;

export function catalog(includeInactive = false) {
  return prisma.deviceModel.findMany({
    where: includeInactive ? {} : { isActive: true },
    orderBy: { name: "asc" }, select: modelFields,
  });
}

export function customerDevices(userId: string) {
  return prisma.device.findMany({
    where: { customer: { userId } }, orderBy: { createdAt: "desc" },
    select: {
      id: true, model: true, serialNumber: true, branch: true,
      purchaseDate: true, installationDate: true, warrantyStartDate: true, warrantyEndDate: true,
      catalogModel: { select: { name: true, code: true, image: true } },
    },
  });
}

export function customerDevice(id: string, userId: string) {
  return prisma.device.findFirst({
    where: { id, customer: { userId } },
    include: {
      catalogModel: { select: { name: true, code: true, image: true } },
      requests: {
        where: { customer: { userId } }, orderBy: { createdAt: "desc" },
        select: {
          id: true, createdAt: true, title: true, status: true, trackingCode: true,
          serviceReports: { select: { id: true, actionsDone: true, createdAt: true } },
        },
      },
    },
  });
}

export const customerClaims = (userId: string) => prisma.deviceRegistration.findMany({
  where: { customer: { userId } }, orderBy: { createdAt: "desc" },
  select: {
    id: true, serialNumber: true, branch: true, status: true, createdAt: true,
    deviceId: true, rejectionReason: true, reviewedAt: true,
    model: { select: { name: true, code: true } },
  },
});

async function activeModel(tx: Tx, modelId: string) {
  const model = await tx.deviceModel.findFirst({
    where: { id: modelId, isActive: true }, select: { name: true, warrantyMonths: true },
  });
  if (!model) throw new DeviceError("مدل انتخاب‌شده فعال نیست.", 409);
  return model;
}

async function owner(tx: Tx, where: { id: string } | { userId: string }) {
  const profile = await tx.customerProfile.findFirst({
    where: { ...where, user: { role: "CUSTOMER", isActive: true } }, select: { id: true },
  });
  if (!profile) throw new DeviceError("پروفایل مشتری فعال یافت نشد.", 404);
  return profile.id;
}

// Serialize writes spanning two tables, without locking unrelated serials.
// Under READ COMMITTED the next statement sees the preceding holder's commit.
async function reserve(tx: Tx, serial: string, claimId?: string) {
  await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${serial}, 0))`;
  const existing = await tx.$queryRaw<{ id: string }[]>`
    SELECT id FROM "Device" WHERE cabok_serial("serialNumber") = ${serial} LIMIT 1`;
  const pending = await tx.deviceRegistration.findFirst({
    where: { serialNumber: serial, status: "PENDING" }, select: { id: true },
  });
  if (existing.length || (pending && pending.id !== claimId)) {
    throw new DeviceError("این شماره سریال قبلاً ثبت شده یا در حال بررسی است.", 409);
  }
}

export function submitClaim(userId: string, input: Claim) {
  return prisma.$transaction(async tx => {
    await reserve(tx, input.serialNumber);
    const customerId = await owner(tx, { userId });
    await activeModel(tx, input.modelId);
    return tx.deviceRegistration.create({
      data: { ...input, customerId }, select: { id: true, status: true },
    });
  }, { isolationLevel: "ReadCommitted" });
}

async function issue(tx: Tx, input: Assignment) {
  const { customerId, modelId, branch, serialNumber } = input;
  await owner(tx, { id: customerId });
  const model = await activeModel(tx, modelId);
  const dates = warrantyDates(input, model.warrantyMonths);
  if (!dates) throw new DeviceError("ترتیب تاریخ خرید، نصب و گارانتی صحیح نیست.");
  const status = coverage(dates);
  return tx.device.create({
    data: {
      customerId, modelId, model: model.name, serialNumber, branch, ...dates,
      warrantyStatus: status === "FUTURE" || status === "UNKNOWN" ? "ACTIVE" : status,
    },
    select: { id: true, serialNumber: true, warrantyStartDate: true, warrantyEndDate: true },
  });
}

export function assignDevice(input: Assignment) {
  return prisma.$transaction(async tx => {
    await reserve(tx, input.serialNumber);
    return issue(tx, input);
  }, { isolationLevel: "ReadCommitted" });
}

export function reviewClaim(managerId: string, input: Review) {
  return prisma.$transaction(async tx => {
    const claim = await tx.deviceRegistration.findUnique({ where: { id: input.id } });
    if (!claim) throw new DeviceError("درخواست پیدا نشد.", 404);
    if (claim.status !== "PENDING") throw new DeviceError("درخواست قبلاً بررسی شده است.", 409);
    let deviceId: string | undefined;
    if (input.decision === "APPROVED") {
      await reserve(tx, claim.serialNumber, claim.id);
      const device = await issue(tx, {
        ...input, customerId: claim.customerId, modelId: claim.modelId,
        serialNumber: claim.serialNumber, branch: claim.branch ?? undefined,
      });
      deviceId = device.id;
    }
    const result = await tx.deviceRegistration.updateMany({
      where: { id: claim.id, status: "PENDING" },
      data: {
        status: input.decision, reviewedById: managerId, reviewedAt: new Date(), deviceId,
        rejectionReason: input.decision === "REJECTED" ? input.rejectionReason : null,
      },
    });
    if (!result.count) throw new DeviceError("درخواست قبلاً بررسی شده است.", 409);
    return { status: input.decision, deviceId };
  }, { isolationLevel: "ReadCommitted" });
}

// An explicit mapping avoids inferring ownership or model identity from free text.
export function linkLegacyModel(deviceId: string, modelId: string) {
  return prisma.$transaction(async tx => {
    await activeModel(tx, modelId);
    const result = await tx.device.updateMany({
      where: { id: deviceId, modelId: null }, data: { modelId },
    });
    if (!result.count) throw new DeviceError("دستگاه پیدا نشد یا قبلاً به مدل متصل شده است.", 409);
    return { deviceId, modelId };
  });
}

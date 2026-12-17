import { checkSessionConfig } from "@/lib/auth/jwt";
import { prisma } from "@/lib/db/prisma";
import { hashPassword, isLegacy, verifyPassword } from "@/lib/auth/password";
import { createSession, publicUser } from "@/lib/auth/session";
import { normalizePhone, type RegisterInput, type profileSchema } from "@/lib/validations/schemas";
import type { z } from "zod";

export class DuplicateContact extends Error {}

function phoneVariants(phone: string) {
  const local = normalizePhone(phone);
  const variants = [phone, local];
  if (local.startsWith("0")) variants.push("+98" + local.slice(1), "0098" + local.slice(1));
  return Array.from(new Set(variants.flatMap(number => [number,
    number.replace(/\d/g, d => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]),
    number.replace(/\d/g, d => "٠١٢٣٤٥٦٧٨٩"[Number(d)]),
  ])));
}

export async function loginUser(identifier: string, password: string) {
  checkSessionConfig();
  const matches = await prisma.user.findMany({
    where: identifier.includes("@")
      ? { email: { equals: identifier, mode: "insensitive" } }
      : { phone: { in: phoneVariants(identifier) } },
    take: 2,
    select: { ...publicUser, passwordHash: true, isActive: true, updatedAt: true },
  });
  // Phone is not unique in the current schema. Never pick an arbitrary account.
  const user = matches.length === 1 ? matches[0] : null;
  // A fast rejection would reveal which identifiers already use bcrypt.
  if (!user?.isActive) {
    await hashPassword(password);
    return null;
  }
  if (!await verifyPassword(password, user.passwordHash)) {
    if (isLegacy(user.passwordHash)) await hashPassword(password);
    return null;
  }

  let updatedAt = user.updatedAt;
  if (isLegacy(user.passwordHash)) {
    const upgraded = await prisma.user.update({
      where: { id: user.id, updatedAt, isActive: true, passwordHash: user.passwordHash },
      data: { passwordHash: await hashPassword(password) },
      select: { updatedAt: true },
    });
    updatedAt = upgraded.updatedAt;
  }
  const { id, fullName, email, phone, role } = user;
  await createSession({ userId: id, role, version: updatedAt.getTime() });
  return { id, fullName, email, phone, role };
}

export async function registerCustomer(input: RegisterInput) {
  checkSessionConfig();
  const { fullName, email, phone, clinicName, clinicAddress, nationalCodeOrCompanyId } = input;
  const passwordHash = await hashPassword(input.password);
  return prisma.$transaction(async tx => {
    const taken = await tx.user.findFirst({
      where: { OR: [{ email: { equals: email, mode: "insensitive" } }, { phone: { in: phoneVariants(phone) } }] },
      select: { id: true },
    });
    if (taken) throw new DuplicateContact();
    return tx.user.create({
      data: {
        fullName, email, phone, passwordHash, role: "CUSTOMER",
        customerProfile: { create: { clinicName, clinicAddress, nationalCodeOrCompanyId } },
      },
      select: publicUser,
    });
  }, { isolationLevel: "Serializable" });
}

export async function saveProfile(id: string, input: z.infer<typeof profileSchema>) {
  const { fullName, phone, clinicName, clinicAddress } = input;
  const profile = { clinicName, clinicAddress };
  return prisma.$transaction(async tx => {
    const taken = await tx.user.findFirst({
      where: { id: { not: id }, phone: { in: phoneVariants(phone) } },
      select: { id: true },
    });
    if (taken) throw new DuplicateContact();
    return tx.user.update({
      where: { id, isActive: true, role: "CUSTOMER" },
      data: { fullName, phone, customerProfile: { upsert: { create: profile, update: profile } } },
      select: { updatedAt: true },
    });
  }, { isolationLevel: "Serializable" });
}

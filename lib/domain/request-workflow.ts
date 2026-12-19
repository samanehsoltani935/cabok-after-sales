import type { RequestStatus, UserRole } from "@prisma/client";

export const serviceTypes = {
  INSTALL: "نصب و راه‌اندازی", REPAIR: "تعمیر دستگاه", MAINTENANCE: "سرویس دوره‌ای",
  SUPPORT: "پشتیبانی فنی", TRAINING: "آموزش کاربری", PARTS: "درخواست قطعات یدکی", OTHER: "سایر موارد",
} as const;

export function serviceLabel(type: string | null) {
  return type && Object.hasOwn(serviceTypes, type)
    ? serviceTypes[type as keyof typeof serviceTypes] : "ثبت نشده";
}

export const terminal: RequestStatus[] = ["COMPLETED", "CLOSED", "REJECTED", "CANCELLED"];
export const isStaff = (role: UserRole) => role === "MANAGER" || role === "SUPPORT";

const flow: Record<RequestStatus, RequestStatus[]> = {
  NEW: ["IN_REVIEW", "NEED_MORE_INFO", "REJECTED"],
  IN_REVIEW: ["NEED_MORE_INFO", "WAITING_FOR_PART", "REJECTED"],
  TECHNICIAN_ASSIGNED: ["IN_PROGRESS", "NEED_MORE_INFO", "WAITING_FOR_PART"],
  IN_PROGRESS: ["NEED_MORE_INFO", "WAITING_FOR_PART"],
  NEED_MORE_INFO: ["IN_REVIEW", "IN_PROGRESS"],
  WAITING_FOR_PART: ["IN_REVIEW", "IN_PROGRESS", "NEED_MORE_INFO"],
  COMPLETED: ["CLOSED"], CLOSED: [], CANCELLED: [], REJECTED: [],
};

// Assignment and completion are separate operations with additional preconditions.
export function transitions(current: RequestStatus, role: UserRole, assigned: boolean) {
  if (role === "CUSTOMER" || (role === "TECHNICIAN" && (!assigned || terminal.includes(current)))) return [];
  const allowed = flow[current].filter(next => {
    if (next === "IN_PROGRESS" && !assigned) return false;
    if (next === "IN_REVIEW" && assigned) return false;
    if (role === "TECHNICIAN" && ["IN_REVIEW", "REJECTED", "CLOSED"].includes(next)) return false;
    return true;
  });
  if (isStaff(role) && !terminal.includes(current)) allowed.push("CANCELLED");
  return allowed;
}

export function faTime(value: Date | string | null) {
  return value ? new Date(value).toLocaleString("fa-IR", {
    timeZone: "Asia/Tehran", dateStyle: "short", timeStyle: "short",
  }) : "تعیین نشده";
}

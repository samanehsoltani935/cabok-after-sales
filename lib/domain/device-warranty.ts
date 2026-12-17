import type { Assignment } from "@/lib/validations/devices";

export type DeviceDates = Pick<Assignment, "purchaseDate" | "installationDate" |
  "warrantyStartDate" | "warrantyEndDate">;

export function warrantyEnd(start: string, months: number) {
  const end = new Date(start);
  const day = end.getUTCDate();
  end.setUTCMonth(end.getUTCMonth() + months, 1);
  const last = new Date(end);
  last.setUTCMonth(last.getUTCMonth() + 1, 0);
  end.setUTCDate(Math.min(day, last.getUTCDate()));
  return end.toISOString().slice(0, 10);
}

export function warrantyDates(input: DeviceDates, months: number) {
  const start = input.warrantyStartDate ?? input.installationDate ?? input.purchaseDate;
  const end = input.warrantyEndDate ?? warrantyEnd(start, months);
  if ((input.installationDate && input.installationDate < input.purchaseDate) ||
      start < input.purchaseDate || end < start) return null;
  return {
    purchaseDate: new Date(input.purchaseDate),
    installationDate: input.installationDate ? new Date(input.installationDate) : null,
    warrantyStartDate: new Date(start), warrantyEndDate: new Date(end),
  };
}

export const faDate = (date: Date | null) =>
  date?.toLocaleDateString("fa-IR", { timeZone: "UTC" }) ?? "—";

export function coverage(device: { warrantyStartDate: Date | null; warrantyEndDate: Date | null },
  now = new Date()) {
  const today = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Tehran", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(now);
  const end = device.warrantyEndDate?.toISOString().slice(0, 10);
  if (!end) return "UNKNOWN";
  if (device.warrantyStartDate && device.warrantyStartDate.toISOString().slice(0, 10) > today) return "FUTURE";
  const days = (Date.parse(end) - Date.parse(today)) / 86400000;
  return days < 0 ? "EXPIRED" : days <= 30 ? "EXPIRING_SOON" : "ACTIVE";
}

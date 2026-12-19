import { describe, expect, it } from "vitest";
import { RequestStatus } from "@prisma/client";
import { transitions, serviceTypes, terminal } from "@/lib/domain/request-workflow";
import { defaultSlaDue } from "@/lib/domain/sla";
import { serviceRequestSchema, serviceReportSchema, statusChangeSchema } from "@/lib/validations/schemas";
import { filtersSchema } from "@/lib/validations/request-filters";
import { randomUUID } from "node:crypto";

describe("request lifecycle", () => {
  it.each(Object.values(RequestStatus))("guards direct transitions from %s", status => {
    expect(transitions(status, "CUSTOMER", true)).toEqual([]);
    for (const role of ["MANAGER", "SUPPORT", "TECHNICIAN"] as const) {
      const allowed = transitions(status, role, true);
      expect(allowed).not.toContain("COMPLETED");
      expect(allowed).not.toContain("TECHNICIAN_ASSIGNED");
      expect(allowed).not.toContain(status);
      if (terminal.includes(status) && status !== "COMPLETED") expect(allowed).toEqual([]);
    }
  });
  it("allows review and cancellation only to staff", () => {
    for (const role of ["SUPPORT", "MANAGER"] as const) {
      expect(transitions("NEW", role, false)).toEqual(expect.arrayContaining(["IN_REVIEW", "CANCELLED"]));
      expect(transitions("COMPLETED", role, true)).toEqual(["CLOSED"]);
    }
    expect(transitions("IN_PROGRESS", "TECHNICIAN", true)).not.toContain("CANCELLED");
    expect(transitions("TECHNICIAN_ASSIGNED", "TECHNICIAN", false)).toEqual([]);
  });
  it("enforces assignment and return paths for paused requests", () => {
    expect(transitions("TECHNICIAN_ASSIGNED", "TECHNICIAN", true)).toContain("IN_PROGRESS");
    expect(transitions("IN_PROGRESS", "TECHNICIAN", true)).toContain("NEED_MORE_INFO");
    expect(transitions("NEED_MORE_INFO", "SUPPORT", false)).toContain("IN_REVIEW");
    expect(transitions("WAITING_FOR_PART", "TECHNICIAN", true)).toContain("IN_PROGRESS");
    expect(transitions("WAITING_FOR_PART", "MANAGER", false)).not.toContain("IN_PROGRESS");
    expect(statusChangeSchema.safeParse({ status: "NOT_A_STATE" }).success).toBe(false);
  });
  it.each([["URGENT", 8], ["HIGH", 24], ["MEDIUM", 48], ["LOW", 72]] as const)(
    "derives %s deadline from submission time", (priority, hours) => {
      const start = new Date("2026-03-03T22:43:00Z");
      expect(defaultSlaDue(priority, start).getTime() - start.getTime()).toBe(hours * 3600000);
    });
  it("rejects empty or nominal results and unsupported final statuses", () => {
    const report = { requestId: "test", finalStatus: "COMPLETED", actionsDone: "تست عملکرد انجام شد" };
    expect(serviceReportSchema.safeParse(report).success).toBe(true);
    for (const actionsDone of ["", "  ", "111111111111", ".............", "تست تست تست تست"]) {
      expect(serviceReportSchema.safeParse({ ...report, actionsDone }).success).toBe(false);
    }
    expect(serviceReportSchema.safeParse({ ...report, finalStatus: "CLOSED" }).success).toBe(false);
  });
  it("allows only defined service types and rejects injected ownership", () => {
    const body = { submissionKey: randomUUID(), deviceId: "id", title: "Test", clinicName: "Clinic",
      customerName: "Test Owner", clinicAddress: "Sample address", phoneNumber: "۰۹۱۰۰۰۰۰۰۰۰",
      problemDescription: "Synthetic description", priority: "HIGH", serviceType: "REPAIR" };
    for (const serviceType of Object.keys(serviceTypes)) {
      expect(serviceRequestSchema.parse({ ...body, serviceType }).phoneNumber).toBe("09100000000");
    }
    for (const update of [{ customerId: "other" }, { serviceType: "unknown" }, { submissionKey: "" }, { status: "CLOSED" }]) {
      expect(serviceRequestSchema.safeParse({ ...body, ...update }).success).toBe(false);
    }
  });
  it("normalizes serial digits and validates filter boundaries", () => {
    expect(filtersSchema.parse({ q: "KB-۱۲۳" }).q).toBe("KB-123");
    expect(filtersSchema.safeParse({ from: "2026-01-02", to: "2026-01-01" }).success).toBe(false);
    expect(filtersSchema.safeParse({ status: "INVALID" }).success).toBe(false);
  });
});

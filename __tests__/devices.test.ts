import { describe, expect, it } from "vitest";
import { coverage, warrantyDates, warrantyEnd } from "@/lib/domain/device-warranty";
import { assignInput, catalogInput, catalogUpdate, claimInput, reviewInput } from "@/lib/validations/devices";

const claim = { modelId: "demo", serialNumber: " kb-۱۲٣ " };
const model = { name: "مدل تست", code: "ab-۲", warrantyMonths: 18 };
const purchaseDate = "2024-01-31";

describe("catalog and claims", () => {
  it("normalizes model codes and mixed Persian, Arabic and Latin serials", () => {
    expect(catalogInput.parse(model).code).toBe("AB-2");
    expect(claimInput.parse(claim).serialNumber).toBe("KB-123");
  });
  it("accepts independent activation changes", () => {
    expect(catalogUpdate.safeParse({ id: "m", isActive: false }).success).toBe(true);
    expect(catalogUpdate.safeParse({ id: "m", ...model }).success).toBe(true);
  });
  it.each([0, -1, 1.5, 601])("rejects invalid warranty months %s", warrantyMonths => {
    expect(catalogInput.safeParse({ ...model, warrantyMonths }).success).toBe(false);
  });
  it("rejects markup and external URLs as images", () => {
    for (const image of ["data:image/svg+xml,<svg/>", "https://example.invalid/a.jpg"]) {
      expect(catalogInput.safeParse({ ...model, image }).success).toBe(false);
    }
  });
  it("does not accept manager fields on customer requests", () => {
    for (const property of ["status", "reviewedById", "customerId", "warrantyEndDate", "deviceId"]) {
      expect(claimInput.safeParse({ ...claim, [property]: "other" }).success).toBe(false);
    }
    expect(claimInput.safeParse({ ...claim, serialNumber: " " }).success).toBe(false);
  });
  it("requires a real purchase date or a rejection reason", () => {
    expect(reviewInput.safeParse({ id: "id", decision: "APPROVED" }).success).toBe(false);
    expect(reviewInput.safeParse({ id: "id", decision: "REJECTED", rejectionReason: " " }).success).toBe(false);
    expect(assignInput.safeParse({ ...claim, customerId: "p", purchaseDate: "2026-02-29" }).success).toBe(false);
  });
});

describe("calendar warranty calculation", () => {
  it("handles leap years and month boundaries", () => {
    expect(warrantyEnd(purchaseDate, 1)).toBe("2024-02-29");
    expect(warrantyEnd("2024-02-29", 12)).toBe("2025-02-28");
  });
  it("uses installation, falling back to purchase, and honors manual dates", () => {
    const installationDate = "2024-03-01";
    expect(warrantyDates({ purchaseDate }, 2)?.warrantyEndDate).toEqual(new Date("2024-03-31"));
    expect(warrantyDates({ purchaseDate, installationDate }, 2)?.warrantyEndDate).toEqual(new Date("2024-05-01"));
    expect(warrantyDates({ purchaseDate, installationDate, warrantyStartDate: "2024-03-02",
      warrantyEndDate: "2024-05-12" }, 2)?.warrantyEndDate).toEqual(new Date("2024-05-12"));
    expect(warrantyDates({ purchaseDate, installationDate: "2024-01-01" }, 1)).toBeNull();
    expect(warrantyDates({ purchaseDate, warrantyEndDate: "2023-01-01" }, 1)).toBeNull();
  });
  it("uses the last covered Tehran calendar day inclusively", () => {
    const dates = warrantyDates({ purchaseDate }, 1)!;
    expect(coverage(dates, new Date("2024-02-29T20:29:59Z"))).toBe("EXPIRING_SOON");
    expect(coverage(dates, new Date("2024-02-29T20:30:00Z"))).toBe("EXPIRED");
    expect(coverage(dates, new Date("2023-12-01"))).toBe("FUTURE");
    expect(coverage({ warrantyStartDate: null, warrantyEndDate: null })).toBe("UNKNOWN");
  });
});

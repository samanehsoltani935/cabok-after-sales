import { z } from "zod";
import { digits } from "./schemas";

const id = z.string().trim().min(1, "انتخاب گزینه الزامی است.").max(100);
export const serial = z.string().max(120).transform(value =>
  digits(value).replace(/\s/g, "").toUpperCase()
).pipe(z.string().regex(/^[A-Z0-9][A-Z0-9./_-]{0,79}$/, "سریال را با حروف انگلیسی و ارقام وارد کنید."));

export const catalogInput = z.strictObject({
  name: z.string().trim().min(2, "نام مدل را وارد کنید.").max(120),
  code: serial,
  warrantyMonths: z.number().int().min(1, "مدت گارانتی حداقل یک ماه است.").max(600),
  // Only small raster thumbnails are embedded. No SVG, remote links or filesystem paths.
  image: z.string().max(220000, "حجم تصویر زیاد است.")
    .regex(/^data:image\/jpeg;base64,\/9j\/[a-zA-Z0-9+/]+={0,2}$/, "تصویر معتبر نیست.")
    .nullable().optional(),
});

export const catalogUpdate = z.union([
  catalogInput.extend({ id }),
  z.strictObject({ id, isActive: z.boolean() }),
]);

export const linkInput = z.strictObject({ deviceId: id, modelId: id });

export const claimInput = z.strictObject({
  modelId: id,
  serialNumber: serial,
  branch: z.string().trim().max(120).optional(),
});

const date = z.iso.date("تاریخ معتبر وارد کنید.").refine(value =>
  value >= "1900-01-01" && value <= "2200-12-31", "تاریخ خارج از محدوده است.");

const dates = {
  purchaseDate: date,
  installationDate: date.optional(),
  warrantyStartDate: date.optional(),
  warrantyEndDate: date.optional(),
};

export const assignInput = claimInput.extend({ customerId: id, ...dates });
export const reviewInput = z.discriminatedUnion("decision", [
  z.strictObject({ id, decision: z.literal("APPROVED"), ...dates }),
  z.strictObject({ id, decision: z.literal("REJECTED"),
    rejectionReason: z.string().trim().min(2, "دلیل رد را بنویسید.").max(500) }),
]);
export type Claim = z.infer<typeof claimInput>;
export type Assignment = z.infer<typeof assignInput>;
export type Review = z.infer<typeof reviewInput>;

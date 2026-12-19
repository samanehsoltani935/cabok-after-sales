import { serviceTypes } from "@/lib/domain/request-workflow";
import { z } from "zod";

const requiredText = (message: string) => z.string({ error: message }).trim().min(1, message);
export const digits = (value: string) => value.replace(/[۰-۹٠-٩]/g,
  digit => String(digit.charCodeAt(0) & 15));
export function normalizePhone(value: string) {
  return digits(value).replace(/[\s()-]/g, "").replace(/^(?:\+98|0098)/, "0");
}

const phone = requiredText("شماره تماس را وارد کنید").transform(normalizePhone)
  .pipe(z.string().regex(/^0[1-9]\d{9}$/, "شماره تماس را با کد و ۱۱ رقم وارد کنید"));
const email = requiredText("ایمیل را وارد کنید").max(254, "ایمیل طولانی است")
  .email("ایمیل معتبر وارد کنید").toLowerCase();
const password = z.string({ error: "رمز عبور را وارد کنید" }).min(1, "رمز عبور را وارد کنید")
  .max(4096, "رمز عبور بیش از حد طولانی است");

export const loginSchema = z.strictObject({
  identifier: requiredText("ایمیل یا شماره تماس را وارد کنید").max(254, "شناسه طولانی است")
    .refine(value => email.safeParse(value).success || /^0?\d{10}$/.test(normalizePhone(value)),
      "ایمیل یا شماره تماس معتبر وارد کنید"),
  password,
});

export const profileSchema = z.strictObject({
  fullName: requiredText("نام کامل را وارد کنید").min(2, "نام کامل کوتاه است").max(120, "نام طولانی است"),
  phone,
  clinicName: requiredText("نام کلینیک را وارد کنید").min(2, "نام کلینیک کوتاه است").max(150, "نام کلینیک طولانی است"),
  clinicAddress: z.string().trim().max(500, "آدرس طولانی است").optional(),
});

export const registerSchema = profileSchema.extend({
  email,
  password: password.min(8, "رمز عبور حداقل ۸ نویسه باشد")
    .refine(value => value.trim().length > 0, "رمز عبور نمی‌تواند فقط فاصله باشد"),
  nationalCodeOrCompanyId: z.string().trim().transform(digits)
    .refine(value => !value || /^\d{10,11}$/.test(value), "کد ملی یا شناسه شرکت باید ۱۰ یا ۱۱ رقم باشد").optional(),
});

const priority = z.enum(["LOW", "MEDIUM", "HIGH", "URGENT"]);
const note = requiredText("توضیحات را وارد کنید.").max(2000, "توضیحات طولانی است.");
export const serviceRequestSchema = z.strictObject({
  submissionKey: z.uuid("شناسه ارسال معتبر نیست. صفحه را تازه کنید."),
  deviceId: requiredText("دستگاه را انتخاب کنید").max(100),
  clinicName: requiredText("نام کلینیک الزامی است").min(2, "نام کلینیک کوتاه است").max(150),
  customerName: requiredText("نام مسئول الزامی است").min(2, "نام مسئول کوتاه است").max(120),
  phoneNumber: phone,
  clinicAddress: requiredText("آدرس محل دستگاه الزامی است").min(5, "آدرس کامل را وارد کنید").max(500),
  serviceType: z.enum(Object.keys(serviceTypes) as [string, ...string[]], { error: "نوع خدمات را انتخاب کنید" }),
  title: requiredText("عنوان مشکل را وارد کنید").min(3, "عنوان کوتاه است").max(180),
  problemDescription: requiredText("شرح مشکل را وارد کنید").min(10, "شرح مشکل حداقل ۱۰ نویسه باشد").max(6000),
  priority,
});

export const statusChangeSchema = z.strictObject({
  status: z.enum(["NEW", "IN_REVIEW", "NEED_MORE_INFO", "WAITING_FOR_PART",
    "TECHNICIAN_ASSIGNED", "IN_PROGRESS", "COMPLETED", "CLOSED", "REJECTED", "CANCELLED"]),
  note: note.optional(),
});

export const assignTechnicianSchema = z.strictObject({
  technicianId: requiredText("تکنسین را انتخاب کنید"), note: note.optional(),
});

export const followupSchema = z.strictObject({ priority: priority.optional(), note: note.optional() })
  .refine(value => value.priority || value.note, "اولویت یا یادداشت را وارد کنید.");

export const serviceReportSchema = z.strictObject({
  requestId: z.string().min(1),
  actionsDone: requiredText("نتیجه خدمات الزامی است").min(10, "نتیجه خدمات حداقل ۱۰ نویسه باشد")
    .max(6000).refine(value => (value.match(/[a-zA-Zآ-ی]/g)?.length ?? 0) >= 5 &&
      new Set(value.trim().split(/\s+/)).size > 1, "نتیجه اقدامات انجام‌شده را توضیح دهید."),
  technicalNotes: z.string().max(6000).optional(),
  finalStatus: z.literal("COMPLETED", { error: "گزارش باید نتیجه نهایی خدمات را ثبت کند." }),
  spareParts: z.array(z.object({ sparePartId: z.string().min(1), quantity: z.number().int().positive() })).max(50).optional(),
});

export const messageSchema = z.object({
  requestId: z.string().min(1),
  body: z.string().trim().min(1, "متن پیام الزامی است").max(5000),
});

export const sparePartSchema = z.object({
  name: z.string().min(1, "نام قطعه الزامی است"),
  code: z.string().min(1, "کد قطعه الزامی است"),
  description: z.string().optional(),
  stockQuantity: z.number().int().nonnegative(),
  minimumStock: z.number().int().nonnegative(),
});

export type LoginInput = z.infer<typeof loginSchema>;
export type RegisterInput = z.infer<typeof registerSchema>;
export type ServiceRequestInput = z.infer<typeof serviceRequestSchema>;

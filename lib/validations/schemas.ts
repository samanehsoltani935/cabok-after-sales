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

export const deviceSchema = z.object({
  model: z.string().min(1, "مدل دستگاه الزامی است"),
  serialNumber: z.string().min(1, "شماره سریال الزامی است"),
  branch: z.string().optional(),
  purchaseDate: z.string().optional(),
  installationDate: z.string().optional(),
  warrantyStartDate: z.string().optional(),
  warrantyEndDate: z.string().optional(),
});

export const serviceRequestSchema = z.object({
  deviceId: z.string().min(1, "دستگاه را انتخاب کنید"),
  title: z.string().min(3, "عنوان درخواست الزامی است"),
  customerName: z.string().min(2, "نام مشتری الزامی است"),
  phoneNumber: z.string().min(10, "شماره تماس معتبر وارد کنید"),
  clinicAddress: z.string().min(5, "آدرس کلینیک الزامی است"),
  problemDescription: z.string().min(10, "شرح مشکل حداقل ۱۰ کاراکتر باشد"),
  priority: z.enum(["LOW", "MEDIUM", "HIGH", "URGENT"]),
});

export const statusChangeSchema = z.object({
  status: z.enum([
    "NEW",
    "IN_REVIEW",
    "NEED_MORE_INFO",
    "WAITING_FOR_PART",
    "TECHNICIAN_ASSIGNED",
    "IN_PROGRESS",
    "COMPLETED",
    "CLOSED",
    "REJECTED",
  ]),
  note: z.string().optional(),
});

export const assignTechnicianSchema = z.object({
  technicianId: z.string().min(1, "تکنسین را انتخاب کنید"),
});

export const serviceReportSchema = z.object({
  requestId: z.string().min(1),
  actionsDone: z.string().min(5, "اقدامات انجام‌شده الزامی است"),
  technicalNotes: z.string().optional(),
  finalStatus: z.enum(["COMPLETED", "CLOSED", "IN_PROGRESS"]).default("COMPLETED"),
  spareParts: z
    .array(
      z.object({
        sparePartId: z.string(),
        quantity: z.number().int().positive(),
      })
    )
    .optional(),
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
export type DeviceInput = z.infer<typeof deviceSchema>;
export type ServiceRequestInput = z.infer<typeof serviceRequestSchema>;

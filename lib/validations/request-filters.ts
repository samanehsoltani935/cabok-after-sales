import { RequestStatus, RequestPriority } from "@prisma/client";
import { z } from "zod";
import { digits } from "./schemas";

export const filtersSchema = z.object({
  q: z.string().trim().max(120).transform(digits).optional(),
  priority: z.enum(RequestPriority).optional(),
  status: z.enum(RequestStatus).optional(),
  technician: z.string().max(100).optional(),
  overdue: z.literal("1").optional(),
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
}).refine(value => !value.from || !value.to || value.from <= value.to, "بازه تاریخ درست نیست.");

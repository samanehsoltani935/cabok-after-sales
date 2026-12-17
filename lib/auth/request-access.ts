import type { Prisma } from "@prisma/client";
import type { JwtPayload } from "./jwt";

export function requestScope(actor: Pick<JwtPayload, "role" | "userId">): Prisma.ServiceRequestWhereInput {
  switch (actor.role) {
    case "CUSTOMER": return { customer: { userId: actor.userId } };
    case "TECHNICIAN": return { assignedTechnicianId: actor.userId };
    case "MANAGER":
    case "SUPPORT": return {};
    default: throw new Error("Invalid role");
  }
}

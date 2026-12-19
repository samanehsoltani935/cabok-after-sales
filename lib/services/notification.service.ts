import type { NotificationType, Prisma } from "@prisma/client";

export async function notifyRequest(tx: Prisma.TransactionClient,
  request: { id: string; trackingCode: string; customer: { userId: string }; assignedTechnicianId: string | null },
  title: string, type: NotificationType = "STATUS_CHANGE", previous?: string | null) {
  const people = [request.customer.userId, request.assignedTechnicianId, previous]
    .filter((id): id is string => !!id);
  const recipients = await tx.user.findMany({
    where: { isActive: true, OR: [{ id: { in: people } }, { role: { in: ["MANAGER", "SUPPORT"] } }] },
    select: { id: true },
  });
  await tx.notification.createMany({
    data: recipients.map(({ id }) => ({
      userId: id, requestId: request.id, title, type,
      body: request.trackingCode + " · " + title,
    })),
  });
}

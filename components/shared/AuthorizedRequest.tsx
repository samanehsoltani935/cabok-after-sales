import type { UserRole } from "@prisma/client";
import { redirect, notFound } from "next/navigation";
import { getSession, getDashboardPath } from "@/lib/auth/session";
import { isStaff } from "@/lib/domain/request-workflow";
import { getRequestById, technicians } from "@/lib/services/request.service";
import { RequestDetailView } from "./RequestDetailView";

export function requestPageFor(...allowed: UserRole[]) {
  return async function RequestPage({ params }: { params: { id: string } }) {
    const session = await getSession();
    if (!session) redirect("/login");
    if (!allowed.includes(session.role)) redirect(getDashboardPath(session.role));
    const request = await getRequestById(params.id, session);
    if (!request) notFound();
    const people = isStaff(session.role) ? await technicians() : [];
    return <RequestDetailView key={request.updatedAt.toISOString()} technicians={people} request={request} role={session.role} userId={session.userId} />;
  };
}

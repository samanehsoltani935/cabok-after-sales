import type { UserRole } from "@prisma/client";
import { redirect, notFound } from "next/navigation";
import { getSession, getDashboardPath } from "@/lib/auth/session";
import { getRequestById } from "@/lib/services/request.service";
import { RequestDetailView } from "./RequestDetailView";

export function requestPageFor(...allowed: UserRole[]) {
  return async function RequestPage({ params }: { params: { id: string } }) {
    const session = await getSession();
    if (!session) redirect("/login");
    if (!allowed.includes(session.role)) redirect(getDashboardPath(session.role));
    const request = await getRequestById(params.id, session);
    if (!request) notFound();
    return <RequestDetailView request={request} role={session.role} userId={session.userId} />;
  };
}

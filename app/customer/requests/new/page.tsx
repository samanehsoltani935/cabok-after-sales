import { randomUUID } from "node:crypto";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { coverage } from "@/lib/domain/device-warranty";
import { prisma } from "@/lib/db/prisma";
import { RequestForm } from "@/components/requests/RequestForm";

export const dynamic = "force-dynamic";

export default async function NewRequest({ searchParams }: { searchParams: { deviceId?: string } }) {
  const session = await getSession();
  if (session?.role !== "CUSTOMER") redirect("/login");
  const profile = await prisma.customerProfile.findUnique({
    where: { userId: session.userId },
    select: {
      clinicName: true, clinicAddress: true,
      devices: {
        where: { OR: [{ registration: null }, { registration: { status: "APPROVED" } }] },
        select: { id: true, serialNumber: true, model: true, catalogModel: { select: { name: true } },
          warrantyStartDate: true, warrantyEndDate: true }, orderBy: { createdAt: "desc" },
      },
    },
  });
  if (!profile) redirect("/dashboard/profile");
  const devices = profile.devices.map(d => ({
    id: d.id, serial: d.serialNumber, model: d.catalogModel?.name ?? d.model, coverage: coverage(d),
  } as const));
  return (
    <div className="space-y-5">
      <Link href="/customer/requests" className="text-sm text-primary">بازگشت به درخواست‌ها</Link>
      <h1 className="text-xl font-bold">ثبت درخواست خدمات</h1>
      {!devices.length ? <div className="space-y-4 rounded-2xl bg-white p-6 text-sm shadow-sm">
        <p>برای دریافت خدمات، ابتدا باید مالکیت دستگاه شما تأیید شود.</p>
        <Link className="block text-primary" href="/customer/devices">ثبت دستگاه و پیگیری تأیید مالکیت</Link>
      </div> : <RequestForm devices={devices} selected={searchParams.deviceId}
        submissionKey={randomUUID()} clinic={profile.clinicName} address={profile.clinicAddress ?? ""}
        contact={session.fullName} phone={session.user.phone ?? ""} />}
    </div>
  );
}

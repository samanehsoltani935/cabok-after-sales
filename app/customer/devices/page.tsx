import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";
import { catalog, customerClaims, customerDevices } from "@/lib/services/device.service";
import { faDate } from "@/lib/domain/device-warranty";
import { AddDeviceButton } from "@/components/customer/AddDeviceModal";
import { DevicesEmptyState } from "@/components/customer/DevicesEmptyState";
import { CoverageBadge, DecisionBadge, ModelPhoto } from "@/components/devices/DeviceUI";

export const dynamic = "force-dynamic";

export default async function CustomerDevicesPage({ searchParams }: { searchParams: { add?: string } }) {
  const session = await getSession();
  if (session?.role !== "CUSTOMER") redirect("/login");
  const userId = session.userId;
  const profile = await prisma.customerProfile.findUnique({ where: { userId }, select: { id: true } });
  if (!profile) redirect("/dashboard/profile");
  const [devices, claims, models] = await Promise.all([
    customerDevices(userId), customerClaims(userId), catalog(),
  ]);
  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-gray-900">دستگاه‌های من</h1>
          <p className="mt-2 text-sm text-gray-500">مشخصات، گارانتی و سوابق خدمات دستگاه‌های تأییدشده</p>
        </div>
        <AddDeviceButton models={models} initiallyOpen={searchParams.add === "1"} />
      </header>
      {!devices.length ? <DevicesEmptyState /> :
        <section className="grid gap-4 md:grid-cols-2">
          {devices.map(device => (
            <article key={device.id} className="min-w-0 space-y-4 rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
              <div className="flex flex-wrap items-center gap-3">
                <ModelPhoto model={device.catalogModel} />
                <div className="min-w-0 flex-1 break-words">
                  <h2 className="font-bold">{device.catalogModel?.name ?? device.model}</h2>
                  <span className="text-xs text-gray-500">سریال <bdi dir="ltr" className="font-mono">{device.serialNumber}</bdi></span>
                </div>
                <CoverageBadge device={device} />
              </div>
              <div className="grid grid-cols-2 gap-3 rounded-xl bg-gray-50 p-3 text-xs leading-6">
                <p className="break-words">شعبه<br />{device.branch || "—"}</p>
                <p>پایان گارانتی<br />{faDate(device.warrantyEndDate)}</p>
              </div>
              <div className="flex flex-wrap justify-between gap-2 text-sm">
                <Link href={"/customer/devices/" + device.id} className="font-semibold text-primary">جزئیات و سوابق</Link>
                <Link href={"/customer/requests/new?deviceId=" + device.id} className="text-gray-700 hover:text-primary">ثبت درخواست خدمات</Link>
              </div>
            </article>
          ))}
        </section>}
      {claims.length > 0 && <section className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
        <h2 className="mb-3 font-bold">پیگیری درخواست‌های ثبت دستگاه</h2>
        <ul className="divide-y">
          {claims.map(c => (
            <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 py-4 text-sm">
              <div className="min-w-0 space-y-1 break-words">
                <p className="font-semibold">{c.model.name} · <bdi dir="ltr">{c.serialNumber}</bdi></p>
                <p className="text-xs text-gray-500">ارسال {faDate(c.createdAt)} {c.reviewedAt && " · بررسی " + faDate(c.reviewedAt)}</p>
                {c.rejectionReason && <p className="text-rose-700">دلیل رد: {c.rejectionReason}</p>}
              </div>
              <DecisionBadge status={c.status} />
            </li>
          ))}
        </ul>
      </section>}
    </div>
  );
}

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const dynamicParams = true;

import Link from "next/link";
import { getSession } from "@/lib/auth/session";
import { customerDevice } from "@/lib/services/device.service";
import { redirect, notFound } from "next/navigation";
import { Card, CardContent, CardHeader } from "@/components/ui/Card";
import { StatusBadge } from "@/components/shared/Badges";
import { CoverageBadge, ModelPhoto } from "@/components/devices/DeviceUI";
import { faDate } from "@/lib/domain/device-warranty";

export default async function DeviceDetailPage({
  params,
}: {
  params: { id: string };
}) {
  const session = await getSession();
  if (session?.role !== "CUSTOMER") redirect("/login");

  const device = await customerDevice(params.id, session.userId);
  if (!device) notFound();
  const model = device.catalogModel?.name ?? device.model;

  return (
    <div className="space-y-5">
      <div>
        <Link href="/customer/devices" className="text-sm text-primary hover:underline">
          ← بازگشت به لیست
        </Link>
        <h1 className="text-lg font-bold text-gray-900 mt-2">{model}</h1>
        <p className="text-sm text-gray-500 font-mono" dir="ltr">
          {device.serialNumber}
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card>
          <CardHeader title="مشخصات دستگاه" />
          <CardContent className="space-y-3 text-sm">
            <ModelPhoto model={device.catalogModel} />
            <Row label="مدل" value={model} />
            <Row label="کد مدل" value={device.catalogModel?.code ?? "—"} ltr />
            <Row label="شماره سریال" value={device.serialNumber} ltr />
            <Row label="شعبه" value={device.branch || "—"} />
            <Row label="تاریخ خرید" value={faDate(device.purchaseDate)} />
            <Row label="تاریخ نصب" value={faDate(device.installationDate)} />
            <Row label="شروع گارانتی" value={faDate(device.warrantyStartDate)} />
            <Row label="پایان گارانتی" value={faDate(device.warrantyEndDate)} />
            <CoverageBadge device={device} />
            <Link href={"/customer/requests/new?deviceId=" + device.id} className="block font-semibold text-primary">ثبت درخواست خدمات</Link>
          </CardContent>
        </Card>

        <Card>
          <CardHeader title="تاریخچه سرویس" />
          <CardContent>
            {device.requests.length === 0 ? (
              <p className="text-sm text-gray-500">هنوز درخواستی ثبت نشده</p>
            ) : (
              <ul className="space-y-3">
                {device.requests.map((r) => (
                  <li
                    key={r.id}
                    className="flex items-center justify-between text-sm border-b border-gray-50 pb-2"
                  >
                    <div>
                      <Link
                        href={`/customer/requests/${r.id}`}
                        className="font-medium text-primary hover:underline"
                      >
                        {r.trackingCode}
                      </Link>
                      <p className="text-xs text-gray-500 mt-0.5">{r.title} · {faDate(r.createdAt)}</p>
                      {r.serviceReports.map(report =>
                        <p key={report.id} className="mt-2 whitespace-pre-wrap break-words rounded-xl bg-gray-50 p-3 text-xs leading-6">
                          {faDate(report.createdAt)} · {report.actionsDone}
                        </p>)}
                    </div>
                    <StatusBadge status={r.status} />
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function Row({
  label,
  value,
  ltr,
}: {
  label: string;
  value: string;
  ltr?: boolean;
}) {
  return (
    <div className="flex justify-between gap-4">
      <span className="text-gray-500">{label}</span>
      <span className="min-w-0 break-words font-medium text-gray-800" dir={ltr ? "ltr" : undefined}>
        {value}
      </span>
    </div>
  );
}

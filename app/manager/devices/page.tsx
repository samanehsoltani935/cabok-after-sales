import Link from "next/link";
import { redirect } from "next/navigation";
import type { Prisma } from "@prisma/client";
import { getSession } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";
import { catalog } from "@/lib/services/device.service";
import { faDate } from "@/lib/domain/device-warranty";
import { digits } from "@/lib/validations/schemas";
import { AddDeviceButton } from "@/components/customer/AddDeviceModal";
import { CoverageBadge, DecisionBadge } from "@/components/devices/DeviceUI";
import { LinkModel } from "@/components/devices/LinkModel";
import { ReviewButton } from "@/components/devices/ReviewButton";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";

export const dynamic = "force-dynamic";
type Query = Record<string, string | string[] | undefined>;

export default async function ManagerDevicesPage({ searchParams }: { searchParams: Query }) {
  const actor = await getSession();
  if (actor?.role !== "MANAGER") redirect("/login");
  const field = (name: string) => {
    const value = searchParams[name];
    return typeof value === "string" ? value.trim().slice(0, 120) : "";
  };
  const q = field("q");
  const model = field("model");
  const customer = field("owner");
  const tab = field("tab");
  const history = tab === "history";
  const reviews = history || tab === "pending";
  const text = { contains: q, mode: "insensitive" as const };
  const filter = {
    customerId: customer || undefined,
    modelId: model || undefined,
  };
  const match = [
    { serialNumber: { ...text, contains: digits(q).replace(/\s/g, "") } },
    { customer: { clinicName: text } }, { customer: { user: { fullName: text } } },
    { branch: text },
  ];
  const where: Prisma.DeviceWhereInput = {
    ...filter, modelId: model === "legacy" ? null : filter.modelId,
    OR: q ? [...match, { model: text }, { catalogModel: { code: text } }, { catalogModel: { name: text } }] : undefined,
  };
  const ownerSelect = {
    clinicName: true, user: { select: { fullName: true, isActive: true, role: true } },
  } as const;
  const [models, profiles, count, devices, claims] = await Promise.all([
    catalog(true),
    prisma.customerProfile.findMany({
      where: { user: { role: "CUSTOMER" } }, select: { id: true, ...ownerSelect },
      orderBy: { clinicName: "asc" },
    }),
    prisma.deviceRegistration.count({ where: { status: "PENDING" } }),
    reviews ? [] : prisma.device.findMany({
      where, orderBy: { createdAt: "desc" },
      include: { customer: { select: ownerSelect }, catalogModel: { select: { name: true, code: true } } },
    }),
    !reviews ? [] : prisma.deviceRegistration.findMany({
      where: {
        ...filter, status: history ? { not: "PENDING" } : "PENDING",
        OR: q ? [...match, { model: { name: text } }, { model: { code: text } }] : undefined,
      },
      include: { customer: { select: ownerSelect }, model: {
        select: { name: true, code: true, warrantyMonths: true, isActive: true },
      } },
      orderBy: history ? { reviewedAt: "desc" } : { createdAt: "asc" },
    }),
  ]);
  const legacy = devices.filter(d => !d.modelId);
  const owners = profiles.map(p => ({
    value: p.id, label: p.clinicName + " — " + p.user.fullName, active: p.user.isActive,
  }));

  return (
    <div className="min-w-0 space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">مدیریت دستگاه‌ها</h1>
          <Link className="mt-2 block text-sm text-primary hover:underline" href="/manager/device-models">
            مدیریت مدل‌ها و مدت گارانتی
          </Link>
        </div>
        <AddDeviceButton models={models.filter(m => m.isActive)} owners={owners.filter(o => o.active)} />
      </header>
      <nav className="flex flex-wrap gap-2 text-sm" aria-label="فهرست دستگاه‌ها">
        {[["", "دستگاه‌های ثبت‌شده"], ["pending", "در انتظار تأیید (" + count.toLocaleString("fa-IR") + ")"],
          ["history", "تاریخچه بررسی"]].map(([value, name]) =>
          <Link key={value} href={value ? "/manager/devices?tab=" + value : "/manager/devices"}
            className={"rounded-xl border px-3 py-2 " + (tab === value ? "bg-primary text-white" : "bg-white text-gray-700")}>
            {name}
          </Link>)}
      </nav>
      <form className="grid items-end gap-3 rounded-2xl border bg-white p-4 sm:grid-cols-2 xl:grid-cols-4">
        <input type="hidden" name="tab" value={tab} />
        <Input id="q" name="q" label="جستجو" placeholder="سریال، مدل، مالک یا شعبه" defaultValue={q} />
        <Select id="model" name="model" label="مدل" defaultValue={model} options={[
          { value: "", label: "همه مدل‌ها" },
          ...(!reviews ? [{ value: "legacy", label: "بدون اتصال به کاتالوگ" }] : []),
          ...models.map(m => ({ value: m.id, label: m.name + " · " + m.code })),
        ]} />
        <Select id="owner" name="owner" label="مالک" defaultValue={customer}
          options={[{ value: "", label: "همه مشتریان" }, ...owners]} />
        <Button type="submit">اعمال فیلتر</Button>
      </form>
      {legacy.length > 0 && models.some(m => m.isActive) && (
        <LinkModel
          devices={legacy.map(d => ({ value: d.id, label: d.serialNumber + " · " + d.model + " · " + d.customer.clinicName }))}
          models={models.filter(m => m.isActive).map(m => ({ value: m.id, label: m.name + " · " + m.code }))}
        />
      )}
      {reviews ? (
        <div className="space-y-3">
          {!claims.length && <Empty />}
          {claims.map(c => {
            const owner = c.customer.clinicName + " — " + c.customer.user.fullName;
            return (
              <article key={c.id} className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border bg-white p-5 text-sm">
                <div className="min-w-0 space-y-2 break-words">
                  <DecisionBadge status={c.status} />
                  <h2 className="font-bold">{owner}</h2>
                  <p>{c.model.name} · <bdi>{c.model.code}</bdi> · <bdi dir="ltr">{c.serialNumber}</bdi></p>
                  <p className="text-xs text-gray-500">ارسال {faDate(c.createdAt)} {c.branch && " · " + c.branch}</p>
                  {c.reviewedAt && <p>بررسی {faDate(c.reviewedAt)} {c.rejectionReason && " · " + c.rejectionReason}</p>}
                </div>
                {!history && <ReviewButton id={c.id} name={c.model.name} owner={owner}
                  serial={c.serialNumber} months={c.model.warrantyMonths}
                  active={c.model.isActive && c.customer.user.isActive && c.customer.user.role === "CUSTOMER"} />}
              </article>
            );
          })}
        </div>
      ) : !devices.length ? <Empty /> : (
        <div className="overflow-hidden rounded-2xl border bg-white shadow-sm">
          <table className="block w-full text-right text-sm lg:table">
            <thead className="hidden bg-gray-50 text-gray-600 lg:table-header-group">
              <tr>{["مدل و سریال", "مالک و شعبه", "خرید و نصب", "دوره گارانتی"].map(t =>
                <th key={t} className="p-4 font-medium">{t}</th>)}</tr>
            </thead>
            <tbody className="block divide-y lg:table-row-group">
              {devices.map(d => (
                <tr key={d.id} className="grid gap-3 break-words p-4 leading-6 sm:grid-cols-2 lg:table-row [&>td]:min-w-0 lg:[&>td]:p-4">
                  <td><strong>{d.catalogModel?.name ?? d.model}</strong><br />
                    <bdi dir="ltr" className="font-mono text-xs">{d.serialNumber}</bdi>
                    <p className="text-xs text-gray-500">{d.catalogModel?.code ?? "مدل قدیمی"}</p></td>
                  <td>{d.customer.clinicName}<br />{d.customer.user.fullName}<p>{d.branch}</p></td>
                  <td>خرید {faDate(d.purchaseDate)}<br />نصب {faDate(d.installationDate)}</td>
                  <td><CoverageBadge device={d} /><p className="mt-1 text-xs">{faDate(d.warrantyStartDate)} تا {faDate(d.warrantyEndDate)}</p></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function Empty() {
  return <p className="rounded-2xl border border-dashed bg-white p-8 text-center text-sm text-gray-500">موردی برای نمایش وجود ندارد.</p>;
}

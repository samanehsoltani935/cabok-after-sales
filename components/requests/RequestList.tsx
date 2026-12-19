import type { UserRole } from "@prisma/client";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { listRequests, technicians } from "@/lib/services/request.service";
import { isStaff, faTime, serviceLabel, terminal } from "@/lib/domain/request-workflow";
import { REQUEST_PRIORITY_LABELS, REQUEST_STATUS_LABELS } from "@/lib/constants/labels";
import { filtersSchema } from "@/lib/validations/request-filters";
import { StatusBadge, PriorityBadge } from "@/components/shared/Badges";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Button } from "@/components/ui/Button";

function choices(all: string, labels: Record<string, string>) {
  return [{ label: all, value: "" }, ...Object.entries(labels).map(([value, label]) => ({ value, label }))];
}

export function listPageFor(...roles: UserRole[]) {
  return async function Page({ searchParams }: { searchParams: Record<string, string | string[] | undefined> }) {
    const actor = await getSession();
    if (!actor || !roles.includes(actor.role)) redirect("/login");
    const manager = isStaff(actor.role);
    const customer = actor.role === "CUSTOMER";
    const path = manager ? "/manager/requests" : customer ? "/customer/requests" : "/technician/requests";
    const title = manager ? "مدیریت درخواست‌های خدمات" : customer ? "درخواست‌های من" : "درخواست‌های ارجاع‌شده به من";
    const parsed = filtersSchema.safeParse(Object.fromEntries(Object.entries(searchParams).filter(([,v]) => v)));
    const filters = parsed.success ? parsed.data : {};
    const [rows, people] = await Promise.all([
      parsed.success ? listRequests(actor, filters) : [],
      manager ? technicians(true) : [],
    ]);
    const now = new Date();
    const overdue = (r: typeof rows[number]) => !terminal.includes(r.status) && r.slaDueAt && r.slaDueAt < now;
    return (
      <div className="space-y-5">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold">{title}</h1>
            <p className="mt-2 text-sm text-gray-500">برای مشاهده جزئیات روی کد رهگیری بزنید.</p>
          </div>
          {customer && <Link className="rounded-xl bg-primary px-4 py-3 text-sm text-white" href="/customer/requests/new">ثبت درخواست خدمات</Link>}
        </header>
        <form key={JSON.stringify(searchParams)} className="grid items-end gap-3 rounded-2xl border bg-white p-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="sm:col-span-2">
            <Input id="q" name="q" label="جستجو" placeholder="کد رهگیری، سریال، کلینیک، مسئول یا مدل" defaultValue={filters.q} />
          </div>
          <Select id="status" name="status" label="وضعیت" defaultValue={filters.status}
            options={choices("همه وضعیت‌ها", REQUEST_STATUS_LABELS)} />
          <Select id="priority" name="priority" label="اولویت" defaultValue={filters.priority}
            options={choices("همه اولویت‌ها", REQUEST_PRIORITY_LABELS)} />
          <Input id="from" name="from" label="ثبت از تاریخ (میلادی)" type="date" dir="ltr" defaultValue={filters.from} />
          <Input id="to" name="to" label="تا پایان روز (میلادی)" type="date" dir="ltr" defaultValue={filters.to} />
          {manager && <Select id="technician" name="technician" label="کارشناس" defaultValue={filters.technician}
            options={[{ value: "", label: "همه" }, { value: "none", label: "بدون کارشناس" },
              ...people.map(p => ({ value: p.id, label: p.fullName + (p.isActive ? '' : ' (غیرفعال)') }))]} />}
          <label className="flex items-center gap-2 py-3 text-sm">
            <input type="checkbox" name="overdue" value="1" defaultChecked={filters.overdue === "1"} />فقط دارای تأخیر
          </label>
          <div className="flex items-center gap-3 sm:col-span-2">
            <Button>اعمال فیلتر</Button><Link className="text-sm text-primary" href={path}>پاک کردن</Link>
          </div>
        </form>
        {!parsed.success ? <p role="alert" className="text-rose-700">بازه تاریخ یا مقادیر فیلتر معتبر نیست.</p> :
          <div className="flex flex-wrap gap-4 text-sm">
            <span>{rows.length.toLocaleString("fa-IR")} درخواست</span>
            <span className="text-rose-700">{rows.filter(overdue).length.toLocaleString("fa-IR")} مورد دارای تأخیر</span>
          </div>}
        {parsed.success && !rows.length && <p className="rounded-xl border bg-white p-8 text-center text-gray-500">درخواستی پیدا نشد.</p>}
        {rows.map(r => (
          <article key={r.id} className={"space-y-3 rounded-2xl border bg-white p-5 shadow-sm " + (overdue(r) ? "border-rose-300" : "border-gray-100")}>
            <div className="flex flex-wrap items-center gap-3">
              <Link className="font-mono font-bold text-primary hover:underline" dir="ltr" href={path + "/" + r.id}>{r.trackingCode}</Link>
              <StatusBadge status={r.status} /><PriorityBadge priority={r.priority} />
              <span className="text-xs text-gray-500">{faTime(r.createdAt)}</span>
            </div>
            <h2 className="break-words font-bold">{serviceLabel(r.serviceType)} · {r.title}</h2>
            <div className="grid gap-3 break-words text-sm leading-7 text-gray-600 md:grid-cols-2 xl:grid-cols-3">
              <p>{r.device.catalogModel?.name ?? r.device.model}<br /><bdi dir="ltr">{r.device.serialNumber}</bdi></p>
              <p>{r.clinicName ?? r.customer.clinicName}<br />کارشناس: {r.assignedTechnician?.fullName ?? "تعیین نشده"}</p>
              <p className={overdue(r) ? "font-bold text-rose-700" : ""}>مهلت رسیدگی: {faTime(r.slaDueAt)}<br />
                {overdue(r) && "گذشته از مهلت · "}<Link className="text-primary" href={path + "/" + r.id}>جزئیات و پیگیری</Link>
              </p>
            </div>
          </article>
        ))}
      </div>
    );
  };
}

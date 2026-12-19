"use client";

import { useState } from "react";
import type { UserRole, RequestStatus, RequestPriority } from "@prisma/client";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { isStaff, transitions, terminal } from "@/lib/domain/request-workflow";
import { REQUEST_STATUS_LABELS, REQUEST_PRIORITY_LABELS } from "@/lib/constants/labels";
import { Button } from "@/components/ui/Button";
import { Textarea } from "@/components/ui/Textarea";
import { Select } from "@/components/ui/Select";
import { useToast } from "@/components/ui/Toast";
import { AssignTechnicianForm } from "@/components/manager/AssignTechnicianForm";

export function WorkflowControls({ role, request, technicians }: {
  role: UserRole;
  request: { id: string; status: RequestStatus; priority: RequestPriority; assignedTechnician: { id: string } | null };
  technicians: { id: string; fullName: string }[];
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const allowed = transitions(request.status, role, !!request.assignedTechnician);
  const staff = isStaff(role) && !terminal.includes(request.status);
  if (!staff && !allowed.length) return null;

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = Object.fromEntries(Array.from(new FormData(form)).filter(([,v]) => String(v).trim()));
    setLoading(true);
    try {
      const result = await fetch("/api/requests/" + request.id + "/" + form.name, {
        method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(values),
      });
      const json = await result.json();
      if (!result.ok || !json.success) return toast(json.error || "تغییر ثبت نشد.", "error");
      toast("تغییرات ثبت شد.", "success");
      router.refresh();
    } catch { toast("ارتباط با سرور برقرار نشد.", "error"); }
    finally { setLoading(false); }
  }

  return (
    <section className="space-y-4 rounded-2xl border bg-white p-5 shadow-sm">
      <h2 className="font-bold">رسیدگی به درخواست</h2>
      <div className="grid gap-5 md:grid-cols-2">
        {allowed.length > 0 && <form name="status" onSubmit={submit} className="space-y-3">
          <Select id="next-status" name="status" label="وضعیت جدید" required options={[
            { value: "", label: "انتخاب وضعیت" },
            ...allowed.map(value => ({ value, label: REQUEST_STATUS_LABELS[value] })),
          ]} />
          <Textarea id="public-note" name="note" label="توضیح قابل مشاهده برای مشتری" rows={2} maxLength={2000}
            placeholder="برای لغو، رد یا درخواست اطلاعات، توضیح الزامی است." />
          <Button loading={loading}>ذخیره وضعیت</Button>
        </form>}
        {staff && <form name="followup" onSubmit={submit} className="space-y-3">
          <Select id="final-priority" name="priority" label="اولویت نهایی و مهلت از زمان ثبت"
            options={[{ value: "", label: "بدون تغییر اولویت" },
              ...Object.entries(REQUEST_PRIORITY_LABELS).map(([value, label]) => ({ value, label }))]} />
          <Textarea id="internal-note" name="note" rows={2} label="یادداشت داخلی پیگیری (مخفی از مشتری)" maxLength={2000} />
          <Button loading={loading} variant="secondary">ثبت پیگیری</Button>
        </form>}
        {staff && <AssignTechnicianForm current={request.assignedTechnician?.id}
          technicians={technicians} loading={loading} submit={submit} />}
        {role === "TECHNICIAN" && request.status === "IN_PROGRESS" && (
          <div className="space-y-3 rounded-xl bg-sky-50 p-4 text-sm">
            <p>برای تکمیل درخواست، نتیجه اقدامات انجام‌شده را در گزارش فنی ثبت کنید.</p>
            <Link href={"/technician/reports/new?requestId=" + request.id} className="block font-bold text-primary">ثبت گزارش سرویس</Link>
          </div>
        )}
      </div>
    </section>
  );
}

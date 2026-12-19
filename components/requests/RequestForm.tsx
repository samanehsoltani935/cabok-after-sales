"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import { serviceRequestSchema } from "@/lib/validations/schemas";
import { REQUEST_PRIORITY_LABELS, WARRANTY_STATUS_LABELS } from "@/lib/constants/labels";
import { serviceTypes } from "@/lib/domain/request-workflow";
import type { coverage } from "@/lib/domain/device-warranty";

const warranty = { ...WARRANTY_STATUS_LABELS, UNKNOWN: "ثبت نشده", FUTURE: "هنوز شروع نشده" };
const options = (values: Record<string, string>) => Object.entries(values).map(([value, label]) => ({ value, label }));

type Props = {
  devices: { id: string; serial: string; model: string; coverage: ReturnType<typeof coverage> }[];
  selected?: string; submissionKey: string; clinic: string; address: string; contact: string; phone: string;
};

export function RequestForm({ devices, selected, submissionKey, clinic, address, contact, phone }: Props) {
  const [deviceId, setDeviceId] = useState(devices.find(d => d.id === selected)?.id ?? "");
  const device = devices.find(d => d.id === deviceId);
  const [receipt, setReceipt] = useState<{ id: string; trackingCode: string }>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lock.current) return;
    const body = new FormData(event.currentTarget);
    body.set("submissionKey", submissionKey);
    const file = body.get("file");
    body.delete("file");
    const result = serviceRequestSchema.safeParse(Object.fromEntries(body));
    if (!result.success) {
      const message = result.error.issues[0]?.message;
      return setError(/^[آ-ی]/.test(message) ? message : "اطلاعات فرم را بررسی کنید.");
    }
    if (file instanceof File && file.name) {
      if (file.size > 5242880) return setError("حجم فایل نمی‌تواند بیش از ۵ مگابایت باشد.");
      body.set("file", file);
    }
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/requests", { method: "POST", body });
      const json = await response.json();
      if (!response.ok || !json.data?.trackingCode) return setError(json.error || "ثبت درخواست تأیید نشد.");
      setReceipt(json.data);
    } catch {
      setError("ارتباط قطع شد. برای بررسی نتیجه، همین فرم را دوباره ارسال کنید.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  if (receipt) return (
    <section className="space-y-4 rounded-2xl border border-emerald-200 bg-white p-8 text-center shadow-sm" role="status">
      <h2 className="font-bold text-emerald-800">درخواست خدمات ثبت شد</h2>
      <p>کد رهگیری</p>
      <strong dir="ltr" className="block font-mono text-xl text-primary">{receipt.trackingCode}</strong>
      <Link href={"/customer/requests/" + receipt.id} className="inline-block rounded-xl bg-primary px-6 py-3 text-white">
        مشاهده و پیگیری درخواست
      </Link>
    </section>
  );
  return (
    <form noValidate onSubmit={submit} className="space-y-5">
      <Card>
        <CardHeader title="دستگاه و محل خدمات" />
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Select id="deviceId" name="deviceId" label="دستگاه تأییدشده" required
              value={deviceId} onChange={event => setDeviceId(event.target.value)}
              options={[{ value: "", label: "انتخاب دستگاه" }, ...devices.map(d =>
                ({ value: d.id, label: d.model + " · " + d.serial }))]} />
          </div>
          {device && <div aria-live="polite" className="grid gap-3 break-words rounded-xl bg-sky-50 p-4 text-sm leading-7 text-sky-950 sm:col-span-2 sm:grid-cols-3">
            <p>مدل<br /><strong>{device.model}</strong></p>
            <p>شماره سریال<br /><bdi dir="ltr">{device.serial}</bdi></p>
            <p>گارانتی<br /><strong>{warranty[device.coverage]}</strong></p>
          </div>}
          <Input id="clinicName" name="clinicName" label="نام کلینیک" defaultValue={clinic} required />
          <Input id="customerName" name="customerName" label="نام مسئول دستگاه" defaultValue={contact} required />
          <Input id="phoneNumber" name="phoneNumber" label="شماره تماس" type="tel" dir="ltr" defaultValue={phone} required />
          <Input id="clinicAddress" name="clinicAddress" label="آدرس محل دستگاه" defaultValue={address} required />
        </CardContent>
      </Card>
      <Card>
        <CardHeader title="شرح درخواست" />
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Select id="serviceType" name="serviceType" label="نوع خدمات" required
              options={[{ value: "", label: "انتخاب نوع خدمات" }, ...options(serviceTypes)]} />
            <Select id="priority" name="priority" label="اولویت درخواستی" defaultValue="MEDIUM" options={options(REQUEST_PRIORITY_LABELS)} />
          </div>
          <Input id="title" name="title" label="عنوان مشکل" required maxLength={180} />
          <Textarea id="problemDescription" name="problemDescription" label="شرح خرابی یا خدمت مورد نیاز" required maxLength={6000} rows={5} />
          <Input type="file" id="file" name="file" accept="image/png,image/jpeg,application/pdf"
            label="پیوست اختیاری · یک تصویر PNG یا JPEG یا سند PDF تا ۵ مگابایت" />
          {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
          <Button type="submit" className="w-full" loading={busy}>ثبت درخواست خدمات</Button>
        </CardContent>
      </Card>
    </form>
  );
}

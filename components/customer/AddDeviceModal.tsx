"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { ModelPhoto, type Model, type Option } from "@/components/devices/DeviceUI";
import { fields, useDeviceMutation } from "@/components/devices/useDeviceMutation";
import { WarrantyFields } from "@/components/devices/WarrantyFields";

export function AddDeviceButton({ models, owners, initiallyOpen = false }: {
  models: Model[]; owners?: Option[]; initiallyOpen?: boolean;
}) {
  const [open, setOpen] = useState(initiallyOpen);
  const [selected, setSelected] = useState("");
  const model = models.find(item => item.id === selected);
  const { busy, send } = useDeviceMutation();
  const close = () => { setOpen(false); setSelected(""); };
  const title = owners ? "ثبت دستگاه برای مشتری" : "درخواست ثبت دستگاه";
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const saved = await send("devices", "POST", fields(event.currentTarget),
      owners ? "دستگاه به نام مشتری ثبت شد." : "درخواست برای تأیید مدیر ارسال شد.");
    if (saved) close();
  }
  return (
    <>
      <Button onClick={() => setOpen(true)}><Plus size={16} />{title}</Button>
      <Modal open={open} onClose={() => !busy && close()} title={title}>
        {!models.length ? <p>هنوز مدل فعالی برای ثبت وجود ندارد.</p> :
          owners && !owners.length ? <p>هنوز مشتری فعالی با پروفایل کامل وجود ندارد.</p> :
          <form onSubmit={submit} className="space-y-4">
            {owners && <Select label="مالک دستگاه" id="customerId" name="customerId" required
              options={[{ value: "", label: "انتخاب مشتری" }, ...owners]} />}
            <Select id="modelId" name="modelId" label="مدل دستگاه" required value={selected}
              onChange={event => setSelected(event.target.value)}
              options={[{ value: "", label: "انتخاب مدل" }, ...models.map(item => ({
                value: item.id, label: item.name + " — " + item.code,
              }))]} />
            {model && <div className="flex items-center gap-3 rounded-xl bg-sky-50 p-3 text-sm text-sky-900">
              <ModelPhoto model={model} />{model.warrantyMonths.toLocaleString("fa-IR")} ماه گارانتی مدل
            </div>}
            <Input required id="serialNumber" name="serialNumber" dir="ltr" maxLength={80}
              label="شماره سریال روی دستگاه" placeholder="KB-2026-001" />
            <Input id="branch" name="branch" maxLength={120} label="شعبه (اختیاری)" />
            {owners ? <WarrantyFields months={model?.warrantyMonths} /> :
              <p className="text-sm leading-6 text-gray-500">پس از تأیید مالکیت توسط مدیر، دستگاه در فهرست خدمات قرار می‌گیرد.</p>}
            <Button className="w-full" loading={busy}>{owners ? "ثبت دستگاه" : "ارسال برای تأیید"}</Button>
          </form>}
      </Modal>
    </>
  );
}

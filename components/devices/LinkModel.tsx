"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import { fields, useDeviceMutation } from "./useDeviceMutation";
import type { Option } from "./DeviceUI";

export function LinkModel({ devices, models }: { devices: Option[]; models: Option[] }) {
  const [open, setOpen] = useState(false);
  const { busy, send } = useDeviceMutation();
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (await send("devices", "PATCH", fields(event.currentTarget), "مدل دستگاه متصل شد.")) {
      setOpen(false);
    }
  }
  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}>اتصال دستگاه قدیمی به مدل</Button>
      <Modal open={open} onClose={() => !busy && setOpen(false)} title="اتصال دستگاه قدیمی">
        <form className="space-y-4" onSubmit={submit}>
          <Select label="دستگاه بدون مدل در نتایج فعلی" id="legacyDevice" name="deviceId" required
            options={[{ value: "", label: "انتخاب دستگاه" }, ...devices]} />
          <Select label="مدل کاتالوگ" id="legacyModel" name="modelId" required
            options={[{ value: "", label: "انتخاب مدل" }, ...models]} />
          <p className="text-sm leading-7 text-gray-600">
            شماره سریال را بررسی کنید. اتصال فقط یک بار انجام می‌شود و مالک، گارانتی و سوابق خدمات تغییری نمی‌کنند.
          </p>
          <Button className="w-full" loading={busy}>تأیید اتصال</Button>
        </form>
      </Modal>
    </>
  );
}

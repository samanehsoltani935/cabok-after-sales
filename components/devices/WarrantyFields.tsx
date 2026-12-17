"use client";

import { useState } from "react";
import { Input } from "@/components/ui/Input";
import { warrantyEnd } from "@/lib/domain/device-warranty";

export function WarrantyFields({ months }: { months?: number }) {
  const [purchase, setPurchase] = useState("");
  const [installation, setInstallation] = useState("");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const from = start || installation || purchase;
  return (
    <fieldset className="space-y-3">
      <legend className="text-sm font-bold">تاریخ‌ها (میلادی)</legend>
      <div className="grid gap-3 sm:grid-cols-2">
        <Input type="date" dir="ltr" label="تاریخ خرید" id="purchaseDate" name="purchaseDate"
          required onChange={e => setPurchase(e.target.value)} />
        <Input type="date" dir="ltr" label="تاریخ نصب" id="installationDate" name="installationDate"
          min={purchase} onChange={e => setInstallation(e.target.value)} />
        <Input type="date" dir="ltr" label="شروع گارانتی" id="warrantyStartDate" name="warrantyStartDate"
          min={purchase} onChange={e => setStart(e.target.value)} />
        <Input type="date" dir="ltr" label="پایان گارانتی" id="warrantyEndDate" name="warrantyEndDate"
          min={from} onChange={e => setEnd(e.target.value)} />
      </div>
      <p className="text-xs leading-6 text-gray-500">اگر تاریخ گارانتی خالی باشد، از تاریخ نصب یا در نبود آن از تاریخ خرید و مدت گارانتی مدل استفاده می‌شود.</p>
      {/^\d{4}-\d{2}-\d{2}$/.test(from) && months && <p className="rounded-xl bg-sky-50 p-3 text-sm text-primary">
        دوره گارانتی از <bdi>{from}</bdi> تا <bdi>{end || warrantyEnd(from, months)}</bdi>
      </p>}
    </fieldset>
  );
}

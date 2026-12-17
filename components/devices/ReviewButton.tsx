"use client";

import { useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { Textarea } from "@/components/ui/Textarea";
import { fields, useDeviceMutation } from "./useDeviceMutation";
import { WarrantyFields } from "./WarrantyFields";

export function ReviewButton({ id, owner, serial, name, months, active }: {
  id: string; owner: string; serial: string; name: string; months: number; active: boolean;
}) {
  const [decision, setDecision] = useState<"APPROVED" | "REJECTED" | null>(null);
  const { busy, send } = useDeviceMutation();
  const approve = decision === "APPROVED";
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const ok = await send("device-registrations", "PATCH", {
      id, decision, ...fields(event.currentTarget),
    }, approve ? "مالکیت دستگاه تأیید شد." : "درخواست رد شد.");
    if (ok) setDecision(null);
  }
  return (
    <div className="flex flex-wrap gap-2">
      <Button size="sm" disabled={!active} onClick={() => setDecision("APPROVED")}>تأیید مالکیت</Button>
      <Button size="sm" variant="outline" onClick={() => setDecision("REJECTED")}>رد درخواست</Button>
      {!active && <span className="text-xs text-amber-700">مدل یا مالک غیرفعال است</span>}
      <Modal open={!!decision} onClose={() => !busy && setDecision(null)}
        title={approve ? "تأیید مالکیت دستگاه" : "رد درخواست ثبت"}>
        <form className="space-y-4" onSubmit={submit}>
          <div className="rounded-xl bg-gray-50 p-3 text-sm leading-7">
            <p>{owner}</p><p>{name} · <bdi dir="ltr">{serial}</bdi></p>
          </div>
          {approve ? <WarrantyFields months={months} /> :
            <Textarea id="reason" label="دلیل رد برای مشتری" name="rejectionReason" required minLength={2} maxLength={500} />}
          <Button className="w-full" loading={busy} variant={approve ? "primary" : "danger"}>
            {approve ? "تأیید و ثبت دستگاه" : "ثبت دلیل و رد درخواست"}
          </Button>
        </form>
      </Modal>
    </div>
  );
}

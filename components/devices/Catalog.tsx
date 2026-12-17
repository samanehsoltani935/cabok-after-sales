"use client";

import { useState } from "react";
import { Pencil, Plus } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";
import { ModelPhoto, type Model } from "./DeviceUI";
import { fields, useDeviceMutation } from "./useDeviceMutation";

async function thumbnail(file: File) {
  if (file.size > 5 * 1024 * 1024 || !["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
    throw new Error();
  }
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, 420 / Math.max(bitmap.width, bitmap.height));
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d")!;
    context.fillStyle = "white";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.8);
  } finally {
    bitmap.close();
  }
}

export function Catalog({ models }: { models: Model[] }) {
  const [editor, setEditor] = useState<Model | "new" | null>(null);
  const [image, setImage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const { toast } = useToast();
  const { busy, send } = useDeviceMutation();
  const editing = editor === "new" ? null : editor;

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = fields(event.currentTarget);
    const ok = await send("device-models", editing ? "PATCH" : "POST", {
      ...values, image, id: editing?.id, warrantyMonths: Number(values.warrantyMonths),
    }, "مدل دستگاه ذخیره شد.");
    if (ok) setEditor(null);
  }

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">مدل‌های دستگاه</h1>
          <p className="mt-2 text-sm text-gray-500">فقط مدل‌های فعال برای ثبت دستگاه قابل انتخاب هستند.</p>
        </div>
        <Button onClick={() => { setImage(null); setEditor("new"); }}><Plus size={16} />مدل جدید</Button>
      </div>
      {!models.length && <p className="rounded-2xl border border-dashed bg-white p-8 text-center text-gray-600">برای شروع، اولین مدل دستگاه را تعریف کنید.</p>}
      <div className="grid gap-4 md:grid-cols-2">
        {models.map(model => (
          <article key={model.id} className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
            <div className="flex items-center gap-4">
              <ModelPhoto model={model} />
              <div className="min-w-0 flex-1 break-words">
                <h2 className="font-bold">{model.name}</h2>
                <bdi dir="ltr" className="font-mono text-xs text-gray-500">{model.code}</bdi>
                <p className="text-sm text-gray-600">{model.warrantyMonths.toLocaleString("fa-IR")} ماه گارانتی</p>
              </div>
              <span className={model.isActive ? "text-sm text-emerald-700" : "text-sm text-gray-500"}>
                {model.isActive ? "فعال" : "غیرفعال"}
              </span>
            </div>
            <div className="mt-4 flex flex-wrap gap-2 border-t pt-3">
              <Button size="sm" variant="outline" onClick={() => { setImage(model.image); setEditor(model); }}>
                <Pencil size={14} />ویرایش
              </Button>
              <Button size="sm" variant="ghost" disabled={busy} onClick={() =>
                send("device-models", "PATCH", { id: model.id, isActive: !model.isActive }, "وضعیت مدل تغییر کرد.")}>
                {model.isActive ? "غیرفعال کردن" : "فعال کردن"}
              </Button>
            </div>
          </article>
        ))}
      </div>
      <Modal open={!!editor} onClose={() => !loading && !busy && setEditor(null)}
        title={editing ? "ویرایش مدل دستگاه" : "مدل جدید"}>
        <form className="space-y-4" onSubmit={save}>
          <Input name="name" id="name" label="نام مدل" required maxLength={120} defaultValue={editing?.name} />
          <Input name="code" id="code" label="کد مدل" dir="ltr" required maxLength={80} defaultValue={editing?.code} />
          <Input type="number" name="warrantyMonths" id="months" label="مدت گارانتی (ماه)"
            min={1} max={600} required defaultValue={editing?.warrantyMonths} />
          <Input type="file" id="picture" label="تصویر مدل (حداکثر ۵ مگابایت)"
            accept="image/jpeg,image/png,image/webp" disabled={loading}
            onChange={async event => {
              const file = event.target.files?.[0];
              if (!file) return;
              setLoading(true);
              try { setImage(await thumbnail(file)); }
              catch { toast("تصویر معتبر JPG، PNG یا WebP تا ۵ مگابایت انتخاب کنید.", "error"); }
              finally { setLoading(false); }
            }} />
          {image && <div className="flex items-center gap-3">
            <ModelPhoto model={{ name: "پیش‌نمایش", image }} />
            <Button type="button" size="sm" variant="ghost" onClick={() => setImage(null)}>حذف تصویر</Button>
          </div>}
          <p className="text-xs leading-6 text-gray-500">تغییر مدت گارانتی فقط برای دستگاه‌هایی اعمال می‌شود که از این پس ثبت یا تأیید می‌شوند.</p>
          <Button className="w-full" loading={busy || loading}>ذخیره مدل</Button>
        </form>
      </Modal>
    </section>
  );
}

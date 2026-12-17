"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { useToast } from "@/components/ui/Toast";
import { profileSchema } from "@/lib/validations/schemas";
import type { z } from "zod";

export default function ProfilePage() {
  const { toast } = useToast();
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const { register, reset, handleSubmit, formState: { errors, isSubmitting } } =
    useForm<z.input<typeof profileSchema>>();

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const res = await fetch("/api/me", { cache: "no-store", signal: controller.signal });
        if (res.status === 401) return router.replace("/login");
        if (!res.ok) throw new Error();
        const { user, profile } = await res.json();
        reset({ fullName: user.fullName, phone: user.phone ?? "",
          clinicName: profile?.clinicName ?? "", clinicAddress: profile?.clinicAddress ?? "" });
        setReady(true);
      } catch {
        if (!controller.signal.aborted) toast("بارگذاری پروفایل ممکن نشد.", "error");
      }
    }
    void load();
    return () => controller.abort();
  }, [reset, router, toast]);

  const onSubmit = handleSubmit(async values => {
    const parsed = profileSchema.safeParse(values);
    if (!parsed.success) return toast(parsed.error.issues[0].message, "error");
    try {
      const res = await fetch("/api/me", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });
      const json = await res.json();
      toast(json.message, res.ok ? "success" : "error");
      if (res.ok) router.refresh();
    } catch {
      toast("خطا در ارتباط با سرور", "error");
    }
  });

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-lg font-bold text-gray-900">پروفایل کلینیک</h1>
        <p className="text-sm text-gray-500 mt-1">
          اطلاعات کلینیک و راه‌های تماس را ویرایش کن
        </p>
      </div>

      <form
        onSubmit={onSubmit}
        className="rounded-2xl border border-gray-100 bg-white shadow-sm p-5 space-y-4"
      >
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Field label="نام کلینیک" error={errors.clinicName?.message}>
            <input
              {...register("clinicName", { required: "نام کلینیک الزامی است" })}
              className="w-full rounded-xl border border-gray-200 px-3 py-2.5 outline-none focus:ring-2 focus:ring-primary/20"
            />
          </Field>

          <Field label="نام مدیر/مسئول" error={errors.fullName?.message}>
            <input
              {...register("fullName", { required: "نام مسئول الزامی است" })}
              className="w-full rounded-xl border border-gray-200 px-3 py-2.5 outline-none focus:ring-2 focus:ring-primary/20"
            />
          </Field>

          <Field label="شماره تماس" error={errors.phone?.message}>
            <input
              dir="ltr"
              {...register("phone")}
              className="w-full rounded-xl border border-gray-200 px-3 py-2.5 outline-none focus:ring-2 focus:ring-primary/20"
            />
          </Field>
        </div>

        <Field label="آدرس">
          <textarea
            rows={4}
            {...register("clinicAddress")}
            className="w-full rounded-xl border border-gray-200 px-3 py-2.5 outline-none focus:ring-2 focus:ring-primary/20 resize-none"
          />
        </Field>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={!ready || isSubmitting}
            className="px-5 py-2.5 rounded-xl bg-primary text-white text-sm font-semibold hover:bg-primary/90 transition"
          >
            ذخیره تغییرات
          </button>
        </div>
      </form>
    </div>
  );
}

function Field({
  label,
  error,
  children,
}: {
  label: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label className="block text-sm font-semibold text-gray-700 mb-2">
        {label}
      </label>
      {children}
      <div className="mt-1 min-h-[20px] text-xs text-rose-600">{error || ""}</div>
    </div>
  );
}

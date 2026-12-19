"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Input } from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Textarea";
import { Button } from "@/components/ui/Button";
import { Card, CardContent } from "@/components/ui/Card";
import { useToast } from "@/components/ui/Toast";

type SparePart = {
  id: string;
  name: string;
  stockQuantity: number;
};

export default function NewServiceReportPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { toast } = useToast();

  const [parts, setParts] = useState<SparePart[]>([]);
  const [loading, setLoading] = useState(false);

  const requestId = searchParams.get("requestId") || "";

  useEffect(() => {
    fetch("/api/spare-parts", {
      cache: "no-store",
    })
      .then((response) => response.json())
      .then((json) => {
        if (json.success) {
          setParts(json.data || []);
        }
      })
      .catch(() => {
        setParts([]);
      });
  }, []);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (!requestId) {
      toast("شناسه درخواست مشخص نیست", "error");
      return;
    }

    const formData = new FormData(e.currentTarget);

    const actionsDone = String(formData.get("actionsDone") || "").trim();
    const technicalNotes = String(formData.get("technicalNotes") || "").trim();
    const sparePartId = String(formData.get("sparePartId") || "");
    const quantity = Number(formData.get("quantity") || 0);

    if (!actionsDone) {
      toast("اقدامات انجام‌شده را وارد کنید", "error");
      return;
    }

    const body = {
      requestId,
      actionsDone,
      technicalNotes,
      finalStatus: "COMPLETED",
      spareParts:
        sparePartId && quantity > 0
          ? [
              {
                sparePartId,
                quantity,
              },
            ]
          : undefined,
    };

    setLoading(true);

    try {
      const res = await fetch("/api/service-reports", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      });

      const json = await res.json();

      if (json.success) {
        toast("گزارش سرویس با موفقیت ثبت شد", "success");
        router.push(`/technician/requests/${requestId}`);
        router.refresh();
      } else {
        toast(json.error || "خطا در ثبت گزارش سرویس", "error");
      }
    } catch {
      toast("خطا در ارتباط با سرور", "error");
    } finally {
      setLoading(false);
    }
  }

  if (!requestId) {
    return (
      <div className="max-w-2xl space-y-5">
        <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
          <h1 className="text-lg font-bold text-gray-900">
            ثبت گزارش سرویس
          </h1>

          <p className="mt-2 text-sm leading-6 text-gray-500">
            شناسه درخواست در آدرس صفحه وجود ندارد. برای ثبت گزارش، ابتدا از
            صفحه جزئیات درخواست وارد شوید.
          </p>

          <Link
            href="/technician/requests"
            className="mt-4 inline-flex rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white"
          >
            بازگشت به درخواست‌ها
          </Link>
        </div>
      </div>
    );
  }

  const partOptions = [
    {
      value: "",
      label: "بدون قطعه مصرفی",
    },
    ...parts.map((part) => ({
      value: part.id,
      label: `${part.name} - موجودی: ${part.stockQuantity}`,
    })),
  ];

  return (
    <div className="max-w-2xl space-y-5">
      <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
        <Link
          href={`/technician/requests/${requestId}`}
          className="text-sm font-medium text-primary hover:underline"
        >
          بازگشت
        </Link>

        <h1 className="mt-4 text-lg font-bold text-gray-900">
          ثبت گزارش سرویس
        </h1>

        <p className="mt-1 text-sm leading-6 text-gray-500">
          اقدامات انجام‌شده، یادداشت فنی و قطعات مصرفی مربوط به این درخواست را
          ثبت کنید.
        </p>
      </div>

      <Card>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <input type="hidden" name="requestId" value={requestId} />

            <Textarea
              id="actionsDone"
              name="actionsDone"
              label="نتیجه خدمات برای مشتری (حداقل ۱۰ نویسه)"
              placeholder="مثلاً بررسی دستگاه، تست عملکرد، تنظیمات مجدد یا تعویض قطعه"
              required
              rows={4}
            />

            <Textarea
              id="technicalNotes"
              name="technicalNotes"
              label="یادداشت فنی داخلی (مخفی از مشتری)"
              placeholder="توضیحات تکمیلی کارشناس فنی"
              rows={3}
            />

            <div>
              <label
                htmlFor="sparePartId"
                className="mb-1 block text-sm font-medium text-gray-700"
              >
                قطعه مصرفی
              </label>

              <select
                id="sparePartId"
                name="sparePartId"
                className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-sm text-gray-700 outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/10"
              >
                {partOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>

            <Input
              id="quantity"
              name="quantity"
              type="number"
              label="تعداد قطعه مصرفی"
              defaultValue={0}
              min={0}
            />

            <Button type="submit" loading={loading} className="w-full">
              ثبت گزارش سرویس
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

"use client";

import { useState } from "react";
import { loginSchema } from "@/lib/validations/schemas";
import { canVisit, getDashboardPath } from "@/lib/auth/policy";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { Card, CardContent } from "@/components/ui/Card";
import { useToast } from "@/components/ui/Toast";

export default function LoginForm() {
  const searchParams = useSearchParams();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    const formData = new FormData(e.currentTarget);

    const identifier = String(formData.get("email") || "").trim();
    const password = String(formData.get("password") || "");

    const parsed = loginSchema.safeParse({ identifier, password });
    if (!parsed.success) return toast(parsed.error.issues[0].message, "error");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: "include",
        body: JSON.stringify(parsed.data),
      });

      const json = await res.json();

      if (!res.ok) {
        toast(json.message || json.error || "خطا در ورود به سامانه", "error");
        return;
      }

      toast(json.message || "ورود با موفقیت انجام شد", "success");

      const role = json.user.role;
      const path = searchParams.get("redirect") || "";
      const safe = /^\/[a-zA-Z0-9_/-]+$/.test(path) && canVisit(role, path);
      window.location.replace(safe ? path : getDashboardPath(role));
    } catch {
      toast("خطا در ارتباط با سرور", "error");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-[70vh] items-center justify-center bg-[#f8fafc] px-4 py-12">
      <Card className="w-full max-w-md">
        <CardContent>
          <div className="mb-6 text-center">
            <h1 className="text-xl font-bold text-gray-900">ورود اعضا</h1>

            <p className="mt-2 text-sm font-medium text-primary">
              سامانه خدمات پس از فروش کابوک طب
            </p>

            <p className="mt-2 text-xs leading-6 text-gray-500">
              مشتریان، کارشناسان فنی، پشتیبان‌ها و مدیران از این بخش وارد پنل
              اختصاصی خود می‌شوند.
            </p>
          </div>

          <form noValidate onSubmit={handleSubmit} className="space-y-4">
            <Input
              id="email"
              name="email"
              type="text"
              autoComplete="username"
              label="ایمیل یا شماره تماس"
              placeholder="email@example.com"
              dir="ltr"
              required
            />

            <Input
              id="password"
              name="password"
              type="password"
              autoComplete="current-password"
              label="رمز عبور"
              required
            />

            <Button type="submit" loading={loading} className="w-full">
              ورود به سامانه
            </Button>
          </form>

          <p className="mt-6 text-center text-sm text-gray-500">
            حساب مشتری ندارید؟{" "}
            <Link href="/register" className="font-semibold text-primary hover:underline">
              ثبت‌نام مشتریان
            </Link>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}

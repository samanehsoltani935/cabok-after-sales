"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/ui/Toast";

export function useDeviceMutation() {
  const router = useRouter();
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);
  async function send(path: string, method: "POST" | "PATCH", body: object, message: string) {
    setBusy(true);
    try {
      const response = await fetch("/api/" + path, {
        method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
      });
      if (response.status === 401) {
        router.replace("/login");
        return false;
      }
      const result = await response.json();
      if (!response.ok) {
        toast(result.error || result.message || "درخواست انجام نشد.", "error");
        return false;
      }
      toast(message, "success");
      router.refresh();
      return true;
    } catch {
      toast("ارتباط با سرور برقرار نشد.", "error");
      return false;
    } finally {
      setBusy(false);
    }
  }
  return { busy, send };
}

export function fields(form: HTMLFormElement) {
  return Object.fromEntries(Array.from(new FormData(form)).filter(([, value]) => value !== ""));
}

"use client";

import { LogOut } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";

export function LogoutButton() {
  const { toast } = useToast();

  async function handleLogout() {
    try {
      const res = await fetch("/api/auth/logout", { method: "POST" });
      if (!res.ok) throw new Error();
      window.location.replace("/login");
    } catch {
      toast("خروج کامل تأیید نشد. دوباره تلاش کنید.", "error");
    }
  }

  return (
    <Button
      variant="ghost"
      size="sm"
      className="w-full justify-center text-red-500 hover:bg-red-50"
      onClick={handleLogout}
    >
      <LogOut size={16} />
      خروج
    </Button>
  );
}

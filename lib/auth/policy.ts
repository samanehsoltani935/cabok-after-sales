import type { UserRole } from "@prisma/client";

export const AUTH_COOKIE = "cabok_teb_token";
export const roles = ["MANAGER", "SUPPORT", "TECHNICIAN", "CUSTOMER"] as const;

export function getDashboardPath(role: UserRole) {
  if (role === "CUSTOMER") return "/customer/dashboard";
  if (role === "TECHNICIAN") return "/technician/requests";
  return "/manager/dashboard";
}

export function canVisit(role: UserRole, path: string) {
  const within = (root: string) => path === root || path.startsWith(root + "/");
  switch (role) {
    case "CUSTOMER": return within("/customer") || within("/dashboard");
    case "TECHNICIAN": return within("/technician");
    case "MANAGER": return within("/manager");
    case "SUPPORT":
      return ["dashboard", "requests", "notifications"].some(
        section => within("/manager/" + section)
      );
    default: return false;
  }
}

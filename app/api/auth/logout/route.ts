import { logout } from "@/lib/auth/session";
import { authResponse, authFailure } from "@/lib/api/auth";

export async function POST() {
  try {
    await logout();
    return authResponse({ success: true, message: "خروج موفق بود." });
  } catch (error) {
    return authFailure(error);
  }
}

import { loginSchema } from "@/lib/validations/schemas";
import { loginUser } from "@/lib/services/auth.service";
import { getDashboardPath } from "@/lib/auth/policy";
import { authResponse, authFailure, invalidInput } from "@/lib/api/auth";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const parsed = loginSchema.safeParse({
    identifier: body?.identifier ?? body?.email ?? body?.phone, password: body?.password,
  });
  if (!parsed.success) return invalidInput(parsed.error);
  try {
    const user = await loginUser(parsed.data.identifier, parsed.data.password);
    if (!user) return authResponse({ message: "اطلاعات ورود صحیح نیست یا حساب غیرفعال است." }, 401);
    return authResponse({ user, redirectTo: getDashboardPath(user.role), message: "ورود موفق بود." });
  } catch (error) {
    return authFailure(error);
  }
}

import { registerSchema } from "@/lib/validations/schemas";
import { registerCustomer } from "@/lib/services/auth.service";
import { authResponse, authFailure, invalidInput } from "@/lib/api/auth";

export async function POST(request: Request) {
  const parsed = registerSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return invalidInput(parsed.error);
  try {
    const user = await registerCustomer(parsed.data);
    return authResponse({ user, message: "ثبت‌نام با موفقیت انجام شد." }, 201);
  } catch (error) {
    return authFailure(error);
  }
}

import { NextResponse } from "next/server";
import { DuplicateContact } from "@/lib/services/auth.service";
import type { ZodError } from "zod";

export function authResponse(body: object, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
}

export function invalidInput(error: ZodError) {
  const message = error.issues[0]?.message;
  return authResponse({ message: message && /^[آ-ی]/.test(message) ? message : "اطلاعات ارسالی معتبر نیست." }, 400);
}

export function authFailure(error: unknown) {
  const code = error && typeof error === "object" && "code" in error ? error.code : null;
  if (error instanceof DuplicateContact || code === "P2002") {
    return authResponse({ message: "این ایمیل یا شماره تماس قبلاً ثبت شده است." }, 409);
  }
  if (code === "P2034" || code === "P2025") {
    return authResponse({ message: "اطلاعات تغییر کرده است. دوباره تلاش کنید." }, 409);
  }
  return authResponse({ message: "در حال حاضر انجام عملیات ممکن نیست. دوباره تلاش کنید." }, 500);
}

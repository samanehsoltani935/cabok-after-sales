import type { NextRequest } from "next/server";
import { resolveSession } from "./session";
import { AUTH_COOKIE } from "./policy";

export function getApiSession(request: NextRequest) {
  return resolveSession(request.cookies.get(AUTH_COOKIE)?.value);
}

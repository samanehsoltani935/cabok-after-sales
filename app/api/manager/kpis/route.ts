import { getManagerKpis } from "@/lib/services/request.service";
import type { NextRequest } from "next/server";
import { getApiSession } from "@/lib/auth/api-session";
import { requireRole } from "@/lib/api/helpers";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const denied = requireRole(await getApiSession(request), ["MANAGER", "SUPPORT"]);
  if (denied) return denied;
  return NextResponse.json(await getManagerKpis());
}

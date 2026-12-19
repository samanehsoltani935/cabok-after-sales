import type { NextRequest } from "next/server";
import { apiSuccess } from "@/lib/api/helpers";
import { authorized, parse } from "@/lib/api/requests";
import { statusChangeSchema } from "@/lib/validations/schemas";
import { updateRequest } from "@/lib/services/request.service";

export async function PUT(request: NextRequest, { params }: { params: { id: string } }) {
  return authorized(request, ["MANAGER", "SUPPORT", "TECHNICIAN"], async actor => {
    const input = parse(statusChangeSchema, await request.json().catch(() => null));
    return apiSuccess(await updateRequest(params.id, actor, { kind: "status", ...input }));
  });
}

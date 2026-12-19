import type { NextRequest } from "next/server";
import { apiSuccess } from "@/lib/api/helpers";
import { authorized, parse } from "@/lib/api/requests";
import { assignTechnicianSchema } from "@/lib/validations/schemas";
import { updateRequest } from "@/lib/services/request.service";

export async function PUT(request: NextRequest, { params }: { params: { id: string } }) {
  return authorized(request, ["MANAGER", "SUPPORT"], async actor => {
    const input = parse(assignTechnicianSchema, await request.json().catch(() => null));
    return apiSuccess(await updateRequest(params.id, actor, { kind: "assign", ...input }));
  });
}

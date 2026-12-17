import { deviceBody, deviceRoute } from "@/lib/api/devices";
import { apiSuccess } from "@/lib/api/helpers";
import { customerClaims, reviewClaim } from "@/lib/services/device.service";
import { reviewInput } from "@/lib/validations/devices";

export const dynamic = "force-dynamic";

export const GET = deviceRoute(["CUSTOMER"], async (_, actor) =>
  apiSuccess(await customerClaims(actor.userId)));

export const PATCH = deviceRoute(["MANAGER"], async (request, actor) =>
  apiSuccess(await reviewClaim(actor.userId, await deviceBody(request, reviewInput))));

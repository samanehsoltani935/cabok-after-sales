import { deviceRoute } from "@/lib/api/devices";
import { apiError, apiSuccess } from "@/lib/api/helpers";
import { customerDevice } from "@/lib/services/device.service";
import { coverage } from "@/lib/domain/device-warranty";

export const dynamic = "force-dynamic";

export const GET = deviceRoute(["CUSTOMER"], async (request, actor) => {
  const id = request.nextUrl.pathname.split("/").filter(Boolean).pop()!;
  const device = await customerDevice(id, actor.userId);
  return device ? apiSuccess({ ...device, warrantyStatus: coverage(device) })
    : apiError("دستگاه یافت نشد.", 404);
});

import { deviceBody, deviceRoute } from "@/lib/api/devices";
import { apiSuccess } from "@/lib/api/helpers";
import { assignDevice, customerDevices, linkLegacyModel, submitClaim } from "@/lib/services/device.service";
import { assignInput, claimInput, linkInput } from "@/lib/validations/devices";
import { coverage } from "@/lib/domain/device-warranty";

export const dynamic = "force-dynamic";

export const GET = deviceRoute(["CUSTOMER"], async (_, actor) => {
  const devices = await customerDevices(actor.userId);
  return apiSuccess(devices.map(device => ({
    ...device, model: device.catalogModel?.name ?? device.model, warrantyStatus: coverage(device),
  })));
});

export const POST = deviceRoute(["CUSTOMER", "MANAGER"], async (request, actor) => {
  if (actor.role === "MANAGER") {
    return apiSuccess(await assignDevice(await deviceBody(request, assignInput)), 201);
  }
  return apiSuccess(await submitClaim(actor.userId, await deviceBody(request, claimInput)), 201);
});

export const PATCH = deviceRoute(["MANAGER"], async request => {
  const { deviceId, modelId } = await deviceBody(request, linkInput);
  return apiSuccess(await linkLegacyModel(deviceId, modelId));
});

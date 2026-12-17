import { deviceBody, deviceRoute } from "@/lib/api/devices";
import { apiSuccess } from "@/lib/api/helpers";
import { catalog } from "@/lib/services/device.service";
import { catalogInput, catalogUpdate } from "@/lib/validations/devices";
import { prisma } from "@/lib/db/prisma";

export const dynamic = "force-dynamic";

export const GET = deviceRoute(["MANAGER", "CUSTOMER"], async (_, actor) =>
  apiSuccess(await catalog(actor.role === "MANAGER")));

export const POST = deviceRoute(["MANAGER"], async request => {
  const data = await deviceBody(request, catalogInput);
  return apiSuccess(await prisma.deviceModel.create({ data, select: { id: true } }), 201);
});

export const PATCH = deviceRoute(["MANAGER"], async request => {
  const { id, ...data } = await deviceBody(request, catalogUpdate);
  return apiSuccess(await prisma.deviceModel.update({ where: { id }, data, select: { id: true } }));
});

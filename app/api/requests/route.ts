import type { NextRequest } from "next/server";
import { apiError, apiSuccess } from "@/lib/api/helpers";
import { authorized, parse, RequestError } from "@/lib/api/requests";
import { serviceRequestSchema } from "@/lib/validations/schemas";
import { filtersSchema } from "@/lib/validations/request-filters";
import { createServiceRequest, getRequestById, listRequests, type DocumentInput } from "@/lib/services/request.service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  return authorized(request, ["CUSTOMER", "TECHNICIAN", "MANAGER", "SUPPORT"], async actor => {
    const params = request.nextUrl.searchParams;
    const id = params.get("id");
    if (id) {
      const row = await getRequestById(id, actor);
      return row ? apiSuccess(row) : apiError("درخواست پیدا نشد.", 404);
    }
    const filters = parse(filtersSchema, Object.fromEntries(Array.from(params).filter(([, value]) => value)));
    return apiSuccess(await listRequests(actor, filters));
  });
}

async function documentInput(value: FormDataEntryValue | null): Promise<DocumentInput | undefined> {
  if (!value || (typeof value !== "string" && !value.name && !value.size)) return;
  if (typeof value === "string" || !value.size || value.size > 5 * 1024 * 1024) {
    throw new RequestError("یک فایل تا ۵ مگابایت انتخاب کنید.");
  }
  const content = Buffer.from(await value.arrayBuffer());
  const signatures: Record<string, string> = {
    "image/png": "89504e470d0a1a0a", "image/jpeg": "ffd8ff", "application/pdf": "255044462d",
  };
  const signature = signatures[value.type];
  if (!signature || content.subarray(0, 8).toString("hex").indexOf(signature) !== 0) {
    throw new RequestError("فقط فایل معتبر PDF، PNG یا JPEG مجاز است.");
  }
  return { fileName: value.name.slice(0, 180), fileType: value.type, content };
}

export async function POST(request: NextRequest) {
  return authorized(request, ["CUSTOMER"], async actor => {
    if (Number(request.headers.get("content-length")) > 6 * 1024 * 1024) throw new RequestError("حجم درخواست زیاد است.", 413);
    let data: unknown;
    let file: DocumentInput | undefined;
    if (request.headers.get("content-type")?.startsWith("multipart/form-data")) {
      const form = await request.formData();
      if (form.getAll("file").length > 1) throw new RequestError("فقط یک پیوست مجاز است.");
      file = await documentInput(form.get("file"));
      form.delete("file");
      data = Object.fromEntries(form);
    } else data = await request.json().catch(() => null);
    const input = parse(serviceRequestSchema, data);
    const result = await createServiceRequest(actor.userId, input, file);
    return apiSuccess(result, result.replay ? 200 : 201);
  });
}

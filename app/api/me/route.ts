import { getSession, createSession } from "@/lib/auth/session";
import { authResponse, authFailure, invalidInput } from "@/lib/api/auth";
import { profileSchema } from "@/lib/validations/schemas";
import { saveProfile } from "@/lib/services/auth.service";
import { prisma } from "@/lib/db/prisma";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const session = await getSession();
    if (!session) return authResponse({ authenticated: false, user: null }, 401);
    const profile = session.role === "CUSTOMER" ? await prisma.customerProfile.findUnique({
      where: { userId: session.userId },
      select: { clinicName: true, clinicAddress: true },
    }) : null;
    return authResponse({ authenticated: true, user: session.user, profile });
  } catch (error) {
    return authFailure(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const session = await getSession();
    if (!session) return authResponse({ message: "ابتدا وارد شوید." }, 401);
    if (session.role !== "CUSTOMER") return authResponse({ message: "دسترسی غیرمجاز است." }, 403);
    const parsed = profileSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return invalidInput(parsed.error);
    const { updatedAt } = await saveProfile(session.userId, parsed.data);
    await createSession({ userId: session.userId, role: session.role, version: updatedAt.getTime() });
    return authResponse({ message: "پروفایل ذخیره شد." });
  } catch (error) {
    return authFailure(error);
  }
}

import { NextResponse, type NextRequest } from "next/server";
import { verifyToken } from "@/lib/auth/jwt";
import { AUTH_COOKIE, canVisit, getDashboardPath } from "@/lib/auth/policy";

export async function middleware(request: NextRequest) {
  const path = request.nextUrl.pathname;
  if (path.startsWith("/uploads/")) {
    if (!/^\/uploads\/attachments\/[\w-]+(?:\.[a-zA-Z0-9]+)?$/.test(path)) {
      return new NextResponse(null, { status: 404 });
    }
    const target = request.nextUrl.clone();
    target.pathname = path.replace("/uploads/", "/api/");
    return NextResponse.rewrite(target);
  }
  if (path.startsWith("/api/")) {
    if (!["GET", "HEAD", "OPTIONS"].includes(request.method)) {
      const origin = request.headers.get("origin");
      const site = request.headers.get("sec-fetch-site");
      if ((site && site !== "same-origin" && site !== "none") ||
          (origin && origin !== request.nextUrl.protocol + "//" + request.headers.get("host"))) {
        return NextResponse.json({ message: "مبدأ درخواست معتبر نیست." }, { status: 403 });
      }
    }
    const response = NextResponse.next();
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  }
  const token = request.cookies.get(AUTH_COOKIE)?.value;
  const session = token && await verifyToken(token);
  if (!session) {
    const login = new URL("/login", request.url);
    login.searchParams.set("redirect", path);
    return NextResponse.redirect(login);
  }
  if (path === "/dashboard" || !canVisit(session.role, path)) {
    return NextResponse.redirect(new URL(getDashboardPath(session.role), request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/api/:path*", "/uploads/:path*", "/customer/:path*", "/technician/:path*", "/manager/:path*", "/dashboard/:path*"],
};

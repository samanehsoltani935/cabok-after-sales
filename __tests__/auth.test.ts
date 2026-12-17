import { beforeEach, afterEach, describe, it, expect, vi } from "vitest";
import { createHash, randomBytes } from "node:crypto";
import { NextRequest } from "next/server";
import { POST as register } from "@/app/api/auth/register/route";
import { POST as login } from "@/app/api/auth/login/route";
import { POST as logout } from "@/app/api/auth/logout/route";
import { GET as me, PATCH as profile } from "@/app/api/me/route";
import { GET as users, PUT as change } from "@/app/api/users/route";
import { GET as requests } from "@/app/api/requests/route";
import { POST as message } from "@/app/api/messages/route";
import { GET as reports } from "@/app/api/service-reports/route";
import { GET as download } from "@/app/api/attachments/[name]/route";
import { signToken, verifyToken } from "@/lib/auth/jwt";
import { AUTH_COOKIE, canVisit, roles } from "@/lib/auth/policy";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { registerSchema } from "@/lib/validations/schemas";
import { middleware } from "@/middleware";

const db = vi.hoisted(() => ({
  user: {
    findFirst: vi.fn(), findUnique: vi.fn(), findMany: vi.fn(),
    update: vi.fn(), updateMany: vi.fn(), create: vi.fn(),
  },
  customerProfile: { findUnique: vi.fn() },
  serviceRequest: { findMany: vi.fn(), findFirst: vi.fn(), update: vi.fn() },
  attachment: { findFirst: vi.fn() },
  serviceReport: { findMany: vi.fn() },
  $transaction: vi.fn(),
}));
const jar = vi.hoisted(() => ({ set: vi.fn(), get: vi.fn(), delete: vi.fn() }));
vi.mock("@/lib/db/prisma", () => ({ prisma: db }));
vi.mock("next/headers", () => ({ cookies: () => jar }));

const password = randomBytes(18).toString("hex");
const contact = { fullName: "کاربر آزمایشی", email: "sample@example.invalid", phone: "09100000000" };
const input = { ...contact, clinicName: "کلینیک آزمایشی", password };
const updatedAt = new Date();
const user = { id: "sample", ...contact, role: "CUSTOMER" as const };
const account = { ...user, updatedAt, isActive: true,
  passwordHash: createHash("sha256").update(password).digest("hex") };
const claims = { userId: user.id, role: user.role, version: updatedAt.getTime() };
const post = (body: object) => new NextRequest("https://example.invalid/api", {
  method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" },
});

async function authenticated(role: typeof roles[number] = "CUSTOMER", url = "/api") {
  const value = await signToken({ ...claims, role });
  const request = new NextRequest("https://example.invalid" + url);
  request.cookies.set(AUTH_COOKIE, value);
  db.user.findUnique.mockResolvedValue({ ...account, role });
  jar.get.mockReturnValue({ value });
  return request;
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("JWT_SECRET", randomBytes(32).toString("hex"));
  vi.stubEnv("JWT_EXPIRES_IN", "1h");
  db.$transaction.mockImplementation(callback => callback(db));
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe("customer registration", () => {
  it("uses a single nested write with bcrypt and discloses only public fields", async () => {
    db.user.create.mockResolvedValue(user);
    const res = await register(post({ ...input, phone: "۰۹۱۰۰۰۰۰۰۰۰", email: contact.email.toUpperCase() }));
    expect(res.status).toBe(201);
    expect((await res.json()).user).toEqual(user);
    expect(db.$transaction).toHaveBeenCalledOnce();
    const { data, select } = db.user.create.mock.calls[0][0];
    expect(data.role).toBe("CUSTOMER");
    expect(data.email).toBe(contact.email);
    expect(data.phone).toBe(contact.phone);
    expect(data.customerProfile.create.clinicName).toBe(input.clinicName);
    expect(select).not.toHaveProperty("passwordHash");
    expect(await verifyPassword(password, data.passwordHash)).toBe(true);
    expect(jar.set).not.toHaveBeenCalled();
  });

  it.each(roles)("rejects an injected %s role", async role => {
    expect((await register(post({ ...input, role }))).status).toBe(400);
    expect(db.user.create).not.toHaveBeenCalled();
  });

  it("rejects malformed, incomplete or invalid data", async () => {
    for (const patch of [{ fullName: " " }, { phone: "abc" }, { password: " " },
      { clinicName: "" }, { nationalCodeOrCompanyId: "a" }, { email: "bad" }]) {
      expect(registerSchema.safeParse({ ...input, ...patch }).success).toBe(false);
    }
    const result = await register(new Request("https://example.invalid", { method: "POST", body: "{" }));
    expect(result.status).toBe(400);
    expect((await result.json()).message).toMatch(/[آ-ی]/);
  });

  it("does not leak database details on a uniqueness conflict", async () => {
    db.user.create.mockRejectedValue({ code: "P2002", message: "private-db-details" });
    const res = await register(post(input));
    expect(res.status).toBe(409);
    expect(await res.text()).not.toContain("private-db-details");
  });
});

describe("login and session lifecycle", () => {
  it("upgrades legacy hashes only after verification and uses HttpOnly cookies", async () => {
    db.user.findMany.mockResolvedValue([account]);
    db.user.update.mockResolvedValue({ updatedAt });
    expect((await login(post({ email: user.email, password: password + "x" }))).status).toBe(401);
    expect(db.user.update).not.toHaveBeenCalled();
    const response = await login(post({ identifier: contact.phone, password }));
    expect(response.status).toBe(200);
    expect(Object.keys(await response.json()).sort()).toEqual(["message", "redirectTo", "user"]);
    const upgrade = db.user.update.mock.calls[0][0];
    expect(upgrade.data.passwordHash.startsWith("$2")).toBe(true);
    expect(upgrade.where.passwordHash === account.passwordHash).toBe(true);
    const [name, value, options] = jar.set.mock.calls[0];
    expect(name).toBe(AUTH_COOKIE);
    expect(options).toMatchObject({ httpOnly: true, sameSite: "lax", maxAge: 3600 });
    expect(await verifyToken(value)).toEqual(claims);
  });

  it("authenticates bcrypt without another write or secret fields", async () => {
    db.user.findMany.mockResolvedValue([{ ...account, passwordHash: await hashPassword(password) }]);
    const response = await login(post({ email: user.email, password }));
    expect((await response.json()).user).toEqual(user);
    expect(db.user.update).not.toHaveBeenCalled();
  });

  it("rejects absent, disabled and ambiguous accounts identically", async () => {
    for (const rows of [[], [{ ...account, isActive: false }], [account, account]]) {
      db.user.findMany.mockResolvedValue(rows);
      expect((await login(post({ phone: user.phone, password }))).status).toBe(401);
    }
    expect(jar.set).not.toHaveBeenCalled();
  });

  it("does not truncate long passwords at byte 72", async () => {
    const prefix = "الف".repeat(18);
    const hash = await hashPassword(prefix + "A");
    expect(await verifyPassword(prefix + "A", hash)).toBe(true);
    expect(await verifyPassword(prefix + "B", hash)).toBe(false);
  });

  it("rejects unsigned, expired and modified tokens or missing secret", async () => {
    vi.useFakeTimers();
    const token = await signToken(claims);
    expect(await verifyToken(token + "x")).toBeNull();
    jar.get.mockReturnValue({ value: Buffer.from(JSON.stringify(claims)).toString("base64") });
    expect((await me()).status).toBe(401);
    vi.advanceTimersByTime(3601000);
    expect(await verifyToken(token)).toBeNull();
    vi.stubEnv("JWT_SECRET", "");
    expect(() => signToken(claims)).toThrow();
    expect(await verifyToken(token)).toBeNull();
  });

  it("reloads account state and only returns the authenticated profile", async () => {
    await authenticated();
    db.customerProfile.findUnique.mockResolvedValue(null);
    const result = await me();
    expect(await result.json()).toEqual({ authenticated: true, user, profile: null });
    expect(result.headers.get("cache-control")).toContain("no-store");
    expect(db.customerProfile.findUnique.mock.calls[0][0].where).toEqual({ userId: user.id });
    for (const change of [{ isActive: false }, { role: "MANAGER" }, { updatedAt: new Date(0) }]) {
      db.user.findUnique.mockResolvedValue({ ...account, ...change });
      expect((await me()).status).toBe(401);
    }
  });

  it("repairs only the current customer's missing profile", async () => {
    await authenticated();
    const data = { fullName: user.fullName, phone: user.phone, clinicName: input.clinicName };
    expect((await profile(post({ ...data, id: "other" }))).status).toBe(400);
    db.user.update.mockResolvedValue({ updatedAt });
    expect((await profile(post(data))).status).toBe(200);
    const update = db.user.update.mock.calls[0][0];
    expect(update.where).toMatchObject({ id: user.id, role: "CUSTOMER" });
    expect(update.data.customerProfile.upsert.create.clinicName).toBe(input.clinicName);
  });

  it("revokes the version and clears both cookies on logout", async () => {
    await authenticated();
    expect((await logout()).status).toBe(200);
    expect(db.user.updateMany.mock.calls[0][0].where).toEqual({ id: user.id, updatedAt });
    expect(jar.delete).toHaveBeenCalledWith(AUTH_COOKIE);
    expect(jar.delete).toHaveBeenCalledWith("cabok_session");
  });
});

describe("server authorization", () => {
  it.each(roles)("limits account administration for %s", async role => {
    const req = await authenticated(role);
    db.user.findMany.mockResolvedValue([]);
    expect((await users(req)).status).toBe(role === "MANAGER" ? 200 : 403);
    expect(canVisit(role, "/manager/users")).toBe(role === "MANAGER");
    if (role === "MANAGER") {
      expect(db.user.findMany.mock.calls[0][0].select).not.toHaveProperty("passwordHash");
    } else {
      expect((await change(req)).status).toBe(403);
      expect(db.user.update).not.toHaveBeenCalled();
    }
  });

  it("restricts support to active technician names", async () => {
    const req = await authenticated("SUPPORT", "/api/users?role=TECHNICIAN");
    db.user.findMany.mockResolvedValue([]);
    expect((await users(req)).status).toBe(200);
    expect(db.user.findMany.mock.calls[0][0].select).toEqual({ id: true, fullName: true });
  });

  it("never drops ownership scope when a customer has no profile", async () => {
    db.serviceRequest.findMany.mockResolvedValue([]);
    await requests(await authenticated());
    expect(db.serviceRequest.findMany.mock.calls[0][0].where.customer).toEqual({ userId: user.id });
    const res = await requests(await authenticated("CUSTOMER", "/api/requests?id=other"));
    expect(res.status).toBe(404);
    const query = db.serviceRequest.findFirst.mock.calls[0][0];
    expect(query.where.customer).toEqual({ userId: user.id });
    expect(query.include.assignedTechnician.select).toEqual({ id: true, fullName: true });
    expect(query.include.customer.select.user.select).toEqual({ fullName: true });
  });

  it("scopes technician reports and attachments", async () => {
    const req = await authenticated("TECHNICIAN");
    db.serviceReport.findMany.mockResolvedValue([]);
    await reports(req);
    expect(db.serviceReport.findMany.mock.calls[0][0].where.request.assignedTechnicianId).toBe(user.id);
    expect((await download(req, { params: { name: "other" } })).status).toBe(404);
    expect(db.attachment.findFirst.mock.calls[0][0].where.OR[0].request.assignedTechnicianId).toBe(user.id);
  });

  it("binds the message sender and parent to the session", async () => {
    const req = post({ requestId: "r", senderId: "fake", body: "پیام" });
    req.cookies.set(AUTH_COOKIE, (await authenticated()).cookies.get(AUTH_COOKIE)!.value);
    db.serviceRequest.update.mockResolvedValue({ id: "r" });
    expect((await message(req)).status).toBe(201);
    const update = db.serviceRequest.update.mock.calls[0][0];
    expect(update.where.AND.customer.userId).toBe(user.id);
    expect(update.data.messages.create.senderId).toBe(user.id);
  });

  it("blocks cross-origin writes and anonymous administration", async () => {
    const req = post({});
    req.headers.set("origin", "https://foreign.invalid");
    expect((await middleware(new NextRequest("https://example.invalid/api/users", {
      method: "PUT", headers: req.headers,
    }))).status).toBe(403);
    expect((await users(req)).status).toBe(401);
  });
});

describe("account and role boundaries", () => {
  it("does not write accounts if signing is not configured", async () => {
    vi.stubEnv("JWT_SECRET", "");
    expect((await register(post(input))).status).toBe(500);
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it("blocks self-demotion, unknown roles and unapproved fields", async () => {
    const auth = await authenticated("MANAGER");
    for (const [body, status] of [
      [{ id: user.id, role: "CUSTOMER" }, 403],
      [{ id: "other", role: "ROOT" }, 400],
      [{ id: "other", passwordHash: "invalid" }, 400],
    ] as const) {
      const req = post(body);
      req.cookies.set(AUTH_COOKIE, auth.cookies.get(AUTH_COOKIE)!.value);
      expect((await change(req)).status).toBe(status);
    }
    expect(db.user.update).not.toHaveBeenCalled();
  });

  it("allows managers to deactivate others using a restricted projection", async () => {
    const req = post({ id: "other", isActive: false });
    req.cookies.set(AUTH_COOKIE, (await authenticated("MANAGER")).cookies.get(AUTH_COOKIE)!.value);
    db.user.update.mockResolvedValue({ ...user, isActive: false });
    expect((await change(req)).status).toBe(200);
    const query = db.user.update.mock.calls[0][0];
    expect(query.where).toEqual({ id: "other" });
    expect(query.select).not.toHaveProperty("passwordHash");
    expect(query.data).toEqual({ isActive: false });
  });

  it("denies profile mutation for staff and unexpected support routes", async () => {
    await authenticated("SUPPORT");
    expect((await profile(post({}))).status).toBe(403);
    expect(canVisit("SUPPORT", "/manager/requests")).toBe(true);
    expect(canVisit("SUPPORT", "/manager/reports")).toBe(false);
    expect(canVisit("TECHNICIAN", "/customer/dashboard")).toBe(false);
    expect(canVisit("CUSTOMER", "//example.invalid")).toBe(false);
  });
});

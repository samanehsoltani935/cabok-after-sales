import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

export async function checkRequests({ call, psql, input, base, second, setCookie }) {
  psql(`INSERT INTO "User" (id,"fullName",email,"passwordHash","updatedAt",role,"isActive")
    SELECT t.id,t.id,t.id||'@example.invalid',u."passwordHash",now(),t.role::"UserRole",t.enabled
    FROM "User" u CROSS JOIN (VALUES ('tech','TECHNICIAN',true),('other','TECHNICIAN',true),
      ('inactive','TECHNICIAN',false),('support','SUPPORT',true)) t(id,role,enabled) WHERE u.id='legacy'`);
  const login = async email => (await call("/api/auth/login", 200, { email, password: input.password }))
    .headers.get("set-cookie").split(";")[0];
  const customer = await login(input.email);
  const manager = await login("manager@example.invalid");
  const support = await login("support@example.invalid");
  const tech = await login("tech@example.invalid");
  const other = await login("other@example.invalid");
  const path = "/api/requests";
  const form = {
    submissionKey: randomUUID(), deviceId: "device", title: "Test repair", clinicName: input.clinicName,
    customerName: input.fullName, phoneNumber: input.phone, clinicAddress: "Sample Clinic",
    serviceType: "REPAIR", problemDescription: "Test description", priority: "HIGH",
  };
  setCookie(second);
  await call(path, 400, form);
  const pending = psql(`SELECT id FROM "DeviceRegistration" WHERE status='PENDING' AND "customerId" IN
    (SELECT id FROM "CustomerProfile" WHERE "userId"='legacy') LIMIT 1`);
  assert.ok(pending);
  await call(path, 400, { ...form, deviceId: pending });
  setCookie(customer);
  const same = await Promise.all([call(path, [200,201], form), call(path, [200,201], form)]);
  assert.deepEqual(same.map(x => x.status).sort(), [200,201]);
  const { id, trackingCode } = same[0].json.data;
  assert.equal(id, same[1].json.data.id);
  await call(path, 409, { ...form, title: "Changed input" });
  const distinct = await Promise.all(Array.from({ length: 4 }, () =>
    call(path, 201, { ...form, submissionKey: randomUUID() })));
  assert.equal(new Set([...distinct.map(x => x.json.data.trackingCode), trackingCode]).size, 5);
  const get = async () => (await call(path + "?id=" + id, 200)).json.data;
  const mutate = (action, data, status = 200) => call(path + "/" + id + "/" + action, status, data, "PUT");
  const status = (status, code) => mutate("status", { status }, code);
  const assign = (technicianId, code) => mutate("assign", { technicianId }, code);
  assert.equal((await get()).statusHistory.length, 1);
  await assign("tech", 403);
  setCookie(second);
  assert.equal((await call(path + "?q=" + trackingCode, 200)).json.data.length, 0);
  await call(path + "?id=" + id, 404);
  setCookie(support);
  await status("IN_PROGRESS", 409);
  await status("IN_REVIEW");
  await mutate("followup", { priority: "URGENT", note: "PRIVATE-NOTE" });
  const reviewed = await get();
  assert.equal(reviewed.requestedPriority, "HIGH");
  assert.equal(Date.parse(reviewed.slaDueAt) - Date.parse(reviewed.createdAt), 8 * 3600000);
  await assign("inactive", 400);
  await assign("tech");
  setCookie(manager);
  await assign("other");
  await assign("other", 409);
  const filter = "?priority=URGENT&technician=other&status=TECHNICIAN_ASSIGNED&q=" + trackingCode;
  assert.equal((await call(path + filter, 200)).json.data.length, 1);
  const day = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Tehran" }).format(new Date(reviewed.createdAt));
  assert.equal((await call(path + filter + "&from=" + day + "&to=" + day, 200)).json.data.length, 1);
  assert.equal((await call(path + filter + "&to=2000-01-01", 200)).json.data.length, 0);
  assert.equal((await call(path + filter + "&overdue=1", 200)).json.data.length, 0);
  assert.match(trackingCode, /^KB-\d{4}-\d{6}$/);
  psql(`UPDATE "ServiceRequest" SET "slaDueAt"=now()-interval '1 hour' WHERE "trackingCode"='${trackingCode}'`);
  assert.equal((await call(path + filter + "&overdue=1", 200)).json.data.length, 1);
  setCookie(tech);
  await call(path + "?id=" + id, 404);
  assert.equal((await call(path + "?technician=other", 200)).json.data.length, 0);
  await status("IN_PROGRESS", 404);
  setCookie(other);
  const report = { requestId: id, actionsDone: "Verified service result", technicalNotes: "PRIVATE-REPORT", finalStatus: "COMPLETED" };
  await call("/api/service-reports", 409, report);
  await status("IN_PROGRESS");
  await status("WAITING_FOR_PART");
  await status("IN_PROGRESS");
  await status("COMPLETED", 409);
  await call("/api/service-reports", 400, { ...report, actionsDone: "           " });
  const results = await Promise.all([call("/api/service-reports", [201,409], report), call("/api/service-reports", [201,409], report)]);
  assert.deepEqual(results.map(x => x.status).sort(), [201,409]);
  setCookie(customer);
  const visible = await get();
  assert.equal(visible.status, "COMPLETED");
  assert.equal(visible.serviceReports.length, 1);
  assert.equal(visible.serviceReports[0].actionsDone, report.actionsDone);
  assert.ok(!JSON.stringify(visible).includes("PRIVATE-"));
  assert.ok(!JSON.stringify(visible).includes("submissionKey"));
  setCookie(manager);
  const full = await get();
  assert.ok(full.statusHistory.some(row => row.note?.includes("PRIVATE-NOTE")));
  assert.ok(full.statusHistory.some(row => row.note?.includes("tech") && row.note?.includes("other")));
  const history = full.statusHistory.reverse();
  assert.equal(history.length, 9);
  history.forEach((row, i) => {
    assert.ok(row.changedBy && row.createdAt && row.note);
    assert.equal(row.oldStatus, history[i - 1]?.newStatus ?? null);
  });
  assert.equal((await call(path + "?overdue=1&q=" + trackingCode, 200)).json.data.length, 0);
  await status("CLOSED");
  await status("IN_REVIEW", 409);
  assert.ok((await call("/api/notifications", 200)).json.data.some(n => n.requestId === id));
  const fileForm = new FormData();
  for (const [k,v] of Object.entries({ ...form, submissionKey: randomUUID() })) fileForm.set(k,v);
  fileForm.set("file", new Blob(["%PDF-1.4 test"], { type: "application/pdf" }), "test.pdf");
  const invalid = new FormData();
  for (const [k,v] of fileForm) invalid.set(k,v);
  invalid.set("file", new Blob(["invalid"], { type: "application/pdf" }), "invalid.pdf");
  assert.equal((await fetch(base + path, { method: "POST", headers: { cookie: customer }, body: invalid })).status, 400);
  const upload = await fetch(base + path, { method: "POST", headers: { cookie: customer }, body: fileForm });
  assert.equal(upload.status, 201);
  const fileId = (await upload.json()).data.id;
  setCookie(customer);
  const detail = (await call(path + "?id=" + fileId, 200)).json.data;
  const url = base + detail.attachments[0].fileUrl;
  assert.equal(await (await fetch(url, { headers: { cookie: customer } })).text(), "%PDF-1.4 test");
  assert.equal((await fetch(url, { headers: { cookie: second } })).status, 404);
  setCookie(manager);
  await call(path + "/" + fileId + "/status", 200, { status: "CANCELLED", note: "Duplicate" }, "PUT");
  const kpis = (await call("/api/manager/kpis", 200)).json;
  assert.equal(kpis.totalRequests, Number(psql('SELECT count(*) FROM "ServiceRequest"')));
  assert.equal(kpis.activeTechnicians, 2);
  console.log("Isolated service request workflow passed");
}

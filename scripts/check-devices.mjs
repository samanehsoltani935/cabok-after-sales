import assert from "node:assert/strict";

export async function checkDevices({ call, psql, input, setCookie, second }) {
  // The caller supplies only the disposable container's psql and loopback HTTP client.
  const login = async email => {
    const result = await call("/api/auth/login", 200, { email, password: input.password });
    return result.headers.get("set-cookie").split(";")[0];
  };
  psql(`INSERT INTO "User" (id,"fullName",email,"passwordHash","updatedAt",role)
    SELECT 'manager','demo','manager@example.invalid',"passwordHash",now(),'MANAGER'
    FROM "User" WHERE id='legacy'`);
  const manager = await login("manager@example.invalid");
  const customer = await login(input.email);
  const model = { name: "مدل آزمایش", code: "laser-1", warrantyMonths: 12 };
  const models = "/api/device-models";
  const devices = "/api/devices";
  const claims = "/api/device-registrations";
  const patch = (path, status, data) => call(path, status, data, "PATCH");
  const list = async path => (await call(path, 200)).json.data;
  setCookie(customer);
  await call(models, 403, model);
  setCookie(manager);
  const id = (await call(models, 201, model)).json.data.id;
  await call(models, 409, model);
  await patch(models, 200, { ...model, id, warrantyMonths: 18, name: "ویرایش شده" });
  const customerId = psql(`SELECT id FROM "CustomerProfile" WHERE "userId"='legacy'`);
  setCookie(customer);
  const [updated] = await list(models);
  assert.equal(updated.name, "ویرایش شده");
  assert.equal(updated.warrantyMonths, 18);
  const claim = { modelId: id, serialNumber: " kb-۱۲۳ " };
  await call(devices, 400, { ...claim, customerId });
  await call(devices, 409, { ...claim, serialNumber: "TEST-SERIAL" });
  const pending = (await call(devices, 201, claim)).json.data;
  assert.equal(pending.status, "PENDING");
  assert.equal((await list(devices)).length, 1);
  assert.equal((await list(claims))[0].serialNumber, "KB-123");
  const decision = { id: pending.id, decision: "APPROVED", purchaseDate: "2025-01-01",
    installationDate: "2025-01-31" };
  await patch(claims, 403, decision);
  setCookie(second);
  await call(devices, 409, { ...claim, serialNumber: "KB-123" });
  assert.equal((await list(claims)).length, 0);
  await patch(devices, 403, { deviceId: "device", modelId: id });
  setCookie(manager);
  await patch(devices, 200, { deviceId: "device", modelId: id });
  await patch(devices, 409, { deviceId: "device", modelId: id });
  assert.equal(psql(`SELECT count(*) FROM "Device" d JOIN "ServiceRequest" r ON r."deviceId"=d.id
    WHERE d.id='device' AND d.model='test' AND d."modelId" IS NOT NULL AND d."warrantyEndDate" IS NULL`), "1");
  await call(devices, 409, { ...claim, customerId, purchaseDate: "2025-01-01" });
  await patch(claims, 400, { ...decision, customerId });
  await patch(claims, 400, { ...decision, warrantyEndDate: "2024-01-01" });
  const result = await patch(claims, 200, decision);
  const deviceId = result.json.data.deviceId;
  await patch(claims, 409, decision);
  setCookie(customer);
  assert.equal((await list(claims))[0].status, "APPROVED");
  const device = await list(devices + "/" + deviceId);
  assert.equal(device.warrantyEndDate.slice(0, 10), "2026-07-31");
  assert.equal((await list(devices + "/device")).requests.length, 1);
  setCookie(second);
  assert.equal((await list(devices)).length, 0);
  await call(devices + "/" + deviceId, 404);
  await call("/api/requests", 400, { deviceId, title: "Test", customerName: "Test",
    phoneNumber: input.phone, clinicAddress: "Sample Clinic", problemDescription: "Test request", priority: "MEDIUM" });
  assert.equal(psql('SELECT count(*) FROM "ServiceRequest"'), "1");
  await call(devices, 409, claim);
  const repeat = { ...claim, serialNumber: "RETRY-1" };
  const rejected = (await call(devices, 201, repeat)).json.data;
  setCookie(manager);
  await patch(claims, 200, { id: rejected.id, decision: "REJECTED", rejectionReason: "نیاز به اصلاح" });
  setCookie(second);
  assert.equal((await list(claims))[0].status, "REJECTED");
  await call(devices, 201, repeat);
  const race = { ...claim, serialNumber: "KB-RACE" };
  await Promise.all([call(devices, [201,409], race), call(devices, [201,409], race)])
    .then(results => assert.deepEqual(results.map(r => r.status).sort(), [201,409]));
  setCookie(manager);
  await call(devices, 201, { ...claim, customerId, serialNumber: "direct", purchaseDate: "2025-04-04" });
  await patch(models, 200, { id, isActive: false });
  setCookie(second);
  assert.equal((await list(models)).length, 0);
  assert.equal((await list(devices))[0].serialNumber, "DIRECT");
  await call(devices, 409, { ...claim, serialNumber: "unavailable" });
  console.log("Isolated device catalog and ownership checks passed");
}

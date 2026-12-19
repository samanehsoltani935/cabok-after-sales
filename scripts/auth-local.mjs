// Run from the repository root. No project .env values are used for credentials.
import { execFileSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { setTimeout as wait } from "node:timers/promises";
import { once } from "node:events";
import assert from "node:assert/strict";

const image = "postgres@sha256:64c8b0d31e4ab6ea665e8426ea406a94bf52de3c05b3a4a8bf713704eefa9328";
const docker = (args, input) => execFileSync("docker", args, {
  encoding: "utf8", input, stdio: ["pipe", "pipe", "pipe"], timeout: 30000,
}).trim();
const check = process.argv.includes("--check");
const random = () => randomBytes(32).toString("hex");
const dbPassword = random();
let id;
let stage = "starting disposable PostgreSQL";

function cleanup() {
  if (id) {
    try { docker(["rm", "-f", id]); }
    catch { console.error("Could not stop temporary container", id); }
    id = undefined;
  }
}
process.once("exit", cleanup);
for (const signal of ["SIGINT", "SIGTERM"]) process.once(signal, () => process.exit(0));

try {
  const sql = readFileSync("prisma/migrations/20260605150715_init/migration.sql");
  // Only an empty, memory-backed local container receives the schema.
  id = docker(["run", "--pull=never", "--rm", "-d", "--log-driver=none",
    "--tmpfs", "/var/lib/postgresql:rw,size=256m", "-p", "127.0.0.1::5432",
    "-e", "POSTGRES_DB=cabok_test", "-e", "POSTGRES_PASSWORD_FILE=/dev/shm/db-pass",
    "--entrypoint", "sh", image, "-ec",
    'until test -s /dev/shm/db-pass; do sleep 0.1; done; exec docker-entrypoint.sh postgres']);
  assert.match(id, /^[a-f0-9]{64}$/);
  docker(["exec", "-i", id, "sh", "-ec",
    "umask 077; cat > /dev/shm/pass.tmp; chown postgres /dev/shm/pass.tmp; mv /dev/shm/pass.tmp /dev/shm/db-pass"], dbPassword);
  const port = /^127\.0\.0\.1:(\d+)$/.exec(docker(["port", id, "5432/tcp"]))?.[1];
  assert.ok(port);
  stage = "preparing temporary schema";
  for (let i = 0; i < 50; i++) {
    try { docker(["exec", id, "pg_isready", "-h", "127.0.0.1", "-U", "postgres", "-d", "cabok_test"]); break; }
    catch { await wait(400); }
  }
  const psql = query => docker(["exec", "-i", id, "psql", "-XAtq", "-v", "ON_ERROR_STOP=1",
    "-U", "postgres", "-d", "cabok_test"], query);
  psql(sql);
  stage = "testing the device catalog migration";
  if (check) {
    // Exercise the migration on a populated, disposable schema before the real test run.
    psql(`CREATE SCHEMA trial; SET search_path TO trial;
      ${sql.toString()}
      INSERT INTO "User" (id,"fullName",email,"passwordHash","updatedAt")
        VALUES ('u','demo','demo@example.invalid','unused',now());
      INSERT INTO "CustomerProfile" (id,"userId","clinicName") VALUES ('p','u','demo');
      INSERT INTO "Device" (id,"customerId",model,"serialNumber","updatedAt")
        VALUES ('d','p','Original','ab-۱۲',now());
      INSERT INTO "ServiceRequest" (id,"customerId","trackingCode","deviceId",title,"problemDescription","updatedAt")
        VALUES ('r','p','ticket','d','demo','demo',now());`);
  }
  const migration = readFileSync("prisma/migrations/20261217193000_device_catalog/migration.sql", "utf8");
  if (check) {
    psql("SET search_path TO trial;\n" + migration);
    assert.equal(psql(`SET search_path TO trial;
      SELECT count(*) FROM "Device" d JOIN "ServiceRequest" r ON r."deviceId"=d.id
      WHERE d.model='Original' AND d."modelId" IS NULL AND cabok_serial(d."serialNumber")='AB-12'`), "1");
    console.log("Isolated populated migration passed");
  }
  psql(migration);
  stage = "service request migration";
  const services = readFileSync("prisma/migrations/20261217201000_service_requests/migration.sql", "utf8");
  if (check) {
    psql("SET search_path TO trial;\n" + services);
    assert.equal(psql(`SET search_path TO trial;
      SELECT count(*) FROM "ServiceRequest" WHERE id='r' AND "deviceId"='d'
        AND "serviceType" IS NULL AND "trackingCode"='ticket' AND status='NEW'`), "1");
    console.log("Isolated legacy service migration passed");
  }
  psql(services);
  Object.assign(process.env, {
    DATABASE_URL: "postgresql://postgres:" + dbPassword + "@127.0.0.1:" + port + "/cabok_test",
    JWT_SECRET: random(), JWT_EXPIRES_IN: "1h", NEXT_TELEMETRY_DISABLED: "1",
    NODE_ENV: "development", UPLOAD_DIR: ".cabok-private/local-" + id.slice(0, 12),
  });
  stage = "starting Next.js";
  const { default: next } = await import("next");
  const hostname = "127.0.0.1";
  const server = createServer();
  for (const candidate of [3100, 43100, 0]) {
    stage = `binding ${hostname}:${candidate}`;
    try {
      server.listen(candidate, hostname);
      await once(server, "listening");
      break;
    } catch (error) {
      if (!candidate || !["EACCES", "EADDRINUSE"].includes(error.code)) throw error;
      console.warn(`Local port ${candidate} unavailable (${error.code}), trying another port.`);
    }
  }
  const webPort = server.address().port;
  const base = `http://${hostname}:${webPort}`;
  process.env.PORT = String(webPort);
  stage = "preparing Next.js";
  const app = next({ dev: true, hostname, port: webPort });
  server.on("request", app.getRequestHandler());
  await app.prepare();
  if (!check) {
    // Optional interactive manager provisioning is restricted to this temporary container.
    if (process.argv.includes("--manager")) {
      const { createInterface } = await import("node:readline");
      const consoleInput = createInterface({ input: process.stdin, output: process.stdout });
      console.log("Register locally before login: manager@example.invalid -> promote, tech@example.invalid -> tech, support@example.invalid -> support.");
      consoleInput.on("line", line => {
        if (line.trim() === "stop") process.exit(0);
        const accounts = {
          promote: ["manager", "MANAGER"], tech: ["tech", "TECHNICIAN"], support: ["support", "SUPPORT"],
        };
        if (Object.hasOwn(accounts, line.trim())) {
          const [name, role] = accounts[line.trim()];
          const result = psql(`UPDATE "User" SET role='${role}',"updatedAt"=now()
            WHERE email='${name}@example.invalid' AND role='CUSTOMER' RETURNING 1`);
          console.log(result === "1" ? name === "manager" ? "Manager ready. Log in again." : "Staff ready. Log in again." : "No matching customer.");
        }
      });
    }
    console.log("Temporary test site:", base, "— Ctrl+C stops it and discards test data.");
  } else {
    let cookie = "";
    async function call(path, status, body, method = body ? "POST" : "GET") {
      stage = method + " " + path;
      const response = await fetch(base + path, {
        method, redirect: "manual", headers: { origin: base, cookie, "content-type": "application/json" },
        body: body && JSON.stringify(body), signal: AbortSignal.timeout(90000),
      });
      console.log(stage, response.status);
      assert.ok([status].flat().includes(response.status));
      const text = await response.text();
      assert.ok(!/passwordHash|cabok_teb_token|nationalCodeOrCompanyId/i.test(text));
      return { json: JSON.parse(text), headers: response.headers, status: response.status };
    }
    const input = {
      email: "sample@example.invalid", password: random(), fullName: "کاربر آزمایشی",
      clinicName: "کلینیک آزمایشی", phone: "09100000000",
    };
    await call("/api/auth/register", 400, { ...input, role: "MANAGER" });
    psql(`ALTER TABLE "CustomerProfile" ADD CONSTRAINT test_failure CHECK ("clinicName" <> 'rollback')`);
    await call("/api/auth/register", 500, { ...input, clinicName: "rollback" });
    assert.equal(psql('SELECT count(*) FROM "User"'), "0");
    console.log("Isolated profile rollback passed");
    await call("/api/auth/register", 201, input);
    assert.equal(psql('SELECT count(*) FROM "User" u JOIN "CustomerProfile" c ON u.id=c."userId"'), "1");
    await call("/api/auth/register", 409, input);
    const login = await call("/api/auth/login", 200, { identifier: input.phone, password: input.password });
    cookie = login.headers.get("set-cookie").split(";")[0];
    const current = await call("/api/me", 200);
    assert.equal(current.json.profile.clinicName, input.clinicName);
    await call("/api/users", 403);
    psql(`INSERT INTO "Device" (id,"customerId",model,"serialNumber","updatedAt")
      SELECT 'device', id, 'test', 'test-serial', now() FROM "CustomerProfile";
      INSERT INTO "ServiceRequest" (id,"customerId","trackingCode","deviceId",title,"problemDescription","updatedAt")
      SELECT 'ticket',id,'test-ticket','device','test','test',now() FROM "CustomerProfile";`);
    assert.equal((await call("/api/requests", 200)).json.data.length, 1);
    await call("/api/requests?id=ticket", 200);
    await call("/api/messages", 201, { requestId: "ticket", senderId: "fake", body: "test" });
    assert.equal(psql(`SELECT count(*) FROM "Message" m JOIN "User" u ON m."senderId"=u.id`), "1");
    const saved = await call("/api/me", 200, {
      phone: input.phone, fullName: input.fullName, clinicName: "کلینیک دوم",
    }, "PATCH");
    await call("/api/me", 401);
    cookie = saved.headers.get("set-cookie").split(";")[0];
    await call("/api/auth/logout", 200, {});
    await call("/api/me", 401);
    // Synthetic legacy user, with no customer profile. No application data is copied.
    const legacy = createHash("sha256").update(input.password).digest("hex");
    psql(`INSERT INTO "User" ("id","fullName","email","passwordHash","updatedAt")
      VALUES ('legacy','Legacy','legacy@example.invalid','${legacy}',now())`);
    const old = await call("/api/auth/login", 200, { email: "legacy@example.invalid", password: input.password });
    cookie = old.headers.get("set-cookie").split(";")[0];
    assert.equal(psql(`SELECT left("passwordHash",2) FROM "User" WHERE id='legacy'`), "$2");
    assert.equal((await call("/api/me", 200)).json.profile, null);
    assert.equal((await call("/api/requests", 200)).json.data.length, 0);
    await call("/api/requests?id=ticket", 404);
    await call("/api/messages", 404, { requestId: "ticket", body: "denied" });
    const repaired = await call("/api/me", 200, {
      phone: "09100000001", fullName: input.fullName, clinicName: input.clinicName,
    }, "PATCH");
    cookie = repaired.headers.get("set-cookie").split(";")[0];
    assert.equal((await call("/api/me", 200)).json.profile.clinicName, input.clinicName);
    await call("/api/requests?id=ticket", 404);
    stage = "device checks";
    const { checkDevices } = await import("./check-devices.mjs");
    await checkDevices({ call, psql, input, setCookie: value => { cookie = value; }, second: cookie });
    cookie = repaired.headers.get("set-cookie").split(";")[0];
    stage = "service workflow checks";
    const { checkRequests } = await import("./check-requests.mjs");
    await checkRequests({ call, psql, input, base, setCookie: value => { cookie = value; }, second: cookie });
    cookie = repaired.headers.get("set-cookie").split(";")[0];
    psql(`UPDATE "User" SET "isActive"=false WHERE id='legacy'`);
    await call("/api/me", 401);
    console.log("Isolated smoke test passed");
    process.exit(0);
  }
} catch {
  console.error("Local run failed during", stage);
  process.exit(1);
}

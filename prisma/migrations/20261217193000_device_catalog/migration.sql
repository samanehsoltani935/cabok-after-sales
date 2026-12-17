BEGIN;

-- CreateEnum
CREATE TYPE "RegistrationStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- AlterTable
ALTER TABLE "Device" ADD COLUMN     "modelId" TEXT;

-- CreateTable
CREATE TABLE "DeviceModel" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "image" TEXT,
    "warrantyMonths" INTEGER NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DeviceModel_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DeviceRegistration" (
    "id" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "modelId" TEXT NOT NULL,
    "serialNumber" TEXT NOT NULL,
    "branch" TEXT,
    "status" "RegistrationStatus" NOT NULL DEFAULT 'PENDING',
    "rejectionReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewedAt" TIMESTAMP(3),
    "reviewedById" TEXT,
    "deviceId" TEXT,

    CONSTRAINT "DeviceRegistration_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "DeviceModel_code_key" ON "DeviceModel"("code");

-- CreateIndex
CREATE UNIQUE INDEX "DeviceRegistration_deviceId_key" ON "DeviceRegistration"("deviceId");

-- CreateIndex
CREATE INDEX "DeviceRegistration_customerId_createdAt_idx" ON "DeviceRegistration"("customerId", "createdAt");

-- CreateIndex
CREATE INDEX "DeviceRegistration_status_createdAt_idx" ON "DeviceRegistration"("status", "createdAt");

-- CreateIndex
CREATE INDEX "Device_modelId_idx" ON "Device"("modelId");

-- CreateIndex
CREATE INDEX "Device_customerId_idx" ON "Device"("customerId");

-- AddForeignKey
ALTER TABLE "DeviceRegistration" ADD CONSTRAINT "DeviceRegistration_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "CustomerProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DeviceRegistration" ADD CONSTRAINT "DeviceRegistration_modelId_fkey" FOREIGN KEY ("modelId") REFERENCES "DeviceModel"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DeviceRegistration" ADD CONSTRAINT "DeviceRegistration_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DeviceRegistration" ADD CONSTRAINT "DeviceRegistration_deviceId_fkey" FOREIGN KEY ("deviceId") REFERENCES "Device"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Device" ADD CONSTRAINT "Device_modelId_fkey" FOREIGN KEY ("modelId") REFERENCES "DeviceModel"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "DeviceModel" ADD CONSTRAINT "DeviceModel_duration"
  CHECK ("warrantyMonths" BETWEEN 1 AND 600);

-- Rejections keep their audit trail and release the serial for a corrected claim.
CREATE UNIQUE INDEX "DeviceRegistration_pending_serial"
  ON "DeviceRegistration" ("serialNumber") WHERE "status" = 'PENDING';

ALTER TABLE "DeviceRegistration" ADD CONSTRAINT "DeviceRegistration_decision" CHECK (
  ("status" = 'PENDING' AND "reviewedAt" IS NULL AND "reviewedById" IS NULL
    AND "deviceId" IS NULL AND "rejectionReason" IS NULL)
  OR ("reviewedAt" IS NOT NULL AND "reviewedById" IS NOT NULL AND (
    ("status" = 'APPROVED' AND "deviceId" IS NOT NULL AND "rejectionReason" IS NULL)
    OR ("status" = 'REJECTED' AND "deviceId" IS NULL AND "rejectionReason" IS NOT NULL)
  ))
);

-- Legacy serials may differ only by spacing, case or numeral script.
-- Index without rewriting or imposing a new uniqueness constraint on old rows.
CREATE FUNCTION cabok_serial(text) RETURNS text
  LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE AS $$
    SELECT upper(regexp_replace(translate($1, '۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩', '01234567890123456789'), '[[:space:]]', '', 'g'))
  $$;
CREATE INDEX "Device_serial_normalized" ON "Device" (cabok_serial("serialNumber"));

COMMIT;

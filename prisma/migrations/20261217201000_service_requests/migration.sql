BEGIN;
-- AlterEnum
ALTER TYPE "RequestStatus" ADD VALUE 'CANCELLED';

-- AlterTable
ALTER TABLE "ServiceRequest" ADD COLUMN     "clinicName" TEXT,
ADD COLUMN     "requestedPriority" "RequestPriority",
ADD COLUMN     "serviceType" TEXT,
ADD COLUMN     "submissionHash" TEXT,
ADD COLUMN     "submissionKey" TEXT;

-- AlterTable
ALTER TABLE "RequestStatusHistory" ADD COLUMN     "isInternal" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "previousTechnicianId" TEXT,
ADD COLUMN     "technicianId" TEXT;

-- AlterTable
ALTER TABLE "Attachment" ADD COLUMN     "content" BYTEA;

-- CreateIndex
CREATE INDEX "ServiceRequest_assignedTechnicianId_createdAt_idx" ON "ServiceRequest"("assignedTechnicianId", "createdAt");

-- CreateIndex
CREATE INDEX "ServiceRequest_status_slaDueAt_idx" ON "ServiceRequest"("status", "slaDueAt");

-- CreateIndex
CREATE UNIQUE INDEX "ServiceRequest_customerId_submissionKey_key" ON "ServiceRequest"("customerId", "submissionKey");

COMMIT;

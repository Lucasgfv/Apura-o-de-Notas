-- CreateEnum
CREATE TYPE "CfopCheckStatus" AS ENUM ('CORRETO', 'ALERTA', 'DIVERGENTE', 'CONTEXTO_PENDENTE');

-- CreateEnum
CREATE TYPE "IcmsTaxCodeType" AS ENUM ('CST', 'CSOSN', 'UNKNOWN');

-- CreateEnum
CREATE TYPE "ProductDestination" AS ENUM ('RESALE', 'INDUSTRIALIZATION', 'USE_CONSUMPTION', 'FIXED_ASSET', 'OTHER');

-- CreateEnum
CREATE TYPE "ProductOwnership" AS ENUM ('OWN_PRODUCTION', 'THIRD_PARTY', 'UNKNOWN');

-- CreateEnum
CREATE TYPE "CfopDecisionAction" AS ENUM ('CONFIRM_SUGGESTION', 'KEEP_INFORMED', 'EDIT');

-- AlterTable
ALTER TABLE "NfeImport"
ADD COLUMN "issuerState" VARCHAR(2),
ADD COLUMN "recipientState" VARCHAR(2),
ADD COLUMN "issuerIe" TEXT,
ADD COLUMN "recipientIe" TEXT,
ADD COLUMN "issuerCrt" VARCHAR(1),
ADD COLUMN "destinationIndicator" VARCHAR(1),
ADD COLUMN "invoicePurpose" VARCHAR(1),
ADD COLUMN "finalConsumer" BOOLEAN,
ADD COLUMN "recipientIeIndicator" VARCHAR(1);

-- AlterTable
ALTER TABLE "AssessmentItem"
ADD COLUMN "icmsOrigin" VARCHAR(1),
ADD COLUMN "icmsTaxCode" VARCHAR(3),
ADD COLUMN "icmsTaxCodeType" "IcmsTaxCodeType" NOT NULL DEFAULT 'UNKNOWN',
ADD COLUMN "icmsStBase" DECIMAL(15,2),
ADD COLUMN "icmsStAmount" DECIMAL(15,2),
ADD COLUMN "icmsStRetainedBase" DECIMAL(15,2),
ADD COLUMN "icmsStRetainedAmount" DECIMAL(15,2),
ADD COLUMN "suggestedBookkeepingCfop" VARCHAR(4),
ADD COLUMN "cfopStatus" "CfopCheckStatus" NOT NULL DEFAULT 'CONTEXTO_PENDENTE',
ADD COLUMN "destination" "ProductDestination",
ADD COLUMN "ownership" "ProductOwnership" NOT NULL DEFAULT 'UNKNOWN',
ADD COLUMN "cfopIssues" JSONB,
ADD COLUMN "cfopUpdatedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "ClientActivity" (
  "id" UUID NOT NULL,
  "clientId" UUID NOT NULL,
  "cnae" VARCHAR(7) NOT NULL,
  "description" TEXT,
  "isPrimary" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ClientActivity_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CfopReference" (
  "id" UUID NOT NULL,
  "code" VARCHAR(4) NOT NULL,
  "description" TEXT NOT NULL,
  "direction" VARCHAR(8) NOT NULL,
  "geographicScope" VARCHAR(16) NOT NULL,
  "validFrom" DATE NOT NULL,
  "validTo" DATE,
  "indNfe" BOOLEAN NOT NULL DEFAULT true,
  "indDevol" BOOLEAN NOT NULL DEFAULT false,
  "indRetor" BOOLEAN NOT NULL DEFAULT false,
  "indAnula" BOOLEAN NOT NULL DEFAULT false,
  "indRemes" BOOLEAN NOT NULL DEFAULT false,
  "indComb" INTEGER NOT NULL DEFAULT 0,
  "indExcIbsCbs" BOOLEAN NOT NULL DEFAULT false,
  "sourceVersion" TEXT NOT NULL,
  "sourceUrl" TEXT NOT NULL,
  "sourceSha256" VARCHAR(64) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CfopReference_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MgStReference" (
  "id" UUID NOT NULL,
  "cest" VARCHAR(7) NOT NULL,
  "ncmPattern" VARCHAR(8) NOT NULL,
  "description" TEXT NOT NULL,
  "segment" TEXT NOT NULL,
  "scopeCode" VARCHAR(8) NOT NULL,
  "originStates" TEXT[] NOT NULL,
  "validFrom" DATE NOT NULL,
  "validTo" DATE,
  "sourceVersion" TEXT NOT NULL,
  "sourceUrl" TEXT NOT NULL,
  "sourceSha256" VARCHAR(64) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "MgStReference_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProductContextMemory" (
  "id" UUID NOT NULL,
  "clientId" UUID NOT NULL,
  "normalizedDescription" TEXT NOT NULL,
  "destination" "ProductDestination",
  "ownership" "ProductOwnership" NOT NULL DEFAULT 'UNKNOWN',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ProductContextMemory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CfopDecision" (
  "id" UUID NOT NULL,
  "itemId" UUID NOT NULL,
  "action" "CfopDecisionAction" NOT NULL,
  "actor" TEXT NOT NULL DEFAULT 'Usuário local',
  "beforeData" JSONB NOT NULL,
  "afterData" JSONB,
  "note" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CfopDecision_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ClientActivity_clientId_cnae_key" ON "ClientActivity"("clientId", "cnae");
CREATE INDEX "ClientActivity_clientId_isPrimary_idx" ON "ClientActivity"("clientId", "isPrimary");
CREATE UNIQUE INDEX "CfopReference_code_validFrom_key" ON "CfopReference"("code", "validFrom");
CREATE INDEX "CfopReference_code_validFrom_validTo_idx" ON "CfopReference"("code", "validFrom", "validTo");
CREATE UNIQUE INDEX "MgStReference_cest_ncmPattern_validFrom_key" ON "MgStReference"("cest", "ncmPattern", "validFrom");
CREATE INDEX "MgStReference_cest_validFrom_validTo_idx" ON "MgStReference"("cest", "validFrom", "validTo");
CREATE INDEX "MgStReference_ncmPattern_validFrom_validTo_idx" ON "MgStReference"("ncmPattern", "validFrom", "validTo");
CREATE UNIQUE INDEX "ProductContextMemory_clientId_normalizedDescription_key" ON "ProductContextMemory"("clientId", "normalizedDescription");
CREATE INDEX "ProductContextMemory_clientId_updatedAt_idx" ON "ProductContextMemory"("clientId", "updatedAt");
CREATE INDEX "AssessmentItem_cfopStatus_idx" ON "AssessmentItem"("cfopStatus");
CREATE INDEX "CfopDecision_itemId_createdAt_idx" ON "CfopDecision"("itemId", "createdAt");

-- AddForeignKey
ALTER TABLE "ClientActivity" ADD CONSTRAINT "ClientActivity_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ProductContextMemory" ADD CONSTRAINT "ProductContextMemory_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CfopDecision" ADD CONSTRAINT "CfopDecision_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "AssessmentItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

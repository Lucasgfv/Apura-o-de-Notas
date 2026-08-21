-- Required by the semantic fallback and product-memory similarity queries.
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- CreateEnum
CREATE TYPE "TaxRegime" AS ENUM ('SIMPLES_NACIONAL', 'LUCRO_PRESUMIDO', 'LUCRO_REAL');

-- CreateEnum
CREATE TYPE "PisCofinsRegime" AS ENUM ('CUMULATIVE', 'NON_CUMULATIVE', 'MIXED');

-- CreateEnum
CREATE TYPE "OperationType" AS ENUM ('ENTRY', 'EXIT');

-- CreateEnum
CREATE TYPE "ContributionType" AS ENUM ('PIS', 'COFINS');

-- CreateEnum
CREATE TYPE "ImportStatus" AS ENUM ('PROCESSING', 'COMPLETED', 'PARTIAL', 'FAILED');

-- CreateEnum
CREATE TYPE "ItemStatus" AS ENUM ('CORRECT', 'DIVERGENT', 'INVALID_NCM', 'REVIEW', 'MANUAL_ADJUSTED', 'REJECTED');

-- CreateEnum
CREATE TYPE "SuggestionSource" AS ENUM ('OFFICIAL', 'HISTORY_EXACT', 'HISTORY_FUZZY', 'AI', 'MANUAL', 'UNRESOLVED');

-- CreateEnum
CREATE TYPE "DecisionType" AS ENUM ('CONFIRM', 'REJECT', 'EDIT');

-- CreateTable
CREATE TABLE "Client" (
    "id" UUID NOT NULL,
    "cnpj" TEXT NOT NULL,
    "legalName" TEXT NOT NULL,
    "taxRegime" "TaxRegime" NOT NULL,
    "pisCofinsRegime" "PisCofinsRegime" NOT NULL,
    "primaryState" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Client_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NcmReference" (
    "code" VARCHAR(8) NOT NULL,
    "formattedCode" VARCHAR(10) NOT NULL,
    "description" TEXT NOT NULL,
    "fullDescription" TEXT NOT NULL,
    "normalizedDescription" TEXT NOT NULL,
    "validFrom" DATE NOT NULL,
    "validTo" DATE NOT NULL,
    "legalActType" TEXT NOT NULL,
    "legalActNumber" TEXT NOT NULL,
    "legalActYear" INTEGER,
    "sourceVersion" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "NcmReference_pkey" PRIMARY KEY ("code")
);

-- CreateTable
CREATE TABLE "CstReference" (
    "id" UUID NOT NULL,
    "contribution" "ContributionType" NOT NULL,
    "code" VARCHAR(2) NOT NULL,
    "description" TEXT NOT NULL,
    "validFrom" DATE,
    "validTo" DATE,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CstReference_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProductMemory" (
    "id" UUID NOT NULL,
    "clientId" UUID,
    "normalizedDescription" TEXT NOT NULL,
    "standardNcm" VARCHAR(8) NOT NULL,
    "standardPisCst" VARCHAR(2) NOT NULL,
    "standardCofinsCst" VARCHAR(2) NOT NULL,
    "hasSt" BOOLEAN NOT NULL DEFAULT false,
    "stState" TEXT,
    "source" "SuggestionSource" NOT NULL DEFAULT 'MANUAL',
    "status" TEXT NOT NULL DEFAULT 'VALIDATED',
    "confidence" DOUBLE PRECISION NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProductMemory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NfeImport" (
    "id" UUID NOT NULL,
    "clientId" UUID NOT NULL,
    "fileName" TEXT NOT NULL,
    "sha256" VARCHAR(64) NOT NULL,
    "nfeKey" TEXT,
    "issueDate" DATE,
    "operationType" "OperationType" NOT NULL,
    "status" "ImportStatus" NOT NULL DEFAULT 'PROCESSING',
    "itemCount" INTEGER NOT NULL DEFAULT 0,
    "errorMessage" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "NfeImport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AssessmentItem" (
    "id" UUID NOT NULL,
    "importId" UUID NOT NULL,
    "itemNumber" INTEGER NOT NULL,
    "productCode" TEXT NOT NULL,
    "productDescription" TEXT NOT NULL,
    "normalizedDescription" TEXT NOT NULL,
    "cfop" TEXT,
    "cest" TEXT,
    "ncmXml" TEXT NOT NULL,
    "pisCstXml" TEXT,
    "cofinsCstXml" TEXT,
    "icmsCstXml" TEXT,
    "suggestedNcm" TEXT,
    "suggestedPisCst" TEXT,
    "suggestedCofinsCst" TEXT,
    "suggestedHasSt" BOOLEAN,
    "status" "ItemStatus" NOT NULL,
    "source" "SuggestionSource" NOT NULL,
    "confidence" DOUBLE PRECISION,
    "divergenceReason" TEXT,
    "evidence" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AssessmentItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserDecision" (
    "id" UUID NOT NULL,
    "itemId" UUID NOT NULL,
    "decision" "DecisionType" NOT NULL,
    "actor" TEXT NOT NULL DEFAULT 'Usuário local',
    "beforeData" JSONB NOT NULL,
    "afterData" JSONB,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UserDecision_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AiAudit" (
    "id" UUID NOT NULL,
    "itemId" UUID NOT NULL,
    "model" TEXT NOT NULL,
    "promptVersion" TEXT NOT NULL,
    "responseId" TEXT,
    "inputTokens" INTEGER,
    "outputTokens" INTEGER,
    "rawOutput" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AiAudit_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Client_cnpj_key" ON "Client"("cnpj");

-- CreateIndex
CREATE INDEX "NcmReference_formattedCode_idx" ON "NcmReference"("formattedCode");

-- CreateIndex
CREATE INDEX "NcmReference_normalizedDescription_idx" ON "NcmReference"("normalizedDescription");

-- CreateIndex
CREATE INDEX "NcmReference_normalizedDescription_trgm_idx" ON "NcmReference" USING GIST ("normalizedDescription" gist_trgm_ops);

-- CreateIndex
CREATE INDEX "NcmReference_validFrom_validTo_idx" ON "NcmReference"("validFrom", "validTo");

-- CreateIndex
CREATE UNIQUE INDEX "CstReference_contribution_code_key" ON "CstReference"("contribution", "code");

-- CreateIndex
CREATE INDEX "ProductMemory_normalizedDescription_idx" ON "ProductMemory"("normalizedDescription");

-- CreateIndex
CREATE INDEX "ProductMemory_normalizedDescription_trgm_idx" ON "ProductMemory" USING GIST ("normalizedDescription" gist_trgm_ops);

-- CreateIndex
CREATE INDEX "ProductMemory_standardNcm_idx" ON "ProductMemory"("standardNcm");

-- CreateIndex
CREATE UNIQUE INDEX "ProductMemory_clientId_normalizedDescription_key" ON "ProductMemory"("clientId", "normalizedDescription");

-- CreateIndex
CREATE INDEX "NfeImport_clientId_createdAt_idx" ON "NfeImport"("clientId", "createdAt");

-- CreateIndex
CREATE INDEX "NfeImport_sha256_idx" ON "NfeImport"("sha256");

-- CreateIndex
CREATE INDEX "NfeImport_nfeKey_idx" ON "NfeImport"("nfeKey");

-- CreateIndex
CREATE INDEX "AssessmentItem_normalizedDescription_idx" ON "AssessmentItem"("normalizedDescription");

-- CreateIndex
CREATE INDEX "AssessmentItem_ncmXml_idx" ON "AssessmentItem"("ncmXml");

-- CreateIndex
CREATE INDEX "AssessmentItem_status_idx" ON "AssessmentItem"("status");

-- CreateIndex
CREATE UNIQUE INDEX "AssessmentItem_importId_itemNumber_key" ON "AssessmentItem"("importId", "itemNumber");

-- CreateIndex
CREATE INDEX "UserDecision_itemId_createdAt_idx" ON "UserDecision"("itemId", "createdAt");

-- CreateIndex
CREATE INDEX "AiAudit_itemId_createdAt_idx" ON "AiAudit"("itemId", "createdAt");

-- AddForeignKey
ALTER TABLE "ProductMemory" ADD CONSTRAINT "ProductMemory_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NfeImport" ADD CONSTRAINT "NfeImport_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssessmentItem" ADD CONSTRAINT "AssessmentItem_importId_fkey" FOREIGN KEY ("importId") REFERENCES "NfeImport"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserDecision" ADD CONSTRAINT "UserDecision_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "AssessmentItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AiAudit" ADD CONSTRAINT "AiAudit_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "AssessmentItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

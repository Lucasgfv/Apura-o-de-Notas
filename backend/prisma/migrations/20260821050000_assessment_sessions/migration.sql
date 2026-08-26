ALTER TYPE "PisCofinsRegime" ADD VALUE 'SIMPLES_NACIONAL';

CREATE TABLE "AssessmentSession" (
    "id" UUID NOT NULL,
    "clientId" UUID NOT NULL,
    "competence" DATE NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AssessmentSession_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "NfeImport"
    ADD COLUMN "sessionId" UUID,
    ADD COLUMN "issuerCnpj" VARCHAR(14),
    ADD COLUMN "recipientCnpj" VARCHAR(14);

INSERT INTO "AssessmentSession" ("id", "clientId", "competence", "createdAt", "updatedAt")
SELECT gen_random_uuid(), "clientId", date_trunc('month', COALESCE("issueDate", "createdAt"))::date, MIN("createdAt"), MAX("updatedAt")
FROM "NfeImport"
GROUP BY "clientId", date_trunc('month', COALESCE("issueDate", "createdAt"))::date;

UPDATE "NfeImport" AS import
SET "sessionId" = session."id"
FROM "AssessmentSession" AS session
WHERE session."clientId" = import."clientId"
  AND session."competence" = date_trunc('month', COALESCE(import."issueDate", import."createdAt"))::date;

ALTER TABLE "NfeImport"
    ALTER COLUMN "sessionId" SET NOT NULL,
    ALTER COLUMN "nfeKey" TYPE VARCHAR(44);

CREATE UNIQUE INDEX "AssessmentSession_clientId_competence_key" ON "AssessmentSession"("clientId", "competence");
CREATE INDEX "AssessmentSession_clientId_updatedAt_idx" ON "AssessmentSession"("clientId", "updatedAt");
CREATE INDEX "NfeImport_sessionId_createdAt_idx" ON "NfeImport"("sessionId", "createdAt");
CREATE UNIQUE INDEX "NfeImport_clientId_nfeKey_key" ON "NfeImport"("clientId", "nfeKey");

ALTER TABLE "AssessmentSession" ADD CONSTRAINT "AssessmentSession_clientId_fkey"
    FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "NfeImport" ADD CONSTRAINT "NfeImport_sessionId_fkey"
    FOREIGN KEY ("sessionId") REFERENCES "AssessmentSession"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

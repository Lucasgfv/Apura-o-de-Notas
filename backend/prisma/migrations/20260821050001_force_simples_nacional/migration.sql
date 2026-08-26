UPDATE "Client"
SET "taxRegime" = 'SIMPLES_NACIONAL',
    "pisCofinsRegime" = 'SIMPLES_NACIONAL';

DELETE FROM "Client" AS client
WHERE client."cnpj" = '12345678000190'
  AND client."legalName" = 'Mercado Central'
  AND NOT EXISTS (
    SELECT 1 FROM "NfeImport" AS import WHERE import."clientId" = client."id"
  );

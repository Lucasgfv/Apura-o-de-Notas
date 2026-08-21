# Dados de referência

Este diretório preserva as fontes recebidas e documenta a transformação usada pelo Prisma.

- `source/tb194.txt`: CST de PIS, recebido em Windows-1252;
- `source/tb195.txt`: CST de COFINS, recebido em Windows-1252;
- `../Tabela_NCM_Vigente_20260807.xlsx`: planilha NCM original, mantida sem alteração;
- `../backend/prisma/reference-data/*.json`: artefatos normalizados para consulta e seed;
- `../backend/prisma/reference-data/manifest.json`: versão, contagens, nomes das fontes e SHA-256.

Os códigos NCM foram normalizados para oito dígitos, com uma apresentação adicional no formato `0000.00.00`. Datas e atos legais foram preservados nos JSONs. Somente posições terminais foram carregadas como NCM classificável.

# Apuração Fiscal de Produtos

MVP local para importar XMLs de NF-e, confrontar NCM e CST de PIS/COFINS com referências versionadas, reaproveitar decisões já validadas pelo escritório e registrar a aprovação ou rejeição humana.

> O sistema é uma ferramenta de apoio. Sugestões automáticas, inclusive as geradas por IA, não substituem validação fiscal humana nem consulta à legislação aplicável à operação, ao regime tributário, à UF e à vigência da nota.

## O que está implementado

- upload em lote de XMLs de NF-e modelo 55, com limite padrão de 50 arquivos e 10 MB por arquivo;
- parser protegido contra `DOCTYPE`/entidades externas e compatível com XML UTF-8 ou Windows-1252;
- tabela NCM vigente convertida para JSON e PostgreSQL, preservando código, descrição, vigência e ato legal;
- tabelas CST de PIS e COFINS convertidas para JSON e PostgreSQL;
- memória fiscal por cliente, com correspondência exata e fuzzy (`pg_trgm`, similaridade mínima de 90%);
- consulta textual auxiliar à NCM, aceita somente com confiança mínima e sempre sujeita a aprovação;
- agente OpenAI opcional, em lote, com Structured Outputs e cinco exemplos recentes da memória;
- pós-validação de NCM/CST sugeridos contra as referências vigentes;
- dashboard responsivo com busca, filtros, comparação XML/sugerido, evidências, exportação CSV e aprovação em lote de histórico;
- trilha de auditoria de importações, decisões e respostas da IA;
- PostgreSQL persistente via Docker Compose.

## Estrutura

```text
backend/                  Fastify, Prisma, parser e motor fiscal
  prisma/reference-data/  JSONs normalizados usados pelo seed
  test/fixtures/          NF-e sintética para teste manual
frontend/                 Next.js App Router e TanStack Query
reference-data/source/    cópias das tabelas de CST recebidas
docs/design/              conceito visual e especificação
```

As decisões de arquitetura e o roteiro de evolução estão em [ARCHITECTURE.md](./ARCHITECTURE.md).

## Pré-requisitos

- Docker Desktop;
- Node.js 22 LTS ou superior compatível com as dependências;
- pnpm 11 (o `packageManager` do projeto fixa `pnpm@11.19.0`).

## Início rápido no Windows/PowerShell

```powershell
Copy-Item .env.example .env
Copy-Item .env.example backend/.env
"NEXT_PUBLIC_API_URL=http://localhost:3333" | Set-Content frontend/.env.local

pnpm install
docker compose up -d postgres
pnpm db:generate
pnpm --filter backend exec prisma migrate deploy
pnpm db:seed
pnpm dev
```

Abra `http://localhost:3000`. A API escuta em `http://localhost:3333` e o PostgreSQL local em `localhost:5434`.

Os comandos `docker compose up -d postgres` e `pnpm db:seed` não removem o volume existente. Não use `docker compose down -v` se quiser preservar os dados.

## Configuração da IA (opcional)

A aplicação funciona integralmente com o motor local quando `AI_ENABLED=false`. Para habilitar sugestões assistidas:

```dotenv
AI_ENABLED=true
OPENAI_API_KEY=sua_chave_no_backend
OPENAI_MODEL=gpt-5-mini
```

A chave fica somente no backend. As chamadas usam `store: false`, saída JSON estrita e recebem descrições/tributação dos itens inéditos mais exemplos da memória. Toda resposta é tratada como sugestão, revalidada localmente e sujeita a confirmação humana.

## Comandos úteis

```powershell
pnpm typecheck
pnpm test
pnpm build
pnpm db:seed
docker compose ps
docker compose logs -f postgres
```

## API

| Método | Rota | Finalidade |
|---|---|---|
| `GET` | `/health` | conexão do serviço e banco |
| `GET` | `/api/clients` | clientes disponíveis |
| `GET` | `/api/references/summary` | contagem e versão das referências |
| `GET` | `/api/assessments/recent?clientId=...` | itens recentes do cliente |
| `POST` | `/api/assessments/upload` | lote multipart com `clientId` e `files` |
| `POST` | `/api/items/:itemId/decision` | confirmação, edição ou rejeição auditada |

## Dados de referência

A origem e os hashes SHA-256 estão em `backend/prisma/reference-data/manifest.json`. O seed carregado contém:

- 10.515 códigos NCM terminais;
- 33 CSTs de PIS;
- 33 CSTs de COFINS;
- versão NCM `2026-08-07`.

Para atualizar a base, gere novos JSONs a partir das fontes oficiais, atualize o manifesto, revise vigências/hashes e execute o seed em ambiente controlado. A planilha original não é modificada.

## Verificação realizada

- TypeScript e build de produção de frontend/backend;
- 12 testes automatizados;
- PostgreSQL saudável e referências carregadas;
- upload real da NF-e sintética, decisão auditada e reaproveitamento por memória na importação seguinte;
- desktop `1536×1024` e celular `390×844`, sem overlay, erro de console ou rolagem horizontal.

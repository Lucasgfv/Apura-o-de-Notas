# Apuração Fiscal de Produtos

MVP local para empresas do Simples Nacional: cria sessões por empresa e competência, importa XMLs de NF-e, confronta NCM e CST de PIS/COFINS com referências versionadas, reaproveita decisões validadas da própria empresa e registra a aprovação ou rejeição humana.

> O sistema é uma ferramenta de apoio. Sugestões automáticas, inclusive as geradas por IA, não substituem validação fiscal humana nem consulta à legislação aplicável à operação, ao regime tributário, à UF e à vigência da nota.

## O que está implementado

- upload em lote de XMLs de NF-e modelo 55, com limite padrão de 50 arquivos e 10 MB por arquivo;
- sessão persistente e única por `empresa + competência`, reaberta quando a mesma combinação é selecionada;
- cadastro assistido por XML, com escolha e confirmação explícita entre emitente e destinatário;
- validação individual de empresa, competência, chave de 44 dígitos, data e CNPJ com dígitos verificadores;
- classificação relativa da operação: empresa emitente é saída e empresa destinatária é entrada;
- lotes mistos com resultados separados em processados, recusados e duplicados, sem desfazer arquivos válidos;
- idempotência por `empresa + chave da NF-e`, permitindo a mesma chave para a outra parte legítima da nota;
- parser protegido contra `DOCTYPE`/entidades externas e compatível com XML UTF-8 ou Windows-1252;
- tabela NCM vigente convertida para JSON e PostgreSQL, preservando código, descrição, vigência e ato legal;
- tabelas CST de PIS e COFINS convertidas para JSON e PostgreSQL;
- memória fiscal estritamente por empresa, com correspondência exata e fuzzy (`pg_trgm`, similaridade mínima de 90%);
- consulta textual auxiliar à NCM, aceita somente com confiança mínima e sempre sujeita a aprovação;
- agente OpenAI opcional, em lote, com Structured Outputs e cinco exemplos recentes da memória;
- pós-validação de NCM/CST sugeridos contra as referências vigentes;
- dashboard responsivo com busca, filtros, comparação XML/sugerido, evidências, exportação CSV e aprovação em lote de histórico;
- correção manual auditada de NCM, CST de PIS, CST de COFINS e ICMS-ST, com revalidação contra as tabelas vigentes antes de alimentar a memória;
- navegação funcional para Apurações, Memória Fiscal por empresa, Referências NCM, Configurações operacionais e Ajuda;
- trilha de auditoria de importações, decisões e respostas da IA;
- PostgreSQL persistente via Docker Compose.

## Estrutura

```text
backend/                  Fastify, Prisma, parser e motor fiscal
  prisma/reference-data/  JSONs normalizados usados pelo seed
  test/fixtures/          NF-e sintéticas para testes de sessão e lote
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
| `POST` | `/api/clients/detect` | identifica emitente, destinatário e competência de um XML sem gravar |
| `POST` | `/api/clients` | confirma e cadastra a empresa como Simples Nacional |
| `GET` | `/api/sessions` | sessões com empresa, competência e contagens |
| `POST` | `/api/sessions` | cria ou reabre `{ clientId, competence: "YYYY-MM" }` |
| `GET` | `/api/sessions/:id` | sessão, importações e itens consolidados |
| `POST` | `/api/sessions/:id/imports` | lote multipart de XMLs da sessão |
| `GET` | `/api/references/summary` | contagem e versão das referências |
| `GET` | `/api/references/ncm` | consulta NCM por código e vigência opcional |
| `GET` | `/api/clients/:clientId/memory` | memória fiscal exclusiva da empresa |
| `GET` | `/api/settings` | configuração operacional efetiva do serviço |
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
- 14 testes automatizados (10 no backend e 4 no frontend);
- PostgreSQL saudável e referências carregadas;
- API validada com reabertura da sessão, lote misto, novos lotes acumulados, duplicidade e mesma chave para as duas partes legítimas;
- Docker reconstruído e saudável com a migração aplicada;
- correção manual e todos os módulos do menu validados no navegador;
- desktop `1440×900` e celular `390×844`, sem overlay, erro de console ou rolagem horizontal.

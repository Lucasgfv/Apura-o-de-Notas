# Arquitetura e evolução

## Objetivo e limites

O sistema reduz trabalho repetitivo na revisão fiscal de produtos, mas mantém o contador no controle da decisão. NCM, PIS/COFINS e ICMS-ST dependem de contexto normativo e operacional; por isso, uma resposta automática nunca é gravada na memória sem confirmação explícita.

O MVP assume NF-e modelo 55, múltiplos clientes no mesmo escritório e execução local. O estado de ICMS-ST pode permanecer indeterminado quando UF, CEST ou natureza da operação não forem suficientes.

## Fluxo atual

```text
XMLs NF-e
   │
   ▼
Parser seguro ──► itens normalizados
   │
   ▼
Memória do cliente
   ├─ correspondência exata
   └─ pg_trgm >= 90%
   │ sem correspondência
   ▼
Referências vigentes NCM/CST
   │ ainda inconclusivo e IA habilitada
   ▼
OpenAI em lote + JSON Schema
   │
   ▼
Pós-validação local NCM/CST
   │
   ▼
Dashboard + evidências + decisão humana
   │ confirmação
   └─► memória fiscal + trilha de auditoria
```

## Componentes

### Backend

- **Fastify**: CORS, multipart e endpoints HTTP.
- **`xml-parser.service.ts`**: extrai `<det>`, produto, NCM, CFOP, CEST, PIS, COFINS e ICMS/CSOSN.
- **`matcher.service.ts`**: nível 1 exato e nível 2 fuzzy por cliente, com fallback global preparado.
- **`reference-data.service.ts`**: vigência de NCM/CST e busca textual indexada.
- **`analysis.service.ts`**: orquestra referências, memória, alertas e IA.
- **`ai-agent.service.ts`**: lote de inéditos, cinco exemplos recentes, Structured Outputs e `store: false`.
- **`decision.service.ts`**: revalida referências, atualiza o item, grava memória e auditoria na mesma transação.
- **Prisma/PostgreSQL**: dados relacionais, JSON de evidências e extensão `pg_trgm`.

### Frontend

- **Next.js App Router**: shell e rota principal;
- **TanStack Query**: leitura, upload e decisões;
- componentes distintos para tabela desktop e lista expansível móvel;
- estados de correto, divergente, NCM inválido, revisão, ajuste e rejeição;
- exportação CSV feita no navegador.

## Integridade e segurança

- arquivos não XML, lotes excessivos e XMLs com entidades são rejeitados;
- NCM precisa ter oito dígitos e estar vigente na data de emissão;
- CST de PIS/COFINS precisa constar na referência e respeitar a vigência disponível;
- sugestão textual oficial exige score mínimo de 35%; abaixo disso a confirmação fica bloqueada;
- fuzzy da memória exige 90% e prioriza o histórico do cliente;
- a IA não recebe chave pelo frontend, não grava respostas na OpenAI e não pode contornar a pós-validação local;
- decisões e dados anteriores/posteriores ficam auditados;
- `sha256` do XML é registrado para rastreabilidade.

Em produção, complementar com autenticação, autorização por escritório/cliente, criptografia de backups, gestão de segredos, política de retenção/LGPD, antivírus no upload e limitação por usuário/IP.

## Processamento assíncrono com filas

Para lotes grandes, mover parsing/análise para **BullMQ + Redis**:

1. o endpoint valida e armazena o lote, retornando `202 Accepted` e `jobId`;
2. workers independentes processam XMLs com concorrência limitada;
3. chamadas da IA são agrupadas, retentadas com backoff e protegidas por idempotência;
4. progresso e falhas parciais são persistidos em `NfeImport`;
5. o frontend acompanha por polling, SSE ou WebSocket.

Separar filas `parse`, `match`, `ai` e `persist` evita que lentidão externa consuma todas as conexões HTTP.

## Eficiência, custos e resiliência

- rate limit por escritório e por rota de IA;
- cache Redis de NCM/CST vigentes e descrições recentemente resolvidas;
- hash do arquivo + chave da NF-e para detectar reprocessamento e oferecer idempotência;
- limite de concorrência e orçamento diário de tokens por cliente;
- métricas de taxa de match local, taxa de aprovação, latência, tokens e divergências por fonte;
- circuit breaker para OpenAI: em indisponibilidade, manter itens como revisão manual;
- backup antes de migrações e testes periódicos de restauração.

## Evolução da busca semântica

`pg_trgm` é rápido para abreviações próximas, mas perde precisão quando as descrições mudam muito. A evolução recomendada é:

1. adicionar `pgvector` e uma coluna de embedding na memória fiscal;
2. gerar embeddings somente após normalização e deduplicação;
3. recuperar candidatos por vetor, restringindo primeiro por cliente/regime/contexto;
4. combinar score vetorial, trigram e sinais estruturados (marca, embalagem, CEST, capítulo NCM);
5. calibrar limiares com decisões reais e medir precisão/recall antes de automatizar qualquer aprovação.

O embedding encontra candidatos; ele não comprova enquadramento fiscal. A referência oficial e a aprovação humana continuam obrigatórias.

## Próximas etapas recomendadas

1. cadastro completo de clientes, regime, UF e regras por operação;
2. tela editável para classificação manual quando não há sugestão confiável;
3. autenticação e isolamento por escritório;
4. filas e armazenamento de arquivos fora do processo HTTP;
5. testes com corpus anonimizado de NF-e e matriz de regressão fiscal;
6. observabilidade e painel de custo/qualidade da IA;
7. rotina versionada de atualização das tabelas oficiais.

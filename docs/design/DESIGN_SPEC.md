# Especificação visual — Apuração Fiscal

Referências vinculantes:

- `concept-desktop.png`: viewport nativo 1536 × 1024.
- `concept-mobile.png`: continuidade responsiva para celular.

## Direção visual

Interface fiscal escura, densa e calma. A tabela é a superfície principal; cartões são usados somente para upload e resumo. Não usar gradientes, glassmorphism, ilustrações ou conteúdo de marketing.

## Tokens

| Papel | Valor |
| --- | --- |
| Fundo | `#0b1117` |
| Navegação | `#0d141b` |
| Superfície | `#111922` |
| Superfície elevada | `#151f29` |
| Borda | `#293440` |
| Texto | `#f4f7fb` |
| Texto secundário | `#9aa7b5` |
| Ação | `#1683ff` |
| Correto | `#35c46a` |
| Revisão | `#f3a51b` |
| Divergente | `#f0525f` |

Tipografia: `Inter`, `Segoe UI`, `Arial`, sans-serif. Corpo entre 13 e 15 px; controles entre 13 e 14 px; título da página 24 px no desktop e 22 px no celular.

## Inventário

- App shell com navegação lateral no desktop e barra superior compacta no mobile.
- Upload de XML com drag-and-drop e seletor de arquivos.
- Resumo: total, corretos, divergentes e revisão.
- Abas `Entradas` e `Saídas`.
- Busca por produto/NCM e filtro por status.
- Tabela desktop com seleção, produto, comparativos tributários, ST, status e ação.
- Lista mobile com as mesmas informações e detalhe expansível.
- Painel de evidências lateral no desktop e inline no mobile.
- Ações `Rejeitar` e `Confirmar alteração`.

## Cópia permitida acima da dobra

- `Apuração Fiscal`
- `Apuração de produtos`
- `Mercado Central • Lucro Presumido`
- `Nova análise`
- `Arraste os XMLs da NF-e`
- `ou selecione os arquivos`
- `Selecionar XMLs`
- `Entradas`
- `Saídas`
- `Buscar produto ou NCM`
- `Filtrar por status`

## Regras responsivas

- Abaixo de 1120 px, esconder a navegação lateral e reduzir o cabeçalho.
- Abaixo de 900 px, substituir a tabela por linhas expansíveis.
- O painel lateral vira detalhe inline do item selecionado.
- Nenhum controle primário pode exigir rolagem horizontal.

## Interações obrigatórias

- Arrastar ou selecionar XMLs inicia a análise.
- Busca, filtro e abas alteram a lista visível.
- Selecionar uma linha abre a evidência.
- Confirmar ou rejeitar atualiza o estado da linha e a memória fiscal.
- Aprovação em lote só fica disponível para itens resolvidos por histórico seguro.
- Respeitar `prefers-reduced-motion`.

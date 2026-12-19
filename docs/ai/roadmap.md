# Roadmap

Uma fase por vez. Cada fase é uma fatia vertical (caso de uso → repositório → server
function → tela → testes), termina com `mise run check` verde, README atualizado e um
commit.

| Fase | Entrega | Estado |
|---|---|---|
| 0 | Mapeamento da planilha: regras e telas | feito |
| 1 | Ambiente: mise, TanStack Start, shadcn/ui, Drizzle + migrations, login, layout por clínica, Docker, CI | feito |
| 2 | Núcleo: domínio com testes, schema completo, casos de uso de lançamento, recebimento e resumo anual | feito |
| 3 | Configurações e cadastros: parceiros, procedimentos, formas de pagamento, pacientes, pagadores, parâmetros da clínica | feito |
| 4 | Lançamentos e recebimentos (lista, formulário com prévia, detalhe, edição e exclusão) | feito |
| 5 | Retornos | a fazer |
| 6 | Custos fixos e resumo anual | a fazer |
| 7 | Relatório do parceiro com página de impressão | a fazer |
| 8 | Importação de 2026 e teste de paridade (`importacao-2026.md`) | a fazer |
| 9 | Refinamento visual, mobile e instalação como web-app (`backlog-ui.md`) | a fazer |
| 10 | Hospedagem e deploy automático | a decidir |

Fases 5, 6 e 7 não dependem uma da outra e podem ser feitas em paralelo depois da 4.
Para isso o código é dividido por agregado (ver "Onde cada coisa entra" em
`arquitetura.md`); os únicos arquivos que toda fase toca são os `index.ts` de
`core/ports` e `infra/db/repositories`, `infra/db/schema.ts` e a lista `NAV` de
`components/clinic-nav.tsx` — uma linha em cada. Além desses, cada fase tem pontos de
encaixe já marcados:

- fase 5 (retornos): o bloco "Retornos" de `routes/$clinic/index.tsx` (comentário
  `SLOT`), o botão "Agendar retorno" em `routes/$clinic/lancamentos/$entryId/index.tsx`
  e o bloco "Retornos" de `routes/$clinic/pacientes/$patientId.tsx`. A barra inferior
  do celular já tem quatro destinos principais; Retornos entra em "Mais" ou toma o
  lugar de um deles;
- fases 6 e 7: reutilizam `MonthPicker`, `MoneyInput`, `StatCards` e `OptionSelect`
  sem editá-los; a fase 6 mexe em `server/clinic.functions.ts` só se mudar o resumo
  da tela inicial.

`docs/ai/*.md` e `README.md` são editados por todas as fases (conflitos de texto).

## Depois

- API REST `/api/v1` com token por clínica e documentação OpenAPI.
- Servidor MCP para agentes de IA.
- PostgreSQL (ver `arquitetura.md`).
- Entrada de novas clínicas e troca de clínica na interface.
- Papéis com permissões diferentes (recepção, parceiro com acesso ao próprio relatório).
- Backup automático do banco.

## Pendências técnicas conhecidas

- Nitro em *release candidate*.
- Fase 3, deixado para depois:
  - o histórico de retornos (fase 5) na ficha do paciente está como "em breve";
  - pacientes não têm ação de desativar na tela (a coluna `active` existe e o selo
    "Inativo" já aparece na lista); por isso o lançamento não recusa paciente inativo;
  - procedimentos e formas de pagamento não têm reordenação na tela (novos itens vão
    para o fim; `sort_order` já existe);
  - a busca de pacientes mostra no máximo 50 nomes, sem paginação;
  - a migration `0001` cria `patients.search_name` como obrigatória e sem default
    (regra de portabilidade): só aplica em banco sem pacientes. Nenhum banco tinha
    pacientes antes desta fase; a importação (fase 8) deve gravar pelos casos de uso
    ou preencher `search_name` com `searchKey(name)`;
  - a unicidade de nomes ignorando maiúsculas e acentos é conferida no caso de uso; o
    índice único do banco só barra nomes idênticos.
- Fase 4, deixado para depois:
  - **transações:** ainda não há porta de transação. Precisam ser atômicos:
    `deleteEntry` (confere recebimentos e retornos, depois exclui), `updateEntry`
    (lê o lançamento, confere os vínculos, grava), `registerReceipt` / `updateReceipt`
    / `deleteReceipt` (gravam e depois leem o saldo devolvido) e `createEntry`
    (confere os vínculos, grava). Hoje cada um é uma função só, pronta para ser
    envolvida;
  - `receipts.entry_id` tem `ON DELETE CASCADE` no banco; quem protege os
    recebimentos é o caso de uso `deleteEntry`. Trocar para `RESTRICT` junto com as
    chaves compostas por clínica;
  - a ficha do paciente, os lançamentos por pagador e a busca de lançamentos em
    aberto carregam tudo, sem paginação (a busca de abertos filtra o nome na
    aplicação, depois de trazer do banco só os que têm saldo);
  - a lista de lançamentos filtra a situação na aplicação (o mês inteiro é lido);
  - o tipo do lançamento não pode ser alterado na edição;
  - "Agendar retorno" no detalhe do lançamento é um botão desativado (fase 5).
- Sem teste de ponta a ponta no navegador (Playwright) versionado. Nas fases 3 e 4 as
  telas foram conferidas no navegador com um roteiro descartável, fora do repositório.
- Sem limite de tentativas de login configurado explicitamente.

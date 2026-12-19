# Arquitetura

Um único app TanStack Start (React + servidor) e um banco SQLite. As regras ficam em
um núcleo sem framework; telas, API e scripts são adaptadores.

```
src/
  core/                 regras puras: sem React, sem banco, sem framework
    domain/             cálculos e tipos (dinheiro, datas, texto, lançamento, resumo, ...)
    ports/              interfaces de repositório: um arquivo por agregado + index.ts
    use-cases/          um arquivo por caso de uso ou por agregado; entrada validada
                        com Zod; shared.ts (validações comuns), test-support.ts
  infra/
    db/                 schema Drizzle, cliente, migrations
      repositories/     um arquivo por agregado + index.ts (createRepositories)
    auth/               better-auth
  server/               sessão, action.ts e um <área>.functions.ts por área
  routes/               telas ($clinic/...) e rotas HTTP (api/...)
  components/           componentes do app, pequenos e reutilizáveis
    ui/                 componentes shadcn/ui (gerados; não editar à mão)
scripts/                tarefas de manutenção, rodam com `node` puro
drizzle/                migrations versionadas
```

## Onde cada coisa entra

O código é dividido por agregado para que fases diferentes possam ser feitas em
paralelo sem editar os mesmos arquivos.

| O quê | Onde |
|---|---|
| Contrato de persistência | `core/ports/<agregado>.ts` |
| Regras e validação | `core/use-cases/<agregado>.ts` (ou um arquivo por caso de uso) |
| Testes de caso de uso | `core/use-cases/<agregado>.test.ts`, com `createTestApp()` de `test-support.ts` |
| Consultas | `infra/db/repositories/<agregado>.ts` |
| Server functions | `server/<área>.functions.ts` |
| Tela | `routes/$clinic/<tela>/index.tsx`; partes só daquela tela em arquivos `-nome.tsx` na mesma pasta (o roteador ignora o prefixo `-`) |
| Componente usado por mais de uma tela | `components/<nome>.tsx` |

Agregados hoje: `clinic`, `partner`, `procedure`, `payment-method`, `patient`, `payer`,
`entry`, `receipt`, `fixed-cost`. Áreas de server functions: `clinic` (casca e início),
`settings`, `patients`, `payers`, `entries`, `receipts`. Casos de uso de lançamento
ficam em `core/use-cases/entries.ts` e os de recebimento em `receipts.ts` (`entries`
importa `receiptView` de `receipts`, nunca o contrário).

Um agregado novo acrescenta **uma linha** em cada ponto de montagem — e só esses
arquivos são compartilhados entre fases:

- `core/ports/index.ts` (interface `Repositories` e o `export type *`);
- `infra/db/repositories/index.ts` (`createRepositories`);
- `infra/db/schema.ts`, se houver tabela nova (migrations geradas em paralelo precisam
  ser regeradas depois do merge, porque são numeradas em sequência);
- `components/clinic-nav.tsx` (lista `NAV`), se houver tela nova.

Componentes do app disponíveis: `PageHeader`, `EmptyState`, `FormField`, `FormDialog`
(diálogo com um formulário; cuida de envio, erro e fechamento), `PercentInput` +
`readPercent` (campo em %, valor em pontos-base), `InactiveBadge`, `PatientDialog`
(cadastro e edição de paciente, com o aviso de nome repetido) e a navegação
(`clinic-nav.tsx`). Avisos rápidos usam `toast` do `sonner`. Desde a fase 4:

| Componente | Para quê |
|---|---|
| `MoneyInput` + `readMoney` | campo em reais digitado como `1.234,56`; valor em centavos |
| `MonthPicker` + `monthFromSearch` | troca de mês das listas mensais; o mês fica em `?month=` |
| `OptionSelect` | select nativo de largura total, com opção vazia opcional |
| `StatCards` | fileira de totais em dinheiro |
| `SearchPicker` | busca enquanto digita com lista embutida (base do `PatientPicker` e da escolha de lançamento em aberto) |
| `PatientPicker` | escolhe paciente pelo nome ou cadastra na hora |
| `EntryList`, `entryWho`, `entryWhat` | lançamentos como lista de links para o detalhe |
| `ReceiptDialog`, `ReceiptList`, `DeleteReceiptDialog` | registrar, editar, listar e excluir recebimentos |
| `ForecastSummary` | imposto, comissão, repasse e lucro previstos |
| `SettlementBadge` | selo Em aberto / Parcial / Pago |
| `ConfirmDialog` | confirmação de exclusão |
| `BackLink`, `ClinicNotFound` | link de voltar e "não encontrado" dentro do layout |

Um formulário de página que contém um diálogo com formulário próprio (o
`PatientDialog` dentro do formulário de lançamento) deve ignorar eventos de envio cujo
alvo não seja ele mesmo: o React propaga o envio do diálogo pelo portal.

## Regras de dependência

- `core/` não importa nada de `infra/`, `server/`, `routes/` nem de React. (Os testes
  de caso de uso importam `infra/db` para rodar contra SQLite em memória.)
- `routes/` e `server/` não acessam o banco para dados de negócio: chamam casos de uso.
- `scripts/` e tudo que eles importam (`core/`, `infra/`) rodam com `node` sem
  bundler na imagem de produção. Por isso: imports relativos **com extensão `.ts`**,
  nada de sintaxe só-TypeScript que gere código (enum, parameter properties), e
  `infra/auth/auth.ts` não importa o framework web.

## Fluxo de uma requisição

1. A rota chama uma server function de `src/server/*.functions.ts`.
2. A server function começa com `requireClinicContext(slug)`: exige login e confere se
   o usuário é membro da clínica do slug. Clínica inexistente e clínica sem acesso
   respondem igual (404).
3. Ela chama o caso de uso passando `repositories()`, o `ClinicContext` e os dados.
4. O caso de uso valida a entrada com Zod, aplica as regras de `domain/` e usa os
   repositórios.

"Hoje" é lido do relógio uma única vez por requisição, em `resolveClinicContext`, e
fica em `context.today` (data no fuso da clínica). Casos de uso usam esse valor, não
`todayIn` nem `new Date()`; os testes fixam a data com `TEST_NOW` (`test-support.ts`).

Leituras devolvem o dado direto. Alterações (`POST`) recebem `{ clinicSlug, input }`
(`clinicRequest<Input>()`), não validam os campos — isso é do caso de uso — e devolvem
`ActionResult` por meio de `runAction` (`server/action.ts`): falhas esperadas
(`DomainError`, erro do Zod) viram `{ ok: false, message }` com a mensagem em
português para a tela mostrar; qualquer outra coisa é lançada. Depois de alterar, a
tela chama `router.invalidate()` para recarregar os dados.

O `beforeLoad` das rotas serve só para a navegação; a autorização de verdade é a do
passo 2, em toda server function.

## Multi-clínica

- Tabelas `clinics` (slug único) e `memberships` (usuário, clínica, papel).
- Toda tabela de negócio tem `clinic_id`.
- Todo método de repositório recebe `clinicId` como primeiro parâmetro e filtra por ele.
- Ao receber um id vindo do cliente (parceiro, paciente, lançamento), o caso de uso
  busca o registro **com o `clinicId`** antes de usar; vínculos a cadastros passam por
  `linkable` (`use-cases/shared.ts`), que também recusa registro inativo em vínculo
  novo.
- Consultas com `JOIN` casam também o `clinic_id` das duas tabelas.

## Banco e migrations

- SQLite (better-sqlite3, WAL, foreign keys ligadas), arquivo em `DATABASE_URL`.
- Mudou `src/infra/db/schema.ts`? Rode `mise run db:generate -- --name <nome>` e
  versione o SQL gerado em `drizzle/`. Nunca edite uma migration já publicada.
- As migrations pendentes são aplicadas na subida do container e por
  `mise run db:migrate`.

### Portabilidade para PostgreSQL

Regras para a troca custar pouco:

- ids em texto (UUID v7, `core/domain/id.ts`);
- datas de calendário em texto ISO (`YYYY-MM-DD`), meses em `YYYY-MM`;
- dinheiro em inteiro (centavos), percentuais em inteiro (pontos-base);
- nenhum default ou função no SQL; defaults ficam na aplicação;
- consultas pelo query builder do Drizzle; o único SQL cru permitido é
  `coalesce(sum(...), 0)`;
- ao agrupar (`GROUP BY`) uma consulta com `JOIN`, agrupe também pela chave de cada
  tabela de onde sai coluna (o SQLite aceita sem isso; o PostgreSQL não);
- comparação de texto sem depender de collation: busca e unicidade usam a forma
  normalizada de `searchKey` (`core/domain/text.ts`), guardada em coluna própria quando
  a busca é no banco (`patients.search_name`, com `LIKE` sobre texto já em minúsculas
  e sem curingas).

A troca exige: reescrever `schema.ts` com `pg-core`, trocar o driver em `client.ts` e
o `provider` do auth, gerar novas migrations e copiar os dados. Nada em `core/`,
`server/` ou `routes/` muda.

## Autenticação

better-auth com e-mail e senha, sessão em cookie. O cadastro público é desligado;
usuários são criados por `mise run user:create`. Papéis hoje: `owner` e `admin` (sem
diferença de permissão ainda).

## API e MCP (futuro)

Não existem ainda. Quando forem feitos, serão rotas em `src/routes/api/v1/...` e um
servidor MCP que autenticam por token de clínica, montam o mesmo `ClinicContext` e
chamam os mesmos casos de uso. Por isso nenhuma regra pode morar em componente ou em
server function.

## Observações da stack

- Versões fixadas em `mise.toml` (Node, pnpm) e no `pnpm-lock.yaml`.
- O Nitro (servidor de produção usado pelo TanStack Start) está em versão *release
  candidate*; é a única dependência que não é estável. Atualizar quando sair a 3.0.
- Em `package.json`, `dependencies` contém só o que os scripts precisam em produção;
  o resto é empacotado no build e fica em `devDependencies`.

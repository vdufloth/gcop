# Arquitetura

Um único app TanStack Start (React + servidor) e um banco SQLite. As regras ficam em
um núcleo sem framework; telas, API e scripts são adaptadores.

```
src/
  core/                 regras puras: sem React, sem banco, sem framework
    domain/             cálculos e tipos (dinheiro, datas, texto, lançamento, resumo, ...)
    ports/              interfaces de repositório: um arquivo por agregado + index.ts
    use-cases/          um arquivo por caso de uso ou por agregado; entrada validada
                        com Zod; shared.ts (validações comuns e locale pt do Zod)
  infra/
    db/                 schema Drizzle, cliente (conexão, transação, ping), erros de
                        restrição, migrations
      repositories/     um arquivo por agregado + index.ts (createRepositories)
    auth/               better-auth (auth.ts) e o registro de contas (accounts.ts)
  server/               sessão, clinic-middleware.ts, action.ts e um
                        <área>.functions.ts por área
  test-support/         createTestApp(): banco em memória com as migrations reais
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
| Testes de caso de uso | `core/use-cases/<agregado>.test.ts`, com `createTestApp()` de `src/test-support/test-app.ts` |
| Consultas | `infra/db/repositories/<agregado>.ts` |
| Server functions | `server/<área>.functions.ts` |
| Tela | `routes/$clinic/<tela>/index.tsx`; partes só daquela tela em arquivos `-nome.tsx` na mesma pasta (o roteador ignora o prefixo `-`) |
| Componente usado por mais de uma tela | `components/<nome>.tsx` |

Agregados hoje: `clinic`, `partner`, `procedure`, `payment-method`, `patient`, `payer`,
`entry`, `receipt`, `fixed-cost`, mais a porta `account` (contas de login, implementada
sobre o better-auth). `procedure` e `payment-method` são o mesmo contrato
(`ports/named-item.ts`) com uma implementação só em cada camada
(`use-cases/named-items.ts`, `repositories/named-item.ts`). Áreas de server functions: `clinic` (casca e início),
`settings`, `patients`, `payers`, `entries`, `receipts`. Casos de uso de lançamento:
`entry-queries.ts` (leituras), `entry-commands.ts` (criar, editar, excluir) e
`entry-inputs.ts` (esquemas de entrada), reexportados por `entries.ts`; os de
recebimento em `receipts.ts` (lançamentos importam de `receipts`, nunca o contrário).
Totais das listas em `core/domain/totals.ts`; a confirmação em dois passos em
`core/domain/confirmation.ts`. No banco, os joins de lançamento/recebimento e a soma
do recebido ficam em `infra/db/repositories/revenue-sql.ts`. Dados de teste comuns em
`src/test-support/revenue-fixtures.ts`. Resumos em `summaries.ts`; clínicas e acesso em `clinic-access.ts`.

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
| `useSearchFilters` | filtros na URL que respondem na hora e somam cliques seguidos (toda lista com filtro usa) |
| `useClinicOptions`, `useEntryChoices` (`use-clinic.ts`) | parceiros, procedimentos, pagadores, formas de pagamento, hoje e alíquota, carregados uma vez pelo layout da clínica; últimas escolhas do aparelho |
| `useDirtyGuard` | página de formulário: pergunta antes de sair com algo digitado |
| `NameFilter` + `billedToMatches` | estreita por nome uma lista já carregada, sem pôr o nome na URL |
| `OptionSelect` | select nativo de largura total, com opção vazia opcional |
| `StatCards` | fileira de totais em dinheiro |
| `SearchPicker` | busca enquanto digita com lista embutida (base do `PatientPicker` e da escolha de lançamento em aberto) |
| `PatientPicker` | escolhe paciente pelo nome ou cadastra na hora |
| `EntryList`, `entryWho`, `entryWhat` | lançamentos como lista de links para o detalhe |
| `useReceiptDialogs`, `ReceiptList` | registrar, editar, listar e excluir recebimentos numa tela (o hook cuida de estado, recarga e toast; `ReceiptDialog` e `receipt-target.tsx` por baixo) |
| `ConcernWarnings` | avisos da confirmação em dois passos |
| `ForecastSummary` | imposto, comissão, repasse e lucro previstos |
| `SettlementBadge` | selo Em aberto / Parcial / Pago |
| `ConfirmDialog`, `NoticeDialog` | confirmação de exclusão; aviso de que algo não pode ser feito |
| `BackLink`, `ClinicNotFound` | link de voltar e "não encontrado" dentro do layout (`notFoundComponent: ClinicNotFound`, direto) |

Padrões de tela que as próximas fases devem repetir:

- **Depois de gravar:** `await router.invalidate()` antes de navegar (ou logo depois,
  quando a página atual deixou de existir). Rota de edição: `gcTime: 0`,
  `preloadGcTime: 0`, `preload: false` e `key` do formulário com a `version`, para
  nunca abrir sobre uma cópia velha.
- **Criar:** o formulário gera o id com `newId()` ao montar e o envia; o caso de uso
  devolve o registro existente se o id já foi gravado naquela clínica.
- **Editar:** enviar a `version` carregada; `failureOf(result)` leva o erro (e o
  "Recarregar" do conflito) ao `FormDialog`.
- **Buscas com nome digitado** são server functions `POST` (o teste de guarda
  confere) e o nome nunca vai para a URL.
- **Carregador de detalhe:** `orNotFound(() => ...)` (`server/action.ts`) transforma id
  malformado ou registro inexistente em 404 dentro do layout.
- **Links de linhas de lista:** `preload={false}`.
- **Dinheiro em cartões** nunca é truncado (`StatCards` reduz a fonte).

Um formulário de página que contém um diálogo com formulário próprio (o
`PatientDialog` dentro do formulário de lançamento) deve ignorar eventos de envio cujo
alvo não seja ele mesmo: o React propaga o envio do diálogo pelo portal.

## Regras de dependência

- `core/` não importa nada de `infra/`, `server/`, `routes/`, `components/` nem de
  React, do roteador, do Drizzle ou do better-auth — testes incluídos. O Biome barra
  (`noRestrictedImports` em `biome.json`, só para `src/core/**`). Os testes de caso de
  uso rodam contra SQLite em memória por meio de `src/test-support/test-app.ts`, que
  fica fora de `core/` justamente por montar os adaptadores reais.
- `routes/` e `server/` não acessam o banco para dados de negócio: chamam casos de uso.
- `scripts/` e tudo que eles importam (`core/`, `infra/`) rodam com `node` sem
  bundler na imagem de produção. Por isso: imports relativos **com extensão `.ts`**,
  nada de sintaxe só-TypeScript que gere código (enum, parameter properties), e
  `infra/auth/auth.ts` não importa o framework web.

## Fluxo de uma requisição

1. A rota chama uma server function de `src/server/*.functions.ts`.
2. Toda server function de clínica é declarada com `.middleware([withClinic])`
   (`server/clinic-middleware.ts`). O middleware roda antes do handler: exige login,
   confere se o usuário é membro da clínica do slug enviado e entrega o
   `ClinicContext` em `context.clinicContext`. Clínica inexistente, slug fora do
   formato e clínica sem acesso respondem igual (404). Não há outro jeito de obter um
   `ClinicContext` em `src/server`, e sem ele não se chama caso de uso.
3. O handler chama o caso de uso passando `repositories()`, o `ClinicContext` e
   `data.input`.
4. O caso de uso valida a entrada com Zod, aplica as regras de `domain/` e usa os
   repositórios.

**Entrada sem tipo até ser validada.** O validador das server functions
(`clinicRequest<Input>()` / `clinicOnly`, em `server/action.ts`) tipa só o lado de quem
chama; o handler recebe `{ clinicSlug: string; input: unknown }`. Todo caso de uso
declara a entrada bruta como `unknown` e a primeira coisa que faz é
`esquema.parse(rawInput)`: esquecer a validação não compila. O formato do slug é
conferido em um lugar só (`isClinicSlug`, `core/domain/clinic.ts`).

**Guarda automática.** `src/server/server-functions.test.ts` (roda no
`mise run check`) falha se algum `createServerFn` de `src/server` não usar
`withClinic` e um dos dois validadores. As exceções ficam listadas por nome no teste
(hoje só `resolveHome`, que lê apenas as clínicas do próprio usuário).

**Sessão expirada.** Sem sessão, o middleware responde com um redirecionamento para
`/login`. Em carregamento de tela o roteador segue; em chamada feita por formulário ou
botão, o lado cliente do mesmo middleware carrega `/login` (antes aparecia "Não foi
possível salvar").

"Hoje" é lido do relógio uma única vez por requisição, em `resolveClinicContext`, e
fica em `context.today` (data no fuso da clínica). Casos de uso usam esse valor, não
`todayIn` nem `new Date()`; os testes fixam a data com `TEST_NOW`
(`src/test-support/test-app.ts`).

Leituras devolvem o dado direto. Alterações (`POST`) devolvem `ActionResult` por meio
de `runAction` (`server/action.ts`): falhas esperadas (`DomainError`, erro do Zod)
viram `{ ok: false, message }` com a mensagem em português para a tela mostrar;
qualquer outra coisa é lançada e cai no `errorComponent` da raiz ou no aviso do
formulário. Depois de alterar, a tela chama `router.invalidate()` para recarregar os
dados. As mensagens do Zod são as dos esquemas; onde um esquema não define a sua, vale
o locale `pt` configurado em `core/use-cases/shared.ts`.

O `beforeLoad` das rotas serve só para a navegação; a autorização de verdade é a do
passo 2, em toda server function.

## Transações

`Repositories` tem `transaction<T>(work: (repos) => Promise<T>): Promise<T>`: tudo que
`work` grava pelos repositórios que recebe é confirmado junto, ou nada é quando ele
lança. Regras:

- caso de uso que **confere e depois grava**, ou que grava mais de uma coisa, roda
  dentro de `repos.transaction(async (tx) => { ... })` e usa **só** `tx` lá dentro.
  Usar os repositórios de fora dentro da transação lança erro na hora (não trava);
- transação aninhada entra na que já está aberta;
- hoje são transacionais: criar/editar/excluir lançamento, registrar/editar/excluir
  recebimento, criar/editar/ativar cadastros e `grantClinicAccess`.

Implementação (`infra/db/client.ts`, `connection-gate.ts`): o `db.transaction()` do
Drizzle para better-sqlite3 é síncrono e confirma antes de um callback assíncrono
terminar (drizzle-team/drizzle-orm#1723), então a transação é `BEGIN IMMEDIATE` /
`COMMIT` / `ROLLBACK` explícitos. O processo tem uma conexão só; um portão
leitores-escritor garante que transações rodem uma por vez e que nenhuma outra
consulta (de outra requisição ou do better-auth, que passa por `withConnection`)
aconteça no meio de uma transação aberta. No PostgreSQL, `withTransaction` vira
`db.transaction(work)` em uma conexão do pool e o portão deixa de existir; nada acima
de `infra/db` muda.

## Multi-clínica

- Tabelas `clinics` (slug único) e `memberships` (usuário, clínica, papel).
- Toda tabela de negócio tem `clinic_id`.
- Todo método de repositório recebe `clinicId` como primeiro parâmetro e filtra por ele.
- Ao receber um id vindo do cliente (parceiro, paciente, lançamento), o caso de uso
  busca o registro **com o `clinicId`** antes de usar; vínculos a cadastros passam por
  `linkable` (`use-cases/shared.ts`), que também recusa registro inativo em vínculo
  novo.
- Consultas com `JOIN` casam também o `clinic_id` das duas tabelas.
- **Segunda barreira, no banco:** toda tabela-pai tem `UNIQUE (clinic_id, id)` e toda
  referência entre tabelas de negócio é chave estrangeira composta
  `(clinic_id, x_id) → pai (clinic_id, id)`. Uma linha não consegue apontar para
  registro de outra clínica, faça a aplicação o que fizer. Tabela nova segue o mesmo
  padrão. As referências são `ON DELETE RESTRICT` (inclusive `receipts.entry_id` e
  `follow_ups.entry_id`: com chave composta, `SET NULL` apagaria também o `clinic_id`);
  só `fixed_cost_overrides` acompanha a exclusão do custo fixo.
- Violações de unicidade e de chave estrangeira viram `DomainError("invalid", mensagem)`
  no repositório (`infra/db/errors.ts`, `rejecting`), para que uma corrida perdida seja
  uma mensagem na tela e não um erro 500.

## Banco e migrations

- SQLite (better-sqlite3, WAL, foreign keys ligadas), arquivo em `DATABASE_URL`.
- Mudou `src/infra/db/schema.ts`? Rode `mise run db:generate -- --name <nome>` e
  versione o SQL gerado em `drizzle/`. Nunca edite uma migration já publicada.
- Antes da primeira implantação as migrations foram refeitas em uma só (`0000_init`).
  Banco local criado antes disso precisa ser recriado (ver README).
- Verificação de saúde: `pingDb()` em `infra/db/client.ts`; a rota `/api/health` não
  conhece o banco.
- As migrations pendentes são aplicadas na subida do container e por
  `mise run db:migrate`.

### Portabilidade para PostgreSQL

Regras para a troca custar pouco:

- ids em texto (UUID v7, `core/domain/id.ts`);
- datas de calendário em texto ISO (`YYYY-MM-DD`), meses em `YYYY-MM`;
- dinheiro em inteiro (centavos), percentuais em inteiro (pontos-base);
- nenhum default ou função no SQL; defaults ficam na aplicação;
- `CHECK` só com comparações, `and`/`or` e `is null`;
- consultas pelo query builder do Drizzle (incluindo `count()` e `sum()`); o único
  SQL cru permitido é `coalesce(sum(...), 0)`, em `revenue-sql.ts`. Edição com
  versão usa `UPDATE ... WHERE version = ? RETURNING`. O que depende do driver (abrir a conexão, transação, ping,
  códigos de erro de restrição) fica em `infra/db/client.ts`, `errors.ts` e
  `migrate.ts`;
- ao agrupar (`GROUP BY`) uma consulta com `JOIN`, agrupe também pela chave de cada
  tabela de onde sai coluna (o SQLite aceita sem isso; o PostgreSQL não);
- comparação de texto sem depender de collation: busca e unicidade usam a forma
  normalizada de `searchKey` (`core/domain/text.ts`), guardada em coluna própria quando
  a busca é no banco (`patients.search_name`, com `LIKE` sobre texto já em minúsculas
  e sem curingas; `name_key` nos cadastros de nome único, que também dá a ordem das
  listas). Ordenação de nomes que não têm coluna normalizada é feita na aplicação com
  `compareNames` (`Intl.Collator("pt-BR")`).

A troca exige: reescrever `schema.ts` com `pg-core`, trocar o driver em `client.ts`
(conexão, `withTransaction`, `pingDb`), os códigos de `errors.ts` e o `provider` do
auth, gerar novas migrations e copiar os dados. Somas (`sum`) passam a vir como
`bigint`/texto no PostgreSQL e precisam de conversão. Nada em `core/`,
`server/` ou `routes/` muda.

## Autenticação

better-auth com e-mail e senha, sessão em cookie. O cadastro público é desligado;
usuários são criados por `mise run user:create`, que chama o caso de uso
`grantClinicAccess` com as portas `Repositories` e `AccountRegistry`
(`infra/auth/accounts.ts`). Papéis hoje: `owner` e `admin` (sem diferença de permissão
ainda).

- `createAuth` exige o segredo explícito e falha na subida se `BETTER_AUTH_SECRET`
  faltar ou tiver menos de 32 caracteres (a mensagem mostra só o tamanho).
- Cadastro nunca abre sessão (`autoSignIn: false`).
- Limite de tentativas explícito, em memória: 120 requisições por minuto por IP em
  `/api/auth/*` e 10 por minuto em `/sign-in/email`. O IP vem de `X-Forwarded-For`: o
  proxy precisa enviá-lo. Sem IP, o better-auth usa um balde único por rota (avisa no
  log), ou seja, o limite de login passa a valer para todos os usuários juntos.
- O better-auth consulta o banco por conta própria; por isso `getSession` e o handler
  de `/api/auth/*` passam por `withConnection` (ver "Transações").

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

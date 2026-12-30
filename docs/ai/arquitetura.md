# Arquitetura

Um único app TanStack Start (React + servidor) e um banco SQLite. As regras ficam em
um núcleo sem framework; telas, API e scripts são adaptadores.

Este arquivo tem as camadas, o fluxo de uma requisição, as transações, a separação por
clínica e o banco. O resto da arquitetura está dividido por assunto; leia só o que a tarefa
pede:

| Assunto | Arquivo |
|---|---|
| Componentes prontos, padrões de tela, navegação e "voltar", diálogos, formulários, avisos, listas e tabelas, impressão, acessibilidade, tema da clínica | `interface.md` |
| Login e senha, sessão expirada, rotas sem sessão e logo público, limites de tentativas, web-app e service worker, `no-store`, cabeçalhos e CSP | `seguranca.md` |
| Testes de navegador (Playwright, WebKit), versões, Dependabot e regras do CI | `testes-e-ci.md` |

Neste arquivo: "Onde cada coisa entra" (agregados, travas e migração de dados), "Regras de
dependência", "Fluxo de uma requisição", "Transações", "Multi-clínica", "Banco e
migrations" (com "Arquivos no banco" e "Portabilidade para PostgreSQL") e "API e MCP".

```
src/
  core/                 regras puras: sem React, sem banco, sem framework
    domain/             cálculos e tipos (dinheiro, datas, texto, atendimento, resumo, ...)
    ports/              interfaces de repositório: um arquivo por agregado + index.ts
    use-cases/          um arquivo por caso de uso ou por agregado; entrada validada
                        com Zod; shared.ts (validações comuns e locale pt do Zod)
  infra/
    db/                 schema Drizzle, cliente (conexão, transação, ping), erros de
                        restrição, migrations
      repositories/     um arquivo por agregado + index.ts (createRepositories)
    auth/               better-auth (auth.ts), as rotas que ele serve
                        (served-routes.ts), o registro de contas (accounts.ts), a
                        conta da sessão (session-account.ts), o limite de
                        tentativas da troca de senha (attempt-limiter.ts) e o
                        endereço do visitante (client-address.ts)
  server/               sessão, clinic-middleware.ts, action.ts e um
                        <área>.functions.ts por área
  test-support/         createTestApp(): banco em memória com as migrations reais
  routes/               telas ($clinic/...) e rotas HTTP (api/...)
  components/           componentes do app, pequenos e reutilizáveis
    ui/                 componentes shadcn/ui (gerados; não editar à mão)
  lib/                  o que só existe no navegador (escolhas do aparelho, preparo
                        do logo, impressão, web-app: web-app.ts e o modelo do
                        service worker, service-worker.js) e o cliente de autenticação
scripts/                tarefas de manutenção, rodam com `node` puro
tools/                  build e desenvolvimento, nunca em produção: plugin do Vite
                        que gera /sw.js e o gerador dos ícones
public/                 estáticos servidos na raiz: manifest.webmanifest,
                        offline.html e icons/ (as únicas imagens versionadas)
e2e/                    testes de navegador (Playwright); ver `testes-e-ci.md`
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

Agregados hoje: `clinic`, `clinic-logo`, `partner`, `procedure`, `payment-method`,
`patient`, `payer`, `appointment`, `receipt`, `other-revenue`, `follow-up`, `chart-of-accounts`, `expense`,
`expense-series`, `transfer-payment`, mais a porta
`account` (contas de login, implementada sobre o better-auth). `procedure` e `payment-method` são o mesmo contrato
(`ports/named-item.ts`) com uma implementação só em cada camada
(`use-cases/named-items.ts`, `repositories/named-item.ts`); `procedure` acrescenta o preço
padrão (`default_amount_cents`, migration 0012). As listas saem por `name_key`; as colunas
`sort_order` das duas tabelas não são mais lidas (0 nas linhas novas). Áreas de server functions:
`clinic` (casca), `home` (início e próximos atendimentos), `settings` (inclui o logo), `account` (a conta de quem
está logado), `patients`, `payers`,
`appointments`, `receipts`, `other-revenues`, `invoices`, `follow-ups`, `expenses`, `expense-series`, `expense-categories`,
`cash-flow`, `summaries` e `partner-reports`. Casos de uso de atendimento:
`appointment-queries.ts` (leituras), `appointment-commands.ts` (criar, editar, excluir) e
`appointment-inputs.ts` (esquemas de entrada), reexportados por `appointments.ts`; os de
recebimento em `receipts.ts` (atendimentos importam de `receipts`, nunca o contrário) e os
de outra receita em `other-revenues.ts` (mesma tabela, porta `otherRevenues` à parte).
O repasse por parceiro tem uma implementação só, em `core/domain/transfers.ts`, usada
pelo resumo (`summary.ts`) e pelo relatório do parceiro (`partner-report.ts`); os dois
leem o período com `use-cases/period-records.ts` (`readPeriodRecords`, consultas
enxutas `listForStatement`). Totais das listas em `core/domain/totals.ts`; a confirmação em dois passos em
`core/domain/confirmation.ts`. No banco, os joins de atendimento/recebimento e a soma
do recebido ficam em `infra/db/repositories/revenue-sql.ts`. Dados de teste comuns em
`src/test-support/revenue-fixtures.ts`; imagens inventadas para os testes do logo em
`src/test-support/images.ts`. Clínicas e acesso em `clinic-access.ts`.

Leituras que cruzam agregados não têm porta própria; são casos de uso sobre as portas
que já existem:

- `home.ts`: o Início inteiro em uma leitura (`getHomeOverview`), os dois números de um
  mês (`getHomeMonth`, para comparar meses) e os próximos
  atendimentos (`listUpcomingVisits`), com as regras de junção e ordem em
  `domain/home.ts`;
- `summaries.ts`: resumo do mês (`getMonthlySummary`) e
  os extratos das telas de Resumo (`getYearlyStatement`, `getMonthStatement`), com as
  quebras de `domain/statement.ts` (por tipo e por procedimento);
- `partner-reports.ts`: relatório de um parceiro e o total de todos
  (`getPartnerReport`, `listPartnerTransfers`), sobre `domain/partner-report.ts`. O
  total do relatório é, por construção, o "Repasse <parceiro>" do Resumo do mesmo mês
  (há teste de caso de uso que compara os dois);
- `cash-flow.ts`: o fluxo de caixa do ano (`getCashFlow`), sobre `domain/cash-flow.ts`,
  `readPeriodRecords` e as despesas pagas ou vencendo no ano. Os repasses saem de
  `partnerTransfers` (os mesmos números do Resumo) e, quando pagos, de
  `transfer_payments` (`transferCells`, `domain/transfer-payment.ts`); o imposto de referência, das
  notas do mês anterior;
- `year.ts`: o ano das telas anuais (`knownYear`, `optionalYear`, `currentYear`). Os
  limites de mês e ano do app (2000 a 2099) são definidos uma vez, em
  `domain/dates.ts` (`FIRST_YEAR`, `LAST_YEAR`, `FIRST_MONTH`, `LAST_MONTH`,
  `isKnownYear`); seletores e esquemas derivam dali.

Retornos: `domain/follow-up.ts` (urgência, grupos, rótulos, datas dos atalhos, o dia do
encerramento em `closedOnAfter` e a linha da data em `dueLine`),
`domain/whatsapp.ts` (endereço `wa.me`) e `use-cases/follow-ups.ts`. Despesas (fase
11): `domain/expense.ts`, `domain/expense-series.ts`, `domain/chart-of-accounts.ts`,
`use-cases/expenses.ts`, `use-cases/expense-series.ts`, `use-cases/expense-categories.ts`.
Toda clínica tem um plano de contas: a nova recebe o padrão ao ser criada
(`clinic-access.ts`) e `scripts/migrate.ts`, ao subir, o dá a quem não tem nenhum grupo
(`seedDefaultChart`, numa transação por clínica).

**Travas antes das migrations** (`infra/db/migration-guards.ts`, chamadas por
`runMigrations`): o que uma migration jogaria fora em silêncio interrompe a subida antes de
qualquer gravação, também a das migrations anteriores na fila, com uma mensagem só de
contagens; o banco fica igual e a versão anterior continua abrindo.

- `assertContractsCanLeave` (0008): contrato que perderia alguma coisa.
- `assertFixedCostsConverted` (0014, que apaga `fixed_costs`): clínica com custo fixo de
  algum valor sem prova de que ele virou despesa. A conversão nunca deixou uma marca no
  banco, mas fazia a clínica inteira numa transação; então basta **uma** despesa ou
  recorrência com a descrição de um dos custos fixos da clínica, e nenhum custo (ou valor
  de mês) gravado depois dela. Renomear ou excluir algumas despesas não atrapalha. Na
  dúvida, para: quem converteu e depois excluiu tudo parece quem nunca converteu. Custo sem
  valor em mês nenhum não conta, porque nunca virou despesa. A saída está no README.

**Migração de dados que acontece uma vez só** (`use-cases/past-transfers.ts`): também em
`scripts/migrate.ts`, depois das migrations, porque precisa dos cálculos do domínio. Numa
transação por clínica, ela lê a marca `clinics.past_transfers_marked`, grava e liga a
marca. A marca, e não "ainda não há nenhum", é o que a impede de refazer o que uma
pessoa desfez. Clínica nova nasce com a marca. O log diz só quantos.

Um agregado novo acrescenta **uma linha** em cada ponto de montagem — e só esses
arquivos são compartilhados entre fases:

- `core/ports/index.ts` (interface `Repositories` e o `export type *`);
- `infra/db/repositories/index.ts` (`createRepositories`);
- `infra/db/schema.ts`, se houver tabela nova (migrations geradas em paralelo precisam
  ser regeradas depois do merge, porque são numeradas em sequência);
- `components/clinic-nav.tsx` (lista `NAV`), se houver tela nova.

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
   formato e clínica sem acesso respondem igual (404). Server function não tem outro
   jeito de obter um `ClinicContext`, e sem ele não se chama caso de uso. (A rota
   pública do logo não monta um: o token é a permissão; ver "Rotas HTTP de
   clínica" em `seguranca.md`.)
3. O handler chama o caso de uso passando `repositories()`, o `ClinicContext` e
   `data.input`.
4. O caso de uso valida a entrada com Zod, aplica as regras de `domain/` e usa os
   repositórios.

**Entrada sem tipo até ser validada.** O validador das server functions
(`clinicRequest<Input>()` / `clinicOnly`, em `server/action.ts`) tipa só o lado de quem
chama; o handler recebe `{ clinicSlug: string; input: unknown }`. Todo caso de uso
declara a entrada bruta como `unknown` e a primeira coisa que faz é
`esquema.parse(rawInput)`: esquecer a validação não compila. O formato do slug é
conferido em um lugar só (`isClinicSlug`, `core/domain/clinic.ts`), que também recusa
os nomes que colidiriam com rotas e arquivos da raiz (`RESERVED_CLINIC_SLUGS`: `api`,
`login` e outros). Rota nova na raiz: acrescente o nome à lista.

**Guarda automática.** `src/server/server-functions.test.ts` (roda no
`mise run check`) falha se algum `createServerFn` de `src/server` não usar
`withClinic` e um dos validadores (`clinicOnly`, `clinicRequest`, `clinicUpload`). As
exceções ficam listadas por nome no teste: fora de clínica, `resolveHome` e
`loginLanding` (leem apenas as clínicas do próprio usuário) e `getLoginBranding`
(sem sessão, devolve só nome, tema e endereço do logo de uma clínica; ver "Login com
a marca da clínica" em `seguranca.md`); com arquivo, só `uploadClinicLogo`.

**Entrada do servidor** (`src/server.ts`): toda requisição (telas, server functions,
rotas de API) passa por ela antes de qualquer rota. É a entrada padrão do framework
mais duas coisas que precisam acontecer antes de o corpo ser lido:

- **limite de tamanho** (`server/request-limits.ts`): requisição que declara
  (`Content-Length`) mais que `MAX_REQUEST_BYTES` — o maior logo aceito mais uma
  folga para o formulário — é recusada com 413 **sem ler o corpo**. Envio sem
  `Content-Length` (em pedaços) é contado enquanto chega (`bodyWithin`) e
  interrompido com o mesmo 413 ao passar do limite, antes de autenticação, em
  qualquer caminho; o limite do proxy continua recomendado (README);
- **cliente que desiste** (`server/client-abort.ts`): navegador que fecha a aba ou
  navega no meio de um envio faz o Node falhar a leitura do corpo com
  `Error: aborted` (`ECONNRESET`), e o framework e o better-auth registram isso
  como erro do servidor, cada um por conta própria. Por isso a entrada recebe o
  corpo inteiro antes de repassar a requisição (`wholeRequest`) e responde em
  silêncio (499, que ninguém recebe) quando o cliente some — na leitura ou depois,
  quando o framework desiste com o motivo do sinal de cancelamento da requisição.
  Só esses casos são tratados assim; qualquer outro erro continua indo para o log.

Depois de responder, a entrada acrescenta os cabeçalhos de privacidade
(`privacy-headers.ts`, ver "Web-app instalável" em `seguranca.md`) e os de segurança
(`security-headers.ts`, ver "Cabeçalhos de segurança e CSP" no mesmo arquivo). Cada requisição ganha
um *nonce* novo, passado ao framework como contexto da requisição
(`context.nonce`).

Não há `src/start.ts`: sem ele o framework aplica sozinho a conferência de mesma
origem (CSRF) às server functions. Se um dia for criado (middleware global), o de
CSRF precisa ser listado nele à mão.

"Hoje" é lido do relógio uma única vez por requisição, em `resolveClinicContext`, e
fica em `context.today` (data no fuso da clínica). Casos de uso usam esse valor, não
`todayIn` nem `new Date()`; os testes fixam a data com `TEST_NOW`
(`src/test-support/test-app.ts`).

Leituras devolvem o dado direto. Alterações (`POST`) devolvem `ActionResult` por meio
de `runAction` (`server/action.ts`): falhas esperadas (`DomainError`, erro do Zod)
viram `{ ok: false, message, problems? }` com a mensagem em português para a tela
mostrar (`problems` diz de que campo é cada uma: o `path` do Zod ou o `field` do
`DomainError`);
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
- hoje são transacionais: criar/editar/excluir atendimento, registrar/editar/excluir
  recebimento, criar/editar/ativar cadastros, criar/editar/excluir retorno,
  criar/editar/pagar/excluir despesa, criar/editar/encerrar/estender recorrência (com
  as despesas dela), o plano de contas, trocar o logo da
  clínica (apaga o anterior e grava o novo) e `grantClinicAccess`. Este grava também a conta de
  login: roda sobre a porta `AccessStore` (`createAccessStore`, `infra/auth/accounts.ts`),
  cuja transação entrega os repositórios e as contas juntos. A senha é lida antes de a
  transação abrir.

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
- Ao receber um id vindo do cliente (parceiro, paciente, atendimento), o caso de uso
  busca o registro **com o `clinicId`** antes de usar; vínculos a cadastros passam por
  `linkable` (`use-cases/shared.ts`), que também recusa registro inativo em vínculo
  novo.
- Consultas com `JOIN` casam também o `clinic_id` das duas tabelas.
- **Segunda barreira, no banco:** toda tabela-pai tem `UNIQUE (clinic_id, id)` e toda
  referência entre tabelas de negócio é chave estrangeira composta
  `(clinic_id, x_id) → pai (clinic_id, id)`. Uma linha não consegue apontar para
  registro de outra clínica, faça a aplicação o que fizer. Tabela nova segue o mesmo
  padrão. As referências são `ON DELETE RESTRICT` (inclusive `receipts.appointment_id` e
  `follow_ups.appointment_id`: com chave composta, `SET NULL` apagaria também o `clinic_id`).
  `expenses.series_id`
  aponta para a recorrência (`RESTRICT`) e `(series_id, series_month)` é único: um mês
  não é gerado duas vezes; um CHECK exige os dois juntos ou nenhum.
- `clinic_logos` tem o próprio `clinic_id` como chave primária (um logo por clínica) e
  nenhuma outra tabela aponta para ela.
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
- `runMigrations` desliga `foreign_keys` enquanto as migrations rodam (o SQLite pede isso
  para refazer uma tabela, e o `PRAGMA` não vale dentro da transação do Drizzle), roda
  `foreign_key_check` em seguida e liga de novo.
- Dado que o SQL sozinho não calcula (tirar acentos como `searchKey`) é preenchido
  por `infra/db/backfills.ts`, que `runMigrations` roda depois das migrations; cada
  passo só toca linhas ainda sem o valor, então rodar de novo não faz nada. Hoje:
  `guardian_search_name` dos pacientes gravados antes da migration `0002` e o contato
  em `patient_guardians` (migration `0004`), que segue o nome e o telefone gravados no
  paciente quando a versão anterior do app gravou por último.

### Arquivos no banco

O logo da clínica fica na tabela `clinic_logos` (tipo, bytes, tamanho, largura, altura
e o token público), não em arquivo no volume. Motivos: o isolamento por clínica é o mesmo das
outras tabelas (uma chave, sem caminho de arquivo para montar ou escapar); o backup do
banco já o inclui; e a troca para PostgreSQL leva junto (`blob` vira `bytea`). O custo
é pequeno porque o arquivo é pequeno por regra: até 1 MB e 2000 px de lado
(`core/domain/logo.ts`), e a tela reduz para 512 px antes de enviar
(`lib/logo-file.ts`). A prévia antes de salvar é feita no aparelho, num endereço
`data:` (a CSP já aceita `img-src 'self' data:`; `blob:` não é preciso), que só existe no
estado do formulário e some com ele. As listas nunca leem os bytes: a casca da clínica lê só
o token (`clinicLogos.tokenOf`). Arquivos grandes ou numerosos (anexos de
paciente, por exemplo) não devem seguir este caminho sem repensar.

### Portabilidade para PostgreSQL

Regras para a troca custar pouco:

- ids em texto (UUID v7, `core/domain/id.ts`);
- datas de calendário em texto ISO (`YYYY-MM-DD`), meses em `YYYY-MM`;
- dinheiro em inteiro (centavos), percentuais em inteiro (pontos-base);
- nenhuma função no SQL, e defaults ficam na aplicação; a exceção é um default
  constante em coluna `NOT NULL` acrescentada a tabela que já tem linhas
  (`clinics.theme`), aceito pelos dois bancos. A migration `0001_clinic_theme` usa
  `randomblob` (só SQLite) uma vez, para sortear os tokens dos logos existentes; na
  troca de banco as migrations são refeitas;
- `CHECK` só com comparações, `and`/`or` e `is null`;
- binário só em `clinic_logos.bytes` (`blob` no SQLite, `bytea` no PostgreSQL); o
  repositório entrega `Uint8Array`, nunca o `Buffer` do driver;
- consultas pelo query builder do Drizzle (incluindo `count()` e `sum()`); o único
  SQL cru permitido é `coalesce(sum(...), 0)`, em `revenue-sql.ts`. Edição com
  versão usa `UPDATE ... WHERE version = ? RETURNING`. O que depende do driver (abrir a conexão, transação, ping,
  códigos de erro de restrição) fica em `infra/db/client.ts`, `errors.ts`,
  `migrate.ts` e `backfills.ts` (os preenchimentos que rodam depois das migrations
  usam o driver do SQLite direto, com transação síncrona, e precisam ser reescritos
  no dialeto novo na troca de banco);
- ao agrupar (`GROUP BY`) uma consulta com `JOIN`, agrupe também pela chave de cada
  tabela de onde sai coluna (o SQLite aceita sem isso; o PostgreSQL não);
- comparação de texto sem depender de collation: busca e unicidade usam a forma
  normalizada de `searchKey` (`core/domain/text.ts`), guardada em coluna própria quando
  a busca é no banco (`patients.search_name` e `patients.guardian_search_name`, com
  `LIKE` sobre texto já em minúsculas e sem curingas; `name_key` nos cadastros de nome único, que também dá a ordem das
  listas). Ordenação de nomes que não têm coluna normalizada é feita na aplicação com
  `compareNames` (`Intl.Collator("pt-BR")`).

A troca exige: reescrever `schema.ts` com `pg-core`, trocar o driver em `client.ts`
(conexão, `withTransaction`, `pingDb`), os códigos de `errors.ts` e o `provider` do
auth, gerar novas migrations e copiar os dados. Somas (`sum`) passam a vir como
`bigint`/texto no PostgreSQL e precisam de conversão. Nada em `core/`,
`server/` ou `routes/` muda.

## API e MCP (futuro)

Não existem ainda. Quando forem feitos, serão rotas em `src/routes/api/v1/...` e um
servidor MCP que autenticam por token de clínica, montam o mesmo `ClinicContext` e
chamam os mesmos casos de uso. Por isso nenhuma regra pode morar em componente ou em
server function.

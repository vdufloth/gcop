# Arquitetura

Um único app TanStack Start (React + servidor) e um banco SQLite. As regras ficam em
um núcleo sem framework; telas, API e scripts são adaptadores.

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
e2e/                    testes de navegador (Playwright); ver "Testes de navegador"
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

- `home.ts`: o Início inteiro em uma leitura (`getHomeOverview`) e os próximos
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

Componentes do app disponíveis: `PageHeader`, `EmptyState`, `FormField`, `FormDialog`
(diálogo com um formulário; cuida de envio, erro e fechamento), `PercentInput` +
`readPercent` (campo em %, valor em pontos-base), `InactiveBadge`, `PatientDialog`
(cadastro rápido de paciente, com o aviso de nome repetido, `HomonymWarning`),
`CheckedInput` (campo conferido e formatado ao sair dele: CPF, CEP, celular) e a navegação
(`clinic-nav.tsx`). Avisos rápidos usam `toast` de `lib/toasts.ts`,
nunca o `sonner` direto (ver "Avisos"). Desde a fase 4:

| Componente | Para quê |
|---|---|
| `MoneyInput` + `readMoney` | campo em reais digitado como `1.234,56`; valor em centavos |
| `MonthPicker` + `monthFromSearch` | troca de mês das listas mensais; o mês fica em `?month=` |
| `useSearchFilters` | filtros na URL que respondem na hora e somam cliques seguidos (toda lista com filtro usa); `steps` diz o que o "voltar" desfaz (ver "Voltar, endereço e carregando") |
| `ListFilters`, `activeOption` (`list-filters.tsx`) | os filtros de uma lista: em linha a partir de `sm`; no celular, a busca à vista e o resto sob "Filtros", com os ativos removíveis |
| `useEntryState`, `useRememberOnLeave` (`use-entry-memory.ts`) | o que o "voltar" reencontra e não pode ir para o endereço |
| `useClinicOptions`, `useAppointmentChoices` (`use-clinic.ts`) | parceiros, procedimentos, pagadores, formas de pagamento, hoje e alíquota, carregados pelo layout da clínica e reaproveitados por 1 minuto (`OPTIONS_STALE_MS`; o que muda neste navegador recarrega na hora); últimas escolhas do aparelho |
| `useDirtyGuard` | página de formulário: pergunta antes de sair com algo digitado. Troca de aba com `useSearchFilters` tira o formulário da tela antes de navegar: ali, pergunte antes com `confirmDiscard` e navegue com `ignoreBlocker` (Configurações) |
| `NameFilter` + `nameMatches` | estreita por nome uma lista já carregada, sem pôr o nome na URL |
| `InvoiceLine`, `useInvoiceDialogs`, `InvoiceList`, `PendingInvoiceList` | nota fiscal: a linha preenchida dos formulários, os diálogos e "Emitida hoje", e as duas listas |
| `SwitchField` (`switch-field.tsx`) | sim ou não de um formulário: a chave com o rótulo ao lado ("Com nota fiscal", "Já recebido") |
| `invoicesExitLabel` (`invoice-form.ts`) | o texto do botão das notas de uma outra receita, pela contagem e pelo que falta (`invoiced`, de `invoicedPerRevenue` em `revenue-sql.ts`) |
| `useLeaveForm` (`form-dialog.tsx`) | dentro de um diálogo, troca por outro perguntando antes se há algo digitado |
| `OptionSelect` | select nativo de largura total, com opção vazia opcional |
| `StatCards` | fileira de totais em dinheiro; as colunas saem do número de cartões (três dividem a linha, no celular o terceiro ocupa a segunda inteira; um ou dois têm largura máxima); `compact` faz deles uma caixa baixa no celular; `redBelowZero` num cartão de saldo |
| `ExtendSeries` (`extend-series.tsx`) | aviso de recorrências por gerar, com "Gerar até…"; recebe `missingRecurring` do caso de uso (fluxo de caixa, Resumo do ano e do mês) |
| `SearchPicker` | busca enquanto digita com lista embutida (base do `PatientPicker` e da escolha de atendimento em aberto) |
| `PatientPicker` | escolhe paciente pelo nome ou cadastra na hora |
| `AppointmentList` | atendimentos como lista de links para o detalhe |
| `AppointmentRows` / `AppointmentTable`, `ReceiptRows` / `ReceiptTable` | a mesma lista em cartões no celular e em tabela a partir de `md` (cinco colunas até `lg`) |
| `RecordTable`, `RecordHead`, `LinkedRow`, `WIDE_ONLY`, `UnderName` (`record-table.tsx`) | tabela de registros com cabeçalho preso e linha inteira clicável (ver "Listas longas e tabelas") |
| `WideOrStacked` (`wide-table.tsx`) | tabela em tela larga, cartões no celular; ponto de troca `md`, `lg` ou `xl` (padrão) |
| `useProgressiveRows` + `LoadMore` | lista carregada inteira mostrada 50 por vez, com rolagem infinita e "Mostrar mais" |
| `useReceiptDialogs`, `ReceiptList` | registrar, editar, listar e excluir recebimentos numa tela (o hook cuida de estado, recarga e toast; `ReceiptDialog` e `receipt-target.tsx` por baixo) |
| `ConcernWarnings` | avisos da confirmação em dois passos |
| `ForecastSummary` | imposto, comissão, repasse e lucro previstos |
| `SettlementBadge` | selo Em aberto / Parcial / Pago |
| `ConfirmDialog`, `NoticeDialog` | confirmação, com `destructive` (cor de perigo) no que exclui, remove ou descarta e a descrição dizendo o quê; aviso de que algo não pode ser feito |
| `CancelLink` (`cancel-link.tsx`) | "Cancelar" de formulário com página própria: volta à tela anterior quando ela é o destino, ou a põe no lugar do formulário; o "voltar" não o reabre. A mesma regra do `BackLink`, em `use-back-to.ts` |
| `HealthAlerts` (`health-alerts.tsx`) | faixa de alertas do paciente; nunca esconde um, corta os longos com "ver ficha" |
| `MoreText` (`more-text.tsx`), `useIsCut` (`use-is-cut.ts`) | texto longo em 3 ou 8 linhas com "Ver mais" só quando não coube; inteiro no papel |
| `lib/written.ts` | CPF, celular, CEP e e-mail como se escrevem, para o `check` do `CheckedInput` |
| `BackLink`, `ClinicNotFound` | link de voltar e "não encontrado" dentro do layout (`notFoundComponent: ClinicNotFound`, direto) |

Desde as fases 5 a 7:

| Componente | Para quê |
|---|---|
| `useFollowUpDialogs`, `FollowUpList`, `FollowUpDialog` | listar retornos com as ações (agendado, compareceu, desistiu, editar, excluir, WhatsApp) em qualquer tela; o hook cuida de estado, recarga e toast, como o de recebimentos |
| `FollowUpStatusBadge` | selo da situação do retorno; "Não agendado" (âmbar forte) pesa mais que "Agendado" |
| `StatusButton` (`follow-up-list.tsx`) | botão de um toque da situação ("Agendado", "Compareceu", "Desistiu"), também em "Próximos atendimentos" |
| `useDoneFollowUps`, `loadBoard` (`retornos/-done-follow-ups.ts`) | os concluídos da tela de Retornos: busca por nome no servidor e "Mostrar mais" (ver "Concluídos dos retornos") |
| `homeHintLooks` (`upcoming-list.tsx`) | quais linhas de uma lista do Início ganham a linha que distingue homônimos, no celular (3 linhas) e no computador (5) |
| `OverdueFollowUpsBadge` | número de retornos atrasados no menu; recebe a contagem que veio com a casca da clínica (ver "Dados de toda tela") |
| `useQuickStatus` (`follow-up-quick-status.ts`) | mudança de situação do retorno com um toque: uma linha por vez em espera, gravação com `version`, "Desfazer" no aviso |
| `useSaved` (`use-saved.ts`) + `elsewhere` (`saved-elsewhere.ts`) | recarrega e avisa depois de gravar; quando o registro foi para um mês que a tela não mostra, o aviso diz o mês e oferece "Ver o mês" |
| `Section` (`section.tsx`) | bloco com título (`h2`/`h3`), linha de apoio e conteúdo, rotulado para leitores de tela |
| `WideOrStacked`, `WideTableFrame`, `STICKY_FIRST` (`wide-table.tsx`) | "tabela no largo, linhas empilhadas no estreito", com um único ponto de troca (ver "Tabela larga") |
| `StepSwitcher` (`step-switcher.tsx`) | "anterior · rótulo · próximo"; base do `MonthPicker` e do `YearPicker` |
| `FormDialog` com `exits` | ações que saem do formulário para outro diálogo ("Encerrar…", "Excluir…") passam pela mesma pergunta "Descartar alterações?" do fechar |
| `formatAmount` (`core/domain/money.ts`) | dinheiro sem "R$" para células de tabela; `moneyInputValue` usa a mesma função |
| `pageTitle`, `clinicHead` (`lib/page-title.ts`) | título do documento por tela ("Atendimentos · Clínica Exemplo · GCOP"); nunca leva nome de paciente |
| `shareOrCopy` (`lib/share-text.ts`) | compartilha um texto pela folha do aparelho ou, sem ela, copia |
| `useReportChoices` (`use-clinic.ts`, `lib/device-choices.ts`) | escolhas do relatório lembradas por aparelho, clínica e usuário, como as do atendimento |
| `YearPicker` + `yearFromSearch` | troca de ano das telas anuais; o ano fica em `?year=` |
| `monthName`, `shortMonth`, `shortMonthYear` (`month-labels.ts`) | nomes de mês para títulos, cabeçalhos de tabela e períodos |
| `ClinicLogo` | o logo da clínica como `<img>` (o `src` é o endereço público que o servidor manda, `publicLogoPath`), com o que mostrar quando não há logo ou a imagem falha |
| `printPage`, `imagesSettled` (`lib/print-page.ts`) | abre a impressão depois que as imagens da página carregaram |
| `counted` (`core/domain/text.ts`) | número com o substantivo no singular ou plural ("1 atendimento", "2 atendimentos"); nunca escreva "(s)" |

Desde a fase 9.2a (ver "Comportamento comum das telas"):

| Componente | Para quê |
|---|---|
| `MonthSelect` (`month-select.tsx`) | escolha de mês em duas listas (mês em português, ano), com faixa (`range`), vazio opcional e `name` para formulários; use no lugar de `<input type="month">` |
| `monthsAround`, `monthChoices`, `yearChoices`, `withYear`, `withMonthNumber`, `clampMonth` (`month-search.ts`) | a conta do `MonthSelect`, por texto, sem `Date` |
| `ScrollTabsList` (`scroll-tabs.tsx`) | linha de abas que rola de lado com esmaecido e seta; 44 px no celular e em toda tela de toque; a aba escolhida fica fora do esmaecido, também quando muda pelo endereço (refaz a posição no `onRendered`, depois de a restauração de rolagem do roteador mexer na faixa); dê um `aria-label` |
| `LimitedInput`, `LimitedTextarea` (`limited-field.tsx`), `charCount` | campo com limite de caracteres (`TEXT_LIMITS` de `core/domain/text.ts`), contador perto do limite, sem `maxLength` |
| `useAppStarted`, `HOLD_INPUT_SCRIPT` (`lib/app-ready.ts`) | o `<body>` ocupado até o app assumir a página; teclas e envio segurados; barra de recarregar |
| `useRefusal`, `FormRefusal`, `FieldErrorsProvider`, `FormInput` | erros de um formulário, por campo e do todo (ver "Erros de formulário") |
| `ActiveSwitch` (`active-switch.tsx`), `useToggleActive` (`use-toggle-active.ts`) | ativar e desativar um cadastro (15.11): a chave com "Ativo/Inativo" num alvo só de 44 px (o leitor de tela ouve "<nome>: ativo" e o estado, uma vez); a gravação, com aviso e sem repetir um item ainda em gravação |
| `useOneTap`, `failureText` | ação de um toque com aviso de falha; texto de uma falha, sabendo da sessão encerrada |
| `reloadOnStaleBuild` (`lib/stale-build.ts`) | recarrega uma vez no `vite:preloadError` |
| `failedScreen`, `rootTitle` (`lib/page-title.ts`) | título de tela não encontrada, sem conexão ou com erro |

Desde a fase 14b (Início):

| Componente | Para quê |
|---|---|
| `KpiCards` (`routes/$clinic/-kpi-card.tsx`) | os quatro indicadores: ícone sobre a flor (`--kpi-*`), número, contexto no canto; o link do rótulo cobre o cartão |
| `ListCard`, `NothingHere` (`-list-card.tsx`) | cartão de lista do Início, com título, dica e link para tudo; o texto de quando está vazio |
| `ChargeList` (`-charge-list.tsx`) | cobranças com "Receber" / "Recebi", com os diálogos de `useReceiptDialogs` |
| `UpcomingList` (`upcoming-list.tsx`) | próximos atendimentos, no Início e, com `detailed`, na tela própria |

Desde a fase 14a (navegação):

| Componente | Para quê |
|---|---|
| `NAV` (`clinic-nav.tsx`), `ClinicSidebar`, `ClinicBottomNav` | os destinos e os dois menus (ver "Navegação" abaixo) |
| `OverdueFollowUpsBadge`, `PendingInvoicesCount` | os números do menu: retornos atrasados (vermelho) e notas a emitir (cinza), da casca da clínica |
| `ClinicMain` (`clinic-main.tsx`) | o `<main>` da clínica, `aria-busy` enquanto uma tela carrega |
| `BottomSheet` (`bottom-sheet.tsx`) | folha aberta por um botão da barra inferior, com X em português, área segura e foco de volta ao botão (ou à tela nova, com `leave`); o "voltar" a fecha |
| `useBackToClose` (`use-back-to-close.ts`), `lib/back-entry.ts`, `lib/back-stack.ts` | o "voltar" do navegador fecha o que está aberto sobre a tela, um de cada vez, sem sair dela (ver "Voltar com uma folha ou um diálogo aberto") |
| `RegisterSheet` (`register-sheet.tsx`) | o "+" e a folha "Registrar" |
| `AccountMenu`, `UserAvatar` (`account-menu.tsx`), `avatarInitials` (`core/domain/text.ts`) | menu da conta com "Minha conta" e "Sair" |
| `ClinicBrand` (`clinic-brand.tsx`) | logo e nome da clínica no cabeçalho e no menu lateral |
| `useFormShortcut`, `useNewRequested`, `newFromSearch` (`use-form-shortcut.ts`) | `?new=true` abre o formulário da lista |

Desde a fase 9.2b (ver "Acessibilidade"):

| Componente | Para quê |
|---|---|
| `useScreenFocus`, `focusScreenTitle` (`use-screen-focus.ts`) | foco no `h1` da tela nova ao trocar de rota |
| `focusDialogStart` (`lib/dialog-start.ts`) | onde o foco começa num `FormDialog` |
| `TabPanel` (`scroll-tabs.tsx`) | painel de aba sem parada de Tab própria |
| `useReturnFocus` (`use-return-focus.ts`) | devolve o foco a quem abriu um diálogo aberto por estado; espalhe em `DialogContent`/`SheetContent` |
| `isOpenCombobox` (`lib/open-combobox.ts`) | o Esc de uma busca com lista aberta não fecha o diálogo |
| `returnPath`, `loginPath` (`core/domain/return-path.ts`) | o caminho de volta depois de entrar, validado |
| `ForecastSummary` com `announce`, `ForecastBill` | prévia lida pelo leitor de tela, sem repetir a cada tecla; a segunda é a mesma conta de cima para baixo, na coluna ao lado do formulário |
| `goToSection` (`section.tsx`) | leva a tela e o foco a uma `Section` com `id`, sem mexer no endereço |

Padrões de tela que as próximas fases devem repetir:

- **Depois de gravar:** `await router.invalidate()` antes de navegar (ou logo depois,
  quando a página atual deixou de existir). Rota de edição: `gcTime: 0`,
  `preloadGcTime: 0`, `preload: false` e `key` do formulário com a `version`, para
  nunca abrir sobre uma cópia velha.
- **Criar:** o formulário gera o id com `newId()` ao montar e o envia; o caso de uso
  devolve o registro existente se o id já foi gravado naquela clínica.
- **Editar:** enviar a `version` carregada; `failureOf(result, ids)` leva o erro (e o
  "Recarregar" do conflito) ao `FormDialog`.
- **Buscas com nome digitado** são server functions `POST` (o teste de guarda
  confere) e o nome nunca vai para a URL.
- **Carregador de detalhe:** `orNotFound(() => ...)` (`server/action.ts`) transforma id
  malformado ou registro inexistente em 404 dentro do layout.
- **Links de linhas de lista:** `preload={false}`.
- **Dinheiro em cartões** nunca é truncado (`StatCards` reduz a fonte;
  os `KpiCards` do Início usam uma fonte só para os quatro, a que faz caber o mais longo).
- **Tabela larga** (fluxo de caixa, resumo do ano): no celular não há tabela,
  e sim outra apresentação dos mesmos dados (um mês por vez, cartões por mês), trocada
  por `WideOrStacked` em um ponto só: **`xl`** (1280 px). Abaixo disso, inclusive em
  tablet deitado, vale a apresentação empilhada; não espalhe `lg:hidden` /
  `hidden lg:block` pelas telas. A tabela fica em `WideTableFrame` (contêiner com
  `overflow-x-auto`), com a primeira coluna fixa (`STICKY_FIRST`), sempre dentro do
  painel branco: a rota de uma grade de doze meses declara
  `staticData: { widePanel: true }` (tipo em `src/router.tsx`) e o layout da clínica
  (`routes/$clinic/route.tsx`, por `useMatches`) alarga o `<main>` para `xl:max-w-7xl` e
  recolhe o menu lateral a ícones. Em 1280 px a grade tem 1216 px (menu de 48, laterais
  de 8 em cada lado); com os dados fictícios, a do Resumo precisa de até 1162 e
  a do fluxo de caixa de até 1195 (no tema Céu, de letra mais larga), então não há folga
  para laterais maiores antes de 1344 px (`GRID_PANEL`); `navigation.spec.ts` confere
  todos os temas.
  `printWide` faz o
  papel usar sempre a tabela. Valores sem "R$" (`formatAmount`; a legenda avisa),
  negativos em vermelho, previsões em cinza e itálico sem vermelho (`FORECAST_CELL`). A página nunca
  rola de lado.
- **Navegação:** menu lateral a partir de `xl` (`clinic-sidebar.tsx`, sobre o `sidebar`
  do shadcn) e, abaixo, cabeçalho com barra inferior (`clinic-bottom-nav.tsx`). As duas
  leem a mesma lista, `NAV` (`clinic-nav.tsx`): destino novo entra nela, na ordem;
  `group` diz onde fica no menu lateral, `primary` põe na barra (exatamente três, por
  causa do "+") e `iconClass` dá cor ao ícone em "Mais" (só token). Do `sidebar` gerado,
  que não se edita: o ponto de troca dele é 768 px, por isso ele fica dentro de um `nav`
  `hidden xl:block`, e `ClinicSidebar` não o desenha no celular (ele responderia a
  Ctrl+B com uma folha própria, em inglês); recolhido, o título invisível do grupo cobre
  o ícone de cima, daí o `pointer-events-none`.
- **Menu lateral sem piscar:** aberto ou recolhido fica no cookie `sidebar_state`
  (`true`/`false`, uma semana), que o componente gerado grava e a casca lê
  (`server/sidebar-state.ts` → `shell.sidebarOpen`), então o HTML do servidor já sai
  certo, sem script inline nem mudança na CSP. É cookie e não `localStorage`
  (`lib/device-choices.ts`) porque o servidor precisa dele; não tem dado de paciente e
  fica depois de "Sair". `useSidebarOpen` recolhe nas grades, e abrir ou recolher o menu
  numa grade vale só para aquela visita: a escolha das outras telas não muda. Abaixo de
  `xl`, sem menu lateral, Ctrl+B não faz nada. Como o componente gerado grava o cookie a
  cada troca, logo depois de chamar `onOpenChange`, nesses casos o hook põe de volta o
  valor que estava lá.
- **Voltar com uma folha ou um diálogo aberto** (folhas na 14a, diálogos na 15.12): cada
  coisa aberta sobre a tela tem no histórico uma entrada sua, com o mesmo endereço; o
  "voltar" fecha a de cima e a tela nem fica sabendo. O `FormDialog` chama
  `useBackToClose(open, onBack)`; `onBack` fecha e responde `true`, ou `false` para ficar.
  O `BottomSheet` e o `AccountMenu`, que só fecham, usam `useBackCloses(open, close)`. Diálogo, menu ou lista
  flutuante novos devem chamar um dos dois.
  - **A regra** está em `lib/back-stack.ts` (sem navegador, com teste): a pilha do que
    está aberto e uma função, `settle`, que deixa o histórico com uma entrada por item,
    seja qual for a mudança. Fechado de outro jeito, volta por cima da entrada; um
    diálogo que toma o lugar de outro no mesmo instante usa a mesma; um "voltar"
    recusado **avança** até a entrada, que ainda existe, em vez de criar outra (o Chrome
    pula, no "voltar", a página que cria entradas sem ser tocada); "avançar" até a
    entrada de algo já fechado volta sozinho.
  - **O roteador não fica sabendo** (`lib/back-entry.ts`): a entrada usa o `pushState` do
    navegador (o que o roteador põe no lugar recarregaria a tela e perguntaria pelo
    formulário não salvo), e o `popstate` dela é parado antes do ouvinte dele. Por isso
    `watchBackEntries` é chamado em `getRouter` **antes** de criar o histórico: em
    `window`, os ouvintes rodam na ordem em que foram postos. A entrada repete o
    `__TSR_index` da página; em `history.state` há a mais só a profundidade (1, 2…),
    nunca dado do formulário.
  - **Navegar espera a pilha sair:** `push`, `replace`, `go` e `back` do histórico do
    roteador (`keepBackEntries`) só rodam depois de o navegador voltar à entrada da
    página, então não sobra passo no meio. Ir embora por `window.location` com algo
    aberto passa por `leavePage` (a ida ao login e o "Sair"). O que continua aberto depois
    de um link ou de uma recusa ganha a entrada de novo (`releaseBackEntries`, no
    `onResolved`).
  - **Limite de 2 s** (`LOST_MS`): se o navegador não avisar que voltou nesse tempo, a
    navegação segue assim mesmo, para o app nunca ficar preso. Se a volta chegar depois
    disso, ela desfaz essa navegação: a pessoa cai na tela de antes e precisa tocar de novo.
  - **Sair vários passos de uma vez** (segurar o "voltar" e escolher uma tela): é do
    roteador, com a pergunta do `useDirtyGuard`. Nada ganha entrada na tela de destino:
    criar uma apagaria o "avançar", e o Chrome pularia essa tela, ainda sem nenhum toque,
    no "voltar" seguinte. O que é do leiaute (folhas, menu da conta) fecha
    (`useBackCloses`), e um diálogo que sobrou numa tela que continua a mesma (outro
    mês) também (`onLeft`).
  - **`?new=true` aberto direto pelo endereço, sem nenhum toque na página:** o "voltar" do
    Chrome sai da tela em vez de fechar o formulário. É regra dele: pula as entradas criadas
    por uma página em que ninguém tocou. Depois do primeiro toque ou tecla, fecha só o
    formulário.
  - **Recarregar** com algo aberto cai na entrada da pilha: ao subir, o app volta à da
    página.
  - **No `FormDialog`:** com algo digitado, a pergunta do navegador
    ("Descartar as alterações deste formulário?"); com "Descartar alterações?" já na
    tela, o "voltar" sai da pergunta e fica no formulário; durante um salvamento não faz
    nada, como o X.
- **Formulário pelo endereço (`?new=true`):** a rota valida com `newFromSearch`, lê o
  pedido com `useNewRequested` e abre com `useFormShortcut` (`use-form-shortcut.ts`),
  ao chegar e já estando na tela; ao fechar, a tela tira o parâmetro com `replace`.
  `useNewRequested` olha o endereço pedido, não o `useSearch` da rota: este só muda
  quando o servidor responde, e numa conexão lenta fechar e pedir de novo pareceria um
  pedido só.
- **Título do documento:** toda rota de clínica define `head` com
  `clinicHead("<tela>", match.context)`, **depois** do `loader` na declaração da rota
  (antes dele, a inferência de tipos do carregador se perde). Telas de um paciente ou
  de um atendimento usam um título genérico.
- **Tela que se imprime** (relatório do parceiro, Resumo e ficha de saúde): não há rota de impressão; a
  própria tela vai para o papel. O cabeçalho do app, o menu lateral e a barra inferior têm
  `print:hidden` no layout da clínica, em todas as telas; a tela marca com
  `print:hidden` os próprios controles (título da página, filtros, botões) e com
  `hidden print:block` o que só existe no papel (nome e logo da clínica). Regras que
  o Tailwind não expressa (`@page`, repetir `thead`, não partir linha) ficam em um
  `<style>` montado só naquela tela (`-print-style.tsx`). Listas que viram cartões no
  celular são renderizadas duas vezes (cartões e tabela) e o papel usa a tabela. O relatório e
  o Resumo usam `components/paper.tsx`: `PaperStyle` (página, orientação, numeração, topo das
  páginas seguintes, últimas linhas de cada tabela sempre juntas), `PaperLetterhead` (logo e nome) e `PrintButton`, com o conteúdo em
  `.paper-sheet`. Quando o papel é diferente da tela (Resumo, "Todos os parceiros"), há uma
  folha à parte, `hidden print:block`, e a tela fica `print:hidden`: nos specs, um texto que
  está nas duas pede `filter({ visible: true })`. O que se esconde por largura leva
  `not-print:`: o papel é estreito como um celular. O
  botão chama `printPage()`, que espera as imagens.
- **Envio de arquivo:** a server function recebe um formulário (`FormData`) em vez de
  JSON: a tela monta com `clinicUploadForm(slug, arquivo)`, a função usa
  `.validator(clinicUpload)` e o handler lê os bytes com `uploadedBytes`. O
  `withClinic` lê o slug do campo `clinicSlug` do formulário. Nome e tipo declarados
  do arquivo são descartados; o caso de uso decide o que o arquivo é pelos bytes.

**Dados de toda tela.** Os dados de uma tela vêm do `loader` da rota; não há leitura
feita pelo navegador fora de carregador (`useEffect` + server function). O que
aparece em toda tela vem com a casca da clínica: `getClinicShell`, chamada pelo
`beforeLoad` de `routes/$clinic/route.tsx` em toda navegação e em todo
`router.invalidate()`, devolve as opções dos formulários e a contagem de retornos
atrasados (`overdueFollowUps`), que o layout entrega ao menu. Por isso o selo já vem
no HTML do servidor, com o número certo, e se atualiza depois de qualquer gravação
sem ida extra ao servidor. Dado novo desse tipo entra na casca, não em um hook com
`fetch`.

Um formulário de página que contém um diálogo com formulário próprio (o
`PatientDialog` dentro do formulário de atendimento) deve ignorar eventos de envio cujo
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
   formato e clínica sem acesso respondem igual (404). Server function não tem outro
   jeito de obter um `ClinicContext`, e sem ele não se chama caso de uso. (A rota
   pública do logo não monta um: o token é a permissão; ver "Rotas HTTP de
   clínica".)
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
a marca da clínica"); com arquivo, só `uploadClinicLogo`.

**Rotas HTTP de clínica.** Fora das server functions há uma rota que entrega algo
de clínica: o logo, `GET /api/logos/$token` (`routes/api/logos/$token.ts`), usado
como `src` de `<img>` no cabeçalho, no relatório e no login. O logo é **público**:
identidade da clínica, nunca dado de paciente, e o login o mostra antes de alguém
entrar. O token do logo atual **não é segredo**: o login de uma clínica o mostra a
quem souber o slug. O que ele protege são os logos trocados ou removidos: o endereço
de cada um não se adivinha e deixa de responder na hora. O token tem 256 bits aleatórios
(`newSecretToken`, `core/domain/id.ts`), gravado a cada envio, trocado no envio
seguinte e apagado com a remoção; não sai do conteúdo nem do slug, e a coluna tem
índice único (`clinic_logos.version`, que guarda o token desde a migration
`0001_clinic_theme`, que também sorteou um token novo para os logos que já
existiam). A resposta é montada por `publicLogoResponse`
(`server/public-logo-response.ts`, com teste): token fora do formato, antigo ou
desconhecido respondem o mesmo 404 sem corpo (`no-store`); o logo vai com o tipo
detectado no envio, `X-Content-Type-Options: nosniff`, `Content-Disposition: inline`,
`Content-Security-Policy: default-src 'none'; sandbox`,
`Cross-Origin-Resource-Policy: same-origin` e `Cache-Control: private,
max-age=31536000, immutable` (um token é uma imagem para sempre; `private` deixa o
logo fora de cache compartilhado e de CDN, onde um logo removido continuaria no ar). Esse caminho serve
só para identidade pública: arquivo com dado de paciente precisaria de rota que
conferisse sessão e clínica (`resolveClinicContext`), com cache `private`. Rota nova
segue o mesmo desenho: função testável em `src/server`, rota só com a fiação.

**Limite das rotas sem sessão** (`server/public-request-limit.ts`, regra pura em
`core/domain/request-limit.ts`). `getLoginBranding` e `/api/logos/$token` respondem
sem sessão; para ninguém varrer slugs ou tokens, cada uma aceita até 60 requisições
por minuto por endereço (`PUBLIC_REQUEST_LIMIT`, janela fixa a partir da primeira;
recusa não empurra o fim). Uso real pede a marca uma vez por abertura do login e cada
logo uma vez por navegador (cache de um ano); a equipe de uma clínica atrás do mesmo
roteador divide o endereço e fica longe disso. Acima do limite: a rota do logo
responde 429 com `Retry-After` (`publicRequestRefusal`), e `getLoginBranding`
responde 429 com `Retry-After` **e** `null` (login neutro): a tela funciona e a
resposta não diz nada do slug; no carregamento pelo servidor, a própria página de
login sai com 429. O endereço é o do limite de login (`clientAddressOf`, abaixo).
**Sem endereço, a requisição não é contada** (e o servidor avisa uma vez no log, em
JSON): juntar todas num balde só deixaria um cliente bloquear todos, o problema
conhecido do better-auth. Em produção o proxy sempre manda o cabeçalho, então isso
só acontece com o que não passou por ele. Em memória, um contador por rota; janelas
vencidas são varridas no máximo uma vez por janela. **Rota ou server function nova
sem sessão recebe o mesmo limite** (um nome novo em `PublicEndpoint`).

**Login com a marca da clínica.** O `/login` mostra o nome, o logo (ou o dente do
app) e o tema da clínica antes de alguém entrar. A clínica vem, nesta ordem: do
`redirect` (`/login?redirect=/<slug>/…`, `clinicOfReturnPath`), quando ela existe;
senão do cookie `gcop-last-clinic` (`server/last-clinic.ts`: só o slug, `httpOnly`,
`SameSite=Lax`, `Secure` quando o `BETTER_AUTH_URL` é https, como o cookie de sessão; 400 dias), gravado pelo `loginLanding` ao entrar
(a clínica em que o login cai, `signInLanding`) e mantido no "Sair". Sem nenhum dos
dois, ou com uma clínica que não existe, o login é neutro (dente, "GCOP", tema
padrão; o dente na cor do tema). A decisão é `loginBranding` (`core/use-cases/clinic-branding.ts`), chamada
por `getLoginBranding`, que devolve `{ name, theme, logoUrl }` ou `null` e nada
mais. Ela revela, a quem souber ou tentar um slug, **se a clínica existe**, o nome, o
tema e o endereço do logo atual (aceito pelo dono: é a identidade pública, sem dado de
paciente). Por isso tem limite por endereço (ver "Limite das rotas sem sessão").
Clínica desconhecida custa
uma consulta, e a conhecida duas (o token do logo); a diferença de tempo não revela
nada que o próprio resultado já não mostre.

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
(`privacy-headers.ts`, ver "Web-app instalável") e os de segurança
(`security-headers.ts`, ver "Cabeçalhos de segurança e CSP"). Cada requisição ganha
um *nonce* novo, passado ao framework como contexto da requisição
(`context.nonce`).

Não há `src/start.ts`: sem ele o framework aplica sozinho a conferência de mesma
origem (CSRF) às server functions. Se um dia for criado (middleware global), o de
CSRF precisa ser listado nele à mão.

**Sessão expirada.** Sem sessão, o middleware responde com um redirecionamento para
`/login`. O que acontece depende do método da server function:

- **Leitura de tela (GET):** a navegação vai ao login, recarregando a página
  (`reloadDocument`). Um pré-carregamento (mouse sobre um link) ignora a resposta e
  não tira ninguém da tela.
- **Todo o resto (POST: salvar, ações de um toque, buscas por nome):** a página fica
  como está. O lado cliente do `withClinic` passa `signInFetch()`
  (`server/sign-in-fetch.ts`) à chamada: ao receber o redirecionamento, ele pede para
  entrar (`signInAgain`, `lib/session-gate.ts`) e, depois, **manda de novo a mesma
  requisição**. Isso é seguro: a primeira foi recusada antes do handler, as criações
  levam id próprio e as edições, `version`. Quem chama só vê uma resposta demorada, e o
  limite de `inTime` não conta o tempo do diálogo.

O diálogo é o `SignInAgain` (`components/sign-in-again.tsx`), um só, no layout da
clínica, fora de qualquer `<form>`; usa a chamada e as mensagens de `/login`
(`lib/sign-in.ts`), então vale o mesmo limite de tentativas.

- **Enquanto pergunta, a página fica encoberta** (`lib/page-cover.ts`, `data-cover` no
  `<html>`): tudo fica invisível, portais do Radix inclusive, menos o que leva
  `OVER_COVER`. O formulário segue montado e reaparece em "Continuar editando".
- **Outra conta entrou:** nada do que esperava é enviado; `coverForGood()` esconde
  tudo na hora, antes da ida ao `/login`, que leva à clínica de quem entrou.
- **Outra conta entrou em outra aba** (o cookie é um só): toda chamada do `withClinic`
  leva no cabeçalho `x-gcop-page-account` a conta com que a página foi carregada
  (`lib/page-account.ts`, vinda da casca). Diferente da conta da sessão,
  `requireClinicContext` responde como sessão encerrada, antes do handler. O valor só
  nega, nunca dá acesso; não vai para a URL nem para log.
- **Desistir:** vai ao login. Com algo digitado (`lib/unsaved-input.ts`, onde os
  formulários se registram por `useDirtyGuard`/`useUnsavedInput`), pergunta antes;
  "Continuar editando" devolve o formulário com "Sua sessão terminou. Entre de novo
  para salvar." (`SignInDeclinedError`). O rascunho da ficha de saúde então para de
  salvar sozinho até "Tentar de novo".
- **Busca enquanto se digita:** depois de uma desistência não pergunta de novo sozinha
  (`signInUnlessDeclined`); diz "Entre de novo para buscar." e só "Tentar de novo"
  reabre o diálogo. A lista que não corresponde ao texto some.
- **"Voltar" recusado:** ao responder "Cancelar" à pergunta do navegador, o histórico
  avisava o roteador mesmo sem ter saído, e o GET sem sessão levava ao login.
  `ignoreRefusedMoves` (`lib/refused-moves.ts`, em `router.tsx`) descarta esse aviso.
- **"Voltar" com "Sua sessão terminou" na tela** (`onBack` do `FormDialog`): com algo
  digitado, a pergunta do navegador; recusada, o diálogo continua e a página segue
  encoberta; aceita (ou sem nada digitado), vai ao login, como em "Desistir".
- Nada digitado é guardado no aparelho.

Todo `catch` de uma chamada usa `failureText(error, "Não foi possível…")`: é ele que
separa a desistência das outras falhas. Ação de um toque nova usa `useOneTap`.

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

## Autenticação

better-auth com e-mail e senha, sessão em cookie. O cadastro público é desligado;
usuários são criados por `mise run user:create`, que chama o caso de uso
`grantClinicAccess` com a porta `AccessStore` (`infra/auth/accounts.ts`): conta, clínica e
vínculo numa transação só, então uma falha não deixa conta sem clínica. Papéis: `owner` e
`admin`, sem diferença de permissão.

- `createAuth` exige o segredo explícito e falha na subida se `BETTER_AUTH_SECRET`
  faltar ou tiver menos de 32 caracteres (a mensagem mostra só o tamanho).
- Cadastro nunca abre sessão (`autoSignIn: false`).
- Limite de tentativas explícito, em memória: 120 requisições por minuto por IP em
  `/api/auth/*` e 10 por minuto em `/sign-in/email`. **O IP** sai de
  `infra/auth/client-address.ts`, a mesma regra do limite das rotas sem sessão: com
  `GCOP_CLIENT_IP_HEADER` (ex.: `cf-connecting-ip`, validado e passado a minúsculas;
  valor inválido impede o container de subir, `scripts/check-config.ts`), só desse cabeçalho (`advanced.ipAddress.ipAddressHeaders`
  do better-auth). **Em produção (`NODE_ENV=production`) a variável é
  obrigatória**: o Cloudflare *acrescenta* a `X-Forwarded-For` ("o que o visitante
  escreveu, o endereço real"), uma lista não é endereço para a biblioteca, e
  requisição sem endereço passaria pelo limite das rotas públicas sem ser contada.
  `x-forwarded-for` explícito só serve atrás de proxy que sobrescreve o cabeçalho; a
  suíte de navegador (build de produção) usa assim, para dar um endereço a cada
  teste. Fora de produção, sem a variável, vale `X-Forwarded-For` como chega (o
  padrão da biblioteca). Em ambos, um endereço só e válido
  (uma lista é ignorada), IPv6 agrupado por /64 (`getIP` da própria biblioteca). Sem
  IP, o better-auth usa um balde único por rota (avisa no log), ou seja, o limite de
  login passa a valer para todos os usuários juntos.
- **Rotas da biblioteca:** por HTTP, `/api/auth/*` responde só o que está em
  `SERVED_AUTH_PATHS` (`infra/auth/served-routes.ts`): `/sign-in/email`, `/sign-out`
  (o que o cliente de autenticação do navegador usa), `/ok` e `/error`.
  Todo o resto que a biblioteca define responde 404 (plugin `onlyServedRoutes`):
  conferir senha, trocar senha ou e-mail, alterar ou excluir o usuário, listar e
  revogar sessões, redefinição de senha, contas sociais, cadastro. `/get-session` também:
  devolve o **token** da própria sessão, o endereço e o e-mail a qualquer script da página, e o
  app só lê a sessão no servidor (`auth.api.getSession`). Não use `useSession` nem
  `authClient.getSession` nas telas. Cada uma seria um
  caminho por fora das regras do app; `/verify-password`, por exemplo, diria se um
  palpite é a senha atual sem passar pelo limite da troca de senha. É lista do que
  abre, não do que fecha: rota nova de uma atualização da biblioteca nasce fechada. O
  `disabledPaths` da biblioteca não serve para isso (compara o caminho exato: não
  fecha `/reset-password/:token` nem `/callback/:id`). Um teste (`auth.test.ts`) lê
  as rotas da biblioteca instalada e falha se alguma fora da lista responder. Chamadas
  feitas no servidor (`auth.api.*`) não passam por esse filtro nem pelo limite de
  tentativas de `/api/auth/*`.
- **Troca da própria senha:** caso de uso `changeOwnPassword`
  (`use-cases/account-password.ts`, valida o formulário) sobre a porta
  `SessionAccount` (`infra/auth/session-account.ts`, montada por requisição em
  `sessionAccount()` de `server/session.ts`; scripts não têm sessão e não têm essa
  porta). A implementação chama `auth.api.changePassword` com os cabeçalhos da
  requisição e `revokeOtherSessions`: a biblioteca confere a senha atual, grava o hash
  da nova, apaga todas as sessões do usuário e abre uma nova para quem pediu (o cookie
  sai pelo `tanstackStartCookies`). Tudo isso roda em `withTransaction`, sozinho no
  banco: um login com a senha antiga no meio não sobrevive à troca, e uma falha não
  deixa a pessoa sem sessão e com a senha antiga. O hash acontece lá dentro, então as
  outras requisições esperam uma fração de segundo enquanto uma senha é trocada.
  Requisição cuja sessão sumiu entre o middleware e a troca vira `SessionEndedError`,
  que o `runAction` transforma no mesmo redirecionamento para `/login` do middleware.
- **Limite da troca de senha** (`attempt-limiter.ts`, em memória): 10 tentativas por
  minuto **por sessão** (`PASSWORD_ATTEMPT_LIMIT`, o mesmo número do login) e teto de
  30 por minuto **por conta**, somando todas as sessões
  (`ACCOUNT_PASSWORD_ATTEMPT_LIMIT`). Por sessão, para que quem tem uma sessão roubada
  não gaste as tentativas do dono e o deixe fora do formulário; o teto, para que o
  ritmo de palpites não cresça com o número de sessões. Tentativa recusada pelo limite
  da sessão não conta para a conta. Não depende de IP. Testes de caso de uso com
  contas de verdade usam `createTestAccounts` (`src/test-support/test-accounts.ts`).
- **Sessões abertas** (Minha conta, fase 15.11): casos de uso `listOwnSessions`,
  `endOwnSession` e `endOtherSessions` (`use-cases/account-sessions.ts`) sobre a mesma
  porta `SessionAccount`. A implementação lê e apaga na tabela `session`, sem
  `auth.api.listSessions` / `revokeSession`: a primeira devolve o **token** de cada sessão e recusa
  sessão aberta há mais de um dia, a segunda pede o token. O token nem é selecionado: ao navegador vão o id da linha
  (não serve para entrar), as datas, o aparelho em texto (`describeDevice`,
  `core/domain/device.ts`, nunca o `User-Agent`) e se é a atual; o IP guardado não vai. Toda consulta
  leva o usuário da sessão atual junto com o id; id de outra pessoa ou inexistente têm a
  mesma resposta, e a sessão atual não se encerra por aqui. Vale na requisição seguinte
  do outro aparelho: não há cache de sessão em cookie (`cookieCache`); se um dia for
  ligado, encerrar passa a demorar o tempo dele. O último uso (`updatedAt`) é gravado
  no máximo uma vez por dia. Leitura fora do `runAction` usa `orSignIn`
  (`server/action.ts`): sessão que sumiu no meio vira o caminho do login.
- O better-auth consulta o banco por conta própria; por isso `getSession` e o handler
  de `/api/auth/*` passam por `withConnection` (ver "Transações").

## Testes de navegador (`e2e/`)

`mise run check` cobre as regras (Vitest, banco em memória). `mise run e2e` cobre as
telas: Playwright contra o **build de produção**, com um banco temporário, dados
inventados e o relógio parado em um dia fixo. Fica fora do `check` (que precisa ser
rápido) e roda no CI como job próprio.

```
e2e/
  playwright.config.ts  projetos: setup (login), desktop (1280 px), phone (390 px)
  playwright.webkit.config.ts  os testes `@webkit`, no motor do Safari
  server/
    launch.ts           o `webServer`: banco novo, seed e servidor; monta o ambiente
    preload.ts          `node --import`: confere o banco e fixa o relógio do servidor
    seed.ts             comando do seed (também `mise run db:seed`)
    seed/               example-clinic.ts (grava o dataset), workshops.ts e um
                        workshop-<área>.ts por área
  model/
    dataset.ts          os dados inventados da clínica "exemplo"
    calculator.ts       os números esperados, calculados sem importar `src/`
    money.ts            formatação escrita à mão (R$, %, datas)
  support/              fixtures.ts (o `test` de todos os specs), sessions.ts,
                        suite-env.ts (porta, diretório, guarda do banco), screen.ts,
                        workshops.ts e ajudantes por área
  specs/                um arquivo por área; auth.setup.ts faz os logins
```

**Banco isolado.** Neste repositório o `mise` carrega o `.env` e **troca** qualquer
`DATABASE_URL` exportada pela do banco real. Por isso a suíte nunca lê essa variável:

- `support/suite-env.ts` deriva tudo da porta: `<tmp>/gcop-e2e-<porta>/gcop.db`
  (`E2E_PORT`, padrão 43117; nunca 3000 nem a de um servidor local);
- `server/launch.ts` apaga e recria esse diretório e inicia o seed e o servidor com um
  ambiente **montado à mão** (`suiteChildEnvironment`): nada é herdado além de `PATH`,
  `HOME` e `TMPDIR`;
- `server/preload.ts`, dentro do processo do servidor e antes de qualquer código do
  app, recusa subir se `DATABASE_URL` não estiver dentro do diretório da suíte, se o
  diretório não se chamar `gcop-e2e-<porta>` direto na pasta temporária do sistema ou
  se estiver dentro do repositório (`assertSuiteDatabase`);
- `specs/database-guard.spec.ts` prova as três coisas (e que o seed ignora
  `DATABASE_URL`).

**Relógio fixo.** Retornos, "mês atual", total do ano e previsão dependem de "hoje".
O servidor sobe com `node --import e2e/server/preload.ts`, que troca `Date` por uma
versão deslocada: "agora" começa em `SUITE_NOW` (15/03/2027, meio-dia em São Paulo, o
mesmo dia do `TEST_NOW` dos testes de caso de uso) e anda a partir daí. O preload fica
fora de `src/` e do build: nenhuma variável de ambiente liga isso em produção. O
navegador recebe o mesmo deslocamento por um script de inicialização
(`shiftBrowserClock` em `fixtures.ts`); as telas hoje leem "hoje" do servidor, mas um
componente que venha a usar o relógio do navegador já encontra a mesma data. O seed
roda com o relógio uma hora antes, para nada gravado por ele ser mais novo que o do
servidor, e passa `now` a `resolveClinicContext`.

**Dados.** `model/dataset.ts` descreve a clínica `exemplo` (parceiras com percentuais
diferentes, atendimentos com e sem nota e parceiro, parcial, pago, em aberto, pago a
mais, recebimento em outro mês e em outro ano, troca de parceiro depois do primeiro
recebimento, repasses em todas as situações de pagamento, material sem parceiro, parceira inativa com movimento, outras receitas recebidas e a receber,
despesas
avulsas e recorrentes (uma com valor só de um mês, uma encerrada), retornos em todos os grupos,
homônimos, paciente inativo) e `seed/example-clinic.ts` grava isso **pelos casos de
uso**, nunca por SQL. A clínica `outra`, de outro usuário, serve para conferir o
isolamento.

- `exemplo` é **somente leitura** nos specs: todo número conferido depende dela.
- Spec que grava usa a sua **oficina** (`support/workshops.ts`: uma clínica por
  arquivo, com os mesmos cadastros de partida) e cria registros com nome único
  (`uniqueName`), para os arquivos rodarem em paralelo e o mesmo teste passar repetido
  no mesmo banco (`--repeat-each`). O que é um só por clínica (o logo, o tema) usa um
  pequeno grupo de clínicas, uma por repetição (no logo, também por projeto: celular e desktop rodam juntos; `logoClinicOf`, `themeClinicOf`). As
  clínicas "oficina-marca-*" (`support/theme-clinics.ts`, uma por tema, algumas com
  logo) são só leitura, para o login e o axe de cada tema.
- **Valores esperados independentes:** os specs não importam `src/core`. Os números
  saem de `model/calculator.ts`, escrito a partir de `regras-de-negocio.md`, e o
  mesmo número é comparado entre telas (o lucro do Início × Resumo do mês × tabela do ano; cobranças do Início × Em aberto;
  Resumo × relatório do parceiro).

**Sessões.** O login tem limite de 10 tentativas por minuto por endereço (e a marca
do login e o logo, de 60; `security.spec.ts` prova os dois limites das rotas sem
sessão com um endereço só seu). O projeto
`setup` entra uma vez por usuário e guarda a sessão (`support/sessions.ts`, no
diretório temporário); os specs reaproveitam. Um teste que precisa sair ou trocar a
senha entra de novo com um usuário próprio: sair de uma sessão compartilhada derruba
os outros testes. Cada teste envia um `X-Forwarded-For` próprio, então o limite de um
não alcança o outro.

**Erros de console.** Todo teste falha se alguma página registrar erro no console,
exceção, requisição que falhou ou resposta HTTP de erro, a não ser o que o próprio
teste declarar (`expectProblem(/HTTP 401: POST .*sign-in/)`).

**Seletores.** Papéis, rótulos e textos; nunca classes CSS. Sem comparação de
imagem por enquanto (o tema vai mudar); a configuração já tem
`snapshotPathTemplate` para quando houver. Neste roteador o endereço muda antes de a
tela nova aparecer: espere o conteúdo, não a URL. E o servidor manda a tela inteira em
HTML: um botão aparece antes de funcionar. Por isso `page.goto` e `page.reload` já
esperam o app assumir a página (`waitForApp` em `fixtures.ts`): o `<body>` deixa de
ser `aria-busy`, a mesma marca que um leitor de tela anuncia (ver "Antes de o app
assumir a página"). Campos de mês são duas listas: use `pickMonth` e `expectMonth`
de `support/screen.ts`; para sair, `signOut` de `fixtures.ts`.

**Acessibilidade.** `specs/accessibility.spec.ts` roda o axe em todas as telas (ver
"Acessibilidade"); tela nova entra na lista dele.

**Projetos.** Sem marca, o teste roda só no `desktop`; com `@phone` no título, nos
dois; com `@phone-only`, só no celular.

**WebKit** (o motor do Safari). Os testes marcados `@webkit` rodam também nele, em
1280 px e, os que têm `@phone`, em 390: entrar e sair, os campos prontos quando a página deixa de estar ocupada, o atendimento e o
recebimento com data e valor, o relatório do parceiro no papel, a sessão que termina no meio de um formulário e o "voltar" com um diálogo aberto. A configuração é à parte
(`e2e/playwright.webkit.config.ts`, `mise run e2e:webkit`), para o `mise run e2e` nunca
exigir o WebKit, que pede bibliotecas do sistema (`pnpm exec playwright install --with-deps
webkit`). No CI é o job `e2e-webkit`: uma falha aparece em vermelho, com o relatório, mas não
segura a publicação (`publish` não depende dele). Quando ele se mostrar estável, basta
acrescentá-lo ao `needs` de `publish`. O que é só do Chromium (`page.pdf()`) não recebe a
marca. Sem as bibliotecas no computador, eles rodam num container da imagem
`mcr.microsoft.com/playwright` da mesma versão do `@playwright/test`, sobre uma cópia só dos
arquivos versionados (nunca a pasta do projeto: ela tem `data/` e `.env`). WebKit no Linux não é um iPhone: teclado, áreas seguras e app instalado se conferem
no aparelho.

**Banco de demonstração.** O mesmo seed serve para uma demonstração local:
`GCOP_PASSWORD=<senha> "$(mise which node)" e2e/server/seed.ts --database <arquivo>`
(pelo `node` direto: no `mise run db:seed` o `.env` vence as variáveis exportadas). O
arquivo é sempre dito na linha de comando (`DATABASE_URL` é ignorada de propósito) e
um arquivo que já existe e não está vazio é recusado **antes de ser aberto**: o
comando nunca migra nem grava em um banco que não criou.

**Porta ocupada.** `launch.ts` confere se a porta está livre antes de apagar o
diretório: duas execuções na mesma porta não se atropelam (use `E2E_PORT`).

## Comportamento comum das telas (fase 9.2a)

**Antes de o app assumir a página.** O servidor manda a tela inteira em HTML; até o
React assumir no navegador (a hidratação), um botão aparece mas não funciona, e uma
tecla num campo muda o que se vê sem o app saber (um mês trocado com a seta, um
filtro digitado: depois o campo mostra uma coisa e os dados são de outra). Num
celular lento isso dura o bastante para alguém tocar. A solução é uma só, para o app todo, sem mexer nas telas:

- `RootDocument` renderiza `<body aria-busy="true">` no servidor e no primeiro render
  do navegador (os dois precisam bater) e tira o atributo no efeito que roda quando
  o app assumiu (`useAppStarted` em `lib/app-ready.ts`). O React assume a página em
  partes: primeiro a moldura e, quando sobra tempo, o que está dentro de um `<Suspense>` (o
  roteador põe cada tela em um). O que se digitava nesse intervalo se perdia, o que
  aparecia no WebKit. `AppStartedContext`, em volta de tudo, faz o React assumir
  todas as partes antes de tirar o atributo; não o remova por "ninguém lê". Leitores de tela anunciam a
  página como carregando;
- `styles.css`: com o `body` ocupado, botões, campos, selects, rótulos, abas,
  interruptores e combos têm `pointer-events: none` (o toque não chega) e o cursor é
  de espera. Links continuam funcionando: carregam a página do jeito comum;
- um script inline no `<head>` (`HOLD_INPUT_SCRIPT`), enquanto o `body` estiver
  ocupado: recusa teclas (`keydown`, menos Tab) e digitação (`beforeinput`) em
  controles de formulário, então o que aparece no campo é o que o app vai ler (o
  `change` não se cancela; por isso a tecla é barrada antes); e cancela o `submit`,
  que mandaria o formulário do jeito do navegador. Todo `<form>` do app tem também
  `method="post"`: se um dia sair assim mesmo, a senha ou o nome não vão para o
  endereço. Sai com o *nonce* da página, como todo script inline (ver "Cabeçalhos
  de segurança e CSP");
- se o app não assumir em 12 s (o código não chegou), o mesmo script mostra uma barra
  "O app não terminou de carregar." com um link "Recarregar" (link: funciona com a
  página ocupada); o app a tira quando assume.

Foi escolhido em vez de formulários com *progressive enhancement* (cada formulário
teria de funcionar sem JS, com outra rota de gravação) e de botões `disabled` tela a
tela (fácil de esquecer num formulário novo). Os testes de navegador esperam a
mesma marca que o leitor de tela (`waitForApp` em `e2e/support/fixtures.ts`), e
`app-shell.spec.ts` prova que, com o JS segurado, o toque, as teclas e o Enter não
fazem nada, nada vai para o endereço e a barra de recarregar aparece.

**Celular e toque** (`styles.css`, `@media screen and (pointer: coarse), screen and
(max-width: 47.99rem)`; a impressão não recebe).
Os componentes de `components/ui` são do shadcn e não se editam à mão; eles são
medidos para mouse (36 px, texto de 14 px). Uma folha sem camada, pelos `data-slot`,
dá: texto de 16 px em campos e selects (abaixo disso o iOS dá zoom ao focar), 44 px
de altura mínima em campos, selects e botões (e de largura nos botões de ícone), e
uma área de toque invisível maior nos interruptores (`::after`). Só mínimos: uma
tela ainda pode aumentar um controle. O que não é do shadcn e se toca leva `tap-height`
(44 px de altura); o `BackLink` tem a sua classe, que cresce sobre o espaço vazio em volta. O que
encolhe em tela larga encolhe só com mouse (`lg:pointer-fine:`, `sm:pointer-fine:`). No computador com mouse nada muda. O X do
`FormDialog` (nosso, não do shadcn) tem 44 px abaixo de `sm`.

**Avisos (toasts).** Um `Toaster` no layout da clínica, embaixo à direita, com o
deslocamento em `--toast-bottom` (`styles.css`): acima da barra inferior e da área
segura abaixo de `xl`, 1,5 rem a partir de `xl`. A mesma distância é o
`scroll-padding-bottom` da página enquanto há barra inferior: o que recebe o foco pelo
teclado para acima dela, não atrás. Uma barra a mais presa embaixo (`.mark-bar`, o "Registrar
marcação" do odontograma no celular, com o resumo da marcação) aumenta a mesma variável, contando a
barra mais alta no fim da página, para o aviso nunca cair sobre o botão, e só prende com 30 rem de
altura ou mais, para não tomar o lugar dos campos com o teclado aberto. O aviso de sucesso vem depois do
`await router.invalidate()` (`useSaved` e os demais): quando aparece, a tela já
mostra o dado novo.

Um aviso nunca fica sobre um diálogo ou uma folha, onde cobriria os botões e não
poderia ser tocado: `FormDialog` e `BottomSheet` chamam `useToastsAway(open)`, que tira
os avisos da tela enquanto estão abertos. `lib/toasts.ts` guarda o que ainda serve (com
ação, como "Desfazer", erros e tudo o que foi dito nesse meio-tempo) e mostra de novo, com
o tempo inteiro, quando o último fecha. Aviso com ação dura 8 s (`ACTION_MS`); os demais,
4 s. Diálogo novo feito sem o `FormDialog` deve usar o mesmo hook.
"Desfazer" leva em `undoes` o id do registro; quem o edita ou exclui chama
`toast.dismissUndo(id)`, e o servidor confere a `version` ao desfazer.

**Voltar, endereço e carregando** (fases 15.3 e 15.4). Cada tela declara uma vez, no
`useSearchFilters`, quais parâmetros são passos do "voltar" (`steps`: `month`, `year`,
`partner` do relatório, `tab` do paciente); os outros substituem a entrada. As regras
estão em `lib/filter-moves.ts`, sem React:

- a primeira mudança navega na hora; as que vêm a menos de 300 ms esperam a última (uma
  tecla presa no ano pede duas listas, não uma por tecla);
- mudanças do mesmo controle a menos de 1,5 s uma da outra são uma entrada só, e voltar
  por elas ao ponto de partida retira a entrada em vez de repetir o endereço;
- navegação de fora (o "voltar", um link) descarta o que estava esperando, e uma
  recusada por um formulário também (`watchRefusedMoves`): a promessa de `navigate`
  nunca se resolve nesse caso, e a tela ficaria ocupada.

`lib/app-trail.ts` acompanha os endereços por que a aba passou (só na memória): o
`BackLink`, o `CancelLink` e o `useLeaveSaved` (sair de um formulário salvo ou de um registro excluído) o consultam para voltar à
tela anterior quando ela é o destino, em vez de empilhar outra.

`lib/entry-memory.ts` guarda, por entrada do histórico (as 50 últimas), o que não pode ir
para o endereço: quantas linhas a lista mostrava, o filtro por nome, o painel "Filtros", a
busca de pacientes, a busca e as páginas dos retornos concluídos e os grupos abertos do
fluxo de caixa. É uma variável da página: some ao recarregar e em
"Sair" e na tela de entrada (`forgetEntries`), e não existe no servidor. **Nome de paciente nunca vai para a URL,
`history.state`, `sessionStorage` ou `localStorage`.** As listas nascem já com as linhas
que tinham, para o roteador devolver a rolagem; em Pacientes, o loader pede de novo a
busca e as páginas (`firstList`) antes de desenhar, com `staleReloadMode: "blocking"` e
`shouldReload` na entrada (a lista em cache seria a primeira página). Só a quantidade é
guardada: os pacientes vêm outra vez do servidor.

Carregando: uma regra de CSS (`styles.css`) desenha a barra em `body::before` quando o
`<body>` (antes de o app assumir) ou o `<main>` está `aria-busy`. O atraso de 350 ms é
da animação; com `prefers-reduced-motion` a barra aparece parada. O `<main>` fica ocupado
enquanto o roteador carrega ou um filtro espera (`lib/screen-busy.ts`), então os números de
um mês não ficam sob o título de outro sem aviso.

**Mês fora da tela** (fase 15.2). Os hooks de diálogo recebem em `listed` o mês que a
tela lista e como abrir outro; sem ele (detalhe do atendimento, Início), a tela mostra o
registro em qualquer mês e o aviso é o simples. Nas despesas, quem decide é
`expensePlace` (`despesas/-expense-place.ts`), que conhece a visão por vencimento e a do caixa.

**Diálogos de formulário.** O `FormDialog` tem altura máxima de 90dvh: o título fica
fixo em cima (com o X, que nunca cobre texto rolando), o corpo (descrição, campos,
saídas) rola e o rodapé (erro, Cancelar/Salvar ou a pergunta "Descartar
alterações?") fica fixo embaixo. O `LimitedTextarea` cresce com o texto até
`max-h-48` e então rola por dentro. Assim que começa a fechar, o conteúdo fica
`inert` (a `BottomSheet` também): toques e teclas durante a animação não chegam a ele.
O "voltar" o fecha (ver "Voltar com uma folha ou um diálogo aberto").

**Erros de formulário** (fase 15.1). Todo formulário tem `noValidate` e usa
`useRefusal` (o `FormDialog` já faz isso):

- `refuseInvalid(found?)` junta **todos** os campos com problema (`problemsIn`,
  `lib/field-problems.ts`) e põe o foco no primeiro. O que vem do próprio controle
  (`required`, `min`, `max`, `type`) tem mensagem em português; `data-missing` dá a do
  campo vazio, e `MoneyInput`, `PercentInput` e `CheckedInput` dizem a sua. O que só o
  formulário sabe vai em `found` (no `FormDialog`, a prop `check`), por `id` do campo.
- O `FormField` mostra a mensagem embaixo do campo; o controle precisa ser um dos do
  app (`FormInput`, `LimitedInput`, `OptionSelect`…), que leem `aria-invalid` e
  `aria-describedby` de `useFieldAria`. `error` é para a mensagem que muda enquanto se
  digita.
- É só conveniência: a regra continua no esquema do caso de uso. A recusa dele também
  vai ao campo, com o foco: `failureOf(result, ids)` casa os `problems` com o mapa
  `ids` (nome do campo na entrada → `id` na tela). O que não tem campo na tela
  aparece no `FormRefusal`, junto do botão. Nome repetido e afins: o repositório passa
  o campo a `rejecting(…, field)`.
- O problema próprio do controle (data inexistente) vence o de `found`. Um controle que
  remonta com um valor errado (seções da ficha) volta a ser inválido ao montar.
- Na busca com lista (`SearchPicker`), a mensagem fica logo abaixo da caixa
  (`errorInside` + `FieldErrorText`).
- A mensagem de uma tentativa fica, esmaecida, até chegar a resposta da seguinte;
  mudar um campo tira a dele e a do formulário, menos a de conflito, que só
  "Recarregar" resolve.
- Sem campo marcado, o foco vai à mensagem nas páginas (`focusMessage`). O botão de
  salvar usa `aria-disabled`, não `disabled`, que jogaria o foco na página.

**Escolha de mês.** `<input type="month">` mostra o rótulo na língua do navegador
("December 2026") e é texto livre no Firefox e no Safari de computador. O app usa o
`MonthSelect`: duas listas nativas, mês em português e ano, com os limites de
`core/domain/dates.ts` (2000 a 2099) ou uma faixa menor (`range`); mês fora da
faixa fica desabilitado, e trocar o ano mantém o mês (levado à ponta da faixa se
cair fora). Em diálogo, a faixa é `monthsAround` (do ano passado a dez anos à frente); o
ano do valor já escolhido aparece sempre, mesmo fora dela. A conta é por texto (`"2027-03"`), sem `Date`. Em formulário, um
`<input type="hidden">` leva o valor; o campo opcional ("Último mês") tem a escolha
vazia "—". O `MonthPicker` das listas mensais põe o `MonthSelect` entre as setas.
**`type="date"` fica:** no iPhone e no Android abre a roda/calendário do sistema, na
língua do aparelho, e no Firefox e no Safari de computador já tem seletor próprio
(desde o Firefox 57 e o Safari 14.1); conferir num iPhone de verdade está no backlog.

**Textos com limite.** Os limites ficam em `TEXT_LIMITS` (`core/domain/text.ts`), usados
pelos esquemas Zod e pelos campos (`LimitedInput`, `LimitedTextarea`). O campo não
tem `maxLength` (o navegador cortaria um texto colado sem avisar): perto do limite
aparece "110 de 120 caracteres"; passou, o campo fica `aria-invalid`, o contador
pede para encurtar e nada é enviado. O caso de uso confere de novo, com uma mensagem
que nomeia o campo (`optionalText("A descrição deve")`, `notesText`). `runAction` junta todas as
mensagens do Zod (sem repetir), então um salvar só aponta todos os campos passados do
limite. Campos de busca mantêm `maxLength`.

**Texto longo.** O `body` tem `overflow-wrap: break-word` (herdado por tudo, diálogos
inclusive). Em linhas flex, o item que leva o nome precisa de `min-w-0` (e
`wrap-anywhere` quando o nome está ao lado de um selo), e uma célula de tabela com
nome usa `whitespace-normal wrap-anywhere` (`TEXT_CELL` e `NAME_CELL` nas tabelas de
registros): só `break-word` não diminui a largura mínima da célula, e um nome sem espaços
empurra as outras colunas para fora do quadro.

**Listas longas e tabelas.** As listas de registros (Atendimentos, Recebimentos,
Pacientes) são tabela de verdade em tela larga e cartões no celular, sem rolagem
lateral (`WideOrStacked` com `breakpoint`: `md` para Atendimentos, Recebimentos e Pacientes,
`lg` para Despesas; as grades de doze meses continuam em `xl`). De `md` a `lg` as três
primeiras têm cinco colunas: é a mesma tabela, com as outras colunas marcadas `WIDE_ONLY`
e o que elas diriam embaixo do nome (`UnderName`), que some a partir de `lg`. As
duas formas saem no HTML e o CSS mostra uma; a escondida fica fora da árvore de
acessibilidade.

- `RecordTable` usa as partes do `components/ui/table.tsx`, mas não o `Table`
  (o invólucro dele rola de lado e prenderia o cabeçalho dentro dele): o quadro usa
  `overflow: clip`, que corta os cantos sem criar caixa de rolagem, e as células do
  cabeçalho são `sticky top-0`, presas ao alto da janela. Títulos longos quebram
  linha; valores ficam à direita com `tabular-nums`.
- Linha inteira clicável sem elemento interativo dentro de outro: a célula do nome
  tem um link de verdade (`rowLinkProps`, marca `data-row-link`), que é o caminho do
  teclado e do leitor de tela; o `onClick` da linha (`LinkedRow`) só repassa o
  clique a esse link, a não ser que o clique seja num link ou botão da linha, venha
  com tecla modificadora (aba nova é com o próprio link) ou termine uma seleção de
  texto.
- **Rolagem infinita dentro do mês.** Atendimentos e Recebimentos continuam com o
  seletor de mês e o mês vem inteiro do servidor (totais, total por forma e filtros
  no navegador valem para ele todo). Só o desenho é progressivo: `useProgressiveRows`
  mostra 50 linhas e mais 50 a cada passo, e volta às primeiras 50 quando muda a
  chave (mês e filtros), menos ao voltar para a lista (`slot` separa duas listas da mesma tela). `LoadMore` fica no fim da lista: um `IntersectionObserver`
  dá o passo quando ele chega a 600 px da janela, e o botão "Mostrar mais" faz o
  mesmo para teclado, leitor de tela e navegador sem o observador.
- **Lista recolhida no celular** ("Notas a emitir", fase 15.8,
  `notas-fiscais/-pending-invoices.tsx`): só CSS (`not-print:max-md`; o papel, estreito como um celular, sai com as linhas) esconde da quarta linha em
  diante, porque o servidor não sabe a largura; o `LoadMore` escondido junto não pede mais
  linhas. Aberta ou não fica em `useEntryState`. Ao abrir, o foco vai à primeira linha que
  apareceu; ao fechar, o botão volta à vista. Como o mês fica no meio dessa tela e
  da de Recebimentos, trocar o mês ou um filtro nelas navega com `resetScroll: false`.
- **Paginação no servidor (Pacientes).** Sem mês, a lista de pacientes vem em
  páginas de 50 (`searchPatients`): ordem por `search_name` e depois `id`, e a
  página seguinte é pedida com `after` = id do último paciente recebido
  (`nextCursor`). O caso de uso busca esse paciente na clínica (id de outra clínica
  ou inexistente é recusado; `findPageAnchor` devolve o `search_name` guardado) e
  o repositório filtra
  `search_name > x OR (search_name = x AND id > y)` (paginação por chave, estável
  e sem `OFFSET`). O cursor é só um id, validado pelo Zod; o nome nunca vai para a
  URL (busca e páginas são POST). Cada página traz o último atendimento e o próximo
  retorno de seus pacientes em duas consultas agrupadas (`appointments.lastAppointments`,
  `followUps.nextDueOf`, com `max`/`min` do query builder), sem uma consulta por
  paciente. A lista na tela guarda a busca a que responde (`-patient-search.ts`):
  o cursor só viaja com ela, "Mostrar mais" espera enquanto uma busca está a
  caminho, e uma página que chega depois de uma busca mais nova é descartada
  (`appendPage`).
- **Concluídos dos retornos** (fase 15.5): `listDoneFollowUps`, 50 por vez, também por
  chave. O cursor leva `closedOn`, `changedAt` e `id` do último recebido, e a ordem é a de
  `CLOSED_ORDER` (com data primeiro, da mais nova à mais antiga; depois os sem data, pelo
  alterado por último). A ordem dos nulos é pedida com `asc(isNull(...))`, porque SQLite e
  PostgreSQL divergem no padrão. A busca por nome é um POST (`findDoneFollowUps`), 300 ms
  depois da última tecla; as outras abas já estão inteiras na tela e são filtradas ali.
  Enquanto a resposta não vem, a contagem da aba é "…". O loader (`loadBoard`) só repete a
  busca ou as páginas a mais quando havia alguma; sem busca, parte da primeira página que
  já vem no quadro. Trocar de aba usa `ignoreBlocker`, só nesta tela: os diálogos ficam
  montados, e a guarda de formulário recusaria a troca que esperava os 300 ms. `lib/more-pages.ts` (`grownTo`) pede de
  novo as páginas que a lista mostrava, aqui e em Pacientes.
- **Nada cortado.** O quadro corta o que passa dele, então cada tabela só aparece
  a partir da largura em que suas colunas cabem com os dados mais largos: nomes e
  textos quebram linha, datas com complemento ficam em duas linhas (nascimento e
  idade; data do retorno e "atrasado há…"), só valores e datas não quebram, e as
  observações do recebimento dividem a coluna do procedimento.
  `expectTableFits` (`e2e/support/screen.ts`) confere com dados inventados longos
  em 768/1024/1280 px (pacientes) e 1024/1280 px (atendimentos e recebimentos), e
  `tables.spec.ts` abre todas as tabelas de 320 a 1280 px com nomes de mais de cem letras
  sem espaço (`layoutProblems`: página ou tabela mais larga que o quadro, palavra comum
  partida ao meio).

**Título.** Toda tela usa `clinicHead(tela, match)`; com o `match` ele sabe quando a
tela não pôde ser mostrada (`status` "notFound"/"error") e diz "Página não
encontrada", "Sem conexão" ou "Algo deu errado" no lugar do nome. A raiz usa
`rootTitle(matches)`.

**Depois de um deploy.** Uma página aberta antes do deploy pede um pedaço de código
que não existe mais ao trocar de tela; o Vite dispara `vite:preloadError`.
`reloadOnStaleBuild` (`lib/stale-build.ts`, ligado pelo `RootDocument`) recarrega a
página uma vez; se falhar de novo em até 30 s (o servidor é que está quebrado), não
recarrega e o erro vai para a tela como os outros. O instante fica no
`sessionStorage` da aba, medido por `performance.timeOrigin + performance.now()`.

**Sair.** Um só "Sair" por leiaute, no menu da conta, com a pergunta "Sair da conta?"
(aberta quando o menu já fechou e o foco voltou ao botão dele, para onde ela o devolve).
`/login` com sessão aberta não mostra o formulário: segue para a página pedida ou
para `/`, que leva à clínica (`loginLanding`, ver "Voltar à página pedida").

## Acessibilidade (fase 9.2b)

**Voltar à página pedida depois de entrar.** Sem sessão, um endereço da clínica leva
a `/login?redirect=<caminho>`: no servidor, o `beforeLoad` de `routes/$clinic/route.tsx`
transforma o redirecionamento da casca (`getClinicShell`) em
`redirect({ href: loginPath(location.href) })`; no navegador (sessão que acabou no
meio do uso, ao trocar de tela), o lado cliente do `withClinic` faz o mesmo. A
página de login guarda o valor como texto e pergunta ao servidor para onde ir
(`loginLanding`, server function POST fora de clínica, listada em
`server-functions.test.ts`; caso de uso `landingAfterSignIn`), ao abrir (já com sessão)
e logo depois de entrar. Regras (`core/domain/return-path.ts`, com testes):

- só caminho do próprio app: começa com `/`, segmentos feitos só de letras, dígitos,
  `-` e `_` (`//host`, `/\host`, `https:`, `javascript:`, `..`, `%`, `@`, `:` e
  espaços ficam de fora por construção); no máximo 512 caracteres;
- o primeiro segmento precisa ser um slug válido (`isClinicSlug`, que já recusa
  `login`, `api` e os outros reservados) **e** uma clínica do usuário;
- da consulta ficam só os parâmetros conhecidos das telas (`month`, `year`, `status`,
  `source`, `tab`, `show`, `partner`, `names`, `patient`, `new`, `category`, `basis`,
  `view`, `dia`, `method`, `inactive`), cada um com valor de
  até 64 caracteres em `[A-Za-z0-9_-]` (ids, meses, anos, códigos), uma vez; o resto e
  o `#` são descartados. Nenhum deles leva nome (nome nunca vai para o endereço; a
  busca é POST). Parâmetro novo de tela só volta depois de entrar na lista;
- qualquer outra coisa vai para `/`. Um redirecionamento aberto não é possível: o
  destino é sempre montado a partir de um caminho que passou por essas regras.

`landingAfterSignIn` é uma exceção à regra "todo caso de uso começa com
`esquema.parse(rawInput)`": o valor chega como `unknown` (também no validador de
`loginLanding`) e quem o confere é `returnPath`, que nunca lança erro; o que não passa
vira `/`, sem mensagem de validação (não há o que mostrar a quem só quer entrar).

**Foco depois de um diálogo.** O Radix só devolve o foco a um `DialogTrigger`; os
diálogos do app são abertos por estado (`open`), de linhas de lista ou de outros
diálogos, e o foco ia para o `<body>`. `useReturnFocus`
(`components/use-return-focus.ts`) guarda o elemento focado ao abrir
(`onOpenAutoFocus`) e volta a ele ao fechar (`onCloseAutoFocus`); se ele sumiu,
tenta quem abriu o diálogo em que ele estava (saídas como "Excluir…") e depois o
título do bloco de onde a pessoa partiu (`section` ou `region`) ou, sem ele, o da tela
(`main h1`), com `tabindex="-1"` e sem rolar a página. Se o elemento sai da página logo
depois de receber o foco (a lista ainda não tinha tirado a linha excluída), um
`MutationObserver` de 2 s leva o foco a esse título. Se outro diálogo abriu no lugar, ele
fica com o foco. O `FormDialog` (e, com ele, `ConfirmDialog` e `NoticeDialog`) usa o
hook; diálogo novo feito direto com `DialogContent` deve usá-lo também. As folhas
"Mais" e "Registrar" e o menu da conta têm gatilho próprio e o Radix já devolve o foco;
o `BottomSheet` só registra quem o abriu, para o formulário aberto pelo "+" voltar a ele.
Um diálogo que toma o lugar de outro no mesmo instante (a troca para "Outra receita")
herda de quem abriu o primeiro.

**Foco sem diálogo** (`lib/keep-place.ts`, fase 15.2). Numa ação de um toque, `keepPlace()`
guarda a linha do botão: se ela sai da lista, o foco vai para a linha que ficou no lugar
(a linha, não um botão dela: Enter repetido não age no registro seguinte) ou, sem lista,
para o título do bloco. `useOneTap`, `useQuickStatus` e "Emitida hoje" já o usam. Depois de
"Desfazer", `focusRecord(id)` leva o foco ao registro que voltou (marcado com
`recordMark(id)`), sem tirar ninguém de um campo ou diálogo. "Mostrar mais", ao sumir com o
foco, o deixa na primeira linha nova. Botão que está com o foco nunca recebe `disabled`, que o derruba: use
`aria-disabled` e ignore o clique. "Recarregar" num formulário de página inteira chama
`restartScreen()`: volta ao topo, com o foco no título.

**Onde o foco começa num diálogo.** O `FormDialog` não deixa o Radix focar o X:
`focusDialogStart` (`lib/dialog-start.ts`) põe o foco no primeiro campo; numa tela de
toque (`pointer: coarse`), no próprio diálogo, para o teclado do aparelho não subir
antes de a pessoa ler; sem campos (confirmação, aviso), no botão seguro ("Cancelar" ou
"Fechar", marcado com `data-dialog-safe-action`). Não use `autoFocus` em campo de
diálogo: o foco já foi para dentro antes de o diálogo saber quem o abriu.

**Foco ao trocar de tela.** `useScreenFocus` (`components/use-screen-focus.ts`, no
leiaute da clínica) leva o foco ao `h1` da tela nova quando a rota muda (a rota, não o
endereço: as setas de mês de `/resumo/$month` e os filtros não tiram o foco do
controle, a não ser que o "voltar" o tire da tela). Não age no primeiro carregamento, nem quando a tela nova já pôs o foco
dentro do `main`, nem com um diálogo aberto. As folhas da barra e o menu da conta, ao fechar
depois de escolher um destino, chamam `focusScreenTitle` em vez de voltar ao botão.

**Descrição dos diálogos.** Sem `description`, o `FormDialog` não renderiza
`DialogDescription` e passa `aria-describedby={undefined}` (o Radix então não aponta
para um elemento vazio nem avisa no console). Com `cancelLabel="Fechar"`
(`NoticeDialog`), o X fica fora do Tab e do leitor de tela (`tabIndex=-1`,
`aria-hidden`): um só controle "Fechar".

**Pular para o conteúdo.** O leiaute da clínica começa com o link (visível só com
foco) e o `<main id="conteudo" tabIndex={-1}>`. O link move o foco por script: seguir
`#conteudo` poria o hash no endereço, que o roteador trata como navegação.

**Busca com lista (`SearchPicker`).** Padrão combobox da ARIA: o campo tem
`role="combobox"`, `aria-expanded`, `aria-controls` e `aria-activedescendant`; a lista
é `role="listbox"` ("Resultados") com `role="option"`. O foco fica no campo; setas,
Enter (escolhe, nunca envia o formulário) e Esc (fecha a lista). O `FormDialog` ignora
o Esc que vem de um combobox aberto (`isOpenCombobox`, `lib/open-combobox.ts`; depende de o Radix ouvir o Esc no documento, na fase de captura). Nos testes, os resultados são
`getByRole("option")`.

**Prévia do atendimento.** `ForecastSummary` com `announce` e, a partir de `lg`, `ForecastBill`
(o CSS mostra uma das duas, e só ela fala): uma região `role="status"`
só para leitor de tela que repete a prévia em texto 1,2 s depois de os números pararem
de mudar; nada é dito ao abrir o formulário.

**Abas.** Use `TabPanel` (`scroll-tabs.tsx`) no lugar de `TabsContent`: o painel do
Radix é uma parada de Tab sem foco visível; os painéis do app começam com os próprios
controles, então o `TabPanel` tira essa parada (`tabIndex=-1`).

**Anel de foco.** `styles.css` desenha o anel sólido em `:focus-visible` só no que
não tem `data-slot` (links e elementos do app); os componentes do shadcn (todos com
`data-slot`) têm o anel deles, e os dois não se somam. Gatilhos do Radix estilizados
pelo app ("Mais" e "+") repetem o anel por classe (`FOCUS_RING` em
`clinic-bottom-nav.tsx`).

**Tabelas e títulos.** Toda `<table>` tem `caption` curta (visível ou `sr-only` quando
um título já está à vista; a legenda longa, como a do Resumo do ano e do fluxo de
caixa, fica num parágrafo abaixo ligado por `aria-describedby`) e cabeçalhos com `scope` (`col`; `row` na primeira célula de
linhas de total e de mês); coluna sem título (ações) tem o nome em `sr-only`. Selo
("Inativo") fica ao lado do título, nunca dentro: o nome do título é o do registro.
Tabela que rola de lado precisa de algo focável dentro ou de quebrar o texto (regra
`scrollable-region-focusable` do axe). Cartões que levam a outra tela usam um link
sobreposto `aria-hidden` e `tabIndex=-1`, com um link de texto para teclado e leitor
de tela (o nome de um link não pode ser todos os números do cartão).

**Marcos.** Um `main` por tela; as duas navegações (barra inferior e menu lateral,
uma só visível por largura) se chamam "Navegação principal".

**Verificação automática.** `e2e/specs/accessibility.spec.ts` roda o axe
(`@axe-core/playwright`, WCAG 2.1 A e AA e boas práticas) em todas as telas, em todas
as abas de Configurações, com diálogos, o menu da conta e as folhas "Mais" e "Registrar" abertos e na página de login,
em 390 e 1280 px. Falha com violação de impacto moderado ou maior (só "minor" passa).
O contraste (`color-contrast`) entra desde a fase 9.3: todas as telas no tema padrão,
as telas de mais cor em cada outro tema (o spec troca o `data-theme` da página de
"exemplo", que é só leitura) e o login de cada tema (as clínicas "oficina-marca-*",
tema aplicado pelo servidor). Antes de medir, o spec espera as animações acabarem
(um diálogo abrindo seria medido meio transparente). O mesmo spec cobre o que o axe
não vê: foco depois de diálogos, o link de pular, as setas da busca e a prévia lida.

## Tema por clínica (fase 9.3)

- **Temas prontos, nunca cor livre.** A lista fica em `core/domain/clinic-theme.ts`
  (`lavanda`, padrão; `rosa-algodao`; `menta`; `ceu`) com o nome em pt-BR. A clínica
  guarda o seu em `clinics.theme` (migration `0001_clinic_theme`; as que existiam
  ficaram com `lavanda`), editado em Configurações → Clínica (`ThemePicker`, um rádio
  por tema, cada cartão desenhado no próprio tema) e validado por
  `updateClinicSettings` contra a lista. Um valor que saia da lista é desenhado como o
  padrão (`clinicThemeOrDefault`, no repositório).
- **CSS.** Um bloco `[data-theme="<id>"]` por tema em `src/styles.css` com os tokens do
  shadcn (`--background`, `--primary`, `--ring`, `--input`...), as fontes
  (`--theme-font-text`, `--theme-font-heading`, viram `font-sans` e `font-heading`) e o
  papel de parede (`--wallpaper`, SVG em data URI). `:root` é também Lavanda. Cores que
  não mudam com o tema ficam em `:root` à parte: `--destructive`, a situação do
  atendimento (`--status-open|partial|paid` e `-foreground`), o retorno agendado
  (`--status-scheduled`, pêssego claro) e o não agendado (`--status-unscheduled`, âmbar
  forte, para chamar mais atenção que o agendado sem o vermelho de atrasado), o registro inativo (`--status-inactive`, cinza sem
  matiz) e a urgência do retorno (`--urgency-overdue|upcoming|done`; "sem data" usa
  `--muted-foreground`). Telas usam essas classes (`bg-status-paid
  text-status-paid-foreground`, `text-urgency-overdue`), nunca paleta crua, e nenhum
  selo de situação usa a tinta do tema (`secondary`): em Menta ela parecia "Pago", em
  Céu "Parcial". O teste de contraste confere que cada selo fica a pelo menos 0,03 de
  distância (OKLab) da `--secondary` de cada tema e dos outros selos. Os componentes
  de `components/ui` seguem gerados; os ajustes ficam em `styles.css`, fora das
  camadas: o anel de foco deles desenhado sólido (`ring-ring/50` não chega a 3:1 em
  tema nenhum), menos em campo inválido (`aria-invalid`, que fica vermelho); o hover
  do botão primário escurece (`--primary-hover`) em vez de clarear a 90% (o branco
  caía para ~4:1); o texto da aba inativa com `--muted-foreground` (o
  `text-foreground/60` deles fica abaixo de 4,5:1); e o anel da aba só com teclado (o
  Radix foca a aba por script ao clicar, e o navegador desenhava o anel;
  `ScrollTabsList` marca o clique com `data-pointer`). Os avisos (sonner) usam a fonte
  do tema.
- **Sem piscar.** O tema vai em `<html data-theme>` já no HTML do servidor: a rota da
  clínica põe `clinicTheme` no contexto (da casca, `getClinicShell`), o login também
  (da marca da clínica), e o `RootDocument` lê o da rota mais funda
  (`themeOfMatches`, `lib/clinic-theme.ts`); sem tema, o padrão. O `head` da raiz faz
  o mesmo para o `theme-color`. O `preload` da fonte de texto do tema vai só no
  primeiro HTML (`RootDocument`, guardado no primeiro render): posto pelo `head` a
  cada troca de tema, chegava depois da fonte e o navegador avisava que não foi usado.
- **Moldura.** Conteúdo sempre em branco: num painel ou, no Início, em cartões sobre a
  página. A rota feita de cartões declara `staticData: { cardsPage: true }` (tipo em
  `src/router.tsx`): o layout tira o `.app-panel` e troca o fundo por
  `.app-backdrop-cards`, `--muted` liso em qualquer largura, sem flores, porque o título
  é escrito direto nele. `.app-band` (cabeçalho, e o topo do
  cartão do login com o logo e o nome): `--secondary` a 70% sobre as flores.
  `.app-backdrop` (a página): branca até `xl`; de `xl` em diante, `--muted` com as
  flores nas margens, em volta do `.app-panel` (o `main`, cantos de 1,4rem e sombra
  com o acento); no login, desde `lg`, `.app-backdrop-quiet` e `.app-card` fazem o
  mesmo, com as flores mais claras e maiores em volta do cartão pequeno. Tabela larga (Resumo mensal e Fluxo de caixa) fica
  dentro do painel, que se alarga na rota dela (`staticData.widePanel`), num cartão
  com borda (`WideTableFrame`), nunca linhas sobre as flores. Menu lateral branco,
  item ativo em `--sidebar-accent`: os tokens `--sidebar-*` repetem os do tema
  (`--sidebar: var(--card)`…), uma vez para os quatro. Barra inferior branca, item
  ativo com `--primary`. Menta escreve o texto em peso 500 (Quicksand fica fina em
  tamanho pequeno). Sem flores na impressão; com
  `prefers-reduced-transparency`, faixa lisa e sem flores.
- **Contraste obrigatório (WCAG AA).** `src/lib/theme-contrast.test.ts` lê os tokens do
  próprio `styles.css` (`test-support/theme-tokens.ts`; conversão oklch → sRGB →
  luminância em `test-support/color.ts`) e confere, em cada tema: texto 4,5:1 (cor de
  texto e texto suave sobre branco, fundo, `--muted`, `--secondary`, `--accent` e o
  cabeçalho com flores; branco sobre `--primary`; `--primary` sobre branco), anel de
  foco 3:1 sobre todas essas superfícies e sobre cada cor das flores do cabeçalho, e o
  contorno dos campos (`--input`) 3:1. As cores comuns (situação, urgência, alerta)
  4,5:1 sobre o próprio fundo e sobre branco. Os ícones do Início (`--kpi-*`, um par por
  indicador, iguais nos quatro temas) 4,5:1 sobre a flor e sobre branco. Também:
  `--primary` sobre `--muted`, branco sobre o hover do
  primário, a primária sobre `--accent` e `--secondary` (link ou item ativo sobre linha
  em hover), o texto suave sobre o cabeçalho com flores (subtítulo do login) e os textos e o anel
  do menu lateral. Para
  isso a primária ficou mais escura que a proposta (L de 0,51 a 0,53 em vez de 0,58 a
  0,63) e `--ring` é a primária.
  O axe confere o resultado nas telas.
- **Fontes no próprio app** (`@fontsource-variable/*`, sem Google Fonts: privacidade e
  uso offline). `@font-face` escritos em `styles.css`: só latin e latin-ext, um
  arquivo variável por família e subconjunto (todos os pesos), `font-display: swap`.
  O navegador só baixa a face que o texto da tela usa, então a clínica baixa só as do
  seu tema (a tela de configurações baixa as quatro, para as prévias). O service
  worker guarda os dez arquivos (estão em `assets/`): 279.568 bytes no total. Por
  tema (latin + latin-ext): Lavanda 119.556 (Baloo 2 60.572 + Nunito Sans 58.984),
  Rosa Algodão 74.716 (Nunito), Menta 54.860 (Quicksand), Céu 30.436 (Figtree); na
  prática só o arquivo latin de cada família é baixado.
- **PDF do relatório do parceiro.** Só a primária, com moderação: títulos e as linhas
  sob o timbre e sobre os totais (`-print-style.tsx`). Com 4,5:1 sobre branco, lê-se
  também em cinza; os títulos de seção ("Comissões"...) em seminegrito, para a
  hierarquia não depender da cor nem do peso da fonte do tema. O Chromium grava fontes variáveis no PDF como Type 3 (código de 1
  byte, com mapa ToUnicode): o texto continua selecionável, e o leitor de PDF dos
  testes (`e2e/support/pdf-text.ts`) entende os dois formatos.
- **Logo e nome.** O cabeçalho (ou o alto do menu lateral) mostra o logo (sobre uma placa clara, para um logo de
  traço escuro não sumir na faixa) e o nome ao lado em todas as larguras; no celular o
  logo ocupa no máximo 40% da linha e o nome quebra em até duas linhas. O login
  mostra os dois (ver "Login com a marca da clínica"); sem logo, o dente do app na
  primária do tema sobre uma placa branca (`ToothMark`). O app instalado continua
  "GCOP" com o dente escuro: o manifesto e os ícones são um só.
- **Sem modo escuro por enquanto.** O bloco `.dark` do shadcn saiu; cada tema é claro.
  Entrar com modo escuro dobra a conferência de contraste.
- **CSP:** o papel de parede é `data:` em CSS (`img-src 'self' data:`) e as
  fontes vêm do próprio site (`font-src 'self'`).

## Web-app instalável (PWA)

O app pode ser instalado na tela inicial (Android/Chromium e iOS). As peças:

- **Manifesto** (`public/manifest.webmanifest`, estático): nome "GCOP", `lang`
  pt-BR, `display: standalone`, cores do tema neutro (branco, `#ffffff`), ícones
  192, 512, 512 mascarável e o SVG.
- **`start_url: "/"` e `scope: "/"`.** A raiz já leva cada pessoa ao lugar certo
  (`routes/index.tsx` → `resolveHome`): conectada, à primeira clínica a que tem
  acesso; desconectada, a `/login`. Assim um arquivo estático serve todas as
  clínicas e nunca leva slug nem nome de clínica (que seria dado de uma clínica num
  arquivo público, e errado para quem tem acesso a outra). O escopo `/` cobre
  `/login` e todas as clínicas, então entrar e sair não abre o navegador. Um
  manifesto por clínica (com `start_url` da clínica e o logo como ícone) fica para
  quando houver troca de clínica na interface.
- **Ícones** (`public/icons/`): um SVG neutro (um dente) é a fonte; `mise run icons`
  (`tools/generate-icons.ts`, Chromium do Playwright) gera os PNG, que são
  versionados. O logo da clínica não vira ícone: é dado da clínica.
- **Service worker.** O modelo é `src/lib/service-worker.js`; o plugin
  `tools/service-worker-plugin.ts`, só no `vite build` e só no ambiente `client`,
  preenche a lista do que guardar e a versão e grava `/sw.js` na saída do cliente
  (`.output/public/`), que o Nitro serve como os outros estáticos. Em
  desenvolvimento não há `/sw.js`.
  - **O que fica no cache:** só a lista fixada na build: os arquivos de `assets/`
    do bundle do cliente (JS e CSS com hash, fontes), os ícones, o manifesto e
    `offline.html`. É baixada inteira na instalação (os arquivos com hash podem vir
    do cache HTTP; os outros, com `cache: "reload"`, sempre do servidor); nada
    entra em tempo de execução (não há `cache.put`). Nunca: HTML de telas, server
    functions (`/_serverFn`), `/api/*` (logo da clínica incluído) ou qualquer dado.
  - **Pedidos:** navegação vai sempre à rede (com *navigation preload*); sem
    conexão, responde `offline.html` ("Sem conexão", "Tentar de novo" recarrega o
    mesmo endereço, e `offline.js` faz o mesmo sozinho no evento `online`). Arquivo da
    lista vem do cache (ou da rede, se faltar), comparado pelo endereço inteiro: os ícones
    estão nela com o `?v=`, e o mesmo caminho com outra consulta vai à rede. O resto
    não é tocado pelo worker. Escrita sem conexão falha como antes; nada é
    enfileirado.
  - **Atualização:** a versão é um hash (com separador `\0`) dos nomes do bundle (que já têm hash), do
    conteúdo dos arquivos públicos e do próprio modelo; o cache se chama
    `gcop-static-<versão>`. Deploy novo → `/sw.js` diferente → o worker novo baixa
    a lista, assume na hora (`skipWaiting` + `clients.claim`) e apaga **todos** os
    outros caches no `activate`. Como o HTML nunca vem do cache, a página sempre
    aponta para os arquivos do deploy atual.
  - **Registro** (`startWebApp` em `lib/web-app.ts`, chamado pelo `RootDocument`):
    só em build de produção (`import.meta.env.PROD`), só em contexto seguro (HTTPS
    ou localhost) e depois do `load`. Falha no registro é ignorada: o app funciona
    sem worker.
  - O modelo é JS puro com `// @ts-check` e os tipos de worker; o `pnpm typecheck`
    o confere com `tools/tsconfig.service-worker.json` (o tsconfig principal tem os
    tipos do DOM).
- **Nada de paciente no aparelho depois de "Sair"** (além do cache acima):
  - `src/server/privacy-headers.ts`, aplicado a toda resposta em `src/server.ts`:
    páginas (HTML), server functions e `/api/*` com `Cache-Control: no-store`
    (nada no disco; o Chromium também não guarda essas páginas no *back/forward
    cache*). O logo (`/api/logos/<token>`) mantém o próprio cache (`private`, um ano,
    `immutable`: só no navegador): é identidade da clínica, não dado de paciente,
    e o token muda a cada envio;
  - a resposta de `/api/auth/sign-out` leva `Clear-Site-Data: "cache"`: o
    navegador esvazia o cache HTTP do site. Com páginas e dados em `no-store` e o
    logo público, nada privado deveria estar lá; fica como segunda trava. O Cache
    Storage do worker (só arquivos estáticos) fica. Também ficam
    dois cookies: `gcop-last-clinic` (só o slug; o login seguinte mostra a clínica) e
    `sidebar_state` (só `true` ou `false`: menu lateral aberto ou recolhido);
  - "Sair" termina com `window.location.assign("/login")`: a página é recarregada
    e nada do que estava na memória (telas, dados do roteador) sobrevive. "Voltar"
    pede a página ao servidor, que responde o login; uma página que ainda assim
    volte do *back/forward cache* é recarregada (`pageshow` com `persisted`, em
    `lib/web-app.ts`).
- **Sem conexão dentro do app** (`lib/offline.ts`, `components/app-error.tsx`): ao
  trocar de tela sem conexão, a falha (`navigator.onLine` falso ou o `TypeError`
  do `fetch`) vira "Sem conexão" com "Tentar de novo", e a tela tenta de novo
  sozinha quando a conexão volta (evento `online`). `AppError` é o
  `defaultErrorComponent` do roteador, então dentro da clínica aparece no lugar da
  tela, com cabeçalho e menu. Para isso o `beforeLoad` e o `loader` de `$clinic`
  usam `keptWhileUnreachable`: sem conexão ou com erro do servidor, respondem a casca
  e as opções que a página já tinha (só na memória da página, nunca no servidor, e
  apagadas no "Sair"), e só a tela mostra o erro. O que foi reaproveitado fica marcado
  (`isOutdated`), e a próxima navegação pede de novo. Um redirecionamento (sessão
  encerrada) ou "não encontrado" (clínica sem acesso) nunca é coberto por elas.
- **Convite para instalar** (`components/install-app.tsx`, em "Mais" no celular e
  em "Minha conta"): no Chromium, o `beforeinstallprompt` é guardado (sem o banner
  do navegador) e "Instalar app" o abre uma vez (fecha a folha "Mais"; recusa do
  navegador é ignorada); no iPhone/iPad (Safari, Chrome ou Firefox), o texto
  "Compartilhar → Adicionar à Tela de Início"; nada quando já roda instalado
  (`display-mode: standalone` ou `navigator.standalone`). A decisão é
  `installOfferFor`, testada em `web-app.test.ts`. O evento pode vir antes de o
  React começar: um **script inline** no `<head>` (`EARLY_INSTALL_PROMPT_SCRIPT`,
  em `__root.tsx`) o guarda em `window.__gcopInstallPrompt`, e `startWebApp` o
  recolhe. Sai com o *nonce* da página (ver "Cabeçalhos de segurança e CSP").
- **Casca:** `viewport-fit=cover`, `theme-color` (a cor da faixa do cabeçalho do
  tema da clínica, `THEME_COLORS` em `lib/clinic-theme.ts`; o manifesto continua um
  só, neutro: "GCOP" e o dente), `apple-touch-icon` e as metas
  `apple-mobile-web-app-*` em `__root.tsx`; o cabeçalho, o `main` e a barra
  inferior do layout da clínica, o menu lateral, as folhas "Mais" e "Registrar" (que também têm altura máxima de
  85dvh e rolam), o `FormDialog`, o login e as páginas de erro somam
  `env(safe-area-inset-*)` ao espaçamento.
- **Testes:** `e2e/specs/pwa.spec.ts` confere manifesto e ícones, o registro, a
  página sem conexão, a troca de tela sem conexão, que o cache só tem arquivos
  estáticos, os cabeçalhos `no-store` e `Clear-Site-Data`, que "voltar" depois de
  sair não mostra a clínica e o convite para instalar. Nos outros specs o worker
  fica bloqueado (`serviceWorkers: "block"` no `playwright.config.ts`, e no
  `openBrowser`): o `page.route` não intercepta o que um worker responde.

## Cabeçalhos de segurança e CSP (fase 10a)

Não há proxy nosso para acrescentar cabeçalhos: o app os envia
(`server/security-headers.ts`, aplicado pela entrada do servidor a toda resposta que
passa por ela, recusas da própria entrada incluídas; um cabeçalho que a resposta já
tem fica, como a CSP de sandbox do logo). **Arquivos estáticos não passam por ela**
(ver abaixo):

- em toda resposta da entrada: `X-Content-Type-Options: nosniff`, `Referrer-Policy:
  same-origin` (`no-referrer` faria o navegador mandar `Origin: null` nos POSTs do
  próprio app, que as conferências de mesma origem recusam), `X-Frame-Options:
  DENY`, `Permissions-Policy` sem câmera, microfone e localização,
  `Cross-Origin-Opener-Policy: same-origin` e, quando `BETTER_AUTH_URL` é https,
  `Strict-Transport-Security: max-age=31536000` (sem `includeSubDomains`: o domínio
  tem outros serviços);
- em páginas (HTML), só no build de produção: `Content-Security-Policy` com
  `script-src 'self' 'nonce-<nonce>'` (sem `'unsafe-inline'`, sem `'unsafe-eval'`),
  `style-src 'self' 'unsafe-inline'`, `img-src 'self' data:`, `font-src 'self'`,
  `connect-src`, `worker-src` e `manifest-src 'self'`, `object-src 'none'`,
  `base-uri 'none'`, `form-action 'self'` e `frame-ancestors 'none'`. Em
  desenvolvimento não há CSP (o cliente do Vite escreve scripts inline próprios).
  Respostas que não são página (server functions, `/api`) não recebem CSP.

**O *nonce*.** 128 bits aleatórios por requisição (`newCspNonce`), entregues ao
framework como `context.nonce` (`src/server.ts`). `src/router.tsx` o lê de volta no
servidor (`getGlobalStartContext()`) e o põe em `ssr.nonce`; o roteador o escreve em
todo script que gera (estado desidratado, restauração de rolagem, entrada do
cliente, os `head().scripts` da raiz) e o React no que acrescenta. No navegador,
`ssr.nonce` vem da `<meta property="csp-nonce">` que o roteador escreve, para a
cabeça renderizada no cliente bater com a do servidor. **Script inline novo** entra
em `head().scripts` de uma rota (recebe o *nonce* sozinho) ou leva
`nonce={router.options.ssr?.nonce}`; sem isso o navegador o recusa e a suíte falha
pelo erro de console. Nada de `eval`, `new Function` nem atributo `on*` em HTML.

**Por que estilo inline fica liberado:** o React escreve atributos `style` no HTML,
o Radix posiciona menus e diálogos com eles, o sonner acrescenta um `<style>` e a
tela do relatório monta o seu (`-print-style.tsx`). Um *nonce* em `style-src`
desligaria o `'unsafe-inline'` e quebraria os atributos.

**Arquivos estáticos** (`/assets/*`, `/sw.js`, ícones, manifesto, `offline.html` e
`offline.js`) são servidos pelo Nitro antes da entrada do app e saem só com o `nosniff`,
posto pela regra `"/**"` de `routeRules` (`vite.config.ts`), que não mexe no cache deles;
os outros cabeçalhos não chegam ali, e nenhum desses arquivos leva dado. `offline.html` não tem script
inline (o "Tentar de novo" está em `offline.js`, guardado pelo worker junto com a
página), para uma CSP posta ali um dia não quebrá-lo.

**zod sem `eval`.** O zod testa `new Function("")` ao montar o primeiro esquema de
objeto, para compilar validadores mais rápidos; com a CSP, isso é uma violação a
cada página (não aparece no console). `core/use-cases/zod-setup.ts` liga
`jitless` (com o idioma pt), importado por todo módulo que monta esquema
(`zod-setup.test.ts` confere).

**Testes.** `e2e/specs/security.spec.ts` confere os cabeçalhos, que todo `<script>`
da página leva o *nonce*, que o *nonce* muda a cada página e que carregamentos
completos não disparam `securitypolicyviolation` (o evento pega o que o console não
mostra); o resto da suíte falha se a CSP bloquear algo que vá ao console. O job
`docker` do CI confere os cabeçalhos no container e que o limite conta pelo
cabeçalho configurado.

## API e MCP (futuro)

Não existem ainda. Quando forem feitos, serão rotas em `src/routes/api/v1/...` e um
servidor MCP que autenticam por token de clínica, montam o mesmo `ClinicContext` e
chamam os mesmos casos de uso. Por isso nenhuma regra pode morar em componente ou em
server function.

## Observações da stack

- Versões fixadas em `mise.toml` (Node, pnpm) e no `pnpm-lock.yaml`.
- O Nitro (servidor de produção usado pelo TanStack Start) está na versão estável desde a
  15.13. A numeração leva a data (`3.0.26122300`: 23/12/2026).
- **Atualizações:** o Dependabot (`.github/dependabot.yml`) abre pull requests toda
  segunda-feira, para o npm e para as actions do CI: um com tudo o que não é versão
  *major* e um para cada *major*. Uma versão espera sete dias antes de ser proposta. Aceitar um é publicar: o
  `main` vai para produção. Node e pnpm (`mise.toml` e `Dockerfile`) não entram; mudam à mão, juntos.
- **Sem `pnpm audit`.** Ele falharia também por aviso que ainda não tem correção, e
  travaria a publicação por algo que ninguém pode resolver. Quem avisa de falha conhecida são
  os alertas do Dependabot, que leem o `pnpm-lock.yaml` no próprio GitHub; eles e as
  correções automáticas precisam ser ligados nas configurações do repositório.
- **Actions do CI fixadas por commit** (SHA completo), com a versão no comentário: uma tag
  pode ser movida para outro código, um commit não. Action nova entra do mesmo jeito.
- Em `package.json`, `dependencies` contém só o que os scripts precisam em produção;
  o resto é empacotado no build e fica em `devDependencies`.

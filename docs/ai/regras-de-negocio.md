# Regras de negócio

Origem: planilha de controle de 2026 (7 abas). Este arquivo é a referência das regras;
o código correspondente fica em `src/core/domain/` e cada regra tem teste.

## Conceitos

- **Atendimento** (`appointment` no código): a visita de um paciente (criança ou adulto), com
  valor e, opcionalmente, um procedimento.
- **Recebimento** (`receipt`): dinheiro que entrou. É um pagamento ou parcela de um
  atendimento **ou** uma outra receita, nunca os dois.
- **Outra receita** (`otherRevenue`): recebimento de um **pagador** (ex.: prefeitura que
  contrata horas), com descrição, sem atendimento. Pode ser registrada antes de o
  dinheiro entrar ("a receber").
- **Parceiro** (`partner`): profissional que recebe comissão sobre o atendimento.
- **Material a repassar**: valor de material que o parceiro adiantou.
- **Retorno** (`follow-up`): retorno previsto de um paciente.
- **Despesa** (`expense`): uma saída da clínica (aluguel, salário, conta, guia de imposto),
  com vencimento, valor, categoria e, quando paga, a data do pagamento. As que se repetem
  vêm de uma **recorrência** (`expense series`).

## Valores congelados no atendimento

Ao criar um atendimento, ele guarda a alíquota de imposto da clínica e o % de comissão
do parceiro vigentes naquele momento. Mudar a configuração depois **não** altera
atendimentos existentes. O % de comissão pode ser informado manualmente em um
atendimento específico. Sem parceiro, a comissão é 0.

Na edição (`updateAppointment`, `commissionRateToFreeze`):

- a **alíquota de imposto** nunca muda. A prévia usa a alíquota
  congelada na criação, não a atual da clínica; a nota fiscal tem a própria
  (ver "Notas fiscais");
- o **% de comissão** continua o congelado enquanto o parceiro for o mesmo. Trocar o
  parceiro congela o % atual do novo parceiro (voltar ao parceiro anterior também traz
  o % de hoje, não o antigo). Tirar o parceiro zera a comissão. Um % digitado para o
  atendimento vale sobre tudo isso; informar % sem parceiro é erro;
- o campo de comissão **esvaziado** na tela significa "padrão do parceiro": a tela
  envia o % atual do parceiro (`typedCommission` em `-appointment-draft.ts`); sem tocar no
  campo, vale o congelado.

## Termos congelados no recebimento — `receiptTermsOf`

Cada recebimento guarda, no registro, os termos do atendimento **naquele momento**: o %
de comissão e o parceiro (`receipts.commission_rate_bps`, `partner_id`; no código,
`receipt.terms`). O imposto não está aqui: vem das notas fiscais.

- Toda comissão **realizada** (lista de recebimentos, resumo mensal e anual, relatório
  do parceiro) lê os termos do recebimento, nunca os do atendimento.
- Editar o atendimento (parceiro, comissão) muda o **previsto** e os
  **próximos** recebimentos; os já registrados não mudam, nem os meses e relatórios
  fechados com eles. O formulário de edição avisa quando o atendimento já tem
  recebimentos.
- Editar um recebimento (valor, data, forma, observações) **mantém** os termos dele.
  Para refazer com os termos novos: excluir e registrar de novo.
- O **material** continua inteiro no mês do atendimento e é atribuído ao parceiro
  atual do atendimento.

## Atendimentos e recebimentos — `core/use-cases/{appointments,receipts}.ts`

- **Valores:** o valor do atendimento e o do recebimento são maiores que zero (um
  atendimento de valor zero ficaria "em aberto" para sempre). O material a repassar vai
  de zero até o valor do atendimento. Nenhum valor passa de R$ 10.000.000,00
  (`MAX_MONEY_CENTS`, `moneyCents`).
- **Vínculos:** paciente, pagador, procedimento, parceiro e forma de pagamento são
  sempre buscados dentro da clínica; id de outra clínica é recusado. Parceiro,
  procedimento, pagador, forma de pagamento e **paciente** **inativos** são recusados
  em registros novos e ao trocar o vínculo, mas um atendimento ou recebimento que já apontava para
  um deles continua editável (`linkable`).
- **Pagar a mais é permitido**, como na planilha ("Pago" quando o saldo é ≤ 0): o caso
  de uso aceita recebimento maior que o saldo, e também reduzir o valor de um
  atendimento para menos do que já foi recebido. Nos dois casos a tela avisa e só
  grava depois de "Salvar mesmo assim".
- **Confirmação em dois passos** (`core/domain/confirmation.ts`): `receiptConcerns` e
  `appointmentConcerns` dizem o que merece aviso (pago a mais; data a mais de 1 ano de
  hoje) e `mustConfirm` decide se a tela para e pergunta. Confirmar uma coisa não
  confirma outra: mudou o valor ou a data, a pergunta volta.
- **Datas:** não há restrição entre a data do recebimento e a do atendimento (sinal
  adiantado é comum). A data de atendimento e de recebimento fica entre 01/01/2000 e
  hoje + 5 anos (`assertRecordDate`); a mais de 1 ano de hoje, a tela pede
  confirmação.
- **Recebido agora:** `createAppointment` aceita `receivedNow` (valor e forma de pagamento)
  e grava o atendimento e o recebimento, com a data do atendimento, na mesma transação.
- **Criação idempotente:** o formulário gera o id (UUID v7) ao abrir e o envia.
  Repetir a criação com o mesmo id na mesma clínica devolve o registro já gravado,
  sem duplicar; um id que já existe em outra clínica é recusado. Vale para atendimento
  e recebimento (inclusive o do "recebido agora").
- **Edição concorrente:** atendimentos, recebimentos e pacientes têm `version`. A
  edição envia a versão que a tela carregou e o `UPDATE` só acontece `WHERE version =
  ?`; se outra tela gravou antes, o caso de uso responde `DomainError("conflict")`:
  "Este registro foi alterado em outra tela. Recarregue para ver a versão atual."
  (`assertSameVersion`, `assertSaved`).
- **Editar recebimento:** data, valor, forma de pagamento e observações. Ele não muda
  de atendimento: exclua e registre no atendimento certo.
- **Excluir recebimento:** sempre permitido; o saldo do atendimento volta a subir.
- **Excluir atendimento:** só sem recebimentos, notas fiscais, retornos ou anotação clínica; caso
  contrário a mensagem pede para excluí-los antes (`deleteAppointment`).
- **Listas:** o mês da lista de atendimentos é o da data do atendimento, e o "recebido"
  dela soma tudo que já entrou desses atendimentos, em qualquer mês (igual ao "em
  aberto" do resumo). O mês da lista de recebimentos é o da data do recebimento
  (igual ao "recebido" do resumo). "Atendimentos em aberto" são os que têm valor maior
  que o recebido, de qualquer mês, do mais antigo ao mais novo (`listOpenAppointments`: o
  banco filtra e corta; `total` cobre todos). Os totais das listas saem de
  `core/domain/totals.ts`, somando recebimento a recebimento (o arredondamento é por
  recebimento), e a lista de recebimentos traz o total por forma de pagamento.
- **Hoje:** vem de `context.today` (fuso da clínica), lido uma vez por requisição.
- **Tudo ou nada:** criar, editar e excluir atendimento e registrar, editar e excluir
  recebimento rodam em uma transação (`repos.transaction`). Se algo falhar no meio,
  nada fica gravado, e o saldo devolvido é sempre o do que foi gravado.
- **No banco também:** além das conferências dos casos de uso, o banco recusa valor
  negativo, percentual fora de 0–100%, atendimento sem paciente,
  recebimento sem origem ou com duas (atendimento e pagador), recebimento de atendimento
  sem data, outra receita sem data e sem previsão, vínculo com registro de outra clínica e a
  exclusão de atendimento que tenha recebimentos, notas fiscais ou retornos.

## Outras receitas — `core/use-cases/other-revenues.ts`

- Ficam na tabela `receipts`, com `payer_id` e `description` no lugar de `appointment_id`.
  O pagador é um cadastro; o formulário também aceita o nome de um novo, criado na
  mesma transação (nome repetido é recusado).
- **A receber:** sem `date`, com `expected_date` obrigatória. Não entra em Recebido,
  imposto, comissão, lucro nem em saldo ou total do fluxo de caixa (que a mostra à
  parte, em "A receber"): `list` e
  `listForStatement` só devolvem o que chegou, e o que falta chegar tem consulta e tipo
  próprios (`listExpectedRevenue`: atrasados primeiro, com o total). **Atrasada** é a
  prevista para antes de hoje.
- **Termos:** parceiro e % de comissão são congelados no registro, como em um
  atendimento. Podem mudar enquanto está a receber; depois de recebida, não. "Com nota
  fiscal" pode mudar sempre, salvo desmarcar com nota já registrada.
- **Receber** (`receiveOtherRevenue`): dia, valor e forma de pagamento. Um valor menor
  que o previsto oferece manter o resto a receber (ligado por padrão): cria um segundo
  registro com o mesmo pagador, descrição, previsão e termos. Desligado, o resto some. Se as notas já
  cobrem o valor todo, o resto nasce sem nota a emitir. Se passam do recebido sem cobrir
  tudo, o resto aparece inteiro em "Notas a emitir" e a tela avisa quanto dele já tem nota
  (`restInvoicedCents`).
- **Desfazer** (`undoOtherRevenue`) volta para a receber com o valor recebido e a
  previsão original (ou o dia do recebimento, se nunca houve previsão). O resto que
  tenha sido separado continua como está.
- Criar é idempotente pelo `id` da tela; editar, receber, desfazer e excluir enviam
  `version`.
- **Conversão dos contratos** (migration `0008_other_revenue`): cada recebimento de
  contrato virou uma outra receita com a mesma data, valor e termos; o saldo que
  faltava virou uma a receber, prevista para a data do contrato; as horas foram para a
  descrição (junto do procedimento, quando havia os dois). Contrato sem valor, com material, retorno ou anotação clínica interrompe a migração,
  só com contagens na mensagem.

## Notas fiscais — `core/domain/invoice.ts`, `core/use-cases/invoices.ts`

- Uma **nota** (`invoices`) tem data de emissão, valor, número opcional e **uma** origem:
  um atendimento ou uma outra receita, recebida ou a receber. Guarda a própria
  alíquota: a sugerida é a da clínica no dia do registro, e a tela deixa trocar (nota de um
  mês que tinha outra). Mudar a da clínica depois não muda as notas existentes.
- **Faturamento** do mês = soma das notas emitidas nele. **Imposto** = valor × alíquota,
  arredondado em cada nota. Nenhum dos dois depende de quando o dinheiro entrou.
- "Emitida hoje" envia o que faltava na tela (`seenMissingCents`): se outra pessoa ou outro
  toque já registrou, é recusada em vez de duplicar.
- A data não pode ser depois de hoje (na edição, só é conferida se mudou). Pode haver várias notas da mesma origem
  (parcelas), e a soma pode passar do valor: a tela avisa, nada é recusado. No formulário,
  nota acima do valor ou com data a mais de 1 ano pede "Salvar mesmo assim".
- **"Com nota fiscal"** (`hasInvoice`) no atendimento ou na outra receita quer dizer "deve
  ter nota". **A emitir** (`listPendingInvoices`) é o que está marcado e cujas notas
  somam menos que o valor: atendimentos até hoje e toda outra receita, do mais antigo ao
  mais novo, com o que falta (`missingInvoiceCents`). A data da outra receita é a do
  recebimento ou, enquanto não recebida, a prevista (`isExpected`, "Previsto para …"); a de
  um atendimento nunca é prevista, porque ele só entra na lista no seu dia.
- A nota pode ser gravada junto com a origem (`invoice` na criação ou edição), na mesma
  transação. Desmarcar "Com nota fiscal" ou excluir a origem é recusado enquanto ela
  tiver nota. Mudar o valor da origem nunca muda a nota.
- Excluir aqui não cancela a nota na prefeitura; o app só registra notas, não as emite.
- **Registros antigos** (migration `0009_invoices`): cada recebimento marcado com nota
  ganhou uma, com a data, o valor e a alíquota dele. O imposto e o lucro dos meses
  passados não mudaram; o Faturamento deles é uma aproximação (a data real de emissão
  não era guardada). Um atendimento desmarcado depois de receber com nota continua
  desmarcado, com a nota; marcar de novo não sugere outra.

## Previsto (por atendimento) — `forecast`

| Campo | Regra |
|---|---|
| Imposto | valor × alíquota, só se tem nota fiscal |
| Comissão | valor **bruto** × % de comissão |
| Repasse | comissão + material |
| Lucro previsto | valor − imposto − repasse |

## Situação do atendimento — `settlement`

- recebido = soma dos recebimentos; **em aberto** = valor − recebido, nunca negativo;
  **pago a mais** = recebido − valor, quando passa (`openCents`, `overpaidCents`);
- **Em aberto**: recebido ≤ 0; **Pago**: nada em aberto; **Parcial**: o restante;
- "Em aberto" de qualquer total soma só saldos positivos: um atendimento pago a mais
  não reduz o que os outros devem. As telas mostram "pago a mais R$ X" à parte. O
  saldo com sinal de um atendimento sai de `nettedBalanceCents`.

## Realizado (por recebimento, regime de caixa) — `receiptCommissionCents`

Comissão = recebido × % de comissão congelado no recebimento, arredondada em cada um.
O recebimento não tem imposto nem lucro próprios: o imposto é das notas e o lucro, do mês.

## Resumo mensal — `monthlySummary`

| Coluna | Data de referência | Regra |
|---|---|---|
| Faturamento (`invoicedCents`) | emissão da nota | soma das notas fiscais |
| Imposto (`taxCents`) | emissão da nota | soma do imposto das mesmas notas |
| Valor dos atendimentos (`billedCents`) | data do atendimento | soma dos valores, recebidos ou não |
| Em aberto | data do atendimento | soma dos saldos positivos (valor − tudo que já foi recebido) |
| Pago a mais | data do atendimento | soma do que passou do valor (`overpaidCents`) |
| Nº de atendimentos | data do atendimento | contagem |
| Material repassado | data do atendimento | soma do material |
| Recebido | data do recebimento | soma dos recebimentos |
| Repasse por parceiro | mista | comissões dos recebimentos do mês (parceiro e % do recebimento) + material dos atendimentos do mês (`partnerTransfers`, ver "Repasse por parceiro") |
| Repasse sem parceiro | data do atendimento | material de atendimentos sem parceiro: sai do lucro e não vai para ninguém |
| Repasse total | — | soma dos repasses, inclusive a linha sem parceiro = comissões + material |
| Lucro antes das despesas | — | recebido − imposto − comissões − material |
| Despesas | vencimento | despesas que **vencem** no mês, pagas ou não, só de grupos "entra no resultado" (`resultExpensesIn`; ver "Despesas") |
| Lucro líquido | — | lucro antes das despesas − despesas |

O material entra inteiro no mês do atendimento, sem parcelamento.

A coluna **Comissões** (`commissionCents`) soma a comissão de todos os recebimentos do
mês. Vale sempre: lucro líquido = recebido − imposto − comissões − material −
despesas.

Casos de uso (`core/use-cases/summaries.ts`):

- `getMonthlySummary`: um mês (sem mês informado, o mês atual da clínica — é o da
  tela inicial). O lucro líquido já desconta as despesas do mês.
- `getYearlyStatement`: o ano do Resumo (sem ano informado, o ano atual): os doze
  meses (`monthlySummaries`), a linha de totais e as colunas de repasse (as linhas
  de `transferRows` sobre o total do ano, mais "Repasse sem parceiro" quando houver).
  O ano é lido em um número fixo de consultas enxutas (`readPeriodRecords`:
  atendimentos do ano com o recebido de cada um, recebimentos do ano, notas emitidas no ano — sem os nomes
  de paciente, pagador, procedimento e forma de pagamento —, despesas que vencem no ano,
  parceiros) e distribuído pelos meses na aplicação: a comissão é
  arredondada por recebimento e o imposto por nota, então não dá para somar no banco.
- **Previsão e total do ano** (`isForecastMonth`, `realizedTotals`): mês depois do
  mês atual da clínica é **previsão** (`StatementMonth.forecast`) — as despesas que
  vencem nele já contam, o resto ainda vai acontecer. A linha de totais soma **só os meses
  até o atual** (`totalsThrough` diz até qual), coluna por coluna, inclusive repasse
  por parceiro e em aberto (`sumSummaries`). Ano passado: os doze meses. Ano que
  ainda não começou: tudo previsão e **nenhum total** (`totals: null`). O detalhe de
  um mês futuro também vem marcado (`MonthStatement.forecast`). `missingRecurring` diz,
  no ano e no mês, se faltam despesas recorrentes por gerar.
- `getMonthStatement`: o detalhe do mês — o mesmo resumo e mais: recebido por
  origem (`receivedBySource`: atendimentos e outras receitas, pela data do
  pagamento), quantas notas (`invoiceCount`), valor dos atendimentos por procedimento (`billedByProcedure`; atendimentos sem
  procedimento ficam em "Sem procedimento"), recebido por forma de pagamento (`totalsByMethod`), repasse
  por parceiro (`transfers`, as linhas de `transferRows`) e as despesas do mês por
  categoria (`expensesByCategory`: só grupos "entra no resultado", da maior para a menor).
- `getYearlySummary` (só os doze meses) continua disponível.

O lucro líquido e a contagem de atendimentos do Início, a tabela do ano e o detalhe do mês
usam a mesma função (`monthlySummary`) sobre os mesmos dados: os números são iguais ao
centavo.

Recebimento de um ano para atendimento de outro: o atendimento conta (valor, em
aberto já descontando tudo que foi recebido, material) no ano da sua data; o dinheiro
e a comissão contam no ano do recebimento; o faturamento e o imposto, no da nota. `statements.test.ts` fixa o caso
(atendimento de dezembro pago em janeiro).

Meses aceitos em endereços e filtros: de 2000-01 a 2099-12 (`isKnownMonth`,
`FIRST_MONTH`/`LAST_MONTH` em `core/domain/dates.ts`; `knownMonth` nos casos de uso).
Fora disso, o detalhe do mês responde "não encontrado" e os filtros voltam ao mês
atual. O ano de um mês sai de `yearOf`.

## Repasse por parceiro — `partnerTransfers`, `transferRows` (`core/domain/transfers.ts`)

Uma única implementação para o Resumo (mês e ano) e para o Relatório do parceiro:

- **Comissão**: de cada recebimento do mês, para o parceiro **congelado no
  recebimento**, valor × % do recebimento (`commissionOf`, arredondado por
  recebimento). Recebimento a 0% também abre a linha do parceiro.
- **Material**: de cada atendimento do mês com material, para o parceiro **atual** do
  atendimento.
- **Sem parceiro** (`partnerId: null`): material de atendimento sem parceiro. É
  permitido (a planilha de 2026 pode ter linhas assim), sai do lucro e não entra no
  relatório de ninguém; por isso aparece como linha própria no detalhe do mês, na
  tabela do ano e na visão geral do relatório, só quando tem valor. O formulário de
  atendimento avisa quando há material e nenhum parceiro (`materialWithoutPartner`).
- Vale sempre: soma das linhas (`transferTotal`) = comissões + material do mês.
- **Quem aparece** (`transferRows`, a mesma regra nas duas telas): o parceiro que
  tem linha no mês (qualquer comissão ou material, mesmo somando zero) **ou** está
  ativo; a linha sem parceiro vem por último. Inativo sem movimento não aparece.
- `transfers.test.ts` e `partner-reports.test.ts` conferem, em um mês com troca de
  parceiro, parceiro inativo, recebimento a 0%, material e a linha sem parceiro, que
  cada linha da visão geral é igual à do resumo e que os totais batem.

### Pagamento do repasse — `core/domain/transfer-payment.ts`, `core/use-cases/transfer-payments.ts`

O que se deve é sempre calculado; o que se guarda (`transfer_payments`) é **um
pagamento por parceiro e mês**: data e valor pago. O total não é guardado: por isso uma
mudança posterior do mês aparece como diferença.

- **Vencimento** (`transferDueDate`): dia do mês seguinte escolhido em Configurações →
  Clínica (`transferDueDay`, 1 a 31, padrão 10); em mês mais curto, o último dia. Mudar
  o dia muda o vencimento do que não foi pago, inclusive de meses passados.
- **Situação** (`transferSettlement`): **A pagar** (até o dia do vencimento, inclusive),
  **Vencido há N dias**, **Pago** (valor igual ao total), **Pago a menos** e **Pago a
  mais**. Mês sem nada a repassar e sem pagamento não tem situação. "Sem parceiro" não
  vai para ninguém e nunca tem pagamento.
- **Total que muda depois:** a tela diz a diferença ("Faltam R$ …", "São R$ … a mais"),
  e ela é corrigida no valor **desse mesmo pagamento**, com a mesma data
  (`updateTransferPayment`). O app não sabe se o total mudou ou se o valor foi
  digitado assim, e por isso não diz a causa.
- **Registrar** (`registerTransferPayment`): só com total maior que zero; valor maior
  que zero; data de 2000 até hoje. Pode ser antes de o mês acabar (a tela avisa que o
  total pode mudar). `id` do formulário: repetir não duplica; um segundo pagamento do
  mesmo parceiro e mês é conflito, no caso de uso e no banco. **Alterar** e **desfazer**
  (`undoTransferPayment`, apaga) exigem a `version` lida.
- Resumo, lucro e comissões não olham pagamento nenhum: seguem iguais.
- **Falta pagar** (visão geral) = o total dos não pagos + o que falta dos pagos a menos.
  O pago a mais de um parceiro não abate o que falta de outro.

**Repasses de antes do controle** (`markPastTransfersPaid`, `core/use-cases/past-transfers.ts`):
ao subir (`scripts/migrate.ts`), cada clínica tem marcados como pagos, **no vencimento e
pelo total calculado do mês**, todos os repasses com vencimento até hoje (no fuso dela).
Uma vez só: a marca `clinics.past_transfers_marked` é gravada na mesma transação. Quem
decide é a marca, não a falta de pagamentos: subir de novo não refaz o que alguém desfez
ou alterou, nem marca o que venceu depois. Clínica nova já nasce com a marca.

## Despesas — `core/domain/expense.ts`, `core/use-cases/expenses.ts`

Fase 11: substituem os "custos fixos" que vieram da planilha (item com valor padrão,
período e valor digitado por mês). Agora cada saída é um registro, como em contas a
pagar.

- **Campos:** descrição (até 120), categoria do plano de contas (obrigatória, ativa),
  valor em centavos, vencimento, "pago em" (vazio = a pagar) e observações.
- **Valor zero** é recusado em despesa **nova**, avulsa ou recorrente
  (`newExpenseAmount`). As gravadas com zero antes dessa regra continuam editáveis e
  pagáveis, com ou sem outro valor, e editar **um** mês para zero é aceito
  (`expenseAmount`). "Este e os seguintes" recusa zero, a não ser que a recorrência já
  fosse de zero (`assertSeriesAmount`); essa continua editável e "Gerar até" a estende.
- **Situação** (`expenseStatus`): paga (tem "pago em"); vencida (a pagar, vencimento
  antes de hoje); a pagar. "Pago em" fica entre 01/01/2000 e hoje.
- **Criar** (`createExpense`): idempotente pelo id do formulário; pode nascer paga.
- **Pagar** (`payExpense`, com `version`): data (padrão hoje) e **valor pago**; com
  juros ou desconto, o valor da despesa passa a ser o pago. **Desfazer pagamento**
  (`unpayExpense`) volta a "a pagar", com o valor que foi pago (a tela avisa).
- **Editar** (`updateExpense`, com `version`) e **excluir** (`deleteExpense`). Excluir
  uma paga muda o caixa do mês em que foi paga (a tela avisa).
- **Lista do mês** (`listExpenses`): despesas que vencem no mês, por vencimento, com
  totais (pagas, a pagar e quanto é "só no caixa", `cashOnlyCents`: o total menos isso
  é o "(−) Despesas" do Resumo do mês) e as **vencidas de outros meses** (quantas, quanto, a mais
  antiga), que a tela avisa no topo.

### Recorrência — `core/domain/expense-series.ts`, `core/use-cases/expense-series.ts`

- **Criar** (`createExpenseSeries`): descrição, categoria, valor, **dia do
  vencimento** (1–31; em mês mais curto, o último dia: `dueDateIn`), primeiro mês e
  último mês opcional. Gera **uma despesa por mês** até o último mês ou, sem ele, até
  **dezembro do ano seguinte** ao atual (`seriesHorizon`); a primeira pode nascer paga.
  Cada despesa gerada é editável sozinha ("só este mês" é `updateExpense`).
- **"Este e os seguintes"** (`updateExpenseSeries`, a partir de `fromMonth`): muda a
  recorrência e as despesas **ainda não pagas** daquele mês em diante (descrição,
  categoria, valor e dia). As pagas não mudam. Se o vencimento não foi mexido, vale o
  dia da recorrência (uma de dia 31 mostra 30/04 em abril e continua no dia 31,
  `seriesDueDay`).
- **Encerrar** (`endExpenseSeries`, a partir de um mês posterior ao primeiro): o
  último mês passa a ser o anterior, e as **não pagas** daquele mês em diante são
  excluídas; as pagas ficam. Recorrência já encerrada não é estendida. O que sai é
  decidido por uma função só, `seriesEnding`, usada na contagem que a tela mostra antes
  (`listOpenExpensesOfSeries`) e na exclusão: total, vencidas e **diferentes da
  recorrência atual** em descrição, categoria, valor, vencimento ou observações (mudadas
  sozinhas ou deixadas de fora de um "este e os seguintes": não dá para distinguir). A tela manda os números que mostrou (`seen`); se já não são
  esses, nada é excluído e ela mostra os de agora.
- **Gerar até** (`extendExpenseSeries`): gera os meses que faltam até um mês (no máximo
  o mês anterior ao da data mais distante que um registro aceita, `latestExtendMonth`:
  toda despesa gerada continua editável) das recorrências que ainda não chegaram lá; mês já gerado, ou
  excluído de propósito, não volta. É um botão do fluxo de caixa e do Resumo (ano e
  mês): nada é gravado ao abrir uma tela.
- **O que falta gerar** (`missingRecurring`): num ano ou mês em que alguma recorrência
  ainda ativa não foi gerada, a tela avisa. `extendTo` é até onde o botão vai: dezembro
  daquele ano ou, se passa do limite, o último mês permitido (em 15/03/2027, fevereiro
  de 2032); nulo quando gerar não acrescentaria nada ao período. `limit` vem preenchido
  só quando alguma recorrência ainda tem mês do período depois do limite: esses
  continuarão faltando.

### Plano de contas — `core/domain/chart-of-accounts.ts`, `core/use-cases/expense-categories.ts`

Dois níveis: **grupo → categoria**, cadastrados por clínica (desativados, nunca
excluídos; nomes únicos por clínica ignorando maiúsculas e acentos). O grupo tem um
**tipo**: "entra no resultado" (`result`, desconta do lucro do Resumo) ou "só no
caixa" (`cash_only`: guia de imposto paga à mão, que o Resumo já calcula sobre as
notas; equipamentos; distribuição de lucros). Toda clínica nasce com o plano
padrão (`DEFAULT_CHART`, genérico) e pode mudá-lo; categoria pode trocar de grupo.

### Fluxo de caixa (DFC) — `core/domain/cash-flow.ts`, `core/use-cases/cash-flow.ts`

O Resumo é o **resultado** do mês (despesa pelo vencimento); o fluxo de caixa é o
**dinheiro** do mês. Por ano, mês a mês:

- **Entradas:** recebimentos pela data, abertos por forma de pagamento.
- **Saídas:** "Repasses a parceiros" (`transferCells`; ver "Pagamento do repasse"):
  o repasse **com pagamento registrado** conta no mês da **data do pagamento**, pelo
  **valor pago** ("Pagos no mês, pela data do pagamento"); o **sem pagamento** fica no
  mês em que está no Resumo (comissões pela data do recebimento + material pela data
  do atendimento, "… sem pagamento registrado"), mesmo que ainda não tenha sido pago. O material de
  atendimento sem parceiro tem linha própria ("Material sem parceiro"), no mês do
  atendimento: não vai para ninguém e nunca terá pagamento. Mais as despesas por grupo e categoria,
  assim: despesa paga conta no mês do
  **pagamento**; despesa a pagar que vence **depois** do mês atual conta no mês do
  vencimento (previsão); a pagar que vence até o mês atual não conta (o dinheiro não
  saiu) e aparece em "Ainda a pagar" (`expenseCells`).
- **Pago a menos no fluxo de caixa:** só o que foi pago sai do saldo. O que falta não
  saiu do caixa: aparece em "Ainda a pagar (não entra no saldo)", no mês em que o
  repasse vence, até o pagamento ser corrigido. Corrigido, passa a contar no mês da
  data do pagamento e some dali. Nunca está nos dois lugares. **Pago a mais:** conta o
  valor pago inteiro.
- **Virada de ano:** o repasse de dezembro pago em janeiro sai do ano que acabou e
  conta em janeiro do seguinte; por isso o ano lê também o dezembro anterior, e o que
  falta de um dezembro pago a menos aparece em janeiro (a tela do ano que acabou avisa quanto é e
  para onde vai: `missingNextYearCents`, `nextYearNote`). Pago pelo total, o saldo dos dois anos juntos
  não muda.
- **Saldo do mês** = entradas − saídas, e o **acumulado no ano**.
- **Imposto das notas do mês anterior**: o que vence no mês (janeiro lê dezembro).
  Referência, não soma (a guia paga é lançada como despesa do grupo Impostos).
- **A receber** (`receivableCells`): as cobranças em aberto (o que falta de cada
  atendimento e as outras receitas a receber, as mesmas de "Cobranças em aberto" no
  Início). É **só referência**: fora das entradas, do saldo, do acumulado e de todo
  total. O mês de cada uma vem da data que o app tem, a do atendimento ou a prevista da
  outra receita: data em mês **futuro**, naquele mês; data no mês atual ou **antes**
  dele (o atendimento já feito e ainda não pago, a receita atrasada), no **mês atual**,
  porque o dinheiro que não entrou não pode mais entrar num mês passado. Ano passado
  não mostra nada; o que é de outro ano aparece no ano dele.
- Mês depois do atual é previsão, e o total de um ano com meses futuros os inclui (a
  tela diz "com previsão"). Recorrências que faltam: `missingRecurring`, acima.

### Migração dos custos fixos — `core/domain/fixed-cost-conversion.ts`, `core/use-cases/expense-migration.ts`

Temporária (sai na 11c, com as tabelas `fixed_costs`). Ao subir (`scripts/migrate.ts`),
cada clínica ganha o plano padrão e, se tem custos fixos e nenhuma despesa, eles viram
despesas numa transação (`migrateClinicToExpenses`):

- cada mês em que o custo contava (`fixedCostCell` > 0) vira uma despesa de mesmo
  valor, com **vencimento no último dia do mês**; meses **antes do atual** saem
  **pagos no vencimento**; do mês atual em diante, a pagar; zero não vira despesa;
- custo com valor padrão que ainda conta agora ou depois vira **recorrência** (dia 31,
  do primeiro mês ao último), e as despesas dele ficam ligadas a ela; valor digitado
  vira a despesa daquele mês com outro valor;
- categoria de texto vira categoria do plano: a de mesmo nome que já existe num grupo
  "entra no resultado", ou uma nova no grupo "Custos fixos (migrados)". Nome de uma
  categoria "só no caixa" (ex.: "Equipamentos") vira "<nome> (custo fixo)": o custo
  fixo descontava do lucro e continua descontando. Sem categoria, "Outras despesas";
- custo sem primeiro mês começa no mês mais antigo que os custos da clínica conhecem
  (um primeiro mês ou um valor digitado), e nunca depois de janeiro do ano atual: a
  conversão lê o início dos dados, não só do relógio, e rodar em janeiro não apaga o
  ano anterior.

Resultado: o total de despesas de cada mês no Resumo é **igual** ao dos custos fixos
antes da migração. `verifyExpenseMigration` (`mise run expenses:verify -- --clinic
<slug>`) confere mês a mês no banco real e diz só "igual" ou "diferente".

## Início — `core/domain/home.ts`, `core/use-cases/home.ts`

- **Próximos atendimentos** (`listUpcomingVisits`): retornos abertos com data de hoje até
  hoje + `followUpAlertDays`, mais atendimentos com data de amanhã até o mesmo dia
  (`upcomingWindow`; o de hoje está sendo registrado, não esperado). Com antecedência 0,
  só os retornos de hoje.
- O mesmo paciente no mesmo dia conta uma vez (`mergeUpcoming`): fica o atendimento,
  com o WhatsApp e o responsável que o retorno trazia; entre dois retornos, o agendado.
  Ordem: data, depois nome.
- Paciente desativado com retorno ou atendimento nesse prazo continua na lista, com
  "Inativo" (`patientActive`).
- **Homônimos no Início** (`haveHomonym`): nomes iguais sem contar acento nem maiúscula,
  entre as linhas à vista de uma mesma lista, ganham `patientHint` (responsável, senão
  nascimento). Só conta quando são pacientes diferentes: o mesmo em duas
  linhas não ganha nada.
- **Cobranças em aberto** (`chargeTotals`): saldos dos atendimentos de qualquer mês,
  inclusive futuros, mais as outras receitas a receber. Início e "Em aberto" usam esta
  mesma função.
- **Atrasada** é só a outra receita cuja data prevista passou. Atendimento não tem
  vencimento: mostra "Desde" (passado), "Para hoje" ou "Para" (futuro), nunca atrasado.
- Ordem das cobranças (`orderCharges`): atrasadas primeiro, depois por data.
- **Clínica nova** (`isNew`): nenhum atendimento, nenhum retorno e nenhuma outra receita,
  de qualquer data e situação (um valor já recebido ou um retorno atrasado contam). Só é
  consultado quando as duas listas estão vazias.

## Retornos — `urgency`, `openUrgency`, `groupByUrgency`, `core/use-cases/follow-ups.ts`

Status: Não agendado, Agendado, Compareceu, Desistiu. Os dois primeiros são "abertos".
"Data prevista" é quando o paciente deve voltar; "Agendado" diz que a consulta já foi
marcada com o responsável.

- **Atrasado**: aberto e data prevista anterior a hoje (no dia previsto ainda não).
- **Sem data**: aberto e sem data prevista.
- **Próximo**: aberto e data de hoje até hoje + antecedência de alerta da clínica
  (`followUpAlertDays`, padrão 15 dias), inclusive.
- **Mais adiante**: aberto e data depois dessa janela.
- **Concluído**: Compareceu ou Desistiu; a data prevista deixa de importar e não há
  contagem de dias (`daysRemaining` é `null`).
- **Dia do encerramento** (`closedOn`, `closedOnAfter`): o "hoje" da clínica quando a
  situação passa a Compareceu ou Desistiu (também ao trocar uma pela outra e ao desativar o
  paciente fechando os retornos); apagado ao reabrir ou em "Desfazer"; editar só as
  observações não o muda. Os encerrados antes da fase 15.5 não têm esse dia, e nada o
  inventa. Concluídos: os com dia primeiro, do mais novo ao mais antigo; depois os sem dia,
  pelo alterado por último.
- Dias restantes = data prevista − hoje; negativo quando atrasado (`daysRemaining`,
  texto em `dueText`).
- As abas da tela e suas contagens saem de `listFollowUps` (`groupByUrgency` sobre os
  abertos + contagem dos concluídos); o Início e "Próximos
  atendimentos" usam `listUpcomingVisits` (ver "Início"); o selo do menu usa
  `countOverdueFollowUps` (a mesma regra de "atrasado", contada no banco). Testes
  conferem que as leituras batem.
  `followUpPanel` (contagem por status) continua no domínio, sem tela.
- "Hoje" vem de `context.today` (fuso da clínica).

Criar (`createFollowUp`):

- a partir de um atendimento (`appointmentId`: o paciente é o dele) ou direto para um paciente (`patientId`); paciente e atendimento são
  buscados com a clínica;
- **paciente inativo é recusado** em retorno novo (os retornos que ele já tem
  continuam podendo ser editados, concluídos e excluídos);
- começa aberto: "Não agendado" por padrão, ou "Agendado";
- **"Agendado" exige data prevista** (ao criar e ao editar); a data é opcional nos
  demais casos e fica entre 01/01/2000 e hoje + 5 anos (`assertRecordDate`); ao
  editar, uma data que não mudou não é conferida de novo;
- idempotente pelo `id` enviado pela tela: repetir devolve o mesmo retorno; id de
  outra clínica é recusado.

Editar (`updateFollowUp`) muda data prevista, status e observações, com a `version`
lida (conflito → "Este registro foi alterado em outra tela"); paciente e atendimento de
origem não mudam. Excluir (`deleteFollowUp`) é sempre permitido e libera a exclusão do
atendimento e do paciente. Criar, editar e excluir rodam em transação.

- **Próximo retorno:** ao marcar "Compareceu" a tela oferece um novo retorno para o
  mesmo paciente, sem atendimento de origem, com data em hoje + 6 meses
  (`DEFAULT_NEXT_VISIT_MONTHS`) e atalhos de 3, 4 e 6 meses (`NEXT_VISIT_MONTHS`,
  `dueDateAfter`: mesmo dia N meses depois, ou o último dia do mês quando ele não
  existe). Nada é criado sem a pessoa confirmar. **Paciente inativo não recebe a
  oferta** (`nextVisitOffer`): o retorno novo seria recusado. As listas marcam o
  paciente inativo (`patientActive`).
- **Mudança com um toque** (`useQuickStatus`): a lista troca o status sem abrir
  diálogo, uma linha por vez (os botões daquela linha esperam o salvamento; as outras
  linhas continuam livres), e o aviso traz "Desfazer", que grava o status anterior.
- **Homônimos**: cada retorno leva uma segunda linha para distinguir pacientes de
  mesmo nome (`patientHint`: responsável, senão nascimento), também no nome
  acessível de editar e excluir.
- **Desativar paciente com retornos em aberto** (`setPatientActive`): a tela diz
  quantos são (`openFollowUps`) e oferece fechá-los como "Desistiu"
  (`closeFollowUps`, desligado por padrão: os retornos continuam abertos e aparecem
  marcados como de paciente inativo).
- **WhatsApp** (`whatsAppUrl`, `core/domain/whatsapp.ts`): `https://wa.me/<dígitos>`;
  número guardado com 10 ou 11 dígitos recebe o 55 na frente, com 12 ou 13 já tem
  código de país. O link nunca leva texto preenchido (nenhum dado de paciente em
  endereço). Sem telefone, não há link; **telefone fixo também não** (só celular
  brasileiro, com o 9 depois do DDD, tem WhatsApp).

## Relatório do parceiro — `partnerReport`, `getPartnerReport`

Para um parceiro e um mês (`core/domain/partner-report.ts`; casos de uso em
`core/use-cases/partner-reports.ts`):

1. **Comissões:** uma linha por recebimento **do mês** (data do recebimento) cujo
   parceiro **congelado no recebimento** é este. A comissão é o valor recebido × o %
   do recebimento, arredondada ao centavo em cada linha. Consequências:
   - trocar o parceiro do atendimento depois não tira o recebimento antigo do relatório
     do parceiro antigo; só os próximos recebimentos vão para o novo;
   - recebimento de atendimento de outro mês entra no mês em que o dinheiro entrou;
   - pago a mais também gera comissão: ela é sobre o que foi recebido.
2. **Material:** uma linha por atendimento **do mês** (data do atendimento) com material
   maior que zero cujo parceiro **atual** é este. Entra inteiro, pago ou não.
3. **Total a receber** = soma das comissões + soma do material. É o mesmo número do
   "repasse" daquele parceiro no resumo mensal: os dois saem de `partnerTransfers`
   (ver "Repasse por parceiro"); o relatório só acrescenta o detalhe de cada linha.

- O parceiro é buscado dentro da clínica; id de outra clínica responde "não
  encontrado". Parceiro **inativo** continua tendo relatório.
- Cada linha mostra o paciente (ou o pagador da outra receita), o procedimento (ou
  a descrição) e a origem (`appointmentOrigin`: "Atendimento de …" ou "Outra receita"). Com `hidePatientNames`, o paciente vira iniciais (`nameInitials`:
  "Paciente Teste" → "P. T."); o pagador mantém o nome.
- `listPartnerTransfers` dá a visão geral do mês: as linhas de `transferRows` (ativos,
  com zero se for o caso; inativos com movimento; "Sem parceiro" quando há material
  sem parceiro) e os totais de comissão, material e repasse, iguais aos do Resumo.
- **Nomes dos pacientes**: nomes completos por padrão; a escolha "ocultar nomes" é
  lembrada por aparelho, clínica e usuário (`readReportChoices`), como as escolhas do
  atendimento. O endereço só leva `names=initials` junto com um parceiro: na visão
  geral ele some.
- **Compartilhar** envia um resumo sem nenhum paciente (`reportShareText`: parceiro,
  mês, comissões, material e total) pela folha de compartilhamento do aparelho ou,
  sem ela, copia o texto.
- "Gerado em" é `context.today` (fuso da clínica).
- O relatório é sempre recalculado; só o pagamento é guardado (ver "Pagamento do
  repasse"), e o papel diz se o repasse foi pago, quando e quanto.

## Dinheiro e arredondamento

- Dinheiro é sempre inteiro em **centavos**; percentuais são inteiros em **pontos-base**
  (40% = 4000).
- A comissão é arredondada ao centavo em cada recebimento, e o imposto em cada nota.
- **Valor digitado** (`parseBRL`): com vírgula, os pontos são separadores de milhar
  (`1.234,56`). Sem vírgula, um ponto seguido de **exatamente três dígitos** também é
  milhar: `1.234` vale R$ 1.234,00 e `12.345.678` vale R$ 12.345.678,00 (é como se
  digita no Brasil). Qualquer outro ponto é a casa decimal: `12.5` vale R$ 12,50 e
  `1234.56` vale R$ 1.234,56. `1.2345`, `0.500` e `1,234` são recusados.

## Diferenças intencionais em relação à planilha

- Não existem IDs visíveis; recebimentos e retornos são criados a partir do atendimento
  ou do paciente.
- Paciente é um cadastro (dados pessoais, endereço, responsáveis, observações).
- Percentuais congelados no atendimento e, para o realizado, em cada recebimento (a
  planilha recalculava o histórico).
- "Em aberto" não desconta o que foi pago a mais em outros atendimentos (a planilha
  somava saldos negativos).
- O que um pagador paga fora de atendimento é um recebimento próprio (outra receita).

## Cadastros — `core/use-cases/{partners,procedures,payment-methods,named-items,payers,patients,clinic-settings}.ts`

- **Sem exclusão.** Parceiro, procedimento, forma de pagamento e pagador são
  desativados (`active = false`): somem das listas de escolha (`activeOnly`) e
  continuam nos atendimentos, relatórios e na tela de cadastro, com o selo "Inativo".
- **Nome único por clínica** para parceiro, procedimento, forma de pagamento e pagador,
  ignorando maiúsculas, acentos e pontuação (`searchKey`). Clínicas diferentes podem
  repetir nomes. Quem garante é o banco: a forma normalizada fica na coluna `name_key`,
  com índice único por clínica, e o repositório devolve "Já existe … com esse nome."
  quando o nome está em uso (inclusive se dois cadastros chegarem ao mesmo tempo).
- **Ordem por nome:** listas "por nome" seguem a forma normalizada (acentos e
  maiúsculas não mudam a ordem: "Ágata" vem antes de "Bruno"); usuários e clínicas são
  ordenados com `compareNames` (pt-BR).
- **Procedimentos e formas de pagamento** têm as mesmas regras e uma implementação só
  (`core/use-cases/named-items.ts`). Aparecem em ordem alfabética nas listas
  de escolha, nos filtros e em Configurações ("Forma não informada" por último); os quadros de
  totais seguem do maior valor para o menor.
- **Preço padrão do procedimento** (`defaultAmountCents`): opcional, em centavos, maior que
  zero. É só uma sugestão da tela (`amountForProcedure`, `-appointment-draft.ts`): entra no
  valor vazio de um atendimento e nunca substitui o que foi digitado nem o valor de um
  atendimento salvo. O preço que o app pôs e ninguém tocou pertence ao procedimento: ao
  trocar de procedimento, dá lugar ao preço do novo ou, se ele não tem, ao campo vazio.
  Mudar o preço não altera atendimentos existentes.
- **Situação da nota de um atendimento** (`invoiceState`): sem nota; a emitir, enquanto as
  notas não cobrem o valor (também quando só uma parte foi emitida ou a data é futura);
  emitida. "Notas a emitir" e o número do menu contam só os de data até hoje.
- **Percentuais** (alíquota de nota fiscal e comissão): de 0% a 100%, até duas casas
  decimais, guardados em pontos-base (`rateBps`). Mudar a alíquota ou a comissão não
  altera atendimentos existentes (ver "Valores congelados no atendimento").
- **Antecedência do alerta de retorno:** inteiro de 0 a 365 dias. Vale para os retornos
  próximos e para os atendimentos de "Próximos atendimentos".
- **Dia do vencimento do repasse:** inteiro de 1 a 31 (ver "Pagamento do repasse").
- **Paciente:** só o nome é obrigatório. Nascimento não pode ser data futura (no fuso da
  clínica) nem anterior a 1900. O WhatsApp do responsável aceita qualquer pontuação e é guardado só com
  dígitos (10 a 13: DDD + número, com ou sem 55) — `normalizePhone`.
- **Cadastro completo do paciente** (`updatePatient`): sexo, CPF, CEP, endereço e
  responsáveis, todos opcionais. CPF precisa ter os dígitos verificadores certos
  (`normalizeCpf`), CEP tem 8 dígitos (`normalizeZipCode`); os dois são guardados só
  com dígitos. A idade e o endereço nunca são deduzidos. CPF, endereço e responsáveis
  só saem na leitura da ficha (`getPatient`), nunca em listas ou buscas.
- **Responsáveis** (`patient_guardians`, até 6): fazem parte do cadastro do paciente
  (salvos inteiros com ele, sob a mesma `version`, e excluídos com ele). Bloco em
  branco é descartado. Havendo responsável, exatamente um é o **contato**: o marcado
  ou, se o marcado ficou em branco, o primeiro preenchido (`filledGuardians`); dois
  marcados são recusados. O nome e o WhatsApp do contato são copiados para o paciente
  (`guardian_name`, `guardian_phone`), de onde saem listas, busca e link do WhatsApp.
  O cadastro rápido cria um contato de parentesco "não informado"; os responsáveis de
  antes da tabela foram convertidos assim (`syncPatientContacts`, que também acerta a
  linha do contato se a versão anterior do app tiver gravado por último, depois de um
  deploy desfeito).
- **Paciente com nome repetido é permitido**, mas avisado: `createPatient` e
  `updatePatient` (ao renomear) devolvem `duplicate` com os homônimos e não gravam;
  repetindo com `allowDuplicate` gravam. Onde se escolhe ou compara paciente, uma
  segunda linha distingue homônimos: responsável ou, na falta, nascimento
  (`patientHint`).
- **Excluir ou desativar paciente:** sem atendimentos, retornos, fichas de saúde (rascunho
  conta), anotações clínicas nem odontograma, pode ser
  excluído (`deletePatient`; `getPatient` informa `deletable`). Com vínculos, só
  desativado (`setPatientActive`): some das buscas de escolha e da lista padrão
  (`includeInactive` traz de volta), mantém o histórico e não recebe atendimento novo.
- **Ficha de saúde** (`health_forms`, `core/use-cases/health-forms.ts`): uma por data.
  - As perguntas vêm de um catálogo com versão (`core/domain/health-form/`). A ficha guarda
    os ids das respostas e a versão, nunca os rótulos; versão em uso não muda: texto ou
    pergunta nova é versão nova.
  - "Não respondido" é diferente de "Não"; "Nenhuma" é uma resposta e exclui as demais.
    Resposta que deixou de ser perguntada é descartada ao salvar (`cleanAnswers`); numa
    versão nova do questionário, só o que ela não tem mais se perde (`carriedAnswers`).
  - No máximo um rascunho por paciente (`draft_key` único). Começa com a data de hoje e as
    respostas da última concluída, com todas as seções por conferir. A data pode ser
    anterior (papel antigo), nunca futura.
  - Concluir exige todas as seções conferidas e quem respondeu, com o parentesco. Perguntas
    podem ficar sem resposta. Concluída, a ficha trava com uma cópia do cadastro daquele
    momento (`identity`); só a data de arquivamento do papel ainda muda. Nunca é excluída.
  - A tela da ficha diz a hora da conclusão (`completion`, do instante já gravado em
    `completed_at`, no fuso da clínica); a lista e o Histórico, só quando outra ficha concluída tem a
    mesma data. Se o dia da conclusão não é o da ficha, ele também é dito.
  - **Alertas** (`healthAlerts`): da ficha concluída de data mais recente. Alergia a remédio,
    outras alergias (menos rinite), hemorragia, problema com anestesia, doenças e
    necessidades especiais. O que foi escrito em "Outra" doença sai como "Doença: …".
    Nenhum alerta é escondido: na tela um longo é cortado em duas linhas, com "…" e "ver ficha"; na
    ficha e no papel sai inteiro. Pergunta de alerta sem resposta é dita ("Não respondido:
    alergia a remédio", `unansweredAlerts`): "sem alertas" só quando todas foram
    respondidas. Doença contagiosa fica só na ficha, fora também da lista do que mudou: os alertas ficam à vista
    de outras pessoas, e os cuidados são os mesmos para todos.
  - Só a equipe preenche; a origem já é gravada (`source = staff`).
- **Anotação clínica** (`clinical_notes`, `core/use-cases/clinical-notes.ts`): o que foi
  feito numa visita, separado das observações (financeiras) do atendimento.
  - De um atendimento (uma por atendimento; paciente e data são os dele, mesmo
    que a data seja corrigida depois; antes do dia dele não há anotação) ou de uma visita
    sem atendimento, com data até hoje. Paciente inativo não recebe anotação avulsa.
  - Pode ser alterada ou excluída só no dia em que foi escrita (`written_on`, no fuso da
    clínica). Depois trava (`DomainError("locked")`) e só recebe **complementos**, cada um
    com a mesma regra do dia; complemento é sempre da anotação original.
  - Mostra quem escreveu e, se outra pessoa alterou o texto no dia, também quem alterou
    (`updated_by`).
  - Reenvio com o mesmo id (resposta perdida) grava o texto mais novo; se a anotação já
    mudou desde então, é recusado (`conflict`).
  - Atendimento com anotação não é excluído nem troca de paciente.
- **Odontograma** (`tooth_records`, `core/domain/odontogram/`, `core/use-cases/tooth-records.ts`):
  dentes pela numeração FDI (11 a 48 permanentes, 51 a 85 decíduos).
  - Marcação = dente, faces, condição, tipo (encontrado, planejado, feito) e data até hoje.
    Marcações **se somam**; um erro é **anulado** (fica na evolução, riscado, com quem
    anulou) e deixa de contar. A situação de cada face é a última marcação dela, pela data.
  - Cada condição diz se é do dente inteiro e que tipos fazem sentido (`CONDITIONS`): cárie
    e fratura só "encontrado"; extração indicada só "planejado".
  - **Presença:** o decíduo está na boca até ser marcado como ausente ou esfoliado, ou como
    "ainda não nasceu" (bebês: nunca "ausente"); o permanente só depois de marcado "na
    boca". Um nunca é deduzido do outro: a posição pode ter os dois, um ou nenhum
    (`placeChanges`). Só se marca dente que está na boca; um que não nasceu pode ser dito
    ausente (não se formou).
  - Paciente sem marcação que conte: "ainda não preenchido", nunca uma boca suposta. Até a
    boca toda ser preenchida, marcação e posição são recusadas.
  - **Boca toda** (`fillMouth`): só de leite, o comum na idade (`usualPresence`, ponto de
    partida, **tabela ainda não conferida pela dentista**) ou toda permanente até o segundo
    molar. O que foi dito à mão, dente por dente, vale mais (`mouthChanges`): uma
    perda continua perda e um dente visto na boca só sai dela por perda. `undoFill` desfaz
    no mesmo dia e só enquanto nada mudou depois (`openFilling`; `open_batch_id`), de
    qualquer aba ou aparelho. A mesma marcação duas vezes no mesmo dia é recusada.
  - Paciente inativo: só leitura.
- **Histórico do paciente** (`patientHistory`): anotações, fichas concluídas, marcações nos
  dentes (um item por dia, sem as anuladas, com uma linha por dente: `dayLines`), atendimentos
  e retornos encerrados, do mais novo ao mais antigo. Atendimento com anotação aparece uma
  vez, com ela. Atendimento futuro não aparece; retorno encerrado
  fica no dia em que foi encerrado; o antigo, sem esse dia, na data prevista (se ela ainda não
  chegou, junto dos de hoje) ou no fim, sem data nenhuma. Doença contagiosa não é citada: a ficha
  entra só com o número de respostas que mudaram.
- **Busca de paciente:** o termo é comparado com o nome do paciente e com o do
  responsável, na forma normalizada (`searchKey`: minúsculas, sem acentos), guardada
  em `patients.search_name` e `patients.guardian_search_name`. Nada de collation ou
  função do banco. A lista vem em páginas de 50 (`PATIENT_SEARCH_LIMIT`), na ordem do
  nome normalizado e depois do id; a página seguinte começa depois do último
  paciente da anterior (`after`/`nextCursor`), e um id que não é de paciente da
  clínica é recusado.
- **Lista de pacientes** (`searchPatients`): a idade sai do nascimento e de "hoje" no
  fuso da clínica, em anos completos, ou em meses antes do primeiro aniversário
  (`ageText`). "Último atendimento" é a data do atendimento mais
  recente até hoje; "Próximo retorno" é a data prevista mais cedo entre os retornos
  em aberto (não agendado ou agendado), com a urgência da tela de Retornos
  (`openUrgency`); sem data em nenhum deles, "Sem data".

## Logo da clínica — `checkLogo`, `inspectLogo`, `core/use-cases/clinic-logo.ts`

- Um logo por clínica; enviar outro substitui o anterior (na mesma transação), remover
  volta as telas ao nome da clínica.
- Formatos aceitos: PNG, JPEG e WebP. O formato é lido da assinatura do próprio
  arquivo (`inspectLogo`); nome, extensão e o tipo declarado pelo navegador são
  ignorados. SVG não é aceito (pode carregar script).
- Limites do que é guardado: 1 MB (`MAX_LOGO_BYTES`) e 2000 px no lado maior
  (`MAX_LOGO_SIDE`), com a largura e a altura lidas do cabeçalho do formato. Cabeçalho
  cortado ou com zero pixels é recusado. Os pixels não são decodificados.
- Cada envio recebe uma `version` nova (um id, nunca reaproveitado, nem depois de
  remover): é a chave de cache do endereço da imagem.
- Só membros da clínica veem a imagem (ver "Rotas HTTP de clínica" em
  `arquitetura.md`).
- A tela reduz a imagem antes de enviar (`planLogoUpload`, `fitWithin`): lado maior em
  512 px. É economia, não regra: o servidor aplica os limites acima a qualquer envio.

## Clínicas e acesso — `core/use-cases/clinic-access.ts`

- **Endereço da clínica (slug):** letras minúsculas, números e hífens simples, até 80
  caracteres (`isClinicSlug`, o único lugar que define o formato). Nomes que as rotas
  do próprio sistema usam não podem ser endereço de clínica (`RESERVED_CLINIC_SLUGS`:
  `api`, `login`, `logout`, `assets` e outros da raiz). Um endereço fora do formato
  ou reservado responde como clínica inexistente, e `user:create` o recusa.
- **Clínica nova** nasce com alíquota de 6% (600 pontos-base), alerta de retorno de 15
  dias, repasse vencendo no dia 10 e fuso `America/Sao_Paulo` (`CLINIC_DEFAULTS`, a única fonte desses valores).
- **Dar acesso** (`grantClinicAccess`, usado por `mise run user:create`): o e-mail é
  guardado em minúsculas; a senha (10 a 128 caracteres) só é pedida para conta nova e é
  conferida antes de qualquer gravação; clínica e vínculo são gravados juntos ou não
  são gravados; rodar de novo não muda nada.
- **Clínicas do usuário** (`listUserClinics`): em ordem de nome; "/" abre a primeira.

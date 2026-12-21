# Regras de negócio

Origem: planilha de controle de 2026 (7 abas). Este arquivo é a referência das regras;
o código correspondente fica em `src/core/domain/` e cada regra tem teste.

## Conceitos

- **Lançamento** (`entry`): uma receita da clínica. Dois tipos:
  - **atendimento** (`appointment`): ligado a um paciente (criança ou adulto) e,
    opcionalmente, a um procedimento;
  - **contrato / outra receita** (`contract`): ligado a um pagador (ex.: prefeitura
    que contrata horas), com descrição e duração opcionais.
- **Recebimento** (`receipt`): um pagamento ou parcela de um lançamento.
- **Parceiro** (`partner`): profissional que recebe comissão sobre o lançamento.
- **Material a repassar**: valor de material que o parceiro adiantou.
- **Retorno** (`follow-up`): retorno previsto de um paciente.
- **Custo fixo** (`fixed cost`): despesa recorrente da clínica.

## Valores congelados no lançamento

Ao criar um lançamento, ele guarda a alíquota de imposto da clínica e o % de comissão
do parceiro vigentes naquele momento. Mudar a configuração depois **não** altera
lançamentos existentes. O % de comissão pode ser informado manualmente em um
lançamento específico. Sem parceiro, a comissão é 0.

Na edição (`updateEntry`, `commissionRateToFreeze`):

- a **alíquota de imposto** nunca muda. Ligar ou desligar a nota fiscal usa a alíquota
  congelada na criação, não a atual da clínica;
- o **% de comissão** continua o congelado enquanto o parceiro for o mesmo. Trocar o
  parceiro congela o % atual do novo parceiro (voltar ao parceiro anterior também traz
  o % de hoje, não o antigo). Tirar o parceiro zera a comissão. Um % digitado para o
  lançamento vale sobre tudo isso; informar % sem parceiro é erro;
- o **tipo** (atendimento / contrato) não muda: exclua e lance de novo;
- o campo de comissão **esvaziado** na tela significa "padrão do parceiro": a tela
  envia o % atual do parceiro (`typedCommission` em `-entry-draft.ts`); sem tocar no
  campo, vale o congelado.

## Termos congelados no recebimento — `receiptTermsOf`

Cada recebimento guarda, no registro, os termos do lançamento **naquele momento**: se
tem nota fiscal, a alíquota, o % de comissão e o parceiro (`receipts.has_invoice`,
`tax_rate_bps`, `commission_rate_bps`, `partner_id`; no código, `receipt.terms`).

- Todo número **realizado** (lista de recebimentos, resumo mensal e anual, relatório
  do parceiro) lê os termos do recebimento, nunca os do lançamento.
- Editar o lançamento (parceiro, comissão, nota) muda o **previsto** e os
  **próximos** recebimentos; os já registrados não mudam, nem os meses e relatórios
  fechados com eles. O formulário de edição avisa quando o lançamento já tem
  recebimentos.
- Editar um recebimento (valor, data, forma, observações) **mantém** os termos dele.
  Para refazer com os termos novos: excluir e registrar de novo.
- O **material** continua inteiro no mês do lançamento e é atribuído ao parceiro
  atual do lançamento.

## Lançamentos e recebimentos — `core/use-cases/{entries,receipts}.ts`

- **Valores:** o valor do lançamento e o do recebimento são maiores que zero (um
  lançamento de valor zero ficaria "em aberto" para sempre). O material a repassar vai
  de zero até o valor do lançamento. Nenhum valor passa de R$ 10.000.000,00
  (`MAX_MONEY_CENTS`, `moneyCents`).
- **Horas do contrato:** aceitam `20`, `1,5` ou `1:30`; no máximo 744 h (24 h × 31)
  — `parseHours`.
- **Vínculos:** paciente, pagador, procedimento, parceiro e forma de pagamento são
  sempre buscados dentro da clínica; id de outra clínica é recusado. Parceiro,
  procedimento, pagador, forma de pagamento e **paciente** **inativos** são recusados
  em registros novos e ao trocar o vínculo, mas um lançamento ou recebimento que já apontava para
  um deles continua editável (`linkable`).
- **Pagar a mais é permitido**, como na planilha ("Pago" quando o saldo é ≤ 0): o caso
  de uso aceita recebimento maior que o saldo, e também reduzir o valor de um
  lançamento para menos do que já foi recebido. Nos dois casos a tela avisa e só
  grava depois de "Salvar mesmo assim".
- **Confirmação em dois passos** (`core/domain/confirmation.ts`): `receiptConcerns` e
  `entryConcerns` dizem o que merece aviso (pago a mais; data a mais de 1 ano de
  hoje) e `mustConfirm` decide se a tela para e pergunta. Confirmar uma coisa não
  confirma outra: mudou o valor ou a data, a pergunta volta.
- **Datas:** não há restrição entre a data do recebimento e a do lançamento (sinal
  adiantado é comum). A data de lançamento e de recebimento fica entre 01/01/2000 e
  hoje + 5 anos (`assertRecordDate`); a mais de 1 ano de hoje, a tela pede
  confirmação.
- **Recebido agora:** `createEntry` aceita `receivedNow` (valor e forma de pagamento)
  e grava o lançamento e o recebimento, com a data do lançamento, na mesma transação.
- **Criação idempotente:** o formulário gera o id (UUID v7) ao abrir e o envia.
  Repetir a criação com o mesmo id na mesma clínica devolve o registro já gravado,
  sem duplicar; um id que já existe em outra clínica é recusado. Vale para lançamento
  e recebimento (inclusive o do "recebido agora").
- **Edição concorrente:** lançamentos, recebimentos e pacientes têm `version`. A
  edição envia a versão que a tela carregou e o `UPDATE` só acontece `WHERE version =
  ?`; se outra tela gravou antes, o caso de uso responde `DomainError("conflict")`:
  "Este registro foi alterado em outra tela. Recarregue para ver a versão atual."
  (`assertSameVersion`, `assertSaved`).
- **Editar recebimento:** data, valor, forma de pagamento e observações. Ele não muda
  de lançamento: exclua e registre no lançamento certo.
- **Excluir recebimento:** sempre permitido; o saldo do lançamento volta a subir.
- **Excluir lançamento:** só sem recebimentos e sem retornos vinculados; caso
  contrário a mensagem pede para excluí-los antes (`deleteEntry`).
- **Listas:** o mês da lista de lançamentos é o da data do lançamento, e o "recebido"
  dela soma tudo que já entrou desses lançamentos, em qualquer mês (igual ao "em
  aberto" do resumo). O mês da lista de recebimentos é o da data do recebimento
  (igual ao "recebido" do resumo). "Lançamentos em aberto" são os que têm valor maior
  que o recebido, de qualquer mês, do mais antigo ao mais novo (`listOpenEntries`: o
  banco filtra e corta; `total` cobre todos). Os totais das listas saem de
  `core/domain/totals.ts`, somando recebimento a recebimento (o arredondamento é por
  recebimento), e a lista de recebimentos traz o total por forma de pagamento.
- **Hoje:** vem de `context.today` (fuso da clínica), lido uma vez por requisição.
- **Tudo ou nada:** criar, editar e excluir lançamento e registrar, editar e excluir
  recebimento rodam em uma transação (`repos.transaction`). Se algo falhar no meio,
  nada fica gravado, e o saldo devolvido é sempre o do que foi gravado.
- **No banco também:** além das conferências dos casos de uso, o banco recusa valor
  negativo, percentual fora de 0–100%, atendimento sem paciente ou com pagador,
  contrato sem pagador ou com paciente, vínculo com registro de outra clínica e a
  exclusão de lançamento que tenha recebimentos ou retornos.

## Previsto (por lançamento) — `forecast`

| Campo | Regra |
|---|---|
| Imposto | valor × alíquota, só se tem nota fiscal |
| Comissão | valor **bruto** × % de comissão |
| Repasse | comissão + material |
| Lucro previsto | valor − imposto − repasse |

## Situação do lançamento — `settlement`

- recebido = soma dos recebimentos; **em aberto** = valor − recebido, nunca negativo;
  **pago a mais** = recebido − valor, quando passa (`openCents`, `overpaidCents`);
- **Em aberto**: recebido ≤ 0; **Pago**: nada em aberto; **Parcial**: o restante;
- "Em aberto" de qualquer total soma só saldos positivos: um lançamento pago a mais
  não reduz o que os outros devem. As telas mostram "pago a mais R$ X" à parte. O
  número líquido da planilha continua disponível em `nettedBalanceCents` (por
  lançamento) e `nettedOpenCents` (resumo mensal).

## Realizado (por recebimento, regime de caixa) — `receiptBreakdown`

| Campo | Regra |
|---|---|
| Imposto | recebido × alíquota do recebimento, só se ele foi registrado com nota fiscal |
| Comissão | recebido × % de comissão do recebimento |
| Lucro | recebido − imposto − comissão |

O material **não** é descontado aqui. Alíquota, nota e comissão são os termos
congelados no recebimento (ver acima).

## Resumo mensal — `monthlySummary`

| Coluna | Data de referência | Regra |
|---|---|---|
| Faturamento | data do lançamento | soma dos valores |
| Em aberto | data do lançamento | soma dos saldos positivos (valor − tudo que já foi recebido) |
| Pago a mais | data do lançamento | soma do que passou do valor (`overpaidCents`) |
| Em aberto líquido | data do lançamento | em aberto − pago a mais (`nettedOpenCents`, o número da planilha) |
| Nº de lançamentos | data do lançamento | contagem |
| Material repassado | data do lançamento | soma do material |
| Recebido | data do recebimento | soma dos recebimentos |
| Imposto | data do recebimento | soma do imposto dos recebimentos |
| Repasse por parceiro | mista | comissões dos recebimentos do mês (parceiro e % do recebimento) + material dos lançamentos do mês (`partnerTransfers`, ver "Repasse por parceiro") |
| Repasse sem parceiro | data do lançamento | material de lançamentos sem parceiro: sai do lucro e não vai para ninguém |
| Repasse total | — | soma dos repasses, inclusive a linha sem parceiro = comissões + material |
| Lucro antes dos custos fixos | — | soma do lucro dos recebimentos − material do mês |
| Custos fixos | mês | ver abaixo |
| Lucro líquido | — | lucro antes dos custos − custos fixos |

O material entra inteiro no mês do lançamento, sem parcelamento.

A coluna **Comissões** (`commissionCents`) soma a comissão de todos os recebimentos do
mês. Vale sempre: lucro líquido = recebido − imposto − comissões − material − custos
fixos.

Casos de uso (`core/use-cases/summaries.ts`):

- `getMonthlySummary`: um mês (sem mês informado, o mês atual da clínica — é o da
  tela inicial). O lucro líquido já desconta os custos fixos do mês.
- `getYearlyStatement`: o ano do Resumo (sem ano informado, o ano atual): os doze
  meses (`monthlySummaries`), a linha de totais e as colunas de repasse (as linhas
  de `transferRows` sobre o total do ano, mais "Repasse sem parceiro" quando houver).
  O ano é lido em um número fixo de consultas enxutas (`readPeriodRecords`:
  lançamentos do ano com o recebido de cada um, recebimentos do ano — sem os nomes
  de paciente, pagador, procedimento e forma de pagamento —, custos fixos,
  parceiros) e distribuído pelos meses na aplicação: imposto e comissão são
  arredondados por recebimento, então não dá para somar no banco.
- **Previsão e total do ano** (`isForecastMonth`, `realizedTotals`): mês depois do
  mês atual da clínica é **previsão** (`StatementMonth.forecast`) — os custos fixos
  já contam nele, o resto ainda vai acontecer. A linha de totais soma **só os meses
  até o atual** (`totalsThrough` diz até qual), coluna por coluna, inclusive repasse
  por parceiro e em aberto (`sumSummaries`). Ano passado: os doze meses. Ano que
  ainda não começou: tudo previsão e **nenhum total** (`totals: null`). O detalhe de
  um mês futuro também vem marcado (`MonthStatement.forecast`).
- `getMonthStatement`: o detalhe do mês — o mesmo resumo e mais: atendimentos ×
  contratos (`revenueByKind`: faturado pela data do lançamento, recebido pela data do
  pagamento, de lançamentos de qualquer mês), faturamento por procedimento
  (`revenueByProcedure`, uma linha por tipo + procedimento: o mesmo procedimento em
  atendimento e em contrato dá duas linhas; lançamentos sem procedimento ficam
  agrupados por tipo), recebido por forma de pagamento (`totalsByMethod`), repasse
  por parceiro (`transfers`, as linhas de `transferRows`) e os itens de custo fixo
  do mês.
- `getYearlySummary` (só os doze meses) continua disponível.

Início, tabela do ano e detalhe do mês usam a mesma função (`monthlySummary`) sobre os
mesmos dados: os números são iguais ao centavo.

Recebimento de um ano para lançamento de outro: o lançamento conta (faturamento, em
aberto já descontando tudo que foi recebido, material) no ano da sua data; o dinheiro,
o imposto e a comissão contam no ano do recebimento. `statements.test.ts` fixa o caso
(lançamento de dezembro pago em janeiro).

Meses aceitos em endereços e filtros: de 2000-01 a 2099-12 (`isKnownMonth`,
`FIRST_MONTH`/`LAST_MONTH` em `core/domain/dates.ts`; `knownMonth` nos casos de uso).
Fora disso, o detalhe do mês responde "não encontrado" e os filtros voltam ao mês
atual. O ano de um mês sai de `yearOf`.

## Repasse por parceiro — `partnerTransfers`, `transferRows` (`core/domain/transfers.ts`)

Uma única implementação para o Resumo (mês e ano) e para o Relatório do parceiro:

- **Comissão**: de cada recebimento do mês, para o parceiro **congelado no
  recebimento**, valor × % do recebimento (`commissionOf`, arredondado por
  recebimento). Recebimento a 0% também abre a linha do parceiro.
- **Material**: de cada lançamento do mês com material, para o parceiro **atual** do
  lançamento.
- **Sem parceiro** (`partnerId: null`): material de lançamento sem parceiro. É
  permitido (a planilha de 2026 pode ter linhas assim), sai do lucro e não entra no
  relatório de ninguém; por isso aparece como linha própria no detalhe do mês, na
  tabela do ano e na visão geral do relatório, só quando tem valor. O formulário de
  lançamento avisa quando há material e nenhum parceiro (`materialWithoutPartner`).
- Vale sempre: soma das linhas (`transferTotal`) = comissões + material do mês.
- **Quem aparece** (`transferRows`, a mesma regra nas duas telas): o parceiro que
  tem linha no mês (qualquer comissão ou material, mesmo somando zero) **ou** está
  ativo; a linha sem parceiro vem por último. Inativo sem movimento não aparece.
- `transfers.test.ts` e `partner-reports.test.ts` conferem, em um mês com troca de
  parceiro, parceiro inativo, recebimento a 0%, material e a linha sem parceiro, que
  cada linha da visão geral é igual à do resumo e que os totais batem.

## Custos fixos — `fixedCostCell`, `fixedCostFor`

Valor do mês = valor digitado para aquele mês; se não houver, o valor padrão do
item; se não houver padrão, 0. O valor padrão só vale entre `ativo de` e `ativo até`
(meses, inclusive), quando informados — isso evita que um custo novo conte para meses
passados. `fixedCostCell` devolve o valor e a origem (`override`, `default` ou
`none`), que a tela usa para distinguir o valor digitado do padrão.

Casos de uso (`core/use-cases/fixed-costs.ts`):

- **Valor digitado vale sempre**, também fora do período ativo (é uma escolha
  explícita para aquele mês). Zero digitado é um valor: o mês conta zero.
- **Categoria** é texto livre (até 60 caracteres), sem cadastro próprio: a tela sugere
  as categorias já usadas. Um cadastro exigiria tabela, tela e regras de exclusão para
  um dado que só serve de rótulo — e a planilha também tem texto livre.
- **Criar** (`createFixedCost`): descrição obrigatória (até 120), valor padrão ≥ 0 ou
  vazio, **primeiro mês obrigatório** ("Conta a partir de"; a tela propõe o mês
  atual) e último mês opcional, ≥ primeiro. Idempotente pelo id enviado, como nos
  lançamentos. (A coluna continua aceitando vazio: itens antigos ou importados sem
  primeiro mês valem desde sempre.)
- **Editar** (`updateFixedCost`, com `version`; edição concorrente recusada com a
  mensagem de sempre) **não reescreve meses passados**:
  - descrição e categoria valem no próprio item, na hora;
  - **valor padrão novo em item com histórico** (`fixedCostHasHistory`) vale "a
    partir de" um mês (`fromMonth`; padrão: o mês atual da clínica; pode ser futuro).
    Em uma transação, o item é encerrado no mês anterior e nasce um **sucessor**
    (mesma descrição e categoria, valor novo, ativo desde aquele mês, com o mesmo
    último mês do original), e os valores digitados daquele mês em diante passam
    para o sucessor (`splitMonthOf`, `moveOverrides`). Item sem histórico, ou valor
    novo desde o primeiro mês do item, é alterado no lugar;
  - tudo que ainda mudaria o total de algum mês anterior ao atual — "a partir de" no
    passado, ou período que faz meses passados ganharem ou perderem o custo —
    responde `{ status: "confirm", pastMonths }` **sem gravar nada**
    (`pastMonthsChanged` conta os meses cujo total muda). Só grava quando reenviado
    com `confirmPastMonths: true`; a tela mostra quantos meses mudam e troca o botão
    para "Salvar e mudar meses passados".
  Na grade, o original e o sucessor são **duas linhas vizinhas** com o mesmo nome,
  cada uma com seu período e valor padrão no detalhe ("jan/26 a fev/27 · padrão
  R$ 100,00" e "desde mar/27 · padrão R$ 150,00").
- **Valor do mês** (`setFixedCostMonth`): grava ou, com `null`, apaga o valor digitado.
  Vale o último que salvar; não muda a `version` do item.
- **Encerrar** (`endFixedCost`, com `version`): a partir do mês escolhido o item não
  conta mais — o mês anterior vira o `ativo até` e os valores digitados para o mês
  escolhido ou depois são apagados; os meses anteriores ficam como estavam. O mês
  precisa ser posterior ao primeiro mês ativo. **Item já encerrado não é
  estendido**: mês escolhido depois do último mês atual é recusado ("já está
  encerrado em …"; a tela limita a escolha e chama a ação de "Encerrar antes…").
  **Encerrar a partir de um mês passado** pede a mesma confirmação da edição
  (`{ status: "confirm", pastMonths, pastTypedAmounts }`): diz quantos meses passados
  mudam e quantos valores digitados em meses passados serão apagados.
- **Excluir** (`deleteFixedCost`): só quando o item não tem histórico
  (`fixedCostHasHistory`): nenhum valor digitado para mês anterior ao atual e valor
  padrão que não contou em mês anterior ao atual (item sem "ativo de" e com valor
  padrão sempre tem histórico). Assim, excluir nunca muda o resumo de um mês passado;
  um item com histórico é encerrado. Os valores digitados vão embora com o item.
- **Lista do ano** (`listFixedCosts`): por categoria e depois descrição (sem categoria
  por último), com as doze células, o total por item, por mês e do ano, e a marca
  `inYear`: falso quando o item não conta em nenhum mês do ano — período todo fora do
  ano, ou sem valor padrão — e não há valor digitado nele. Esses itens saem da grade
  (seriam uma linha de traços) e ficam na lista "Sem valor em <ano>".
- Meses e anos aceitos: de 2000 a 2099.
- Tudo que grava roda em transação.

## Retornos — `urgency`, `openUrgency`, `groupByUrgency`, `core/use-cases/follow-ups.ts`

Status: Não agendado, Agendado, Compareceu, Desistiu. Os dois primeiros são "abertos".
"Data prevista" é quando o paciente deve voltar; "Agendado" diz que a consulta já foi
marcada com o responsável.

- **Atrasado**: aberto e data prevista anterior a hoje (no dia previsto ainda não).
- **Sem data**: aberto e sem data prevista.
- **Próximo**: aberto e data de hoje até hoje + antecedência de alerta da clínica
  (`followUpAlertDays`, padrão 15 dias), inclusive.
- **Mais adiante**: aberto e data depois dessa janela.
- **Concluído**: Compareceu ou Desistiu; a data deixa de importar e não há contagem
  de dias (`daysRemaining` é `null`).
- Dias restantes = data prevista − hoje; negativo quando atrasado (`daysRemaining`,
  texto em `dueText`).
- As abas da tela e suas contagens saem de `listFollowUps` (`groupByUrgency` sobre os
  abertos + contagem dos concluídos); o Início usa `followUpAlerts` (duas contagens
  e duas consultas limitadas aos 5 primeiros atrasados e próximos, em vez de ler todos
  os abertos); o selo do menu usa `countOverdueFollowUps` (a mesma regra de
  "atrasado", contada no banco; testes conferem que as três leituras batem).
  `followUpPanel` (contagem por status) continua no domínio, sem tela.
- "Hoje" vem de `context.today` (fuso da clínica).

Criar (`createFollowUp`):

- a partir de um atendimento (`entryId`: o paciente é o do lançamento; contrato não
  tem retorno) ou direto para um paciente (`patientId`); paciente e lançamento são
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
lida (conflito → "Este registro foi alterado em outra tela"); paciente e lançamento de
origem não mudam. Excluir (`deleteFollowUp`) é sempre permitido e libera a exclusão do
lançamento e do paciente. Criar, editar e excluir rodam em transação.

- **Próximo retorno:** ao marcar "Compareceu" a tela oferece um novo retorno para o
  mesmo paciente, sem lançamento de origem, com data em hoje + 6 meses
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
   - trocar o parceiro do lançamento depois não tira o recebimento antigo do relatório
     do parceiro antigo; só os próximos recebimentos vão para o novo;
   - recebimento de lançamento de outro mês entra no mês em que o dinheiro entrou;
   - pago a mais também gera comissão: ela é sobre o que foi recebido.
2. **Material:** uma linha por lançamento **do mês** (data do lançamento) com material
   maior que zero cujo parceiro **atual** é este. Entra inteiro, pago ou não.
3. **Total a receber** = soma das comissões + soma do material. É o mesmo número do
   "repasse" daquele parceiro no resumo mensal: os dois saem de `partnerTransfers`
   (ver "Repasse por parceiro"); o relatório só acrescenta o detalhe de cada linha.

- O parceiro é buscado dentro da clínica; id de outra clínica responde "não
  encontrado". Parceiro **inativo** continua tendo relatório.
- Cada linha mostra o paciente (ou o pagador do contrato), o procedimento (ou a
  descrição) e a data do lançamento, dita conforme o tipo (`entryOrigin`:
  "Atendimento de …" ou "Contrato de …"). Com `hidePatientNames`, o paciente vira iniciais (`nameInitials`:
  "Paciente Teste" → "P. T."); o pagador mantém o nome.
- `listPartnerTransfers` dá a visão geral do mês: as linhas de `transferRows` (ativos,
  com zero se for o caso; inativos com movimento; "Sem parceiro" quando há material
  sem parceiro) e os totais de comissão, material e repasse, iguais aos do Resumo.
- **Nomes dos pacientes**: nomes completos por padrão; a escolha "ocultar nomes" é
  lembrada por aparelho, clínica e usuário (`readReportChoices`), como as escolhas do
  lançamento. O endereço só leva `names=initials` junto com um parceiro: na visão
  geral ele some.
- **Compartilhar** envia um resumo sem nenhum paciente (`reportShareText`: parceiro,
  mês, comissões, material e total) pela folha de compartilhamento do aparelho ou,
  sem ela, copia o texto.
- "Gerado em" é `context.today` (fuso da clínica).
- Não há registro de "repasse pago": o relatório é sempre recalculado.

## Dinheiro e arredondamento

- Dinheiro é sempre inteiro em **centavos**; percentuais são inteiros em **pontos-base**
  (40% = 4000).
- Imposto e comissão são arredondados ao centavo em cada recebimento. A planilha não
  arredondava, então somas podem diferir dela em centavos; ver `importacao-2026.md`.
- **Valor digitado** (`parseBRL`): com vírgula, os pontos são separadores de milhar
  (`1.234,56`). Sem vírgula, um ponto seguido de **exatamente três dígitos** também é
  milhar: `1.234` vale R$ 1.234,00 e `12.345.678` vale R$ 12.345.678,00 (é como se
  digita no Brasil). Qualquer outro ponto é a casa decimal: `12.5` vale R$ 12,50 e
  `1234.56` vale R$ 1.234,56. `1.2345`, `0.500` e `1,234` são recusados.

## Diferenças intencionais em relação à planilha

- Não existem IDs visíveis; recebimentos e retornos são criados a partir do lançamento
  ou do paciente.
- Paciente é um cadastro (nome, nascimento, responsável, WhatsApp, observações).
- Percentuais congelados no lançamento e, para o realizado, em cada recebimento (a
  planilha recalculava o histórico).
- "Em aberto" não desconta o que foi pago a mais em outros lançamentos (a planilha
  somava saldos negativos).
- Contratos e outras receitas são um tipo próprio de lançamento.

## Cadastros — `core/use-cases/{partners,procedures,payment-methods,named-items,payers,patients,clinic-settings}.ts`

- **Sem exclusão.** Parceiro, procedimento, forma de pagamento e pagador são
  desativados (`active = false`): somem das listas de escolha (`activeOnly`) e
  continuam nos lançamentos, relatórios e na tela de cadastro, com o selo "Inativo".
- **Nome único por clínica** para parceiro, procedimento, forma de pagamento e pagador,
  ignorando maiúsculas, acentos e pontuação (`searchKey`). Clínicas diferentes podem
  repetir nomes. Quem garante é o banco: a forma normalizada fica na coluna `name_key`,
  com índice único por clínica, e o repositório devolve "Já existe … com esse nome."
  quando o nome está em uso (inclusive se dois cadastros chegarem ao mesmo tempo).
- **Ordem por nome:** listas "por nome" seguem a forma normalizada (acentos e
  maiúsculas não mudam a ordem: "Ágata" vem antes de "Bruno"); usuários e clínicas são
  ordenados com `compareNames` (pt-BR).
- **Procedimentos e formas de pagamento** têm as mesmas regras e uma implementação só
  (`core/use-cases/named-items.ts`).
- **Percentuais** (alíquota de nota fiscal e comissão): de 0% a 100%, até duas casas
  decimais, guardados em pontos-base (`rateBps`). Mudar a alíquota ou a comissão não
  altera lançamentos existentes (ver "Valores congelados no lançamento").
- **Antecedência do alerta de retorno:** inteiro de 0 a 365 dias.
- **Paciente:** só o nome é obrigatório. Nascimento não pode ser data futura (no fuso da
  clínica) nem anterior a 1900. O WhatsApp do responsável aceita qualquer pontuação e é guardado só com
  dígitos (10 a 13: DDD + número, com ou sem 55) — `normalizePhone`.
- **Paciente com nome repetido é permitido**, mas avisado: `createPatient` e
  `updatePatient` (ao renomear) devolvem `duplicate` com os homônimos e não gravam;
  repetindo com `allowDuplicate` gravam. Onde se escolhe ou compara paciente, uma
  segunda linha distingue homônimos: responsável ou, na falta, nascimento
  (`patientHint`).
- **Excluir ou desativar paciente:** sem lançamentos e sem retornos, pode ser
  excluído (`deletePatient`; `getPatient` informa `deletable`). Com vínculos, só
  desativado (`setPatientActive`): some das buscas de escolha e da lista padrão
  (`includeInactive` traz de volta), mantém o histórico e não recebe lançamento novo.
- **Busca de paciente:** o termo é comparado com o nome do paciente e com o do
  responsável, na forma normalizada (`searchKey`: minúsculas, sem acentos), guardada
  em `patients.search_name` e `patients.guardian_search_name`. Nada de collation ou
  função do banco. A lista vem em páginas de 50 (`PATIENT_SEARCH_LIMIT`), na ordem do
  nome normalizado e depois do id; a página seguinte começa depois do último
  paciente da anterior (`after`/`nextCursor`), e um id que não é de paciente da
  clínica é recusado.
- **Lista de pacientes** (`searchPatients`): a idade sai do nascimento e de "hoje" no
  fuso da clínica, em anos completos, ou em meses antes do primeiro aniversário
  (`ageText`). "Último atendimento" é a data do atendimento (não contrato) mais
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
  dias e fuso `America/Sao_Paulo` (`CLINIC_DEFAULTS`, a única fonte desses valores).
- **Dar acesso** (`grantClinicAccess`, usado por `mise run user:create`): o e-mail é
  guardado em minúsculas; a senha (10 a 128 caracteres) só é pedida para conta nova e é
  conferida antes de qualquer gravação; clínica e vínculo são gravados juntos ou não
  são gravados; rodar de novo não muda nada.
- **Clínicas do usuário** (`listUserClinics`): em ordem de nome; "/" abre a primeira.

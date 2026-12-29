# Glossário

O código é em inglês; a interface e a conversa com quem usa são em português.

| Português (interface) | Código | Observação |
|---|---|---|
| Clínica | `clinic` | o slug aparece na URL |
| Atendimento | `appointment` | a visita de um paciente, com valor, procedimento e saldo; até a fase 13 a tela dizia "Lançamento" |
| Outra receita | `otherRevenue` | recebimento de um pagador, sem atendimento; guardado em `receipts` com `payer_id` |
| A receber (outra receita) | `expectedDate`, `listExpectedRevenue` | combinada e ainda não paga: sem `date`, fora de todos os números |
| Origem (do recebimento) | `source` (`appointment` / `other`) | de um atendimento ou outra receita |
| Recebimento | `receipt` | pagamento ou parcela |
| Paciente | `patient` | |
| Responsável | `guardian` (`GuardianDetails`) | mãe, pai e outros; o parentesco é `relationship` |
| Ficha de saúde | `healthForm` (`health_forms`) | questionário por data; "ficha" sozinha, no código antigo, é a página do paciente |
| Anotação clínica | `clinicalNote` (`clinical_notes`) | o que foi feito na visita; não é a observação (`notes`) do atendimento |
| Odontograma, marcação | `toothRecord`, `ToothMark` (`tooth_records`) | o que foi visto, planejado ou feito num dente |
| Face (oclusal, mesial…) | `surface` | `biting` é incisal ou oclusal; `lingual` é palatina em cima |
| Posição | `place` | lugar da arcada, com o decíduo, o permanente, os dois ou nenhum |
| Complemento | `complement` | acréscimo a uma anotação já travada |
| Seção conferida | `reviewedSections` | seção da ficha pela qual quem preenche já passou |
| Contato | `isContact` | o responsável que recebe o WhatsApp e aparece nas listas |
| Cadastro (do paciente) | `PatientRegistration` | dados pessoais, endereço e responsáveis |
| Pagador | `payer` | ex.: prefeitura |
| Parceiro | `partner` | recebe comissão |
| Comissão | `commission` | % do parceiro sobre cada recebimento, com o percentual guardado no recebimento |
| Material a repassar | `material` | adiantado pelo parceiro; conta no mês do atendimento |
| Repasse | `transfer` (`partnerTransfers`, `transferRows`) | comissão + material; o que o parceiro tem a receber no mês |
| Pagamento do repasse | `transferPayment` (`transfer_payments`) | um por parceiro e mês: data e valor pago |
| Situação do repasse | `TransferStatus` / `transferSettlement` | A pagar `due`, Vencido `overdue`, Pago `paid`, Pago a menos `underpaid`, Pago a mais `overpaid` |
| Dia do vencimento do repasse | `transferDueDay` | dia do mês seguinte; padrão 10 |
| Relatório do parceiro | `partnerReport` / `PartnerReportView` | linhas de comissão (`CommissionLine`), de material (`MaterialLine`) e o total, que é o repasse |
| Ocultar nomes dos pacientes | `hidePatientNames` / `nameInitials()` | "Paciente Teste" → "P. T." |
| Nota fiscal | `invoice` (`invoices`) | emitida: data, valor, número, alíquota; de um atendimento ou outra receita |
| Com nota fiscal | `hasInvoice` | deve ter nota |
| Nota a emitir | `PendingInvoice` / `listPendingInvoices` | marcada e ainda não coberta pelas notas |
| Imposto | `tax` | |
| Procedimento | `procedure` | |
| Forma de pagamento | `paymentMethod` | |
| Retorno | `followUp` | |
| Não agendado / Agendado / Compareceu / Desistiu | `unscheduled` / `scheduled` / `attended` / `dropped` | situação (`status`); as duas primeiras são "em aberto" (`OPEN_FOLLOW_UP_STATUSES`), as outras "concluído" (`DONE_FOLLOW_UP_STATUSES`). "Agendado" exige data |
| Data prevista | `dueDate` | opcional, menos em "Agendado" |
| Atrasados / Próximos / Sem data / Mais adiante / Concluídos | `overdue` / `upcoming` / `undated` / `later` / `done` | urgência (`urgency()`), calculada da data, da situação e da antecedência do alerta; são as abas da tela |
| Encerrado em | `closedOn` | o dia em que o retorno virou Compareceu ou Desistiu; vazio nos abertos e nos encerrados antes da fase 15.5 |
| Atendimento de origem | `appointmentId` (do retorno) | o atendimento que gerou o retorno, quando há |
| Despesa (saída) | `expense` (`expenses`) | uma saída da clínica: vencimento, valor, categoria, "pago em" |
| Vencimento | `dueDate` | conta no Resumo pelo mês dele |
| Pago em | `paidDate` | vazio = a pagar; conta no fluxo de caixa pelo mês dele |
| Situação: Paga / A pagar / Vencida | `paid` / `due` / `overdue` (`expenseStatus`) | vencida = a pagar com vencimento antes de hoje |
| Recorrência / Repete todo mês | `expenseSeries` (`expense_series`) | gera uma despesa por mês (`seriesMonth`) até o último mês ou até dezembro do ano seguinte (`seriesHorizon`) |
| Dia do vencimento | `dueDay` | 1–31; no mês mais curto, o último dia (`dueDateIn`) |
| Só este mês / Este e os seguintes | `updateExpense` / `updateExpenseSeries` (`fromMonth`) | o segundo muda a recorrência e as não pagas daquele mês em diante |
| Encerrar recorrência | `endExpenseSeries` | deixa de acontecer a partir de um mês; as não pagas dali em diante são excluídas |
| Gerar até | `extendExpenseSeries`, `missingRecurring` | gera os meses que faltam das recorrências |
| Plano de contas | `chartOfAccounts` | grupos (`expense_groups`) e categorias (`expense_categories`); padrão em `DEFAULT_CHART` |
| Entra no resultado / Só no caixa | `kind` = `result` / `cash_only` | tipo do grupo: se desconta do lucro do Resumo ou só aparece no fluxo de caixa |
| Fluxo de caixa (DFC) | `getCashFlow` / `CashFlowYear` | entradas, saídas e saldo por mês, pelo dinheiro (pago em), com previsão depois do mês atual |
| Ainda a pagar | `unpaid` (`expenseCells`) | despesas vencendo até o mês atual sem pagamento e o que falta de repasses pagos a menos: fora do saldo |
| Custo fixo (até a fase 11) | `fixedCost` (`fixed_costs`) | o modelo antigo, convertido em despesas (`convertFixedCosts`, `migrateClinicToExpenses`); sai na 11c |
| Previsão (mês que ainda não chegou) | `forecast` (`StatementMonth`), `isForecastMonth` | as despesas que vencem nele já contam; fica fora do total do ano (`realizedTotals`). Não confundir com o "Previsto" do atendimento |
| Sem parceiro | `partnerId: null` (`PartnerTransfer`, `TransferRow`) | material de atendimento sem parceiro: sai do lucro e não vai para o relatório de ninguém |
| Desfazer (retorno) | `useQuickStatus` | grava de volta a situação anterior depois de uma mudança com um toque |
| Endereço reservado | `RESERVED_CLINIC_SLUGS` | nomes que não podem ser slug de clínica (`api`, `login`…) |
| Categoria | `categoryId` | da despesa, no plano de contas |
| Situação: Em aberto / Parcial / Pago | `open` / `partial` / `paid` | |
| Previsto | `forecast` | |
| Próximos atendimentos | `upcoming` (`UpcomingVisit`, `listUpcomingVisits`) | retornos abertos e atendimentos futuros dentro da antecedência de alerta |
| Cobranças em aberto | `charges` (`OpenCharge`, `chargeTotals`) | saldos de atendimentos e outras receitas a receber |
| Indicadores (Início) | `Kpi` / `KpiCards` | os quatro números do Início (`getHomeOverview`) |
| Resumo mensal | `monthlySummary` | os números de um mês |
| Resumo (ano) | `YearlyStatement` / `getYearlyStatement` | doze meses, totais e parceiros com repasse |
| Resumo (mês) | `MonthStatement` / `getMonthStatement` | o resumo do mês e as quebras por origem (`bySource`), procedimento (`byProcedure`), forma de pagamento (`byMethod`), parceiro (`transfers`) e despesas por categoria (`expenses`) |
| Lucro antes das despesas | `profitBeforeExpensesCents` | recebido − imposto − comissões − material |
| Logo da clínica | `clinicLogo` (`clinic_logos`) | PNG, JPEG ou WebP; público por `token` (coluna `version`), novo a cada envio |
| Tema | `ClinicTheme` (`clinics.theme`) | `lavanda`, `rosa-algodao`, `menta`, `ceu`; `<html data-theme>` |
| Marca no login | `loginBranding` / `getLoginBranding` | nome, logo e tema da clínica antes de entrar |
| Última clínica | cookie `gcop-last-clinic` | só o slug; mantido no "Sair" |
| Situação (cores) | `--status-open`, `--status-partial`, `--status-paid` | iguais em todos os temas |
| Urgência (cores) | `--urgency-overdue`, `--urgency-upcoming`, `--urgency-done` | atrasado, próximo, concluído |
| Ativo / Inativo | `active` | cadastros são desativados, não excluídos |
| Alíquota de nota fiscal | `taxRateBps` | em pontos-base |
| Antecedência do alerta de retorno | `followUpAlertDays` | dias à frente dos retornos próximos e de "Próximos atendimentos" |
| Sessões abertas | `openSessions`, `SessionView` | onde a conta está aberta, em "Minha conta" |
| Usuários com acesso | `members` (`memberships`) | papéis `owner` (Responsável) e `admin` (Administrador) |
| Nome para busca | `searchName` / `searchKey()` | minúsculas, sem acentos |
| Faturamento | `invoicedCents` | soma das notas emitidas no mês |
| Valor dos atendimentos | `billedCents` | soma dos atendimentos do mês, recebidos ou não |
| Lucro líquido | `netProfit` | |
| Saldo (a receber) | `openCents` / `balanceCents` | valor − recebido; negativo se pagaram a mais |
| Recebido a mais | `overpaymentCents()` | permitido, com aviso na tela |
| Prévia | `forecast()` no formulário | mesmos cálculos do previsto |
| Preço padrão | `defaultAmountCents` (`procedures`) | sugestão para o valor vazio do atendimento |
| NF a emitir / NF emitida | `invoiceState()` (`pending`, `issued`; `none` sem nota) | nas listas e no alto do atendimento |
| Hoje | `context.today` | data no fuso da clínica, lida uma vez por requisição |

# Glossário

O código é em inglês; a interface e a conversa com quem usa são em português.

| Português (interface) | Código | Observação |
|---|---|---|
| Clínica | `clinic` | o slug aparece na URL |
| Lançamento | `entry` | receita; tipos `appointment` e `contract` |
| Atendimento | `appointment` | lançamento ligado a paciente |
| Contrato / outra receita | `contract` | lançamento ligado a pagador |
| Recebimento | `receipt` | pagamento ou parcela |
| Paciente | `patient` | |
| Responsável | `guardian` | |
| Pagador | `payer` | ex.: prefeitura |
| Parceiro | `partner` | recebe comissão |
| Comissão | `commission` | % do parceiro sobre cada recebimento, com o percentual guardado no recebimento |
| Material a repassar | `material` | adiantado pelo parceiro; conta no mês do lançamento |
| Repasse | `transfer` (`partnerTransfers`, `transferRows`) | comissão + material; o que o parceiro tem a receber no mês |
| Relatório do parceiro | `partnerReport` / `PartnerReportView` | linhas de comissão (`CommissionLine`), de material (`MaterialLine`) e o total, que é o repasse |
| Ocultar nomes dos pacientes | `hidePatientNames` / `nameInitials()` | "Paciente Teste" → "P. T." |
| Nota fiscal | `invoice` (`hasInvoice`) | |
| Imposto | `tax` | |
| Procedimento | `procedure` | |
| Forma de pagamento | `paymentMethod` | |
| Retorno | `followUp` | |
| Não agendado / Agendado / Compareceu / Desistiu | `unscheduled` / `scheduled` / `attended` / `dropped` | situação (`status`); as duas primeiras são "em aberto" (`OPEN_FOLLOW_UP_STATUSES`), as outras "concluído" (`DONE_FOLLOW_UP_STATUSES`). "Agendado" exige data |
| Data prevista | `dueDate` | opcional, menos em "Agendado" |
| Atrasados / Próximos / Sem data / Mais adiante / Concluídos | `overdue` / `upcoming` / `undated` / `later` / `done` | urgência (`urgency()`), calculada da data, da situação e da antecedência do alerta; são as abas da tela |
| Atendimento de origem | `entryId` (do retorno) | o atendimento que gerou o retorno, quando há |
| Custo fixo | `fixedCost` | um item (aluguel, internet) |
| Valor padrão | `defaultCents` | por mês; vazio = só conta o que for digitado mês a mês |
| Conta a partir de / Último mês | `activeFrom` / `activeUntil` | período em que o valor padrão vale |
| Valor do mês | `override` (`fixed_cost_overrides`) | digitado para um mês; vence o padrão. Origem do valor: `source` = `override` / `default` / `none` |
| Encerrar | `endFixedCost` | o item deixa de contar a partir de um mês |
| Novo valor vale a partir de | `fromMonth` (`updateFixedCost`) | mês em que um valor padrão novo começa; antes dele vale o antigo |
| Sucessor | `splitMonthOf`, `moveOverrides` | o item que continua outro com o valor padrão novo (mesma descrição e categoria) |
| Mudar meses passados | `confirmPastMonths`, `pastMonthsChanged` | confirmação explícita de uma alteração que muda o total de meses anteriores ao atual |
| Previsão (mês que ainda não chegou) | `forecast` (`StatementMonth`), `isForecastMonth` | custos fixos já contam; fica fora do total do ano (`realizedTotals`). Não confundir com o "Previsto" do lançamento |
| Sem parceiro | `partnerId: null` (`PartnerTransfer`, `TransferRow`) | material de lançamento sem parceiro: sai do lucro e não vai para o relatório de ninguém |
| Sem valor em <ano> | `inYear: false` | item de custo fixo que não conta em nenhum mês do ano |
| Desfazer (retorno) | `useQuickStatus` | grava de volta a situação anterior depois de uma mudança com um toque |
| Endereço reservado | `RESERVED_CLINIC_SLUGS` | nomes que não podem ser slug de clínica (`api`, `login`…) |
| Categoria | `category` | texto livre |
| Situação: Em aberto / Parcial / Pago | `open` / `partial` / `paid` | |
| Previsto | `forecast` | |
| Resumo mensal | `monthlySummary` | os números de um mês |
| Resumo (ano) | `YearlyStatement` / `getYearlyStatement` | doze meses, totais e parceiros com repasse |
| Resumo (mês) | `MonthStatement` / `getMonthStatement` | o resumo do mês e as quebras por tipo (`byKind`), procedimento (`byProcedure`), forma de pagamento (`byMethod`), parceiro (`transfers`) e custos fixos |
| Lucro antes dos custos fixos | `profitBeforeFixedCostsCents` | recebido − imposto − comissões − material |
| Logo da clínica | `clinicLogo` (`clinic_logos`) | PNG, JPEG ou WebP; público por `token` (coluna `version`), novo a cada envio |
| Tema | `ClinicTheme` (`clinics.theme`) | `lavanda`, `rosa-algodao`, `menta`, `ceu`; `<html data-theme>` |
| Marca no login | `loginBranding` / `getLoginBranding` | nome, logo e tema da clínica antes de entrar |
| Última clínica | cookie `gcop-last-clinic` | só o slug; mantido no "Sair" |
| Situação (cores) | `--status-open`, `--status-partial`, `--status-paid` | iguais em todos os temas |
| Urgência (cores) | `--urgency-overdue`, `--urgency-upcoming`, `--urgency-done` | atrasado, próximo, concluído |
| Ativo / Inativo | `active` | cadastros são desativados, não excluídos |
| Alíquota de nota fiscal | `taxRateBps` | em pontos-base |
| Antecedência do alerta de retorno | `followUpAlertDays` | |
| Usuários com acesso | `members` (`memberships`) | papéis `owner` (Responsável) e `admin` (Administrador) |
| Nome para busca | `searchName` / `searchKey()` | minúsculas, sem acentos |
| Faturamento | `revenue` | |
| Lucro líquido | `netProfit` | |
| Saldo (a receber) | `openCents` / `balanceCents` | valor − recebido; negativo se pagaram a mais |
| Recebido a mais | `overpaymentCents()` | permitido, com aviso na tela |
| Prévia | `forecast()` no formulário | mesmos cálculos do previsto |
| Horas (contrato) | `durationMinutes` | guardado em minutos; `parseHours` / `formatHours` |
| Hoje | `context.today` | data no fuso da clínica, lida uma vez por requisição |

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
| Comissão | `commission` | |
| Material a repassar | `material` | adiantado pelo parceiro |
| Repasse | `transfer` | comissão + material |
| Nota fiscal | `invoice` (`hasInvoice`) | |
| Imposto | `tax` | |
| Procedimento | `procedure` | |
| Forma de pagamento | `paymentMethod` | |
| Retorno | `followUp` | |
| Não agendado / Agendado / Compareceu / Desistiu | `unscheduled` / `scheduled` / `attended` / `dropped` | |
| Custo fixo | `fixedCost` | |
| Situação: Em aberto / Parcial / Pago | `open` / `partial` / `paid` | |
| Previsto | `forecast` | |
| Resumo mensal | `monthlySummary` | |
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

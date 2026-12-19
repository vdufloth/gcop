# Telas

Rota raiz de tudo que é da clínica: `/$clinic/...` (o slug da clínica). Fora disso só
existem `/` (redireciona), `/login` e `/api/...`. Interface em pt-BR, pensada primeiro
para celular.

| # | Tela | Rota | Aba de origem | Estado |
|---|---|---|---|---|
| 1 | Início | `/$clinic` | — | parcial (números do mês) |
| 2 | Lançamentos | `/$clinic/lancamentos` | Atendimentos | fase 4 |
| 3 | Recebimentos | `/$clinic/recebimentos` | Recebimentos | fase 4 |
| 4 | Retornos | `/$clinic/retornos` | Retornos | fase 5 |
| 5 | Pacientes | `/$clinic/pacientes` | (nome digitado) | fase 3 |
| 6 | Contratos e outras receitas | `/$clinic/contratos` | (linha avulsa) | fase 3/4 |
| 7 | Custos fixos | `/$clinic/custos-fixos` | Custos Fixos | fase 6 |
| 8 | Resumo | `/$clinic/resumo` | Resumo Mensal | fase 6 |
| 9 | Relatório do parceiro | `/$clinic/relatorios/parceiro` | Relatório Parceiro | fase 7 |
| 10 | Configurações | `/$clinic/configuracoes` | Parâmetros | fase 3 |

## 1. Início
Números do mês corrente (faturamento, recebido, em aberto, lucro líquido), retornos
atrasados e próximos, lançamentos em aberto. Atalhos: novo lançamento, registrar
recebimento.

## 2. Lançamentos
- Lista por mês, com filtro por situação, parceiro e tipo; selo de situação
  (Em aberto / Parcial / Pago).
- Formulário: data, tipo, paciente (busca com criação na hora) ou pagador,
  procedimento, parceiro, valor, nota fiscal, material, observações. Mostra a prévia de
  imposto, comissão, repasse e lucro enquanto digita.
- Detalhe: dados, lista de recebimentos, ações "registrar recebimento" e "agendar
  retorno".

## 3. Recebimentos
Lista por mês (data, paciente/pagador, valor, forma de pagamento, imposto, comissão,
lucro). Inclusão rápida escolhendo um lançamento em aberto; o valor sugerido é o saldo.

## 4. Retornos
Abas: Atrasados, Próximos, Sem data, Concluídos, com as contagens do painel. Cada item
mostra paciente, procedimento e observações do atendimento de origem, data prevista e
dias restantes; ações: mudar status, mudar data, abrir WhatsApp do responsável.

## 5. Pacientes
Busca por nome; cadastro (nome, nascimento, responsável, WhatsApp, observações);
histórico de lançamentos e retornos.

## 6. Contratos e outras receitas
Pagadores (nome, observações) e seus lançamentos do tipo contrato.

## 7. Custos fixos
Grade item × mês do ano. Cada item tem descrição, categoria e valor padrão; a célula
do mês mostra o valor efetivo e permite digitar um valor diferente. Total por mês e por
item.

## 8. Resumo
Tabela anual com as colunas do resumo mensal (uma coluna de repasse por parceiro),
totais do ano e detalhe do mês.

## 9. Relatório do parceiro
Escolha de mês e parceiro; lista de comissões, lista de material, total a receber;
página de impressão para gerar PDF pelo navegador.

## 10. Configurações
Parceiros e % de comissão, procedimentos, formas de pagamento, alíquota de nota fiscal,
antecedência do alerta de retorno, usuários com acesso.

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
| 5 | Pacientes | `/$clinic/pacientes`, `/$clinic/pacientes/$patientId` | (nome digitado) | feito (históricos: fases 4 e 5) |
| 6 | Contratos e outras receitas | `/$clinic/contratos` | (linha avulsa) | parcial (pagadores; lançamentos: fase 4) |
| 7 | Custos fixos | `/$clinic/custos-fixos` | Custos Fixos | fase 6 |
| 8 | Resumo | `/$clinic/resumo` | Resumo Mensal | fase 6 |
| 9 | Relatório do parceiro | `/$clinic/relatorios/parceiro` | Relatório Parceiro | fase 7 |
| 10 | Configurações | `/$clinic/configuracoes` | Parâmetros | feito |

## Navegação

Definida em `src/components/clinic-nav.tsx` (lista `NAV`). No celular, barra inferior
com os destinos principais (no máximo quatro) e o botão "Mais", que abre uma folha com
os demais destinos e "Sair". Em telas largas, todos os destinos ficam em uma linha
abaixo do cabeçalho. Cada fase acrescenta sua linha em `NAV`.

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
- Lista: busca por nome ignorando maiúsculas e acentos (`?q=`), no máximo 50 nomes;
  botão "Novo paciente".
- Cadastro e edição em diálogo (`components/patient-dialog.tsx`, reutilizável no
  formulário de lançamento): nome, nascimento, responsável, WhatsApp, observações. Nome
  repetido gera um aviso com link para os homônimos e a opção "Cadastrar mesmo assim".
- Ficha (`/$clinic/pacientes/$patientId`): dados e edição; histórico de lançamentos
  (fase 4) e de retornos (fase 5) ainda como "em breve".

## 6. Contratos e outras receitas
Pagadores (nome, observações): lista, cadastro, edição e ativar/desativar. Os
lançamentos do tipo contrato de cada pagador entram na fase 4.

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
Abas: Clínica (nome, alíquota de nota fiscal em %, antecedência do alerta de retorno),
Parceiros (nome e % de comissão), Procedimentos, Formas de pagamento e Usuários (lista
somente leitura: nome, e-mail e papel). Itens não são excluídos: são desativados com a
chave "Ativo", somem das listas de escolha e continuam aqui com o selo "Inativo".

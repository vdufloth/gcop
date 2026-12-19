# Telas

Rota raiz de tudo que é da clínica: `/$clinic/...` (o slug da clínica). Fora disso só
existem `/` (redireciona), `/login` e `/api/...`. Interface em pt-BR, pensada primeiro
para celular.

| # | Tela | Rota | Aba de origem | Estado |
|---|---|---|---|---|
| 1 | Início | `/$clinic` | — | parcial (números do mês, lançamentos em aberto, atalhos; retornos: fase 5) |
| 2 | Lançamentos | `/$clinic/lancamentos`, `/novo`, `/$entryId`, `/$entryId/editar` | Atendimentos | feito ("agendar retorno": fase 5) |
| 3 | Recebimentos | `/$clinic/recebimentos` | Recebimentos | feito |
| 4 | Retornos | `/$clinic/retornos` | Retornos | fase 5 |
| 5 | Pacientes | `/$clinic/pacientes`, `/$clinic/pacientes/$patientId` | (nome digitado) | feito (histórico de retornos: fase 5) |
| 6 | Contratos e outras receitas | `/$clinic/contratos` | (linha avulsa) | feito |
| 7 | Custos fixos | `/$clinic/custos-fixos` | Custos Fixos | fase 6 |
| 8 | Resumo | `/$clinic/resumo` | Resumo Mensal | fase 6 |
| 9 | Relatório do parceiro | `/$clinic/relatorios/parceiro` | Relatório Parceiro | fase 7 |
| 10 | Configurações | `/$clinic/configuracoes` | Parâmetros | feito |

## Navegação

Definida em `src/components/clinic-nav.tsx` (lista `NAV`). No celular, barra inferior
com os destinos principais (no máximo quatro) e o botão "Mais", que abre uma folha com
os demais destinos e "Sair". Em telas largas, todos os destinos ficam em uma linha
abaixo do cabeçalho. Cada fase acrescenta sua linha em `NAV`. Principais hoje: Início,
Lançamentos, Recebimentos e Pacientes.

Endereço que não existe dentro da clínica, ou registro excluído, mostra "Página não
encontrada" sem perder o cabeçalho e a navegação: `notFoundComponent` da rota `$clinic`
para endereços sem tela e `ClinicNotFound` em cada tela cujo carregamento pode
responder "não encontrado". Clínica inexistente ou sem acesso cai na página da raiz.

## 1. Início
Números do mês corrente (faturamento, recebido, em aberto, lucro líquido); atalhos
"Novo lançamento" e "Registrar recebimento" (abre Recebimentos com o diálogo aberto);
os 10 lançamentos mais antigos com saldo a receber, de qualquer mês, com link para o
detalhe. O bloco "Retornos" (atrasados e próximos) está marcado como espaço da fase 5.

## 2. Lançamentos
- Lista por mês (`?month=YYYY-MM`; sem o parâmetro, o mês corrente no fuso da clínica),
  com mês anterior/próximo e "Mês atual" (`MonthPicker`). Filtros por situação
  (`status`), parceiro (`partner`) e tipo (`kind`), também na URL. Cada linha: data,
  paciente ou pagador, procedimento ou descrição, valor, recebido e o selo de situação
  (Em aberto / Parcial / Pago). Totais do que está listado: faturado, recebido (tudo
  que já entrou desses lançamentos, em qualquer mês) e em aberto.
- Formulário (`/novo` e `/$entryId/editar`, `-entry-form.tsx`): data, tipo
  (atendimento / contrato), paciente (busca enquanto digita, com "Cadastrar novo
  paciente" abrindo o `PatientDialog`) ou pagador, procedimento, valor, material a
  repassar, parceiro, comissão (% deste lançamento), nota fiscal, observações; em
  contratos, descrição e horas. A prévia de imposto, comissão, repasse e lucro usa
  `forecast` e `commissionRateToFreeze` do domínio. Só registros ativos aparecem para
  escolher (mais o que o lançamento já usa). `/novo` aceita `?kind=`, `?payer=` e
  `?patient=` para os atalhos das outras telas.
- Detalhe (`/$entryId`): dados, previsto, situação (valor, recebido, em aberto),
  recebimentos com imposto, comissão e lucro de cada um; ações "Registrar
  recebimento", "Editar", "Excluir" (com confirmação) e, em atendimentos, "Agendar
  retorno" desativado até a fase 5.

## 3. Recebimentos
Lista por mês (data, paciente/pagador, valor, forma de pagamento, imposto, comissão,
lucro), com link para o lançamento, e os totais do mês. "Registrar recebimento"
(`components/receipt-dialog.tsx`, também usado no detalhe do lançamento): escolhe um
lançamento com saldo, de qualquer mês, buscando por paciente ou pagador; o valor
sugerido é o saldo, a data é hoje. Valor acima do saldo mostra um aviso e exige
"Salvar mesmo assim". Cada recebimento pode ser editado (data, valor, forma,
observações) e excluído.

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
  do paciente (mais novo primeiro) com o atalho "Novo lançamento"; histórico de
  retornos (fase 5) ainda como "em breve".

## 6. Contratos e outras receitas
Um cartão por pagador (nome, observações, ativar/desativar, edição) com os lançamentos
do tipo contrato daquele pagador, cada um com link para o detalhe, e o atalho "Novo
lançamento", que abre o formulário já com o tipo contrato e o pagador escolhidos.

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

# Telas

Rota raiz de tudo que é da clínica: `/$clinic/...` (o slug da clínica). Fora disso só
existem `/` (redireciona), `/login` e `/api/...`. Interface em pt-BR, pensada primeiro
para celular.

| # | Tela | Rota | Aba de origem | Estado |
|---|---|---|---|---|
| 1 | Início | `/$clinic` | — | parcial (números do mês, lançamentos em aberto, atalhos; retornos: fase 5) |
| 2 | Lançamentos | `/$clinic/lancamentos`, `/novo`, `/em-aberto`, `/$entryId`, `/$entryId/editar` | Atendimentos | feito ("agendar retorno": fase 5) |
| 3 | Recebimentos | `/$clinic/recebimentos` | Recebimentos | feito |
| 4 | Retornos | `/$clinic/retornos` | Retornos | fase 5 |
| 5 | Pacientes | `/$clinic/pacientes`, `/$clinic/pacientes/$patientId` | (nome digitado) | feito (histórico de retornos: fase 5) |
| 6 | Contratos e outras receitas | `/$clinic/contratos` | (linha avulsa) | feito |
| 7 | Custos fixos | `/$clinic/custos-fixos` | Custos Fixos | feito |
| 8 | Resumo | `/$clinic/resumo`, `/$clinic/resumo/$month` | Resumo Mensal | feito |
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
Números do mês corrente (faturamento, recebido, em aberto — com "pago a mais" à parte
— e lucro líquido, "após material e custos fixos"), com a nota de que Recebido e Lucro
seguem a data do pagamento; atalhos "Novo lançamento" e "Registrar recebimento" (abre
Recebimentos com o diálogo aberto); os 10 lançamentos mais antigos com saldo a
receber, de qualquer mês, e o link para a visão "Em aberto" com a contagem e o total. O bloco "Retornos" (atrasados e próximos) está marcado como espaço da fase 5.

## 2. Lançamentos
- Lista por mês (`?month=YYYY-MM`; sem o parâmetro, o mês corrente no fuso da clínica),
  com mês anterior/próximo, um campo para ir a qualquer mês e "Mês atual"
  (`MonthPicker`). Filtros por situação (`status`), parceiro (`partner`) e tipo
  (`kind`), também na URL; os controles respondem na hora e cliques seguidos se somam
  (`useSearchFilters`). Mês ou parceiro desconhecido na URL cai no padrão, e os
  controles mostram o valor aplicado. "Filtrar por nome" (paciente ou pagador)
  estreita o mês carregado sem ir para a URL. Cada linha: data, paciente ou pagador,
  procedimento ou descrição, valor, recebido ("falta" ou "pago a mais") e o selo de
  situação. Totais do que está listado: faturado, "recebido destes lançamentos" (tudo
  que já entrou deles, em qualquer mês) e em aberto.
- Em aberto (`/em-aberto`): lançamentos de qualquer mês com saldo (em aberto e
  parciais), do mais antigo ao mais novo, com o total a receber; 50 por vez, "Ver
  mais" (`?show=`), até 500. Ligada do Início e da lista.
- Formulário (`/novo` e `/$entryId/editar`, `-entry-form.tsx`): data, tipo
  (atendimento / contrato), paciente (busca enquanto digita, com "Cadastrar novo
  paciente" abrindo o `PatientDialog`) ou pagador, procedimento, valor, material a
  repassar, parceiro, comissão (% deste lançamento), nota fiscal, observações; em
  contratos, descrição e horas. A prévia de imposto, comissão, repasse e lucro usa
  `forecast` e `commissionRateToFreeze` do domínio. Só registros ativos aparecem para
  escolher (mais o que o lançamento já usa). `/novo` aceita `?kind=`, `?payer=` e
  `?patient=` para os atalhos das outras telas (paciente inexistente ou inativo é
  ignorado). Um lançamento novo começa com o último parceiro, forma de pagamento e
  nota fiscal usados naquele aparelho (`lib/device-choices.ts`, por clínica e
  usuário; nada de paciente é guardado) e tem "Recebido agora": revela valor (o do
  lançamento) e forma de pagamento e grava o recebimento junto. Comissão inválida
  mostra o erro na hora e a prévia fica sem números; campo vazio = padrão do parceiro.
  Valor abaixo do já recebido e data a mais de 1 ano pedem "Salvar mesmo assim". Na
  edição, um aviso lembra que os recebimentos já registrados mantêm imposto e
  comissão; a rota não guarda cache (`gcTime: 0`) e o formulário é refeito a cada
  versão do lançamento. Sair com algo digitado pede confirmação (`useDirtyGuard`).
- Detalhe (`/$entryId`): dados, previsto, situação (valor, recebido, em aberto),
  recebimentos com imposto, comissão e lucro de cada um; ações "Registrar
  recebimento", "Editar", "Excluir" (com confirmação; se houver recebimentos ou
  retornos, um aviso diz de saída que não pode e por quê) e, em atendimentos,
  "Agendar retorno" desativado até a fase 5.

## 3. Recebimentos
Lista por mês (data, paciente/pagador, valor, forma de pagamento em linha própria,
imposto, comissão, lucro), com link para o lançamento; totais do mês ("Lucro dos
recebimentos", antes de material e custos fixos) e o total por forma de pagamento;
filtros por nome e por forma de pagamento, no navegador. "Registrar recebimento"
(`components/receipt-dialog.tsx` + `receipt-target.tsx`, abertos por
`useReceiptDialogs`, também no detalhe do lançamento): escolhe um lançamento com
saldo, de qualquer mês, buscando por paciente ou pagador; o valor sugerido é o saldo,
a data é hoje, a forma de pagamento é a última usada no aparelho. Valor acima do saldo
ou data a mais de 1 ano mostram um aviso e exigem "Salvar mesmo assim". Cada
recebimento pode ser editado (data, valor, forma, observações; a linha já traz o
saldo, sem nova consulta) e excluído.

## 4. Retornos
Abas: Atrasados, Próximos, Sem data, Concluídos, com as contagens do painel. Cada item
mostra paciente, procedimento e observações do atendimento de origem, data prevista e
dias restantes; ações: mudar status, mudar data, abrir WhatsApp do responsável.

## 5. Pacientes
- Lista: busca por nome ignorando maiúsculas e acentos, no máximo 50 nomes. O nome
  buscado não vai para a URL (a busca é um POST, `-patient-search.ts`). "Mostrar
  inativos" inclui os desativados. "Novo paciente" cadastra e fica na lista, com um
  toast que leva à ficha.
- Cadastro e edição em diálogo (`components/patient-dialog.tsx`, reutilizável no
  formulário de lançamento): nome, nascimento, responsável, WhatsApp, observações. Nome
  repetido (no cadastro ou ao renomear) gera um aviso com link para os homônimos, o
  responsável ou o nascimento de cada um, e a opção "Cadastrar/Salvar mesmo assim".
  Diálogos com algo digitado perguntam "Descartar alterações?" antes de fechar por
  Esc ou toque fora.
- Ficha (`/$clinic/pacientes/$patientId`): dados e edição; "Desativar"/"Reativar";
  "Excluir" só quando não há lançamentos nem retornos; histórico de lançamentos
  do paciente (mais novo primeiro) com o atalho "Novo lançamento"; histórico de
  retornos (fase 5) ainda como "em breve".

## 6. Contratos e outras receitas
Um cartão por pagador (nome, observações, ativar/desativar, edição) com os 5
lançamentos mais recentes daquele pagador ("Ver todos" carrega o resto), cada um com
link para o detalhe, e o atalho "Novo
lançamento", que abre o formulário já com o tipo contrato e o pagador escolhidos.

## 7. Custos fixos
Ano em `?year=` (sem o parâmetro, o ano corrente da clínica), com `YearPicker`.
`?month=YYYY-MM` abre naquele mês (e no ano dele): é o link que vem do detalhe do mês
no Resumo.

- **Telas largas (`lg`):** grade item × 12 meses (`-cost-grid.tsx`), com total por
  item (última coluna) e por mês (última linha). Valores sem "R$" (a legenda avisa).
  Valor padrão em texto normal; valor digitado para o mês em negrito sublinhado; mês
  que não conta, "—". Cada célula é um botão que abre o valor daquele mês. A partir de
  `xl` a grade ocupa as margens da página; entre `lg` e `xl` rola de lado com a
  primeira coluna fixa.
- **Celular:** doze colunas não cabem, então um mês por vez (`-month-list.tsx`):
  seletor de mês (anterior, lista dos doze, próximo), dois cartões (custos do mês e
  total do ano) e a lista de itens com o valor do mês e a origem ("padrão", selo "valor
  do mês" ou "não conta"). Tocar no item abre o valor do mês; o lápis abre o item.
- **Valor do mês** (`-month-dialog.tsx`): digitar outro valor; campo vazio ou "Voltar
  ao valor padrão" desfaz. A dica diz qual é o padrão ou por que o mês não conta.
- **Item** (`-item-dialog.tsx`): descrição, categoria (texto livre, com sugestão das
  categorias já usadas), valor padrão por mês (vazio = só conta o que for digitado mês
  a mês), "Conta a partir de" (num item novo já vem o mês corrente) e "Último mês".
  Na edição: "Encerrar…" (escolhe o mês a partir do qual deixa de contar) e
  "Excluir…" (só quando o item não conta em nenhum mês anterior ao atual; senão um
  aviso manda encerrar).
- Itens cujo período fica todo fora do ano mostrado (e sem valor digitado nele)
  aparecem numa lista à parte, "Fora de AAAA", só com o lápis.

Os diálogos são abertos por `useFixedCostDialogs` (`-cost-dialogs.tsx`).

## 8. Resumo
- **Ano** (`/$clinic/resumo`, `?year=`): as colunas da aba Resumo Mensal
  (`-columns.ts`): lançamentos, faturamento, recebido, imposto, comissões, material,
  uma coluna "Repasse <parceiro>" para cada parceiro com repasse no ano, lucro antes
  dos custos fixos, custos fixos, lucro líquido e em aberto (só saldos positivos; o
  número líquido da planilha não aparece). Em telas largas, tabela com uma linha por
  mês e a linha de totais do ano (`-year-table.tsx`; valores sem "R$", negativos em
  vermelho; o nome do mês abre o detalhe). No celular (`-month-cards.tsx`), o total do
  ano como lista com todas as colunas e um cartão por mês com faturamento, recebido,
  lucro líquido e em aberto; o cartão abre o detalhe, que tem todas as colunas.
- **Mês** (`/$clinic/resumo/$month`): os quatro cartões do Início; "Resultado do mês"
  (recebido − imposto − comissões − material = lucro antes dos custos fixos; − custos
  fixos = lucro líquido); "Atendimentos e contratos" (faturado e recebido de cada
  tipo, com links para os Lançamentos do mês, filtrados por tipo, e para os
  Recebimentos do mês); faturamento por procedimento; recebido por forma de pagamento;
  repasse por parceiro (comissão + material); custos fixos do mês, item a item, com o
  selo "valor do mês" e o link para a tela de custos fixos naquele mês. `MonthPicker`
  troca de mês. Mês inexistente na URL mostra "Página não encontrada".

Os cartões do Início levam ao detalhe do mês corrente e mostram os mesmos números, ao
centavo (mesmo cálculo: `monthlySummary`).

## 9. Relatório do parceiro
Escolha de mês e parceiro; lista de comissões, lista de material, total a receber;
página de impressão para gerar PDF pelo navegador.

## 10. Configurações
Abas: Clínica (nome, alíquota de nota fiscal em %, antecedência do alerta de retorno),
Parceiros (nome e % de comissão), Procedimentos, Formas de pagamento e Usuários (lista
somente leitura: nome, e-mail e papel). Itens não são excluídos: são desativados com a
chave "Ativo", somem das listas de escolha e continuam aqui com o selo "Inativo".

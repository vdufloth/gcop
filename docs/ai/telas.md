# Telas

Rota raiz de tudo que é da clínica: `/$clinic/...` (o slug da clínica). Fora disso só
existem `/` (redireciona), `/login` e `/api/...`. Interface em pt-BR, pensada primeiro
para celular.

| # | Tela | Rota | Aba de origem | Estado |
|---|---|---|---|---|
| 1 | Início | `/$clinic` | — | feito (números do mês, lançamentos em aberto, atalhos, retornos) |
| 2 | Lançamentos | `/$clinic/lancamentos`, `/novo`, `/em-aberto`, `/$entryId`, `/$entryId/editar` | Atendimentos | feito |
| 3 | Recebimentos | `/$clinic/recebimentos` | Recebimentos | feito |
| 4 | Retornos | `/$clinic/retornos` | Retornos | feito |
| 5 | Pacientes | `/$clinic/pacientes`, `/$clinic/pacientes/$patientId` | (nome digitado) | feito |
| 6 | Contratos e outras receitas | `/$clinic/contratos` | (linha avulsa) | feito |
| 7 | Custos fixos | `/$clinic/custos-fixos` | Custos Fixos | fase 6 |
| 8 | Resumo | `/$clinic/resumo` | Resumo Mensal | fase 6 |
| 9 | Relatório do parceiro | `/$clinic/relatorios/parceiro` | Relatório Parceiro | feito |
| 10 | Configurações | `/$clinic/configuracoes` | Parâmetros | feito |

## Navegação

Definida em `src/components/clinic-nav.tsx` (lista `NAV`). No celular, barra inferior
com os destinos principais (no máximo quatro) e o botão "Mais", que abre uma folha com
os demais destinos e "Sair". Em telas largas, todos os destinos ficam em uma linha
abaixo do cabeçalho. Cada fase acrescenta sua linha em `NAV`. Principais hoje: Início,
Lançamentos, Recebimentos e Pacientes; Retornos fica em "Mais", com o selo de atrasados.

Endereço que não existe dentro da clínica, ou registro excluído, mostra "Página não
encontrada" sem perder o cabeçalho e a navegação: `notFoundComponent` da rota `$clinic`
para endereços sem tela e `ClinicNotFound` em cada tela cujo carregamento pode
responder "não encontrado". Clínica inexistente ou sem acesso cai na página da raiz.

## 1. Início
Números do mês corrente (faturamento, recebido, em aberto — com "pago a mais" à parte
— e lucro líquido, "após material e custos fixos"), com a nota de que Recebido e Lucro
seguem a data do pagamento; atalhos "Novo lançamento" e "Registrar recebimento" (abre
Recebimentos com o diálogo aberto); os 10 lançamentos mais antigos com saldo a
receber, de qualquer mês, e o link para a visão "Em aberto" com a contagem e o total. Depois,
"Retornos atrasados" e "Próximos retornos": os 5 primeiros de cada (mais atrasado e
mais próximo primeiro), com o link do WhatsApp, a contagem e o link para a tela de
Retornos (as ações ficam lá).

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
  "Agendar retorno" (abre o diálogo de retorno com o paciente e o atendimento de
  origem). Em atendimentos, a seção "Retornos" lista os retornos criados a partir
  dele, com as mesmas ações da tela de Retornos.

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
Abas: Atrasados, Próximos, Sem data, Mais adiante e Concluídos, cada uma com a sua
contagem; a aba fica em `?tab=` (`-tabs.ts`) e responde na hora (`useSearchFilters`).
Atrasados vêm do mais atrasado ao mais recente; Próximos e Mais adiante, do mais
próximo ao mais distante; Concluídos, os 100 alterados por último (os demais ficam na
ficha do paciente). Cada item (`components/follow-up-list.tsx`) mostra o paciente (link
para a ficha), "Previsto para dd/mm/aaaa · em N dias / atrasado há N dias / hoje /
amanhã" (em vermelho quando atrasado; concluídos ficam só com a data), o atendimento
de origem (link, procedimento e observações dele), as observações do retorno e o selo
de situação.

Ações de cada item (`useFollowUpDialogs`, em `components/follow-up-dialogs.tsx`, usado
também no detalhe do lançamento e na ficha do paciente):

- um toque para "Agendado" (só em "Não agendado"), "Compareceu" e "Desistiu".
  "Agendado" em retorno sem data abre o diálogo pedindo a data;
- "Compareceu" (por um toque ou pelo diálogo de edição) oferece "Agendar o próximo
  retorno?", com a data em hoje + 6 meses e os atalhos de 3, 4 e 6 meses; "Agora não"
  dispensa;
- editar (lápis): data prevista (com os atalhos e "Sem data"), situação (as quatro) e
  observações; é por aqui que um concluído é reaberto;
- excluir (lixeira), com confirmação;
- "WhatsApp": abre `https://wa.me/<número>` do responsável em outra aba, sem texto
  preenchido; só aparece quando o paciente tem telefone.

"Novo retorno" (`components/follow-up-dialog.tsx`) escolhe o paciente com o
`PatientPicker` (só ativos; dá para cadastrar na hora), data prevista opcional,
situação (Não agendado / Agendado) e observações. A partir do lançamento ou da ficha, o
paciente já vem fixo; a partir do lançamento os atalhos de meses contam da data do
atendimento, nos outros casos de hoje.

O menu mostra a quantidade de retornos atrasados ao lado de "Retornos" (e em "Mais",
no celular), relida a cada carregamento de tela (`components/follow-up-badge.tsx`).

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
  retornos do paciente (mais novo primeiro, qualquer situação, com as ações da tela
  de Retornos) e, com o paciente ativo, o atalho "Novo retorno".

## 6. Contratos e outras receitas
Um cartão por pagador (nome, observações, ativar/desativar, edição) com os 5
lançamentos mais recentes daquele pagador ("Ver todos" carrega o resto), cada um com
link para o detalhe, e o atalho "Novo
lançamento", que abre o formulário já com o tipo contrato e o pagador escolhidos.

## 7. Custos fixos
Grade item × mês do ano. Cada item tem descrição, categoria e valor padrão; a célula
do mês mostra o valor efetivo e permite digitar um valor diferente. Total por mês e por
item.

## 8. Resumo
Tabela anual com as colunas do resumo mensal (uma coluna de repasse por parceiro),
totais do ano e detalhe do mês.

## 9. Relatório do parceiro
`/$clinic/relatorios/parceiro` (em "Mais" no celular). O endereço guarda o mês
(`?month=`), o parceiro (`?partner=<id>`, nunca o nome) e `?names=initials`
(`-report-search.ts`).

- **Todos os parceiros** (sem `partner`): o total a repassar no mês e uma linha por
  parceiro (comissões, material, total) que abre o relatório dele no mesmo mês.
  Aparecem os parceiros ativos e os inativos que têm algo no mês. Sem parceiros:
  atalho para Configurações.
- **Um parceiro:** cabeçalho (parceiro, mês, "Gerado em" = hoje no fuso da clínica),
  cartões Comissões / Material / Total a receber, a lista de comissões (uma linha por
  recebimento: recebido em, paciente ou pagador, procedimento ou descrição, data do
  atendimento, valor recebido, % e comissão), a lista de material e o quadro de
  totais. No celular as listas são linhas empilhadas; em tela larga e no papel, tabelas
  (`-statement.tsx` renderiza as duas e mostra uma). Parceiro inativo continua na
  escolha, marcado "(inativo)". Mês sem nada: "Nada a repassar…". Id de parceiro que
  não é da clínica: "Página não encontrada".
- **Ocultar nomes dos pacientes:** troca o nome do paciente pelas iniciais ("P. T.")
  na tela e no PDF; o servidor já devolve só as iniciais. Pagador de contrato mantém o
  nome. O padrão é mostrar o nome completo: o parceiro atendeu aqueles pacientes (a
  planilha também mostrava).
- **Imprimir / salvar PDF:** botão que chama `window.print()` na mesma página. As
  regras de impressão (`-print-style.tsx`, montadas só nesta tela) usam A4 com margens
  de 15 mm × 12 mm, escondem cabeçalho, navegação, filtros e botões, mostram o nome da
  clínica, repetem o cabeçalho das tabelas em cada página e não quebram uma linha
  entre páginas. Não há rota `/imprimir`: o que se vê é o que se imprime, e o celular
  imprime o mesmo documento.

## 10. Configurações
Abas: Clínica (nome, alíquota de nota fiscal em %, antecedência do alerta de retorno),
Parceiros (nome e % de comissão), Procedimentos, Formas de pagamento e Usuários (lista
somente leitura: nome, e-mail e papel). Itens não são excluídos: são desativados com a
chave "Ativo", somem das listas de escolha e continuam aqui com o selo "Inativo".

# Telas

Rota raiz de tudo que é da clínica: `/$clinic/...` (o slug da clínica). Fora disso só
existem `/` (redireciona), `/login` e `/api/...` (autenticação, saúde e a imagem do
logo, `/api/clinics/$clinic/logo`). Interface em pt-BR, pensada primeiro para celular.

| # | Tela | Rota | Aba de origem | Estado |
|---|---|---|---|---|
| 1 | Início | `/$clinic` | — | feito |
| 2 | Lançamentos | `/$clinic/lancamentos`, `/novo`, `/em-aberto`, `/$entryId`, `/$entryId/editar` | Atendimentos | feito |
| 3 | Recebimentos | `/$clinic/recebimentos` | Recebimentos | feito |
| 4 | Retornos | `/$clinic/retornos` | Retornos | feito |
| 5 | Pacientes | `/$clinic/pacientes`, `/$clinic/pacientes/$patientId` | (nome digitado) | feito |
| 6 | Contratos e outras receitas | `/$clinic/contratos` | (linha avulsa) | feito |
| 7 | Custos fixos | `/$clinic/custos-fixos` | Custos Fixos | feito |
| 8 | Resumo | `/$clinic/resumo`, `/$clinic/resumo/$month` | Resumo Mensal | feito |
| 9 | Relatório do parceiro | `/$clinic/relatorios/parceiro` | Relatório Parceiro | feito |
| 10 | Configurações | `/$clinic/configuracoes` | Parâmetros | feito |

## Cabeçalho

Em toda tela da clínica (`routes/$clinic/route.tsx`): o logo da clínica (até 32 px de
altura, `alt` com o nome), com o nome ao lado em telas a partir de `sm`, e "Sair". Sem
logo, ou se a imagem falhar, só o nome. A tela de login não mostra logo: ela não é de
uma clínica. Cabeçalho e navegação não vão para o papel (`print:hidden`).

## Navegação

Definida em `src/components/clinic-nav.tsx` (lista `NAV`), na ordem de uso: Início,
Lançamentos, Recebimentos, Pacientes, Retornos, Resumo, Relatório do parceiro, Custos
fixos, Contratos, Configurações. No celular, barra inferior com os quatro primeiros e
o botão "Mais", que abre uma folha com os demais, na mesma ordem, e "Sair". Em telas
largas (`md`), todos os destinos ficam abaixo do cabeçalho: uma linha a partir de
1024 px (com ícones a partir de `xl`); mais estreito que isso a linha quebra em duas,
nunca rola de lado. "Retornos" leva o selo com a quantidade de atrasados (no celular,
também ao lado de "Mais"). Uma tela nova acrescenta sua linha em `NAV`.

Endereço que não existe dentro da clínica, ou registro excluído, mostra "Página não
encontrada" sem perder o cabeçalho e a navegação: `notFoundComponent` da rota `$clinic`
para endereços sem tela e `ClinicNotFound` em cada tela cujo carregamento pode
responder "não encontrado". Clínica inexistente ou sem acesso cai na página da raiz.

## 1. Início
Números do mês corrente (faturamento, recebido, em aberto — com "pago a mais" à parte
— e lucro líquido, "após material e custos fixos"): os quatro cartões são um link para
o Resumo daquele mês (`/$clinic/resumo/$month`), que mostra os mesmos números ao
centavo, e a nota abaixo deles (Recebido e Lucro seguem a data do pagamento) repete o
link como "Ver o resumo do mês"; atalhos "Novo lançamento" e "Registrar recebimento" (abre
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
  ignorado). Um atendimento novo começa com o último parceiro, forma de pagamento e
  nota fiscal usados naquele aparelho (`lib/device-choices.ts`, por clínica e
  usuário; nada de paciente é guardado). Um contrato (aberto pelo atalho de
  Contratos) começa sem parceiro e sem nota, só com a forma de pagamento lembrada, e
  salvar um contrato não muda o parceiro e a nota lembrados. Todo lançamento novo
  tem "Recebido agora": revela valor (o do
  lançamento) e forma de pagamento e grava o recebimento junto. Comissão inválida
  mostra o erro na hora e a prévia fica sem números; campo vazio = padrão do parceiro.
  Valor abaixo do já recebido e data a mais de 1 ano pedem "Salvar mesmo assim". Na
  edição, um aviso lembra que os recebimentos já registrados mantêm imposto e
  comissão; a rota não guarda cache (`gcTime: 0`) e o formulário é refeito a cada
  versão do lançamento. Sair com algo digitado pede confirmação (`useDirtyGuard`).
- Detalhe (`/$entryId`): dados, previsto, situação (valor, recebido, em aberto),
  recebimentos com imposto, comissão e lucro de cada um; ações "Registrar
  recebimento", "Editar", "Excluir" (com confirmação; se houver recebimentos ou
  retornos, um aviso diz de saída que não pode e por quê: "Ele tem 2 recebimentos e
  1 retorno. Exclua-os antes…") e, em atendimentos,
  "Agendar retorno" (abre o diálogo de retorno com o paciente e o atendimento de
  origem). Em atendimentos, a seção "Retornos" lista os retornos criados a partir
  dele, com as mesmas ações da tela de Retornos.

## 3. Recebimentos
Lista por mês (data, paciente/pagador, valor, forma de pagamento em linha própria,
imposto, comissão, lucro), com link para o lançamento; totais do mês ("Lucro dos
recebimentos", antes de material e custos fixos, com o link "Resumo do mês" para onde
está o lucro líquido) e o total por forma de pagamento;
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
situação (Não agendado / Agendado) e observações. "Agendado" exige a data (é o dia da
consulta marcada): o campo Situação avisa, e salvar sem data responde "Informe a data
para marcar o retorno como agendado.". A partir do lançamento ou da ficha, o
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
  repasse por parceiro (comissão + material; o nome do parceiro abre o relatório
  dele naquele mês, cujo total é o mesmo valor); custos fixos do mês, item a item, com o
  selo "valor do mês" e o link para a tela de custos fixos naquele mês. `MonthPicker`
  troca de mês. Mês inexistente na URL mostra "Página não encontrada".

Os cartões do Início levam ao detalhe do mês corrente e mostram os mesmos números, ao
centavo (mesmo cálculo: `monthlySummary`).

## 9. Relatório do parceiro
`/$clinic/relatorios/parceiro` (em "Mais" no celular; também se chega pelo "Repasse
por parceiro" do Resumo do mês). O endereço guarda o mês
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
- **Imprimir / salvar PDF:** botão que abre a impressão do navegador na mesma página,
  depois que as imagens carregaram (`printPage`). No papel: A4 com margens de 15 mm ×
  12 mm (`-print-style.tsx`, montado só nesta tela); no topo da primeira página, o
  logo da clínica (até 18 mm de altura; sem logo, só o nome) e o nome; sem cabeçalho
  do app, navegação, título da tela, filtros e botões; o cabeçalho das tabelas se
  repete em cada página e nenhuma linha se parte entre páginas. Não há rota `/imprimir`: o que se vê é o que se imprime, e o celular
  imprime o mesmo documento.

## 10. Configurações
Abas: Clínica (nome, alíquota de nota fiscal em %, antecedência do alerta de retorno
e o logo), Parceiros (nome e % de comissão), Procedimentos, Formas de pagamento e Usuários (lista
somente leitura: nome, e-mail e papel). Itens não são excluídos: são desativados com a
chave "Ativo", somem das listas de escolha e continuam aqui com o selo "Inativo".

**Logo da clínica** (`-logo-form.tsx`, na aba Clínica): mostra o logo atual ou "Nenhum
logo cadastrado."; "Escolher imagem" / "Trocar imagem" abre o seletor de arquivo e
envia na hora; "Remover" pede confirmação. Aceita PNG, JPEG e WebP, reconhecidos pelo
conteúdo do arquivo (nome e extensão não contam; SVG é recusado). No navegador
(`lib/logo-file.ts`): imagem com mais de 512 px de lado ou mais de 1 MB é redesenhada
com 512 px no lado maior e enviada como WebP; a que já é pequena vai como está;
arquivo acima de 15 MB ou que não é imagem é recusado sem enviar. O servidor confere
tudo de novo (até 1 MB e 2000 px de lado) e responde a mensagem em português.

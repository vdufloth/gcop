# Telas

Rota raiz de tudo que é da clínica: `/$clinic/...` (o slug da clínica). Fora disso só
existem `/` (redireciona), `/login` e `/api/...` (autenticação, saúde e a imagem do
logo, `/api/logos/$token`, pública). Interface em pt-BR, pensada primeiro para celular,
no tema da clínica (`interface.md`, "Tema por clínica").

| # | Tela | Rota | Aba de origem | Estado |
|---|---|---|---|---|
| 1 | Início | `/$clinic` | — | feito |
| 2 | Atendimentos | `/$clinic/atendimentos`, `/novo`, `/proximos`, `/em-aberto`, `/$appointmentId`, `/$appointmentId/editar` (`/lancamentos/...` redireciona, com os filtros) | Atendimentos | feito |
| 3 | Recebimentos | `/$clinic/recebimentos` | Recebimentos | feito |
| 4 | Retornos | `/$clinic/retornos` | Retornos | feito |
| 5 | Pacientes | `/$clinic/pacientes`, `/$clinic/pacientes/$patientId`, `/$clinic/pacientes/$patientId/editar`, `/fichas/$formId`, `/fichas/$formId/preencher` | (nome digitado); ficha de saúde em papel | feito |
| 6 | Outras receitas | em `/$clinic/recebimentos` (`/contratos` redireciona para Configurações → Pagadores) | (linha avulsa) | feito |
| 7 | Despesas | `/$clinic/despesas` | Custos Fixos | feito |
| 7b | Fluxo de caixa | `/$clinic/fluxo-de-caixa` (`/custos-fixos` redireciona para cá) | — | feito |
| 7c | Notas fiscais | `/$clinic/notas-fiscais` | — | feito |
| 8 | Resumo mensal | `/$clinic/resumo`, `/$clinic/resumo/$month` | Resumo Mensal | feito |
| 9 | Relatório do parceiro | `/$clinic/relatorios/parceiro` | Relatório Parceiro | feito |
| 10 | Configurações | `/$clinic/configuracoes` | Parâmetros | feito |
| 11 | Minha conta | `/$clinic/conta` | — | feito |

A coluna Estado inclui a rodada de correção das fases 5–7 (roadmap 7.2). Cada tela
tem o seu spec de navegador em `e2e/specs/` (roadmap 8.1).

Toda tela define o título do documento (aba do navegador, histórico, nome do PDF):
"<Tela> · <Clínica> · GCOP" (`clinicHead`). A ficha do paciente e o detalhe do
atendimento usam "Paciente" e "Atendimento", sem nomes; o detalhe do mês, "Resumo de
<mês>"; o relatório de um parceiro, "Repasse – <parceiro> – <AAAA-MM>" (é o nome
sugerido para o PDF). Uma tela que não pôde ser mostrada diz por quê no lugar do nome
dela: "Página não encontrada", "Sem conexão" ou "Algo deu errado" (`failedScreen` em
`lib/page-title.ts`), com a clínica quando ela existe; fora de uma clínica,
"Página não encontrada · GCOP".

Comum a todas as telas (fase 9.2a):

- **Antes de o app assumir a página**, os controles não respondem ao toque e o
  `<body>` fica `aria-busy` (ver "Antes de o app assumir a página" em
  `interface.md`).
- **Celular e tela de toque:** campos com texto de 16 px (o iOS não dá zoom) e
  controles com pelo menos 44 px de altura (botões de ícone também de largura);
  interruptores com área de toque maior que o desenho.
- **Avisos (toasts):** embaixo, acima da barra inferior e da área segura, no celular e
  no tablet; no canto inferior direito a partir de `xl`. Nunca cobrem o cabeçalho.
  Com um diálogo ou uma folha aberta, nenhum aparece; o que ainda serve ("Desfazer", "Ver
  o mês", erro) volta quando ele fecha. Aviso com botão fica 8 segundos.
- **Salvo em outro mês:** se o mês do que foi salvo não é o da tela, o aviso diz qual
  ("Recebimento registrado em fevereiro de 2027.") e oferece "Ver o mês". Vale para
  atendimento, recebimento, outra receita, despesa e nota.
- **Excluir, remover, descartar, encerrar:** o botão que confirma tem a cor de perigo, e o
  diálogo diz o que será perdido (de quem, data, valor ou o começo do texto). O que pode ser
  refeito (Desativar, Desfazer pagamento, Voltar para "A receber", Sair) fica na cor do tema.
- **Diálogos de formulário:** os campos rolam e os botões ficam fixos embaixo, à
  vista mesmo em 360×640; o X de fechar tem 44 px no celular.
- **Abas** (paciente, Retornos): uma linha só, que rola de lado no celular, com
  esmaecido e seta no lado que ainda tem abas; a aba escolhida (por toque, teclado ou
  endereço) fica sempre fora do esmaecido. Em Configurações, abaixo de 1024 px, as abas
  dão lugar à lista "Área".
- **Escolha de mês:** duas listas, mês em português e ano (2000 a 2099), em vez do
  campo de mês do navegador (`MonthSelect`); nos seletores de mês das listas, com as
  setas de mês anterior e próximo ao lado. Nos diálogos de despesa a lista de anos é curta
  (do ano passado, ou do ano do vencimento, a dez anos à frente).
- **Textos com limite** (nomes 120, textos 2000, categoria 60): contador perto do
  limite; passou, o campo fica inválido e salvar responde com a mensagem do caso de
  uso. O campo não corta o que foi digitado ou colado.
- **Texto longo sem espaços** quebra em vez de empurrar a tela de lado.

Teclado e leitor de tela (fase 9.2b, detalhes em "Acessibilidade" de
`interface.md`):

- **Entrar volta à página pedida:** um endereço da clínica aberto sem sessão leva a
  `/login?redirect=<caminho>`; depois de entrar, abre aquela página (com `?month=`,
  `?year=` e afins), se for de uma clínica do usuário. Qualquer outra coisa vai a `/`.
  O mesmo vale ao trocar de tela com a sessão encerrada; aí o login diz "Sua sessão
  terminou. Entre de novo para continuar." (`?ended=true`), o que não aparece para quem só
  abriu um endereço sem sessão.
- **Sessão encerrada ao salvar:** abre "Sua sessão terminou", com o e-mail preenchido
  e a página encoberta; o que foi digitado continua lá. Entrou: o salvar continua sozinho. Outra conta: a página
  recarrega na clínica dela, sem nada do que estava na tela. "Cancelar" vai ao login,
  perguntando antes se há algo digitado. Outra conta aberta em outra aba conta como
  sessão encerrada: nada é gravado por ela.
- **Campo vazio ou inválido:** mensagem embaixo de cada campo, todas de uma vez, com o
  foco no primeiro; vale também para o que só o servidor confere (nome repetido).
- **"Voltar" do navegador** (fase 15.3): desfaz a troca de mês, de ano, do parceiro do
  relatório e da aba da ficha do paciente; trocas seguidas do mesmo controle contam como
  uma. Filtros, visões, abas de Retornos e de Configurações, "Ver mais" e "Mostrar
  inativos" não criam passo. Voltando a uma lista, ela está como foi deixada: linhas,
  rolagem, filtro por nome, busca e painel "Filtros" (que só ficam na memória da página);
  cada mês tem o seu filtro por nome. Salvar um atendimento ou o cadastro do paciente, ou concluir uma ficha de saúde, tira
  o formulário do caminho: o "voltar" não o reabre.
- **"Voltar" com um diálogo aberto** (fase 15.12): fecha o diálogo e a tela fica como
  estava, com o foco no botão que o abriu. Com algo digitado pergunta antes, uma vez
  ("Descartar as alterações deste formulário?"); dizendo não, nada se perde. Um diálogo
  sobre outro fecha primeiro. Enquanto salva, o "voltar" não faz nada: a resposta aparece
  no próprio diálogo. "Avançar" não o reabre. O menu da conta também fecha no "voltar".
- **Paciente ou atendimento excluído** (fase 15.12): aberto a partir da lista, a exclusão
  volta a ela como estava; aberto de outro lugar, a lista toma o lugar dele. O "voltar" não
  cai em "não encontrado".
- **O link "← Atendimentos"** (e os outros acima do título) volta à lista de onde a pessoa
  veio, como foi deixada; vindo de outro lugar, em aba nova ou depois de recarregar, é um
  link comum. O que diz um ano ou uma aba só volta se for aquele.
- **Carregando** (fase 15.4): o controle mostra a escolha na hora e, passados 0,35 s, uma
  barra fina no alto da tela diz que os dados ainda vêm; a mesma de antes de o app
  assumir a página.
- **"Pular para o conteúdo":** o primeiro Tab de toda tela da clínica mostra o link,
  que leva o foco ao conteúdo (`<main id="conteudo">`), depois do cabeçalho e do menu.
- **Foco ao abrir um diálogo:** no primeiro campo (no celular, no próprio diálogo,
  sem abrir o teclado); confirmação e aviso abrem em "Cancelar"/"Fechar".
- **Foco ao trocar de tela:** no título da tela nova (também vindo das folhas "Mais" e "Registrar");
  setas de mês e filtros não mexem no foco. Se o "voltar" tira da tela o que estava com o
  foco, ele também vai ao título.
- **Foco depois de um diálogo:** fechar (Esc, Cancelar, X, depois de salvar) devolve o
  foco ao botão que abriu; se ele sumiu (linha excluída), ao título do bloco em que estava
  (o "Histórico") ou da tela. De um
  diálogo dentro de outro, volta para dentro do primeiro (paciente cadastrado em
  "Novo retorno": o foco vai a "Trocar").
- **Foco depois de um toque que tira a linha** ("Emitida hoje", "Agendado"): na linha
  seguinte ou no título da lista; depois de "Desfazer", na linha que voltou.
- **"Recarregar" num conflito** (páginas de edição): topo da página, foco no título.
- **Busca de paciente e de atendimento** (`SearchPicker`): setas percorrem os
  resultados, Enter escolhe, Esc fecha a lista (e só o segundo Esc fecha o diálogo);
  escolher leva o foco a "Trocar", e "Trocar" de volta à busca.
- **Prévia do atendimento** é lida pelo leitor de tela quando os números param de
  mudar (1,2 s), não a cada tecla.
- **Aviso com "Fechar":** um só controle com esse nome (o X fica só para o toque e o
  mouse).
- **Tabelas** têm legenda (visível ou só para leitor de tela) e cabeçalhos com
  `scope`; o selo "Inativo" fica ao lado do título, fora do nome dele.

## Cabeçalho e conta

Abaixo de `xl` (1280 px), toda tela da clínica (`routes/$clinic/route.tsx`) tem um
cabeçalho: o logo da clínica (até 32 px de altura, `alt` com o nome, sobre uma placa
clara) com o nome ao lado e, à direita, o círculo com as iniciais de quem entrou. Sem
logo, ou se a imagem falhar, só o nome. O cabeçalho é a faixa do tema (a cor clara do
tema sobre as flores). De `xl` para cima não há cabeçalho: o logo e o nome ficam no
alto do menu lateral (um logo largo vai acima do nome), e as iniciais, com o nome da
pessoa, no pé dele. O conteúdo fica
num painel branco (com o menu lateral, há flores nas margens); no Início, em cartões
brancos sobre o fundo do tema, sem painel nem flores.

As iniciais abrem o **menu da conta** (`components/account-menu.tsx`): "Minha conta" e
"Sair", o único da tela em qualquer largura, que pergunta "Sair da conta?" antes; Esc
na pergunta devolve o foco às iniciais. Cabeçalho e menus não vão para o papel
(`print:hidden`).

## Login

`/login`: e-mail e senha. Com a clínica conhecida, mostra o logo dela (ou o dente do
app, se não houver logo), o nome e "Entrar no GCOP", no tema dela, e o título da aba
vira "Entrar · <Clínica> · GCOP". A clínica vem do endereço pedido
(`?redirect=/<clínica>/…`) ou, sem ele, da última em que se entrou neste navegador
(cookie com só o endereço da clínica, que "Sair" mantém). Sem nenhum dos dois, ou com
uma clínica que não existe: o dente, "GCOP", "Gestão de Clínica Odontopediátrica" e o
tema padrão (Lavanda). O dente vem na cor do tema, sobre uma placa branca. Um cartão
só: no topo, a faixa do tema com o logo e o nome (um logo largo vai acima do nome);
embaixo, o formulário. No celular o cartão ocupa a tela e o formulário fica logo
abaixo da faixa; no computador, cartão no meio das flores (mais claras ali). Já com
sessão, vai direto à página pedida.

## Navegação

A lista de destinos é uma só, `NAV` em `src/components/clinic-nav.tsx`; uma tela nova
acrescenta sua linha nela.

**De `xl` (1280 px) para cima: menu lateral** (`components/clinic-sidebar.tsx`), com a
tela aberta marcada na cor clara do tema:

- sem título: Início, Atendimentos, Pacientes, Retornos;
- Dinheiro: Recebimentos, Despesas, Notas fiscais, Fluxo de caixa;
- Análise: Resumo mensal, Relatórios (o relatório do parceiro);
- no pé: Configurações e o menu da conta.

O botão no alto (ou Ctrl+B) recolhe o menu a uma coluna de ícones, com o nome de cada
um ao passar o mouse; o aparelho lembra a escolha por uma semana. As grades de doze
meses (Resumo mensal e Fluxo de caixa) abrem sempre com os ícones, porque precisam da
largura; abrir ou recolher o menu ali vale só até trocar de tela e não muda a escolha
lembrada para as outras.

**Abaixo de `xl`, celular e tablet: barra inferior** (`components/clinic-bottom-nav.tsx`)
com Início, Atendimentos, "+", Pacientes e "Mais".

- **"+" (Registrar)** (`components/register-sheet.tsx`) abre uma folha com Novo
  atendimento, Recebimento, Despesa e Paciente. O primeiro é uma tela; os outros abrem
  o formulário na lista correspondente (`?new=true`). Já estando na lista, o formulário
  abre sobre ela, com o mês e os filtros mantidos. Fechar o formulário tira o parâmetro
  do endereço.
- **"Mais"** abre uma folha com os demais destinos, na ordem da lista, e "Instalar app"
  (quando o aparelho permite; ver "Minha conta"). Nela, Recebimentos tem o ícone de mais
  em verde e Despesas o de menos em vermelho (`MONEY_IN` / `MONEY_OUT`).
  Nas telas que ficam nela, "Mais" aparece marcado como a tela aberta.
- As duas folhas abrem com o foco no X de fechar; Esc devolve o foco ao botão. O
  "voltar" do aparelho ou do navegador fecha a folha e continua na mesma tela.

"Retornos" leva o selo com a quantidade de atrasados, e "Mais" também (ali, "99+" acima
de 99, com o número exato para o leitor de tela); no menu
recolhido, um ponto vermelho sobre o ícone. O número vem com a casca da clínica, já no
HTML do servidor. "Notas fiscais" leva, em cinza, quantas notas há a emitir (o mesmo
número da tela); ele não soma ao selo de "Mais" nem aparece no menu recolhido.

A folha "Mais" rola sob o título e o X, com um esmaecido embaixo enquanto há mais; com o
celular deitado, tem duas colunas.

**Filtros no celular** (abaixo de `sm`; `ListFilters`, em Atendimentos, Recebimentos e
Despesas): a busca por nome fica à vista (Despesas não tem) e os demais abrem no botão
"Filtros", que conta os ativos; cada ativo aparece embaixo, com um toque para tirá-lo.

Endereço que não existe dentro da clínica, ou registro excluído, mostra "Página não
encontrada" sem perder o cabeçalho e a navegação: `notFoundComponent` da rota `$clinic`
para endereços sem tela e `ClinicNotFound` em cada tela cujo carregamento pode
responder "não encontrado". Clínica inexistente ou sem acesso cai na página da raiz.

## 1. Início
Quatro cartões iguais e duas listas, em cartões brancos direto sobre o fundo do tema
(sem o painel). Os quatro números têm o mesmo tamanho (`KpiCards`, uma fonte só, a que
faz caber o mais longo), só ficam vermelhos quando negativos, e cada cartão inteiro é um
link:

| Cartão | Número | No canto | Leva a |
|---|---|---|---|
| Lucro líquido | o do mês à vista, igual ao do Resumo | "em março" | `/resumo/$month` |
| Atendimentos | quantos no mês à vista | "em março" | `/atendimentos` (`?month=` se não for o corrente) |
| Próximos atendimentos | quem vem na antecedência de alerta da clínica | "1 é hoje" ou "até 30/03" | `/atendimentos/proximos` |
| Cobranças em aberto | tudo que falta receber, de qualquer mês | "1 atrasada" ou "5 cobranças" | `/atendimentos/em-aberto` |

Dois por linha no celular, os quatro em uma linha a partir de `md`. O rótulo fica sempre em
uma linha a partir de 360 px (a letra encolhe até 12 px com o cartão; em 320 px, "Cobranças
em aberto" pode usar duas, conforme o tema): no cartão estreito, "Próximos atendimentos" aparece só como "Próximos",
com o nome inteiro para o leitor de tela.

**Comparar meses (16):** a tela abre sempre no mês corrente. Lucro líquido e Atendimentos,
e só eles, voltam mês a mês e avançam até o corrente, juntos. No celular e no tablet,
deslizando o dedo sobre um dos dois (para a direita, o mês anterior); os pontinhos embaixo
deles são só o sinal disso e mostram onde se está. No computador, pelas setas nas bordas
dos dois cartões ("Mês anterior", "Próximo mês"); num aparelho de toque elas só aparecem
com o foco do teclado, e o leitor de tela as encontra. Fora do mês corrente, o nome do mês
fica na cor do tema, com o ano quando é outro ("dez/26"), e o cartão abre aquele mês. O número anterior
espera esmaecido até o novo chegar; se não chegar, o mês volta ao que estava, com um aviso.
O mês não vai para o endereço nem fica no aparelho: sair e voltar, ou tocar em "Início",
mostra o corrente.

Abaixo, lado a lado a
partir de `lg`, os 5 primeiros de cada lista (3 no celular):

- **Próximos atendimentos**: dia, paciente, "Sábado · Retorno" com a situação, ou
  "Segunda-feira · Restauração" com o parceiro. A linha abre a ficha do paciente
  (retorno) ou o atendimento; paciente desativado leva "Inativo". Embaixo do título,
  "Mostrando próximos 15 dias" (o número configurado; com 1, "Mostrando hoje e amanhã";
  com 0, "Mostrando só hoje") e, ao lado, "Ver todos".
- **Cobranças em aberto**: atrasadas primeiro ("Atrasada há 12 dias"), depois por data
  ("Desde" ou "Para"). "Receber" abre o recebimento do atendimento; "Recebi", o da outra
  receita (no celular o botão é só o ícone, com o nome inteiro para o leitor de tela, e
  fica ao lado do valor). "Ver as N" leva a Em aberto.
- **Homônimos:** quando duas linhas à vista são de pacientes diferentes com o mesmo
  nome, cada uma ganha, embaixo dele,
  "Resp. …" ou "Nasc. …"; sem isso, nada a mais.

De `xl` para cima, o título "Início" com a data e os botões "Registrar recebimento" (abre
Recebimentos com o diálogo aberto) e "Novo atendimento"; abaixo disso o título fica só
para leitor de tela e o "+" da barra faz o papel dos botões. Vazios: "Nada previsto para
os próximos 15 dias." (com "Ver retornos"), "Nenhuma cobrança em aberto." e, na clínica
que nunca teve atendimento, retorno nem outra receita, "Comece por aqui" no lugar das duas listas. Retornos atrasados não
aparecem aqui: ficam no número do menu. Notas a emitir ficam em Notas fiscais.

## 2. Atendimentos
- Lista por mês (`?month=YYYY-MM`; sem o parâmetro, o mês corrente no fuso da clínica),
  com mês anterior/próximo, as listas de mês e ano para ir a qualquer mês e "Mês atual"
  (`MonthPicker`; no celular, "Hoje", na mesma linha a partir de 360 px). Filtros por situação (`status`) e parceiro
  (`partner`), também na URL; os controles respondem na hora e cliques seguidos se somam
  (`useSearchFilters`). Mês ou parceiro desconhecido na URL cai no padrão, e os
  controles mostram o valor aplicado. "Filtrar por paciente"
  estreita o mês carregado sem ir para a URL. A partir de `lg` (1024 px) a lista é
  uma tabela (`AppointmentTable`): Data, Paciente, Procedimento,
  Parceiro, Valor, Recebido, Falta (ou "pago a mais"), NF ("Não", "A emitir" ou
  "Emitida") e Situação; o cabeçalho
  fica preso no alto ao rolar e a linha inteira abre o atendimento (o link é o nome).
  De 768 a 1023 px, a mesma tabela com cinco colunas (Data, Paciente, Valor, Falta e
  Situação): procedimento, parceiro e nota ficam embaixo do nome.
  No celular, cartões (`AppointmentList`): paciente; data,
  procedimento, parceiro e "NF a emitir" ou "NF emitida"; recebido e falta; valor e selo. O mês vem
  inteiro do servidor (totais e filtros valem para ele todo) e a lista mostra 50
  linhas por vez: as seguintes aparecem ao chegar ao fim (rolagem infinita) ou em
  "Mostrar mais", com "Mostrando 50 de N atendimentos."; trocar mês ou filtro volta
  às primeiras 50 (`useProgressiveRows`, `LoadMore`). Totais do que está listado:
  valor, "recebido destes atendimentos" (tudo que já entrou deles, em qualquer
  mês) e em aberto.
- Próximos atendimentos (`/proximos`): todos os retornos em aberto de hoje em diante e os
  atendimentos já lançados com data futura, dentro da antecedência de alerta, com
  "Mostrando próximos X dias". Cada linha de retorno, ou de atendimento que também tem
  retorno no dia, traz o que diferencia homônimos e o WhatsApp do responsável; paciente
  desativado leva "Inativo"; 50 por vez. O retorno de hoje tem o botão "Compareceu", com a
  oferta do próximo e "Desfazer" (só aqui, não no Início); as outras ações e os atrasados
  ficam em Retornos, com link no pé. Ligada do Início.
- Em aberto (`/em-aberto`): tudo que falta receber, de qualquer mês, com o mesmo total do
  Início. Primeiro as outras receitas a receber (com "Recebi" e editar), depois os
  atendimentos com saldo (em aberto e parciais), do mais antigo ao mais novo, 50 por
  vez, "Ver mais" (`?show=`), até 500. Ligada do Início e da lista.
- Formulário (`/novo` e `/$appointmentId/editar`, `-appointment-form.tsx`): data, paciente (busca enquanto digita, com "Cadastrar novo
  paciente" abrindo o `PatientDialog`), procedimento, valor, material a
  repassar, parceiro, comissão (% deste atendimento), nota fiscal, observações. A prévia de imposto, comissão, repasse e lucro usa
  `forecast` e `commissionRateToFreeze` do domínio. A partir de `lg` (1024 px) são duas
  colunas: os campos à esquerda e, à direita, sempre à vista, a prévia como uma conta (valor,
  menos imposto, comissão e material, lucro previsto, e o repasse ao parceiro), os avisos e
  "Cancelar"/"Salvar" (`SidePreview`); abaixo disso, uma coluna com os botões no fim. Escolher
  um procedimento com preço padrão preenche o valor vazio, com "Preço padrão do
  procedimento." embaixo; trocar de procedimento troca (ou esvazia) o preço em que ninguém
  mexeu, e um valor digitado ou já salvo nunca muda. Com um valor, material ou comissão que
  não dá para ler, a prévia mostra "—" no lugar dos números. Só registros ativos aparecem para
  escolher (mais o que o atendimento já usa). `/novo` aceita
  `?patient=` para os atalhos das outras telas (paciente inexistente ou inativo é
  ignorado). Um atendimento novo começa com o último parceiro, forma de pagamento e
  nota fiscal usados naquele aparelho (`lib/device-choices.ts`, por clínica e
  usuário; nada de paciente é guardado). Ligar "Com nota fiscal" mostra uma linha já
  preenchida ("Emitida hoje · R$ …", o valor acompanha o do atendimento), com "Mudar dados da nota" e "Nota já emitida" para desligar; quando o app liga sozinho (última
  escolha), a nota só vem como emitida se da última vez foi. Todo atendimento novo
  tem "Recebido agora": revela valor (o do
  atendimento) e forma de pagamento e grava o recebimento junto. Comissão inválida
  mostra o erro na hora e a prévia fica sem números; campo vazio = padrão do parceiro.
  Valor abaixo do já recebido e data a mais de 1 ano pedem "Salvar mesmo assim". Na
  edição, um aviso lembra que os recebimentos já registrados mantêm a
  comissão; a rota não guarda cache (`gcTime: 0`) e o formulário é refeito a cada
  versão do atendimento. Sair com algo digitado pede confirmação (`useDirtyGuard`).
- Detalhe (`/$appointmentId`): selo da situação e, quando falta nota, "NF a emitir" (leva
  à seção "Notas fiscais"), dados, previsto, situação (valor, recebido, em aberto),
  recebimentos com a comissão de cada um, "Notas fiscais" (quando deve ter nota ou tem: a
  lista, quanto falta ou passa, "Emitida hoje" e "Registrar nota"); ações "Registrar
  recebimento", "Editar", "Excluir" (com confirmação; se houver recebimentos, notas ou
  retornos, um aviso diz de saída que não pode e por quê: "Ele tem 2 recebimentos e
  1 retorno. Exclua-os antes…") e
  "Agendar retorno" (abre o diálogo de retorno com o paciente e o atendimento de
  origem); no celular, numa linha só, os três últimos viram ícones com nome para leitor de tela. Os alertas de saúde do paciente e a seção "Anotação
  clínica" (`-clinical-note.tsx`) vêm antes dos valores: campo na própria tela enquanto
  não há anotação; depois, o texto com "Editar"/"Excluir" (no dia) ou "Complementar".
  "Marcar dentes" abre o odontograma do paciente com a data do atendimento.
  Com anotação, o atendimento não pode ser excluído. A seção "Retornos" lista os retornos criados a partir
  dele, com as mesmas ações da tela de Retornos.

## 3. Recebimentos
Lista por mês: a partir de `lg` (1024 px) uma tabela (`ReceiptTable`: Data,
Paciente / pagador com link para o atendimento, Procedimento / descrição (as
observações em cinza embaixo do procedimento, cortadas em duas linhas, com o texto
todo na dica), Forma de pagamento, Valor, Comissão e os botões
editar e excluir; cabeçalho preso ao rolar, a linha inteira abre o atendimento); de 768 a
1023 px, a mesma tabela sem a coluna do procedimento, que vai com as observações para baixo do
nome; no celular, cartões (`ReceiptList`: paciente
ou pagador, data e procedimento, forma de pagamento em linha própria,
comissão, observações). Como em Atendimentos, o mês vem inteiro e a lista
mostra 50 por vez, com rolagem infinita e "Mostrar mais"; totais do mês (recebido e
comissão, com o link "Resumo do mês" para onde está o lucro) e o total por forma de pagamento;
filtros por nome (só na tela), por forma de pagamento (`?method=<id>` ou `none`, sem forma) e por origem (`?source=appointment|other`). `?new=true` abre "Registrar
recebimento", ao chegar ou já estando na tela, e sai do endereço ao fechar. "Registrar recebimento"
(`components/receipt-dialog.tsx` + `receipt-target.tsx`, abertos por
`useReceiptDialogs`, também no detalhe do atendimento): escolhe um atendimento com
saldo, de qualquer mês, buscando por paciente; o valor sugerido é o saldo,
a data é hoje, a forma de pagamento é a última usada no aparelho. Valor acima do saldo
ou data a mais de 1 ano mostram um aviso e exigem "Salvar mesmo assim". Cada
recebimento pode ser editado (data, valor, forma, observações; a linha já traz o
saldo, sem nova consulta) e excluído.

## 4. Retornos
Abas: Atrasados, Próximos, Sem data, Mais adiante e Concluídos, cada uma com a sua
contagem; a aba fica em `?tab=` (`-tabs.ts`) e responde na hora (`useSearchFilters`).
Atrasados vêm do mais atrasado ao mais recente; Próximos e Mais adiante, do mais
próximo ao mais distante; Concluídos, do encerrado por último ao mais antigo, 50 por vez
("Mostrar mais"), com os antigos, de antes de o app guardar o dia, no fim. "Filtrar por
paciente" vale para todas as abas, muda as contagens e acha também os concluídos ainda não
carregados; o nome não vai para o endereço. Se a busca falhar, a tela diz e oferece
"Tentar de novo". Cada item (`components/follow-up-list.tsx`) mostra o paciente (link
para a ficha; com uma segunda linha, "Resp. …" ou "Nasc. …", que distingue pacientes
de mesmo nome, e o selo "Inativo" quando for o caso), "Previsto para dd/mm/aaaa · em N dias / atrasado há N dias / hoje /
amanhã" (em vermelho quando atrasado; o concluído diz "Compareceu em dd/mm/aaaa" ou
"Desistiu em …", e o antigo sem esse dia continua com "Previsto para …"), o atendimento
de origem (link, procedimento e observações dele), as observações do retorno
(cortadas em três linhas, com "Ver tudo") e o selo de situação.

Ações de cada item (`useFollowUpDialogs`, em `components/follow-up-dialogs.tsx`, usado
também no detalhe do atendimento e na ficha do paciente):

- um toque para "Agendado" (só em "Não agendado"), "Compareceu" e "Desistiu" (botões
  de 40 px de altura; no celular, dois por linha com o WhatsApp, e editar e excluir no
  canto de cima). "Agendado" em retorno sem data abre o diálogo pedindo a data.
  Enquanto grava, os botões daquela linha ficam desativados com "Salvando…"; as
  outras linhas continuam livres. O aviso de confirmação traz "Desfazer";
- "Compareceu" (por um toque ou pelo diálogo de edição) oferece "Agendar o próximo
  retorno?", com a data em hoje + 6 meses e os atalhos de 3, 4 e 6 meses; "Agora não"
  dispensa. Paciente inativo não recebe a oferta. O diálogo só abre quando há o que
  oferecer e nunca fecha outro que a pessoa tenha aberto enquanto isso;
- editar (lápis): data prevista (com os atalhos e "Sem data"), situação (as quatro) e
  observações; é por aqui que um concluído é reaberto;
- excluir (lixeira), com confirmação;
- "WhatsApp": abre `https://wa.me/<número>` do responsável em outra aba, sem texto
  preenchido; só aparece quando o telefone do responsável é um celular.
- editar e excluir dizem de quem é o retorno no nome acessível ("Editar retorno de
  Paciente Teste (Resp. …)").

"Novo retorno" (`components/follow-up-dialog.tsx`) escolhe o paciente com o
`PatientPicker` (só ativos; dá para cadastrar na hora), data prevista opcional,
situação (Não agendado / Agendado) e observações. "Agendado" exige a data (é o dia da
consulta marcada): o campo Situação avisa, e salvar sem data responde "Informe a data
para marcar o retorno como agendado.". A partir do atendimento ou da ficha, o
paciente já vem fixo; a partir do atendimento os atalhos de meses contam da data do
atendimento ("a partir do atendimento"), nos outros casos de hoje.

O menu mostra a quantidade de retornos atrasados ao lado de "Retornos" (e em "Mais",
abaixo de `xl`); ver "Navegação".

## 5. Pacientes
- `?new=true` abre "Novo paciente", ao chegar ou já estando na lista, e sai do endereço
  ao fechar.
- Lista: busca pelo nome do paciente ou do responsável, ignorando maiúsculas e
  acentos, em páginas de 50 vindas do servidor (paginação por cursor, na ordem do
  nome): a página seguinte chega ao rolar até o fim ou em "Mostrar mais" e entra
  embaixo; nova busca ou "Mostrar inativos" recomeçam da primeira. O nome buscado não
  vai para a URL (a busca e as páginas são POST, `-patient-search.ts`). "Mostrar
  inativos" (`?inactive=true`) inclui os desativados. A partir de `md` (768 px), uma tabela
  (`-patient-rows.tsx`): Nome (com "Inativo"), Responsável, WhatsApp, Nascimento
  (data e, embaixo, a idade: "(6 anos)"), Últ. atendimento (o atendimento mais
  recente até hoje) e Próximo retorno (a data prevista mais cedo entre os retornos
  em aberto, na cor da urgência, com "atrasado há N dias" ou "em N dias" embaixo
  quando atrasado ou perto; "Sem data" se nenhum tem data; "—" sem retorno em
  aberto); a linha inteira abre a ficha. De 768 a 1023 px o WhatsApp fica embaixo do
  responsável. No celular, cartões: nome, responsável ·
  WhatsApp · "Nasc. 17/05/2020 (6 anos)" (`patientListDetails`, o que separa
  homônimos) e "Último atendimento … · Próximo retorno …". Ao escolher paciente
  (`PatientPicker`, no atendimento e no retorno), a busca também acha pelo nome do
  responsável, mostra o responsável na segunda linha e usa uma consulta leve
  (`searchPatientChoices`: 8 ativos, sem atendimentos nem retornos). "Novo paciente" cadastra e fica na lista, com um toast que leva à
  ficha.
- Cadastro rápido em diálogo (`components/patient-dialog.tsx`, reutilizável no
  formulário de atendimento): nome, nascimento, responsável, WhatsApp, observações. O
  resto se completa em "Editar cadastro". Nome repetido (no cadastro ou ao renomear)
  gera um aviso com link para os homônimos (`components/homonym-warning.tsx`), o
  responsável ou o nascimento de cada um, e a opção "Cadastrar/Salvar mesmo assim".
  Diálogos com algo digitado perguntam "Descartar alterações?" antes de fechar por
  Esc ou toque fora.
- "Editar cadastro" (`/$clinic/pacientes/$patientId/editar`,
  `$patientId/-registration-form.tsx`): página com nome, sexo, nascimento, CPF, CEP,
  endereço, número, bairro, cidade, um bloco para a mãe, um para o pai, "Adicionar
  outro responsável" (parentesco, até 6 no total) e observações. Cada responsável tem
  nome, profissão, local de trabalho, CPF, celular e e-mail; um deles é o "Contato da
  clínica (recebe o WhatsApp)". Só o nome do paciente é obrigatório. Quem foi
  cadastrado sem parentesco aparece primeiro, com "Não informado" para escolher. CPF,
  CEP, celular e e-mail são conferidos ao sair do campo (`CheckedInput`) e de novo ao
  salvar; a mensagem aparece sem mover a página, para o toque em "Salvar" não se perder.
  Se o salvamento é recusado, o foco vai ao campo marcado ou, sem nenhum, à mensagem.
  Perto de "Salvar", "Falta corrigir" lista cada campo recusado com o dono ("Mãe, CPF"), e
  o toque leva ao campo (`-refused-fields.tsx`, nomes de `fieldNames`). Com mais de um
  "Outro responsável", os blocos são numerados; "Remover" fica no fim do bloco e pergunta
  antes se há algo escrito nele. O contato sem celular é avisado de que não há como enviar
  WhatsApp.
  Escolher como contato um responsável em branco, havendo outro preenchido, é recusado
  (`isContactBlank`). Sair com algo digitado pergunta antes. O link de voltar traz o nome do
  paciente.
- Página do paciente (`/$clinic/pacientes/$patientId`): botão "Editar cadastro", a faixa
  de alertas de saúde (`components/health-alerts.tsx`, da última ficha concluída; sem
  ficha concluída, não aparece; todo alerta está sempre à vista, e um longo é cortado em duas
  linhas com "ver ficha") e cinco abas (`?tab=ficha`, `?tab=odontograma`, `?tab=historico`,
  `?tab=financeiro`):
  - **Resumo:** o cadastro (nascimento com a idade, responsável e observações sempre; os
    demais campos só quando preenchidos), a situação da ficha de saúde com o próximo
    passo, o próximo retorno em aberto (`nextOpen`), os 3 últimos atendimentos e
    desativar/excluir;
  - **Ficha de saúde:** todas as fichas, da mais nova à mais antiga (`-health-forms.tsx`):
    rascunho (Continuar, Descartar) ou concluída (o que mudou desde a anterior, "Marcar
    como arquivada", "Ver e imprimir"). Só um rascunho por vez;
  - **Odontograma** (`-odontogram.tsx`, desenho em `components/odontogram/`): as duas
    arcadas com os dentes, visões "Boca hoje", "Decíduos" e "Permanentes", atalhos para a
    boca toda e o painel do dente (o que há na posição, vistas de frente e de cima, nova
    marcação e evolução). O tratamento de canal tem um sinal no meio da coroa, por cima do
    que mais houver: ponto cheio (tratado) ou anel vazio (planejado), com legenda. No
    celular, "Registrar marcação" fica preso acima da barra inferior e diz tudo o que será
    gravado (dente, condição, faces, tipo e a data que não é hoje), sem cortar nada, e
    "Preencher a boca toda" fica recolhido depois da primeira vez. Data diferente de hoje é
    destacada, com "Usar hoje". "Desfazer" vale para o último preenchimento da boca, no mesmo
    dia e enquanto nada mudou depois; "Ver a evolução do N" abre o dente que já saiu da
    boca. `?dia=` é a data inicial das marcações, vinda do atendimento;
  - **Histórico** (`-history.tsx`): linha do tempo com anotações, fichas, atendimentos e
    retornos encerrados, filtro por tipo e "Nova anotação" (visita sem atendimento). Dentes:
    uma linha por dente. Anotação com mais de 8 linhas tem "Ver mais" (no atendimento, inteira);
  - **Financeiro:** todos os atendimentos e todos os retornos.
  "Desativar"/"Reativar"
  (sem retornos em aberto, desativa na hora; com retornos em aberto, pede
  confirmação, diz quantos são e oferece marcá-los como "Desistiu" — desmarcado por
  padrão, eles continuam abertos);
  "Excluir" só quando não há atendimentos, retornos, fichas de saúde, anotações nem odontograma. Com o paciente
  ativo, os atalhos "Novo atendimento" e "Novo retorno".
- Preencher ficha (`/fichas/$formId/preencher`, `-editor.tsx`): uma seção por vez, na
  ordem do papel, com a lista de seções ao lado (no celular, um seletor). Cada pergunta
  tem botões de opção ou texto; o "Qual?" só aparece com a opção que o pede. Numa
  atualização, o que mudou leva "Mudou · antes: …". O rascunho é salvo sozinho no
  servidor (`-draft-saver.ts`: pouco depois de cada mudança, ao sair e quando o celular
  põe a página em segundo plano), com o estado à vista e "Tentar de novo" se falhar ou
  não houver resposta em 20 s. Se a resposta se perde mas o servidor gravou, o app
  reconhece a própria gravação em vez de acusar conflito; mudança feita em outra tela
  pede "Recarregar", com aviso do que se perde. Data ou CPF pela metade não impede de
  salvar o resto. "Conferida, próxima seção" marca a seção; a
  última etapa pede quem respondeu, documentos e a data da ficha, traz as seções que faltam
  conferir como botões que levam a elas, e conclui. "Recarregar" volta à seção em que se
  estava (guardada só na memória da página).
- Ver e imprimir a ficha (`/fichas/$formId`, `-sheet.tsx` e `-print-style.tsx`): só
  leitura, com a hora da conclusão e nome, parentesco, RG e CPF de quem respondeu; "Imprimir / salvar PDF" manda ao papel a própria tela, com logo, nome e cor
  da clínica, alertas no topo e o espaço da assinatura no fim. O título (nome do PDF)
  não diz de quem é a ficha.

## 6. Outras receitas
Vivem em Recebimentos. "Registrar recebimento" pergunta "Recebimento de: Atendimento /
Outra receita"; o segundo (`components/other-revenue-fields.tsx`) pede pagador (com
"Novo pagador…" no próprio campo), descrição, valor, a chave "Já recebido" (ligada: dia e forma
de pagamento; desligada: "Previsto para"), nota fiscal, parceiro, comissão e
observações. "Outras receitas a receber" fica no alto da tela enquanto houver alguma, de
qualquer mês, com o total e as atrasadas primeiro: "Recebi" abre dia, valor e forma, e
um valor menor oferece "Manter R$ … a receber"; o lápis edita ou exclui. Trocar o mês ou
um filtro, abaixo dela, não sobe a tela. O que já foi
recebido aparece na lista do mês, sem página própria (a linha não abre nada), e o
editar traz "Voltar para “A receber”…", o botão das notas dela, que já diz como estão
("Nota a emitir…", "Notas fiscais (1), falta emitir…" ou "Notas fiscais (1)…"), e
"Excluir…" (com nota registrada, a pergunta diz quantas são e onde excluí-las), e diz o parceiro e a comissão que ficaram. "Com nota fiscal" abre a mesma
linha do atendimento. Data a mais de 1 ano e valor acima do previsto pedem "Salvar mesmo
assim"; trocar a origem com algo digitado pergunta antes. Os diálogos são de
`useReceiptDialogs`, também no Início.

## 7. Despesas
`/$clinic/despesas` ("Despesas", ao lado de Recebimentos; fase 11, no lugar dos custos fixos). Mês
em `?month=` (`MonthPicker`; sem o parâmetro, o mês atual), filtros na URL:
`?category=` (categoria do plano de contas, `CategorySelect` agrupado por grupo) e
`?status=` (`due` a pagar, `overdue` vencida, `paid` paga). `?new=true` abre "Nova
despesa", ao chegar ou já estando na tela, e sai do endereço ao fechar. `?basis=cash` (os links do fluxo de caixa) lista o mês como o fluxo de caixa
o conta — pagas no mês e, em mês futuro, as a pagar que vencem nele —, com um aviso e
"Ver as que vencem no mês" para voltar ao normal.

- Aviso no topo quando há **despesas vencidas em outros meses** (quantas e quanto),
  com o link "Ver a mais antiga, de <mês>" (abre aquele mês filtrado por vencidas).
- Três cartões: despesas (vencendo no mês), pagas e a pagar; com filtro, somam só o
  filtrado. No celular são uma caixa só, baixa, e a descrição da tela some: a lista
  começa logo.
- Despesa de grupo "só no caixa" leva a etiqueta **"Só no caixa"**, e a frase abaixo dos
  totais diz quanto do total não desconta do lucro do Resumo.
- Lista do mês por vencimento: tabela a partir de `lg` (vencimento, descrição com o
  ícone de "repete todo mês", categoria e grupo, situação, pago em, valor, ações),
  cartões abaixo; rolagem infinita como as outras listas. Ações: "Pagar" (só nas não
  pagas) e o lápis.
- **Nova despesa / Editar** (`-expense-dialog.tsx`): descrição, categoria, valor,
  vencimento e observações. Só na nova: "Repete todo mês" (com "Último mês"
  opcional: gera uma despesa por mês no mesmo dia, até dezembro do ano que vem ou até o
  último mês, se vier antes; depois disso, "Gerar até") e "Já está paga" / "A primeira já está paga" com a data. Numa despesa
  recorrente, a edição pergunta **"Só <mês>"** ou **"<mês> e os meses seguintes ainda
  não pagos"**. Saídas: "Desfazer pagamento…" (paga; avisa que o valor pago continua), "Encerrar recorrência…"
  (escolhe o mês a partir do qual deixa de acontecer; as não pagas dali em diante
  são excluídas; antes de confirmar, diz quantas são, quantas já venceram e quantas
  estão diferentes da recorrência atual; sem conseguir contar, o botão vira "Conferir de novo") e "Excluir…" (paga avisa que o caixa do mês do pagamento muda).
- **Pagar** (`-pay-dialog.tsx`): "Pago em" (hoje proposto, nunca futuro) e "Valor
  pago" (com juros ou desconto, vira o valor da despesa).

Os diálogos são abertos por `useExpenseDialogs` (`-expense-dialogs.tsx`).

## 7b. Fluxo de caixa
`/$clinic/fluxo-de-caixa` ("Fluxo de caixa"; painel largo e menu em ícones, `staticData.widePanel`). Ano em `?year=` (`YearPicker`),
`?month=` abre naquele mês (e no ano dele) e `?view=all` mostra "Geral". O endereço
antigo `/custos-fixos` (com `?year=`/`?month=`) redireciona para cá.

- Linhas (`-cash-flow-rows.ts`): **Entradas** — Recebimentos (abre por forma de
  pagamento); **Saídas** — "Repasses a parceiros" (abre em pagos no mês,
  comissões e material sem pagamento registrado, e "Material sem parceiro", que não vai
  para ninguém; a legenda diz onde cada um conta) e
  cada grupo do plano com movimento no ano (abre nas categorias); "Total de saídas",
  "Saldo do mês", "Acumulado no ano"; "Ainda a pagar (não entra no saldo)" quando há
  despesa sem pagamento vencendo até o mês atual ou repasse pago a menos (o que falta fica no
  mês do vencimento, o seguinte ao do repasse, que pode ser depois do atual; o de dezembro cai
  no ano seguinte, e o ano que acabou diz quanto é e onde está); "A receber (não entra no saldo)", antes
  dela, quando há cobrança em aberto no ano, sem valor na coluna do total e com a regra
  explicada na legenda; "Imposto das notas do mês
  anterior (referência)".
- **"Por grupo | Geral"**: grupos fechados (cada um abre com um toque, `aria-expanded`)
  ou todos abertos. Fechar um grupo no Geral volta a "Por grupo" com os outros
  abertos. Voltar à tela reencontra os grupos abertos.
- **Telas largas (a partir de `xl`):** grade linha × 12 meses + total do ano
  (`-cash-flow-grid.tsx`), fora das margens; valores sem "R$", zero como "—",
  negativos em vermelho; meses de previsão com fundo, em cinza e itálico, sem vermelho, com
  "previsão" no cabeçalho; a coluna Total diz "com previsão" quando soma meses futuros.
  O valor de uma categoria é um link para Despesas daquele mês e categoria, como o
  fluxo de caixa conta (`basis=cash`: a despesa paga em outro mês que o do
  vencimento aparece no mês do pagamento).
- **Abaixo de `xl`:** um mês por vez (`-cash-flow-month.tsx`): um seletor só, de mês e ano (`MonthPicker`; as
  setas atravessam a virada do ano; o mês vai para `?month=`, e voltar de um link
  reabre nele), aviso de previsão, quatro cartões (entradas,
  saídas, saldo do mês, acumulado no ano; os dois últimos em vermelho quando negativos,
  menos em previsão), "Por grupo | Geral" e as mesmas linhas com o valor do mês ("—" sem
  valor). A linha inteira de uma categoria é o link para as despesas dela.
- Quando alguma recorrência ainda não foi gerada até o fim do ano mostrado, um aviso
  oferece **"Gerar até dezembro de <ano>"** (grava só ao clicar; se falha, diz por quê).
  Passando do limite de geração, oferece o último mês permitido ou só avisa que a
  previsão está incompleta. O mesmo aviso (`ExtendSeries`) está no Resumo, no ano e no mês.

## 7c. Notas fiscais
`/$clinic/notas-fiscais`. "Notas a emitir" (de qualquer mês, da mais antiga à mais nova,
com a contagem e o total): quem, o quê, a data ("Previsto para …" no que ainda não foi
recebido) e quanto falta; "Emitida hoje" registra com um toque (com "Desfazer", que some
se a nota for editada ou excluída) e "Outra data" abre data, valor, número e alíquota. No
celular (abaixo de 768 px) aparecem as 3 mais antigas e "Ver todas (N)", para o mês e os
totais não ficarem depois da lista inteira; aberta, a lista tem "Ver menos", e o "voltar" a
reencontra aberta e na mesma altura. No computador e no tablet a lista é a de sempre. Trocar o mês não
sobe a tela, e a impressão sai sem o recolhimento. Depois, o mês
(`?month=`, `MonthPicker`): Faturamento e Imposto ("vence no mês seguinte") e as notas
emitidas nele, com editar e excluir. Diálogos em `useInvoiceDialogs`
(`components/invoice-dialogs.tsx`), também no atendimento e na outra receita.

## 8. Resumo mensal
- **Ano** (`/$clinic/resumo`, `?year=`; painel largo, `staticData.widePanel`): os
  números do mês (faturamento, recebido, em aberto e lucro líquido) em cada mês do ano. A partir de `xl`, uma grade
  (`-year-grid.tsx`) com uma coluna por mês e a coluna "Total" (com "<ano> até <mês
  atual>" no ano corrente, "<ano>" em ano passado, vazia em ano que ainda não
  começou); as linhas são Faturamento, Recebido, Em aberto e Lucro líquido, na
  ordem dos cartões (`gridRows` em `-columns.ts`), e "Detalhes" abre as outras
  figuras do demonstrativo, na ordem da aba Resumo Mensal da planilha: atendimentos,
  valor dos atendimentos, imposto, comissões, material, uma linha "Repasse <parceiro>" para cada parceiro
  ativo ou com movimento no ano, "Repasse sem parceiro" quando há material sem
  parceiro, lucro antes das despesas, despesas e, só num ano em que algum atendimento
  recebeu mais que o valor, "Pago a mais" (`hasOverpayment`). Valores sem "R$", zero
  como "—", negativos em vermelho, mês atual entre linhas e com "mês atual" sob o nome; o nome do mês abre o
  detalhe. **Meses que ainda não chegaram** aparecem em cinza e itálico, com
  "previsão" sob o nome e sem vermelho, e ficam fora do total. Abaixo de `xl`
  (`-month-cards.tsx`): "Total de <ano> até <mês>" como lista com todas as figuras
  (em ano futuro, a frase "O ano ainda não começou: não há total realizado…"), "Mês
  a mês" com um cartão por mês já chegado (o mais recente primeiro no ano corrente;
  os quatro números do mês) e, à parte, "Previsão" com os meses futuros, recolhidos sob
  "Ver previsão (9 meses)" (`aria-expanded`; voltar do mês a reencontra aberta). O mês
  futuro só com despesas é uma linha com o lucro previsto; um pagamento a mais num mês
  recolhido fica à vista, fora da lista; ano que não começou já vem aberto. Em tablet, os
  totais e os cartões ficam em duas ou três colunas;
  o cartão abre o detalhe, que tem todas as figuras. O cartão de um mês com pagamento
  a mais diz "Pago a mais R$ …" abaixo dos quatro números, como o cartão "Em aberto"
  do detalhe.
- **Mês** (`/$clinic/resumo/$month`): os quatro cartões (faturamento, recebido, em aberto e lucro líquido, em vermelho quando
  negativo); "Resultado do mês"
  (recebido − imposto − comissões − material = lucro antes das despesas; − despesas
  = lucro líquido; as deduções aparecem como valores positivos com "(−)" no
  rótulo); logo depois, "Repasse por parceiro" (comissão + material; a linha inteira
  do parceiro é o link para o relatório dele naquele mês, cujo total é o mesmo valor;
  "Sem parceiro" para material de atendimentos sem parceiro, sem link; e "Total" =
  comissões + material); "Recebido por origem" (atendimentos e outras receitas, com
  link para os Recebimentos do mês filtrados, e o total); "Notas fiscais do mês" (quantas, total e
  imposto, com link para a tela delas); valor dos atendimentos por procedimento; recebido por forma de
  pagamento; "Despesas do mês" por categoria (grupo e quantas; só grupos "entra no
  resultado"; vencendo no mês, pagas ou não), cada uma com link para Despesas daquele
  mês e categoria, e "Ver ou alterar as despesas do mês". `MonthPicker` troca de mês. Mês futuro
  traz o aviso de que é previsão. Mês fora de 2000–2099 ou malformado na URL mostra
  "Página não encontrada".

- **Imprimir / salvar PDF** (os dois): uma folha própria (`-year-paper.tsx`,
  `-month-paper.tsx`), com o logo e a mesma em qualquer aparelho. Ano: A4 paisagem, a
  grade com **todas** as linhas e os doze meses, a previsão em cinza e itálico, estejam
  "Detalhes" e "Ver previsão" abertos ou não. Mês: A4 retrato, os quatro números e as
  seções da tela em duas colunas; a seção que passa de página repete o título, que nunca
  fica sem linha abaixo, nem o total sozinho.

O "Lucro líquido" do Início leva ao detalhe do mês à vista e mostra o mesmo número, ao
centavo (mesmo cálculo: `monthlySummary`).

## 9. Relatório do parceiro
`/$clinic/relatorios/parceiro` ("Relatórios"; também se chega pelo "Repasse
por parceiro" do Resumo do mês). O endereço guarda o mês
(`?month=`, de 2000-01 a 2099-12; fora disso, o mês atual), o parceiro
(`?partner=<id>`, nunca o nome) e, só junto com um parceiro, `?names=initials`
(`-report-search.ts`).

- **Todos os parceiros** (sem `partner`): cartões (comissões, material e total a
  repassar no mês, iguais aos do Resumo, e "Falta pagar", com o vencimento) e uma linha
  por parceiro: selo da situação (A pagar, Vencido há N dias, Pago, Pago a menos, Pago a
  mais), comissões, material, total, o pagamento ou o vencimento, "Ver relatório" (o
  dele no mesmo mês) e "Registrar pagamento" ou "Alterar pagamento". Aparecem os parceiros
  ativos e os inativos que têm algo no mês — as mesmas linhas do "Repasse por
  parceiro" do Resumo — e, quando há material de atendimento sem parceiro, a linha
  "Sem parceiro" (sem link, com a explicação), para o total fechar. Sem parceiros:
  atalho para Configurações.
- **Um parceiro:** cabeçalho (parceiro, mês, "Gerado em" = hoje no fuso da clínica),
  cartões Comissões / Material / Total a receber, a lista de comissões (uma linha por
  recebimento: recebido em, paciente ou pagador, procedimento ou descrição, "atendido
  em", valor recebido, % e comissão; nas linhas empilhadas, "Atendimento de …" ou
  "Outra receita"), a lista de material e o quadro de totais. No celular as listas são linhas empilhadas; em tela larga e no papel, tabelas
  (`-statement.tsx` renderiza as duas e mostra uma). Parceiro inativo continua na
  escolha, marcado "(inativo)". Mês sem nada: "Nada a repassar…". Id de parceiro que
  não é da clínica: "Página não encontrada".
- **Pagamento do repasse** (`-payment-dialogs.tsx`, nas duas visões; em um parceiro, um
  quadro abaixo dos cartões): "Registrar pagamento" abre com hoje e o total do mês, e diz
  em que mês conta no fluxo de caixa; "Alterar pagamento" mostra a diferença para o total
  de agora, com "Usar o total de agora", e tem "Desfazer pagamento…", que confirma.
- **Ocultar nomes dos pacientes:** troca o nome do paciente pelas iniciais ("P. T.")
  na tela e no PDF; o servidor já devolve só as iniciais. Pagador de outra receita mantém o
  nome. O padrão é mostrar o nome completo: o parceiro atendeu aqueles pacientes (a
  planilha também mostrava). A escolha é lembrada neste aparelho (por clínica e
  usuário) e vale para os próximos relatórios abertos pela tela; ao voltar para
  "Todos os parceiros", `names=initials` sai do endereço.
- **Compartilhar:** envia pela folha de compartilhamento do aparelho (ou copia, onde
  ela não existe) um resumo sem pacientes: parceiro, mês, comissões, material e
  total a receber.
- **Imprimir / salvar PDF:** botão que abre a impressão do navegador na mesma página,
  depois que as imagens carregaram (`printPage`). No papel: A4 com margens de 15 mm ×
  12 mm (`PaperStyle` e `-print-style.tsx`, montados só nesta tela); no topo da primeira página, o
  logo da clínica (até 18 mm de altura; sem logo, só o nome) e o nome; sem cabeçalho
  do app, navegação, título da tela, filtros e botões; o cabeçalho das tabelas se
  repete em cada página e nenhuma linha se parte entre páginas. Logo abaixo do
  cabeçalho da primeira página vai "Total a receber: … (comissões … + material …)" e se o repasse foi pago, quando e quanto
  (ou o vencimento);
  as páginas são numeradas ("Página 2 de 3") e, da segunda em diante, levam no topo
  "<parceiro> – <mês>" (caixas de margem do `@page`: Chrome e Edge imprimem, outros
  navegadores omitem). As colunas têm largura fixa, a mesma em todos os meses. O
  quadro de totais é só da tela: no papel o "Total a receber" é a última linha da última
  tabela (sem material, a das comissões, com "Material a repassar: nenhum no mês" antes dele), que nunca vai para outra página sem ao menos uma linha do mês. "Todos os
  parceiros" também se imprime (`-overview-paper.tsx`): uma tabela com uma linha por
  parceiro e o pagamento, que ali diz "Vencido há N dias" quando é o caso (o relatório de um
  parceiro só diz que não foi pago e o vencimento). É uma folha à parte da tela, como a do
  Resumo; o relatório de um parceiro é a própria tela. Não há rota `/imprimir`, e o celular
  imprime os mesmos documentos.

## 10. Configurações
Abas: Clínica (nome, alíquota de nota fiscal em %, antecedência do alerta de retorno, que
vale também para os atendimentos de "Próximos atendimentos", dia do vencimento do repasse, tema e o logo), Parceiros (nome e % de comissão), Pagadores (nome e observações), Procedimentos (nome e preço padrão, opcional), Formas de pagamento, Plano de contas e Usuários (lista
somente leitura: nome, e-mail e papel, no celular com o e-mail embaixo do nome; com o link para "Minha conta"). Itens não são excluídos: são desativados com a
chave "Ativo", somem das listas de escolha e continuam aqui com a chave desligada. Ao lado da chave (embaixo dela, no celular) está
escrito "Ativo" ou "Inativo", e tocar no texto também a troca (alvo de 44 px). A
ordem é a do nome, aqui, nos formulários e nos filtros. A troca da chave confirma com um aviso ("Parceiro desativado.", "Procedimento
reativado."…), como a do paciente. A aba fica em `?tab=` (a primeira, sem parâmetro). Abaixo de 1024 px, onde as sete
abas não cabem, uma lista de escolha "Área" as substitui, com os mesmos endereços; trocar
de área não cria passo no "voltar".

**Clínica com algo digitado:** trocar de área, seguir para outra tela, voltar ou recarregar
pergunta "Descartar as alterações deste formulário?"; ao cancelar, o formulário fica como estava.

**Plano de contas** (`-chart-of-accounts.tsx`): um bloco por grupo, com o tipo
("Entra no resultado" ou "Só no caixa"), a chave "Ativo", o lápis (nome e tipo) e as
categorias (chave "Ativo", lápis com nome e grupo: a categoria pode trocar de grupo),
mais "Nova categoria em <grupo>" e "Novo grupo". Toda clínica começa com o plano
padrão. Nome de grupo comprido quebra em linhas, com a chave e o lápis sempre à direita.

**Tema** (`-theme-picker.tsx`, no formulário da aba Clínica): Lavanda (padrão), Rosa
Algodão, Menta e Céu, um cartão por tema desenhado nas cores e letras dele, com a
faixa de flores e uma amostra de botão e selo. Vale ao "Salvar" (junto com nome,
alíquota e alerta): muda as telas da clínica, o login dela, a cor da barra do
navegador e os títulos do PDF do relatório do parceiro. O app instalado continua
"GCOP" com o dente.

**Logo da clínica** (`-logo-form.tsx`, na aba Clínica): é público (aparece também na
tela de entrada, para quem tiver o endereço da clínica); mostra o logo atual ou "Nenhum
logo cadastrado."; "Escolher imagem" / "Trocar imagem" abre o seletor de arquivo e
mostra a prévia, a imagem como ficará no alto do app (no celular, o cabeçalho; no
computador, o menu lateral), com "Salvar logo" e "Cancelar". Nada é enviado antes de "Salvar logo";
sair ou trocar de área com a prévia aberta a descarta, sem perguntar. Não há recorte. "Remover" pede confirmação. Aceita PNG, JPEG e WebP, reconhecidos pelo
conteúdo do arquivo (nome e extensão não contam; SVG é recusado). No navegador
(`lib/logo-file.ts`): imagem com mais de 512 px de lado ou mais de 1 MB é redesenhada
com 512 px no lado maior e enviada como WebP; a que já é pequena vai como está;
arquivo acima de 15 MB, que não é imagem ou que o navegador não consegue desenhar é recusado sem enviar. O servidor confere
tudo de novo (até 1 MB e 2000 px de lado) e responde a mensagem em português.

## 11. Minha conta
`/$clinic/conta` ("Minha conta", no menu da conta e, no celular, também em "Mais"; também pelo
link da aba Usuários de Configurações). É da pessoa, não da clínica, mas fica no
layout da clínica porque não há outra área com login. Mostra nome, e-mail e papel
(somente leitura) e o formulário "Alterar senha" (`-password-form.tsx`): senha atual,
nova senha e a repetição, com `autocomplete` `current-password` / `new-password` e o
e-mail em um campo oculto `username`, para o gerenciador de senhas atualizar a conta
certa.

- Quem confere é o servidor (`changeOwnPassword`), e a mensagem aparece
  embaixo do campo a que se refere: "Informe a senha atual.", "A nova senha deve ter pelo menos 10
  caracteres." (máximo 128), "A confirmação não é igual à nova senha.", "A nova senha
  deve ser diferente da atual." e, só depois disso, "Senha atual incorreta." (nada
  além disso é dito sobre a senha atual).
- Deu certo: "Senha alterada." no formulário, campos esvaziados. As outras sessões da
  conta são encerradas (outro aparelho pede para entrar na próxima ação); a deste
  aparelho é trocada por uma nova e continua valendo.
- Mais de 10 tentativas em um minuto na mesma sessão (ou 30 na conta, somando os
  aparelhos): "Muitas tentativas. Aguarde um minuto e tente de novo.", inclusive com
  a senha certa. Erros de preenchimento não contam como tentativa.
- Sessão encerrada em outro aparelho: ao enviar, abre "Sua sessão terminou".
- A senha vai no corpo de um `POST`, nunca no endereço, e não é registrada em log.

**Sessões abertas** (`-sessions.tsx`), abaixo da senha: onde a conta está aberta, com o
aparelho e o navegador ("Chrome no Windows"; "Aparelho não identificado" quando não se
sabe), "Entrada: <data>, <hora>" e o último uso (só a data: é gravado no máximo uma vez por
dia). A deste aparelho vem primeiro, com o selo "Este aparelho" e sem botão: para ela, "Sair". As
demais têm "Encerrar", e há "Encerrar as outras"; os dois pedem confirmação. O aparelho
encerrado pede para entrar na próxima ação ("Sua sessão terminou") ou ao abrir uma tela.
O endereço de rede não é mostrado.

**Instalar app** (`components/install-app.tsx`), abaixo das sessões e também na folha
"Mais" do celular: no Chrome/Android, o botão "Instalar app" abre o pedido de
instalação do navegador (uma vez; some depois da resposta); no iPhone e no iPad, o
texto "Toque em Compartilhar e depois em Adicionar à Tela de Início." (vale para
Safari, Chrome e Firefox no iOS). Tocar em "Instalar app" na folha "Mais" a fecha.
Não aparece quando o app já roda instalado nem em navegador que não instala.

## Sem conexão

`/offline.html`, estático, mostrado pelo service worker no lugar de qualquer página
quando falta conexão ao abrir um endereço: "Sem conexão", uma frase e "Tentar de
novo" (recarrega o mesmo endereço, o que também acontece sozinho quando a conexão
volta). Não mostra nada da clínica.

Trocando de tela dentro do app sem conexão, a tela dá lugar ao aviso "Sem conexão"
com "Tentar de novo" (`components/app-error.tsx`), com o cabeçalho e o menu no lugar;
quando a conexão volta, a tela carrega sozinha. Outro erro inesperado mostra "Algo
deu errado" no mesmo lugar.


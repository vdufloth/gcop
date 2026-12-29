# Backlog de interface (fase 9)

Refinamentos de tela, da fase 9 à 15. Todos foram tratados em dezembro de 2026: o que
está marcado foi feito, já não existe ou foi aceito como está pelo dono (2026-12-28,
com o motivo ao lado). O que sobra depende de alguém de fora do código e está em
"Esperando fora do código", no fim. Item novo entra na seção da sua tela.

## Identidade visual
- [x] **Tema por clínica, escolhido em Configurações → Clínica** (decidido em
      2026-12-20; tema padrão: **Lavanda**, escolhido em 2026-12-20 entre as
      propostas de `temas-propostos.md`; os demais ficam como opção). Feito na fase
      9.3 (`arquitetura.md`, "Tema por clínica"): Lavanda, Rosa Algodão, Menta e Céu.
      O login mostra a clínica quando ela é conhecida (pelo `redirect` ou pela última
      clínica deste navegador) e fica no tema padrão sem ela. Formato:
  - temas prontos (3 ou 4 bem conferidos), **não** cores livres;
  - coluna `theme` na clínica (migration), validada no caso de uso contra a lista de
    temas de `src/core`;
  - um bloco de variáveis CSS por tema em `src/styles.css` (`[data-theme="..."]`),
    aplicado pelo layout da clínica já na renderização do servidor (o tema vem com
    `getClinicShell`), para a tela não piscar;
  - seletor com pré-visualização na tela de configurações;
  - fontes hospedadas no próprio app (sem Google Fonts: privacidade e uso offline do
    web-app), carregando só a família do tema escolhido;
  - conteúdo sempre em painel branco (no Início, cartões brancos, 14b); papel de parede (flores) só nas margens e no
    cabeçalho;
  - tela de login no tema da clínica quando ela é conhecida, senão no padrão;
  - conferir cada tema em todas as telas: contraste, etiquetas de situação, vermelho
    de atrasado (teste de contraste dos tokens e axe por tema); **sem modo escuro por
    enquanto** (decidido na 9.3: dobraria a conferência);
  - cor de acento da clínica no PDF do relatório do parceiro: títulos e linhas.
- [x] Paleta de cores da clínica (tokens em `src/styles.css`, um bloco por tema).
      Só claro: sem modo escuro por enquanto.
- [x] Tipografia e escala de tamanhos: a fonte de texto e a de títulos de cada tema;
      16 px de texto, `text-sm` para linhas secundárias, `text-xs` para selos e
      dicas, `text-xl`/`text-2xl` para o título da tela.
- [x] Cores de estado: situação do atendimento (em aberto amarelo, parcial azul, pago
      verde), retorno agendado (pêssego), inativo (cinza) e urgência do retorno
      (atrasado vermelho, próximo âmbar, sem data cinza, concluído verde), iguais em
      todos os temas (`--status-*`, `--urgency-*`) e nunca a tinta do tema (na
      revisão da 9.3, "Agendado" na tinta parecia "Pago" em Menta e "Parcial" em Céu).
- [x] Ícone e nome do app: "GCOP" e um dente neutro (`public/icons/icon.svg`, PNG
      gerados por `mise run icons`). O logo da clínica não vira ícone: é dado da
      clínica e o manifesto é um só para todas (fase 9.1).
- [x] Logo no cabeçalho: sem tema escuro por enquanto; o logo fica sobre uma placa
      clara na faixa do cabeçalho, então um logo de traço escuro com fundo
      transparente continua visível (9.3).
- [x] Logo e nome do app instalado por clínica: hoje "GCOP" e o dente para todas
      (decisão de 2026-12-20; o manifesto é um só). (aceito: um ícone neutro serve a
      todas; rever só com novas clínicas)

## Posicionamento e navegação
- [x] Navegação: barra inferior no celular, lateral no desktop; quais itens ficam na
      barra e quais em "Mais" (14a).
- [x] Botão de ação principal (novo atendimento) sempre ao alcance do polegar: o "+"
      no meio da barra inferior (14a).
- [x] Tabelas largas (resumo anual, custos fixos) no celular: cartões por mês ou
      rolagem horizontal com primeira coluna fixa. (resolvido: abaixo de 1280 px o Resumo
      usa cartões por mês e o Fluxo de caixa, um mês por vez; nada rola de lado)
- [x] Formulários: ordem dos campos, teclado numérico para valores, máscara de moeda
      e de telefone. (15.10)
- [x] Estados vazios, carregando e erro em todas as telas. (15.4)

## Mobile
- [x] Revisão de todas as telas em 360 px de largura. (15.4)
- [x] Áreas de toque de pelo menos 44 px (9.2a: campos, selects, botões, botões de
      ícone, abas, interruptores e o X do diálogo, por `data-slot` em `styles.css`).
      Em aparelho de verdade: "Esperando fora do código".
- [x] Áreas seguras (notch, barra de gestos): `viewport-fit=cover` e
      `env(safe-area-inset-*)` no cabeçalho, no `main` e na barra inferior (9.1).
      Em aparelho de verdade: "Esperando fora do código".

## Web-app instalável (PWA)
Feito na fase 9.1 (detalhes em "Web-app instalável" de `arquitetura.md`):

- [x] `manifest.webmanifest` (nome, ícones, cores). `start_url` é `/`, que leva à
      clínica de quem está conectado: o arquivo é estático e não leva a clínica.
- [x] Ícones em todos os tamanhos e ícone mascarável.
- [x] Service worker: só arquivos estáticos versionados no cache (nunca telas nem
      dados); sem conexão, página de aviso "Sem conexão" com "Tentar de novo".
- [x] Convite de instalação no Android ("Instalar app" em "Mais" e em "Minha conta")
      e instruções para iOS.
- [x] Manifesto por clínica (nome e logo da clínica no ícone), quando houver troca
      de clínica na interface. (aceito como está, igual a "Logo e nome do app instalado
      por clínica")
- [x] Depois de um deploy, uma página aberta pode pedir um pedaço de código que não
      existe mais: recarrega uma vez no `vite:preloadError`, sem laço
      (`lib/stale-build.ts`, 9.2a).

## Achados da revisão da fase 9.1
- [x] O rótulo do seletor de mês nativo sai em inglês ("December 2026") no
      Chromium, mesmo com `lang="pt-BR"`: trocado pelo `MonthSelect` (9.2a).

## Fase 9.2a (atritos do dia a dia), além dos itens marcados acima
- [x] Toque ou texto antes de o React assumir a página se perdia (e um Enter mandava
      o formulário como GET, com o que foi digitado no endereço): `body` ocupado
      até o app assumir (`lib/app-ready.ts`).
- [x] Homônimos na lista de pacientes: a segunda linha traz "Nasc. dd/mm/aaaa".

## Da revisão da fase 9.2a
- [x] **Fazer logo:** depois de entrar, voltar à página pedida: `/login?redirect=`
      validado no servidor (só caminho de uma clínica do usuário e parâmetros
      conhecidos; ver "Acessibilidade" em `arquitetura.md`) (9.2b).
- [x] Antes de o app assumir não há sinal visível no celular (só o cursor de espera
      no computador e o `aria-busy`): um indicador discreto de carregando. (15.4)
- [x] Linha do seletor de mês (setas + mês + ano) apertada a 360 px. (15.4)
- [x] Trocar de mês pelas setas substitui a entrada do histórico (`replace`): o
      "voltar" não volta ao mês anterior. Decidir o comportamento. (15.3, igual a "Seletores de mês/ano, abas e filtros")
- [x] Rótulos da barra inferior encostados uns nos outros a 360 px (14a).
- [x] Depois de Esc em "Sair da conta?", o foco volta ao `body`: volta a "Sair"
      (`useReturnFocus`, 9.2b).
- [x] `lib/page-title.ts` lê `_notFound`, campo privado do roteador: trocar quando o
      TanStack Router expuser isso. (aceito: não há alternativa pública; o acesso está num
      lugar só e tem teste)
- [x] Ativar/desativar repete o mesmo tratador em parceiros, pagadores e listas de
      nomes: extrair um `useToggleActive`. (15.11)
- [x] Ano do `MonthSelect` com o teclado: cada seta carrega a lista de novo;
      esperar um instante (debounce) antes de navegar. (15.3)

## Da revisão da fase 9.2b
- [x] A aba de Configurações não fica na URL (recarregar volta à primeira; o
      `redirect` do login também não a leva). (15.3)
- [x] Sessão que expira no meio de um salvar perde o que foi digitado no formulário
      (a página vai ao login e volta vazia). (15.1)
- [x] Teclas apertadas durante a animação de fechar de uma folha ou diálogo ainda
      chegam ao conteúdo que está fechando. (15.1)
- [x] "Mês atual" fica sozinho numa linha em 390 px. (15.4)

## Impressão
- [x] Folha de estilo de impressão do relatório do parceiro (A4 retrato, cabeçalho
      das tabelas repetido, sem navegação, logo da clínica no topo).
- [x] Relatório do parceiro em PDF: larguras fixas de coluna (hoje variam com o
      conteúdo de cada mês). (15.9)
- [x] Nome do arquivo do PDF: vem de `document.title`, que agora é
      "Repasse – <parceiro> – <AAAA-MM>" (feito na rodada 7.2, conferido na 9.2a).
- [x] Visão "Todos os parceiros" do relatório não tem leiaute de impressão. (15.9)
- [x] O quadro de totais do relatório pode cair sozinho na última página. (15.9)
- [x] Resumo (ano e mês) sem impressão nem exportação; quando tiver, levar o logo. (15.9: só impressão e PDF, por decisão do dono)

## Acessibilidade
- [x] Foco visível (anel sólido em `:focus-visible` para links e controles do app),
      rótulos em todos os campos, botões de ícone com `aria-label`, um `main`,
      "Navegação principal", ordem dos títulos, navegação por teclado: axe em todas as
      telas, 390 e 1280 px (`e2e/specs/accessibility.spec.ts`, 9.2b).
- [x] Contraste AA em todos os temas: `color-contrast` do axe ligado, por tema, e
      `src/lib/theme-contrast.test.ts` sobre os tokens (9.3).
- [x] O anel de foco (`--ring`) passou de ~1,5:1 para ao menos 3,98:1 sobre todas as
      superfícies (branco, tons do tema, flores do cabeçalho) em todos os temas; o
      dos componentes shadcn é desenhado sólido (9.3).

## Achados da revisão da fase 4 (QA em navegador)

### Toque e celular
- [x] Áreas de toque abaixo de 44 px: campos (36 px), botões de ícone (36 px),
      interruptores, abas (29 px), fechar do diálogo (16 px) (9.2a).
- [x] Rótulos da barra inferior encostando um no outro em 360 px (14a).
- [x] Abas de Configurações cortadas no celular, sem indicação de rolagem: rolam de
      lado com esmaecido e seta (`ScrollTabsList`, 9.2a).
- [x] Os três filtros de Atendimentos empilhados (~130 px): virar uma linha "Filtros"
      ou chips. (15.4)
- [x] Selects com 14 px no celular (o iOS dá zoom): 16 px em campos e selects (9.2a).
- [x] Texto longo sem espaços estourando listas, ficha e Contratos: `overflow-wrap`
      no `body`, `min-w-0`/`wrap-anywhere` nos nomes ao lado de selos e células de
      nome que quebram (9.2a). O nome longo da clínica que empurrava "Sair" para fora já
      foi corrigido (`routes/$clinic/route.tsx`).
- [x] Placeholder da busca cortado em 360 px (cabe com o campo de 16 px e 44 px; 9.2a).
- [x] Diálogo de paciente repetido: a ação fica abaixo da dobra em 360 px. O
      `FormDialog` rola os campos e fixa os botões embaixo (9.2a).
- [x] O campo de mês (`<input type="month">`) vira texto livre no Firefox e no Safari
      de computador: `MonthSelect`, duas listas (mês e ano), em todo lugar (9.2a).

### Computador
- [x] Cartões de totais ocupando 3 de 4 colunas. (15.6)
- [x] Formulário de atendimento estreito e alinhado à esquerda. (15.6)

### Avisos e fluxo
- [x] Toasts no topo cobrindo o cabeçalho: embaixo, acima da barra inferior; no
      canto inferior direito a partir de `lg` (9.2a).
- [x] Sem toast ao ativar/desativar cadastros (paciente já tem): parceiros,
      procedimentos, formas de pagamento e pagadores (9.2a).
- [x] "Sair" com um toque, sem confirmação, e com o foco inicial nele na folha "Mais":
      só no cabeçalho, com "Sair da conta?" (9.2a).
- [x] Balões de validação do navegador e erros na página: dois estilos. (15.1)
- [x] A aba de Configurações não fica na URL. (15.3, igual a "A aba de Configurações" da 9.2b)
- [x] `/login` com sessão aberta mostra o formulário: leva à clínica (9.2a).
- [x] Título do documento sempre "GCOP": cada tela tem o seu desde a 7.2; na 9.2a,
      também "Página não encontrada", "Sem conexão" e "Algo deu errado".
- [x] Observações com limite de caracteres sem contador: contador perto do limite,
      sem cortar, recusado ao salvar com mensagem (9.2a).

### Acessibilidade
- [x] Foco perdido para o `body` depois de fechar diálogos: volta a quem abriu, ou
      ao título da tela se ele sumiu (`useReturnFocus`, 9.2b).
- [x] Busca de paciente sem navegação por setas: combobox com setas, Enter e Esc
      (`SearchPicker`, 9.2b).
- [x] Sem link "pular para o conteúdo" (9.2b).
- [x] `aria-describedby` vazio nos diálogos: sem descrição, sem o atributo (9.2b).
- [x] Prévia do atendimento sem `aria-live`: região `status` lida depois de os
      números pararem de mudar (9.2b).

## Achados da integração das fases 5 a 7

### Navegação
- [x] O menu de telas largas tinha 10 destinos e quebrava em duas linhas: agora são
      seis e um menu "Mais" a partir de `lg`, e a barra inferior abaixo disso
      (rodada 7.2). Desde a 14a, menu lateral em grupos a partir de `xl` e
      barra inferior abaixo disso.
- [x] Avaliar promover Retornos à barra inferior do celular (hoje fica em "Mais",
      com o selo). (aceito: fica a barra aprovada na 14a)
- [x] Rótulos da barra inferior encostando um no outro em 360 px ("Atendimentos" e
      "Recebimentos"): Recebimentos saiu da barra (14a).
- [x] Toasts no topo cobrem o cabeçalho e parte da navegação por alguns segundos (9.2a).

### Início e Retornos
- [x] Os blocos de retornos do Início ficam longos no celular (até 5 atrasados e 5
      próximos, cada um com várias linhas): duas linhas por retorno, com o link para
      todos (9.2a).
- [x] Linha de retorno sem WhatsApp: editar e excluir ficam sozinhos em uma linha. (15.5)

### Resumo
- [x] Cartões de mês sem movimento poderiam ficar recolhidos (ou agrupados) no
      celular. (15.7)
- [x] Tabelas largas (resumo do ano, grade de custos fixos) entre 1024 e 1279 px
      rolavam de lado dentro do contêiner: abaixo de `xl` vale a apresentação
      empilhada (rodada 7.2).

### Custos fixos
A tela não existe mais (fase 11): `/custos-fixos` só redireciona ao Fluxo de caixa.

- [x] Grade: agrupar por categoria, com subtotal. (não existe mais; o Fluxo de caixa
      agrupa por grupo e categoria, com subtotal)
- [x] Grade: navegação por teclado entre as células (setas). (não existe mais)
- [x] Diálogo do valor do mês: setas para ir ao mês anterior e ao próximo sem fechar.
      (não existe mais)

### Campos
- [x] `type="month"` e `type="date"` sem alternativa fora do Chromium (viram texto
      livre no Firefox e no Safari de computador). Mês: `MonthSelect` (9.2a). Data:
      fica `type="date"`, que hoje tem seletor no Firefox e no Safari de computador e
      abre o do sistema no celular.

### Logo
- [x] O envio é imediato ao escolher o arquivo, sem recorte nem prévia antes de
      salvar. (15.11; com prévia, recorte fica de fora)

### Da conferência das fases 5–7 (rodada 7.2), deixado para a fase 9
- [x] Abas (Retornos e outras) com 36 px de altura e quebrando em duas linhas no
      celular: uma linha que rola, 44 px (9.2a).
- [x] Coluna do selo de situação apertada em 360 px nas listas de retorno. (15.5)
- [x] Diálogo do item de custo fixo em 360×640: "Cancelar" e "Salvar" ficam abaixo
      da dobra (o diálogo rola). Rodapé fixo no `FormDialog` (9.2a).
- [x] Descrição (120) e categoria (60) de custo fixo são cortadas pelo campo sem
      aviso: contador e mensagem, sem cortar (9.2a).
- [x] Tabela do ano e cartões de mês do Resumo não mostram o "pago a mais": coluna
      "Pago a mais" no ano que tem, e a nota no cartão do mês (9.2a).
- [x] Seletores de mês/ano, abas e filtros substituem a entrada do histórico
      (voltar não desfaz a troca). Decidir tela a tela. (15.3)
- [x] "Sair" aparece no cabeçalho e também em "Mais": só no cabeçalho (9.2a).
- [x] Depois de Esc em um diálogo, o foco volta para o `body` em alguns casos, não
      para o botão que abriu (9.2b).
- [x] Tabelas do relatório do parceiro sem `caption` e sem `scope` nas células de
      cabeçalho; também o mês do Resumo e as tabelas de Configurações (9.2b).
- [x] Falta o link "Pular para o conteúdo" (9.2b).
- [x] Lista de abas (`tablist`) sem rótulo: `ScrollTabsList` com `aria-label` (9.2a).
- [x] Uma visão única de "fechamento do mês" para o celular (resultado, repasses e
      custos em uma tela só). (resolvido: `/resumo/<mês>` reúne tudo isso)
- [x] Marcar o repasse como pago. (15.9)
- [x] "Compareceu" direto nos próximos atendimentos do Início (hoje as ações ficam na
      tela de Retornos). (15.5: só em "Próximos atendimentos", nos retornos de hoje)
- [x] Retornos concluídos não dizem quando foram concluídos (precisa de `closedOn`;
      ver roadmap). (15.5)
- [x] Os diálogos de aviso (`NoticeDialog`) têm dois controles chamados "Fechar" (o
      X do canto e o botão): o X fica fora do Tab e do leitor de tela (9.2b).
- [x] O selo "Inativo" ficava dentro do `<h2>` (relatório do parceiro, cartão do
      pagador em Contratos): fica ao lado (9.2b).
- [x] Custos fixos: item dividido por "a partir de" aparece em duas linhas; avaliar
      uma linha só com o histórico de valores no detalhe. (não existe mais: "este e os
      seguintes" altera a mesma recorrência)

## Listas em tabela e rolagem infinita (pedido do dono, dez/2026)

- [x] Atendimentos, Recebimentos e Pacientes pareciam cartões empilhados em qualquer
      largura: viraram tabela (cabeçalho preso, valores à direita, linha inteira
      clicável) no computador, com cartões no celular; pacientes ganharam
      responsável, WhatsApp, idade, último atendimento e próximo retorno, e a busca
      também acha pelo nome do responsável.
- [x] "Busque pelo nome para encontrar os demais" (pacientes cortados em 50): virou
      paginação no servidor com rolagem infinita; Atendimentos e Recebimentos mostram
      o mês 50 linhas por vez, com rolagem infinita e "Mostrar mais".
- [x] Entre 768 e 1023 px (tablet em pé) Atendimentos e Recebimentos ficam em
      cartões: nove ou dez colunas não cabem sem rolar de lado. Avaliar uma tabela
      reduzida (procedimento e observações em segunda linha) para essa faixa. (15.6)
- [x] Voltar ("back") depois da rolagem infinita restaura as linhas, mas a página
      fica uns 700 px acima de onde estava. (15.3)
- [x] Pacientes: voltar zera a busca e "Mostrar inativos" (o interruptor poderia ir
      para a URL; o nome nunca). (15.3)
- [x] Recebimentos: voltar perde o filtro de forma de pagamento. (15.3)
- [x] Nomes que terminam em número ordenam como texto ("…67" antes de "…7"); já
      era assim antes das tabelas. (aceito: nome de pessoa não termina em número)
- [x] Pacientes em 800 px: nomes e responsáveis quebram em 2–3 linhas enquanto as
      colunas de data sobram. (15.6)


## Despesas e fluxo de caixa (revisão de interface da fase 11)
- [x] Fluxo de caixa em 1280: a grade é mais larga que o cartão branco e passa dos
      dois lados; caber nele ou alargar o cartão de propósito. (resolvido: a grade cabe
      dentro do painel a 1280 e a 1344)
- [x] Sombreado de "previsão" nas colunas futuras quase invisível, e a legenda diz
      "meses em cinza"; reforçar o sombreado ou mudar a frase. (15.7)
- [x] Mês a mês (abaixo de `xl`): "Saldo do mês" e "Acumulado no ano" negativos não
      ficam em vermelho nos cartões nem na lista, e na grade ficam. (15.7)
- [x] Mês a mês: linha sem valor mostra "R$ 0,00" e a grade mostra "—"; usar uma
      convenção só. (15.7)
- [x] Mês a mês em 390: o link do valor de uma categoria tem 64×20; a linha inteira
      poderia ser o alvo (44 px). (15.7)
- [x] Fluxo de caixa em 390: seletor de ano e de mês ocupam duas linhas; avaliar um
      seletor de mês só (mês + ano), como em Despesas e no Resumo. (15.7)
- [x] Aviso "Gerar até…" em 390: o texto espreme ao lado do botão; botão embaixo. (15.7)
- [x] Voltar ao fluxo de caixa perde os grupos abertos. (15.3)
- [x] Despesas em 390: a primeira despesa começa perto de y=710 (título, botão, mês,
      aviso, dois filtros, três cartões); compactar (filtros lado a lado, cartões numa
      linha, cabeçalho como o de Recebimentos). (15.7)
- [x] Despesas: três cartões deixam um sozinho na segunda linha em 390 e uma vaga
      vazia em 1280. (15.6; em 390 o terceiro ocupa a linha inteira)
- [x] Despesas: o total da tela inclui despesas "só no caixa" (guia de imposto) e o
      "(−) Despesas" do Resumo não; marcar essas linhas ou explicar na tela. (15.7)
- [x] Caixas de seleção e opções nativas nos diálogos de despesa saem no azul do
      navegador, não na cor do tema (`accent-color` ou o controle do app). (15.1)
- [x] "Nova despesa" vazia: um erro por vez no rodapé, e o foco fica em "Salvar";
      levar o foco (ou a marca) ao campo inválido. (15.1)
- [x] "Encerrar recorrência…": dizer quantas despesas a pagar serão excluídas antes
      de confirmar (hoje só no aviso depois) e estilo destrutivo em "Encerrar". (15.2)
- [x] "Desfazer pagamento": o valor alterado ao pagar fica; dizer isso na confirmação. (15.2)
- [x] "Pagar" com data futura: a mensagem é a bolha do navegador (no idioma dele),
      não a do app dentro do diálogo; conferir com Recebimentos e unificar. (15.1)
- [x] Plano de contas em 390: nome de grupo longo joga a chave e o lápis para outra
      linha, com uma faixa vazia. (15.11)
- [x] Plano de contas: chaves de ativo com 32×18 em 390 (o lápis tem 44×44);
      aumentar a área de toque e mostrar "Ativo/Inativa" ao lado. (15.11)
- [x] Configurações em 390: com seis abas a faixa rola e corta "Formas de pagamento". (15.11)
- [x] Ano dos seletores de mês nos diálogos vai de 2000 a 2099 (`MonthSelect` do app
      todo); centrar ou limitar perto do ano atual. (15.7)

## Menu e Resumo mensal em grade (revisão de interface, dez/2026)

- [x] Painel largo em exatamente 1280 px (Resumo mensal, Fluxo de caixa) e qualquer
      tela em 1024: o painel encosta nas bordas com os cantos de cima arredondados e
      uma fresta lilás. Cantos retos quando ocupa a largura toda, ou ~16 px de margem
      (a grade precisa de ~1214 px úteis). (resolvido: cantos retos quando ocupa a
      largura toda)
- [x] Grade do Resumo mensal: em "Lucro líquido", negativos realizados em vermelho e
      previstos em cinza itálico lado a lado ficam carregados. (aceito: a diferença entre
      realizado e previsto importa mais)
- [x] Ícones verde/vermelho do menu continuam na cor própria com o item ativo (o rótulo
      fica roxo): no menu lateral os ícones têm a cor do rótulo; as cores ficam nas
      folhas "Mais" e "Registrar" (14a).
- [x] "Detalhes" da grade: pequeno e fraco fechado (sublinhado só aberto); dar o mesmo
      peso nos dois estados. (15.7)
- [x] Resumo mensal e Fluxo de caixa entre 1024 e 1279 px usam a apresentação do
      celular (cartões, um mês por vez); a grade só aparece a partir de 1280. No
      Resumo, a "Previsão" com nove meses quase zerados deixa a página longa: recolher. (15.7; a grade segue a partir de 1280)

## Cadastro completo do paciente (revisão de interface, dez/2026)

- [x] Dois responsáveis com o mesmo parentesco (duas "Mãe") são aceitos sem aviso;
      avaliar um aviso que não impeça de salvar. (aceito: duas mães é um caso comum)
- [x] Depois de "Recarregar" num conflito, voltar ao topo e levar o foco ao título. (15.2)
- [x] Vários "Outro responsável": numerar as legendas, dar nome próprio a cada
      "Remover" e pedir confirmação quando o bloco estiver preenchido. (15.10)
- [x] Responsável sem nome (só profissão, por exemplo) aparece na ficha como se a
      profissão fosse o nome; mostrar "Sem nome" ou pedir o nome. (15.10)
- [x] Contato sem celular: avisar no campo que não há como enviar WhatsApp. (15.10)
- [x] Mensagem de recusa: lista em vez de um parágrafo e dizer de qual responsável é
      o erro. Data de nascimento no futuro: marcar o campo. (15.10)
- [x] Endereço na ficha: o CEP pode quebrar no meio da linha. (15.10)
- [x] Em 390: "Remover" sozinho numa linha, Número e Bairro em linhas separadas, e
      campos parcialmente atrás da barra de baixo ao navegar com Tab
      (`scroll-padding-bottom`). (15.10)
- [x] Legendas dos responsáveis na fonte dos títulos; mostrar de quem é o cadastro no
      link de voltar, que no celular tem só 20 px de altura (`BackLink`, app todo). (15.10)
- [x] Lista de pacientes: nome de responsável muito longo e sem espaços empurra a
      coluna do telefone para fora do quadro. (15.6; a mesma regra em todas as tabelas)

## Ficha de saúde (revisão de interface, dez/2026)

- [x] Faixa de alertas com textos longos ocupa muito no celular: encurtar, com "ver
      ficha". Doença escrita em "Outra" aparece sem rótulo. (15.10)
- [x] Ficha concluída na tela: mostrar RG e CPF de quem respondeu (hoje só no papel). (15.10)
- [x] Última etapa: nomes das seções que faltam conferir como links; não repetir a lista
      na mensagem de recusa. (15.10)
- [x] Depois de "Recarregar", voltar à seção em que se estava, não à primeira por
      conferir. (15.10)
- [x] Fichas da mesma data: mostrar a hora da conclusão para distinguir. (15.10)
- [x] "O que mudou" e "Mudou · antes" com respostas longas: encurtar ou empilhar. (15.10)
- [x] Tablet: lista de seções (40 px), abas e botões pequenos abaixo de 44 px. (15.10)

## Anotações clínicas e Histórico (revisão de interface, dez/2026)

- [x] Excluir uma linha do Histórico leva o foco e a página para o título; melhor ficar
      no cabeçalho do Histórico ou na linha seguinte. (15.2)
- [x] Botão que confirma exclusão com cor de perigo (hoje é a cor do tema, em todo o app). (15.2)
- [x] Anotações muito longas no Histórico: encurtar, com "ver mais". (15.10)
- [x] Atendimento sem procedimento, com anotação: título "Atendimento" ao lado da etiqueta
      "Anotação" fica estranho. (15.10)
- [x] Celular com alertas: o campo da anotação começa abaixo da faixa e de duas linhas de
      botões. (15.10)
- [x] "Editar atendimento" recusado (troca de paciente): o foco cai na página, não na
      mensagem. (15.1)
- [x] Mensagem de recusa some ao tentar de novo nos diálogos e o rodapé muda de altura. (15.1)

## Odontograma (revisão de interface, dez/2026)

- [x] Desenho da boca: letra igual para canal planejado e feito; só a última marcação tem
      letra (canal sob coroa não aparece no desenho, só no nome do dente e no painel). (15.10)
- [x] "Extração indicada": repetir o X nas vistas do painel do dente. (15.10)
- [x] Celular: da boca até "Registrar marcação" são cerca de 1.000 px de rolagem. Avaliar
      botão fixo, lista de condições mais compacta ou recolher "Preencher a boca toda". (15.10)
- [x] Data diferente de hoje vai de um dente para o outro: destacar. (15.10)
- [x] Histórico: agrupar as marcações do dia por dente. (15.10)
- [x] O aviso de "salvo" ainda cobre por 2 s o que está no canto. (aceito: some sozinho)

## Outras receitas (revisão de interface, dez/2026)

- [x] Recebimento salvo fora do mês mostrado: o aviso poderia dizer o mês. (15.2)
- [x] "Outras receitas a receber" no Início sem o total: agora somam em "Cobranças em
      aberto" (14b).
- [x] "Com nota fiscal" e "Já recebido" são caixas de seleção; no atendimento são chaves. (15.8)
- [x] Celular: alinhar valor, "Recebi" e lápis à direita na lista "a receber". (15.8)
- [x] "Novo pagador…" poderia levar o foco para "Nome do pagador". (15.2)
- [x] Trocar a origem e fechar com Esc leva o foco ao título, não a "Registrar
      recebimento". (15.2)

## Notas fiscais (revisão de interface, dez/2026)

- [x] Celular: os avisos cobrem o rodapé dos diálogos altos e "Registrar nota". (15.2)
- [x] Editar outra receita: dizer no botão se a nota foi emitida ("Notas fiscais (1)"). (15.8)
- [x] Atendimentos: distinguir "com NF" de "NF a emitir". (15.6)
- [x] Celular: nota pendente visível no alto da página do atendimento. (15.6)
- [x] "Notas a emitir": dizer "previsto para" na data de um valor a receber. (15.8)
- [x] "Notas a emitir": o lápis registra uma nota; "Outra data" seria mais claro. (15.8)
- [x] Celular: o mês e os totais ficam abaixo de toda a lista a emitir. (15.8)
- [x] Depois de "Emitida hoje" e "Desfazer" o foco do teclado se perde. (15.2)
- [x] O erro do servidor continua na tela depois de corrigir o campo. (15.1)

## Início (fase 14b, dez/2026)

- [x] No celular, a cobrança com valor de milhares pode levar valor e botão para uma
      segunda linha. (15.5)
- [x] As linhas do Início não diferenciam homônimos (a tela "Próximos atendimentos" sim). (15.5)
- [x] "Notas a emitir" saiu do Início e não tem aviso no menu. (15.4)
- [x] "Não agendado" chama menos atenção que "Agendado", o contrário do desenho. O selo
      (`FollowUpStatusBadge`) é o mesmo de Retornos: mudar um muda os dois. (15.5)
- [x] "Próximos atendimentos" quebra em duas linhas no cartão a 390 e a 768 px. (15.5)
- [x] Menta a 390 px: "Atrasada há 64 dias" quebra ao lado de valor de quatro dígitos. (15.5)
- [x] Listas que crescem aos poucos (`useProgressiveRows`) recomeçam em 50 linhas ao
      voltar: a rolagem para antes de onde estava. (15.3, igual a "Voltar depois da rolagem infinita")

## Navegação (revisão de interface da 14a, dez/2026)

- [x] Folha "Mais" a 320×568 e no celular deitado: nada indica que há mais itens abaixo. (15.4)
- [x] Seletor de mês a 320 px: o ano aparece cortado ("202"). Anterior à 14a. (15.4)
- [x] Aparelho com a sessão encerrada que toca num link caía no login sem explicação: o
      login diz "Sua sessão terminou. Entre de novo para continuar." (15.13)
- [x] No Safari, o que se digitava logo depois de a página abrir podia se perder: a página
      só deixa de estar ocupada quando todos os campos funcionam. (15.13)
- [x] "Sem conexão" ficava com a imagem quebrada depois de "Sair" e não tentava de novo
      sozinha quando a conexão voltava. (15.13)
- [x] O primeiro "voltar" de uma ficha de saúde concluída parecia não fazer nada (o
      formulário continuava no histórico). (15.13)
- [x] Resumo do mês: prejuízo no cartão do alto em vermelho, e a nota dele cita imposto e
      comissões. (15.13)
- [x] "Voltar" com um diálogo aberto saía da tela (em Despesas, "Nova despesa"; em
      Recebimentos, pelo "+"): fecha só o diálogo, um de cada vez. (15.12)

## Esperando fora do código

Nada a mudar antes da resposta; um defeito encontrado vira item novo na seção da tela.

- [ ] Conferir num iPhone de verdade: zoom ao focar (16 px), áreas de toque, avisos
      acima da barra e da área segura, rodapé fixo dos diálogos com o teclado aberto.
- [ ] Conferir com leitor de tela de verdade (VoiceOver no iPhone, TalkBack no
      Android): a busca de paciente, a prévia lida, o foco depois dos diálogos.
- [ ] Conferir `type="date"` num iPhone de verdade (roda do sistema, idioma, campo
      vazio opcional).
- [ ] Conferir o app instalado, no Android e no iPhone: instalação, ícone no lançador,
      áreas seguras, "Sem conexão", troca dos arquivos depois de um deploy.
- [ ] Conferir em aparelho o "voltar" fechando uma folha ou um diálogo (até aqui só
      simulado no Chromium).
- [ ] Tabela de erupção dos dentes (`core/domain/odontogram/eruption.ts`), que só alimenta
      o atalho "Comum com X anos": esperando a dentista conferir dente por dente.

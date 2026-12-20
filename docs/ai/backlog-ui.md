# Backlog de interface (fase 9)

Itens registrados para detalhar **no fim**, depois que todas as telas existirem. Até
lá as telas usam os componentes padrão do shadcn/ui, sem acabamento.

## Identidade visual
- [ ] **Tema por clínica, escolhido em Configurações → Clínica** (decidido em
      2026-12-20; tema padrão: **Lavanda**, escolhido em 2026-12-20 entre as
      propostas de `temas-propostos.md`; os demais ficam como opção). Formato:
  - temas prontos (3 ou 4 bem conferidos), **não** cores livres;
  - coluna `theme` na clínica (migration), validada no caso de uso contra a lista de
    temas de `src/core`;
  - um bloco de variáveis CSS por tema em `src/styles.css` (`[data-theme="..."]`),
    aplicado pelo layout da clínica já na renderização do servidor (o tema vem com
    `getClinicShell`), para a tela não piscar;
  - seletor com pré-visualização na tela de configurações;
  - fontes hospedadas no próprio app (sem Google Fonts: privacidade e uso offline do
    web-app), carregando só a família do tema escolhido;
  - conteúdo sempre em painel branco; papel de parede (flores) só nas margens e no
    cabeçalho;
  - tela de login fica num tema neutro (a clínica ainda não é conhecida);
  - conferir cada tema em todas as telas: contraste, etiquetas de situação, vermelho
    de atrasado; modo escuro dobra essa conferência (decidir se entra);
  - avaliar a cor de acento da clínica no PDF do relatório do parceiro.
- [ ] Paleta de cores da clínica (tokens em `src/styles.css`), claro e escuro.
- [ ] Tipografia e escala de tamanhos.
- [ ] Cores de estado: situação do lançamento (em aberto, parcial, pago) e urgência do
      retorno (atrasado, próximo, sem data, concluído). Na planilha: vermelho para
      atrasado, amarelo para próximo.
- [x] Ícone e nome do app: "GCOP" e um dente neutro (`public/icons/icon.svg`, PNG
      gerados por `mise run icons`). O logo da clínica não vira ícone: é dado da
      clínica e o manifesto é um só para todas (fase 9.1).
- [ ] Logo no cabeçalho em tema escuro: logo com fundo transparente e traço escuro
      some; avaliar um fundo claro atrás dele.

## Posicionamento e navegação
- [ ] Navegação: barra inferior no celular, lateral no desktop; quais itens ficam na
      barra e quais em "Mais".
- [ ] Botão de ação principal (novo lançamento) sempre ao alcance do polegar.
- [ ] Tabelas largas (resumo anual, custos fixos) no celular: cartões por mês ou
      rolagem horizontal com primeira coluna fixa.
- [ ] Formulários: ordem dos campos, teclado numérico para valores, máscara de moeda
      e de telefone.
- [ ] Estados vazios, carregando e erro em todas as telas.

## Mobile
- [ ] Revisão de todas as telas em 360 px de largura.
- [ ] Áreas de toque de pelo menos 44 px.
- [x] Áreas seguras (notch, barra de gestos): `viewport-fit=cover` e
      `env(safe-area-inset-*)` no cabeçalho, no `main` e na barra inferior (9.1).
      Falta conferir em aparelho de verdade.

## Web-app instalável (PWA)
Feito na fase 9.1 (detalhes em "Web-app instalável" de `arquitetura.md`):

- [x] `manifest.webmanifest` (nome, ícones, cores). `start_url` é `/`, que leva à
      clínica de quem está conectado: o arquivo é estático e não leva a clínica.
- [x] Ícones em todos os tamanhos e ícone mascarável.
- [x] Service worker: só arquivos estáticos versionados no cache (nunca telas nem
      dados); sem conexão, página de aviso "Sem conexão" com "Tentar de novo".
- [x] Convite de instalação no Android ("Instalar app" em "Mais" e em "Minha conta")
      e instruções para iOS.
- [ ] Manifesto por clínica (nome e logo da clínica no ícone), quando houver troca
      de clínica na interface.
- [ ] Ícone monocromático (`purpose: "monochrome"`) para os ícones temáticos do
      Android.
- [ ] Depois de um deploy, uma página aberta pode pedir um pedaço de código que não
      existe mais: recarregar no `vite:preloadError`.

## Achados da revisão da fase 9.1
- [ ] O rótulo do seletor de mês nativo sai em inglês ("December 2026") no
      Chromium, mesmo com `lang="pt-BR"`.

## Impressão
- [x] Folha de estilo de impressão do relatório do parceiro (A4 retrato, cabeçalho
      das tabelas repetido, sem navegação, logo da clínica no topo).
- [ ] Relatório do parceiro em PDF: larguras fixas de coluna (hoje variam com o
      conteúdo de cada mês).
- [ ] Nome do arquivo do PDF: vem de `document.title`, que é sempre "GCOP"; usar
      "Relatório <parceiro> <mês>".
- [ ] Visão "Todos os parceiros" do relatório não tem leiaute de impressão.
- [ ] O quadro de totais do relatório pode cair sozinho na última página.
- [ ] Resumo (ano e mês) sem impressão nem exportação; quando tiver, levar o logo.

## Acessibilidade
- [ ] Contraste AA, foco visível, rótulos em todos os campos, navegação por teclado.

## Achados da revisão da fase 4 (QA em navegador)

### Toque e celular
- [ ] Áreas de toque abaixo de 44 px: campos (36 px), botões de ícone (36 px),
      interruptores, abas (29 px), fechar do diálogo (16 px).
- [ ] Rótulos da barra inferior encostando um no outro em 360 px.
- [ ] Abas de Configurações cortadas no celular, sem indicação de rolagem.
- [ ] Os três filtros de Lançamentos empilhados (~130 px): virar uma linha "Filtros"
      ou chips.
- [ ] Selects com 14 px no celular (o iOS dá zoom): usar 16 px.
- [ ] Texto longo sem espaços estourando listas, ficha e Contratos (`break-words`,
      `min-w-0`, truncar). O nome longo da clínica que empurrava "Sair" para fora já
      foi corrigido (`routes/$clinic/route.tsx`).
- [ ] Placeholder da busca cortado em 360 px.
- [ ] Diálogo de paciente repetido: a ação fica abaixo da dobra em 360 px.
- [ ] O campo de mês (`<input type="month">`) vira texto livre no Firefox e no Safari
      de computador: avaliar um seletor próprio.

### Computador
- [ ] Cartões de totais ocupando 3 de 4 colunas.
- [ ] Formulário de lançamento estreito e alinhado à esquerda.

### Avisos e fluxo
- [ ] Toasts no topo cobrindo o cabeçalho.
- [ ] Sem toast ao ativar/desativar cadastros (paciente já tem).
- [ ] "Sair" com um toque, sem confirmação, e com o foco inicial nele na folha "Mais".
- [ ] Balões de validação do navegador e erros na página: dois estilos.
- [ ] A aba de Configurações não fica na URL.
- [ ] `/login` com sessão aberta mostra o formulário.
- [ ] Título do documento sempre "GCOP".
- [ ] Observações com limite de caracteres sem contador.

### Acessibilidade
- [ ] Foco perdido para o `body` depois de fechar diálogos.
- [ ] Busca de paciente sem navegação por setas.
- [ ] Sem link "pular para o conteúdo".
- [ ] `aria-describedby` vazio nos diálogos.
- [ ] Prévia do lançamento sem `aria-live`.

## Achados da integração das fases 5 a 7

### Navegação
- [x] O menu de telas largas tinha 10 destinos e quebrava em duas linhas: agora são
      seis e um menu "Mais" a partir de `lg`, e a barra inferior abaixo disso
      (rodada 7.2). Continua em aberto avaliar o agrupamento (Financeiro: Resumo,
      Relatórios, Custos fixos, Contratos) ou a navegação lateral.
- [ ] Avaliar promover Retornos à barra inferior do celular (hoje fica em "Mais",
      com o selo).
- [ ] Rótulos da barra inferior encostando um no outro em 360 px ("Lançamentos" e
      "Recebimentos").
- [ ] Toasts no topo cobrem o cabeçalho e parte da navegação por alguns segundos.

### Início e Retornos
- [ ] Os blocos de retornos do Início ficam longos no celular (até 5 atrasados e 5
      próximos, cada um com várias linhas): resumir ou recolher.
- [ ] Linha de retorno sem WhatsApp: editar e excluir ficam sozinhos em uma linha.

### Resumo
- [ ] Cartões de mês sem movimento poderiam ficar recolhidos (ou agrupados) no
      celular.
- [ ] "Contratos e outras receitas" quebra em três linhas em 360 px na tabela
      "Atendimentos e contratos".
- [x] Tabelas largas (resumo do ano, grade de custos fixos) entre 1024 e 1279 px
      rolavam de lado dentro do contêiner: abaixo de `xl` vale a apresentação
      empilhada (rodada 7.2).
- [ ] Tabela "Atendimentos e contratos" do mês: em 360 px, com valores de quatro
      dígitos, a coluna "Recebido" fica cortada e a tabela rola dentro do contêiner.

### Custos fixos
- [ ] Grade: agrupar por categoria, com subtotal.
- [ ] Grade: navegação por teclado entre as células (setas).
- [ ] Diálogo do valor do mês: setas para ir ao mês anterior e ao próximo sem fechar.

### Campos
- [ ] `type="month"` e `type="date"` sem alternativa fora do Chromium (viram texto
      livre no Firefox e no Safari de computador).

### Logo
- [ ] O envio é imediato ao escolher o arquivo, sem recorte nem prévia antes de
      salvar.
- [ ] Logo muito largo e baixo fica pequeno no cabeçalho do celular (limite de
      128 px de largura por 32 px de altura).

### Da conferência das fases 5–7 (rodada 7.2), deixado para a fase 9
- [ ] Abas (Retornos e outras) com 36 px de altura e quebrando em duas linhas no
      celular.
- [ ] Coluna do selo de situação apertada em 360 px nas listas de retorno.
- [ ] Diálogo do item de custo fixo em 360×640: "Cancelar" e "Salvar" ficam abaixo
      da dobra (o diálogo rola).
- [ ] Descrição (120) e categoria (60) de custo fixo são cortadas pelo campo sem
      aviso.
- [ ] Tabela do ano e cartões de mês do Resumo não mostram o "pago a mais".
- [ ] Seletores de mês/ano, abas e filtros substituem a entrada do histórico
      (voltar não desfaz a troca). Decidir tela a tela.
- [ ] "Sair" aparece no cabeçalho e também em "Mais".
- [ ] Depois de Esc em um diálogo, o foco volta para o `body` em alguns casos, não
      para o botão que abriu.
- [ ] Tabelas do relatório do parceiro sem `caption` e sem `scope` nas células de
      cabeçalho.
- [ ] Falta o link "Pular para o conteúdo".
- [ ] Lista de abas (`tablist`) sem rótulo.
- [ ] Uma visão única de "fechamento do mês" para o celular (resultado, repasses e
      custos em uma tela só).
- [ ] Marcar o repasse como pago (ver "repasse pago em <data>" no roadmap).
- [ ] "Compareceu" direto nos blocos de retornos do Início (hoje as ações ficam na
      tela de Retornos).
- [ ] Retornos concluídos não dizem quando foram concluídos (precisa de `closedOn`;
      ver roadmap).
- [ ] Os diálogos de aviso (`NoticeDialog`) têm dois controles chamados "Fechar" (o
      X do canto e o botão).
- [ ] Custos fixos: item dividido por "a partir de" aparece em duas linhas; avaliar
      uma linha só com o histórico de valores no detalhe.

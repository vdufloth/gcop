# Backlog de interface (fase 9)

Itens registrados para detalhar **no fim**, depois que todas as telas existirem. Até
lá as telas usam os componentes padrão do shadcn/ui, sem acabamento.

## Identidade visual
- [ ] Paleta de cores da clínica (tokens em `src/styles.css`), claro e escuro.
- [ ] Tipografia e escala de tamanhos.
- [ ] Cores de estado: situação do lançamento (em aberto, parcial, pago) e urgência do
      retorno (atrasado, próximo, sem data, concluído). Na planilha: vermelho para
      atrasado, amarelo para próximo.
- [ ] Ícone e nome do app.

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
- [ ] Áreas seguras (notch, barra de gestos).

## Web-app instalável (PWA)
- [ ] `manifest.webmanifest` (nome, ícones, cores, `start_url` da clínica).
- [ ] Ícones em todos os tamanhos e ícone mascarável.
- [ ] Service worker: cache do shell do app; decidir o comportamento sem conexão
      (só leitura ou aviso).
- [ ] Convite de instalação no Android e instruções para iOS.

## Impressão
- [ ] Folha de estilo de impressão do relatório do parceiro (paisagem, cabeçalho
      repetido, sem navegação).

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

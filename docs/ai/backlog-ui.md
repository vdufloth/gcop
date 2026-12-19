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

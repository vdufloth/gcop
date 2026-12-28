# Temas propostos (fase 9)

Propostas simuladas em 2026-12-20 por CSS injetado sobre o app em execução. Escolhido
o padrão (**Lavanda**) no mesmo dia, a fase 9.3 entregou quatro temas: ver "O que foi
entregue" no fim. Ver também o item "Tema por clínica" em `backlog-ui.md` e "Tema por
clínica" em `arquitetura.md`.

As imagens das simulações ficam fora do repositório (usam dados reais).

## Regras comuns

- Conteúdo (`main`) em painel branco, cantos de 1,4rem e sombra leve com a cor de acento.
- Fundo da página: `--muted` com papel de parede de flores (SVG repetido, 220 px, 60%
  de opacidade); cabeçalho com `--secondary` a 70% sobre as flores; navegação branca.
- `--radius: 0.9rem`.
- Cor primária em tom médio com texto branco (legível); o pastel fica em fundos,
  etiquetas e bordas.

Variáveis, a partir da matiz `H` (oklch), claridade `L` e croma `C` da primária:

```css
--background: oklch(0.995 0.003 H);
--foreground: oklch(0.27 0.03 H);
--card: oklch(1 0 0);            --card-foreground: oklch(0.27 0.03 H);
--popover: oklch(1 0 0);         --popover-foreground: oklch(0.27 0.03 H);
--primary: oklch(L C H);         --primary-foreground: oklch(0.99 0.005 H);
--secondary: oklch(0.955 0.03 H); --secondary-foreground: oklch(0.36 0.08 H);
--muted: oklch(0.968 0.016 H);   --muted-foreground: oklch(0.5 0.035 H);
--accent: oklch(0.945 0.04 H);   --accent-foreground: oklch(0.36 0.08 H);
--border: oklch(0.915 0.03 H);   --input: oklch(0.9 0.035 H);
--ring: oklch(0.78 0.09 H);
```

## Temas

| Nº | Nome | Base shadcn | H | L | C | Fonte dos títulos | Fonte do texto | Flores (pétalas) | Miolo | Folhas |
|---|---|---|---|---|---|---|---|---|---|---|
| 0 | Atual | Zinc | — | — | — | sistema | sistema | — | — | — |
| 1 | Rosa Algodão | Rose | 5 | 0.63 | 0.14 | Nunito | Nunito | `#f9c6d3` `#fbd9c8` `#f4b6c6` | `#fde7a8` | `#cfe6cf` |
| 2 | Menta | Green | 165 | 0.58 | 0.10 | Quicksand | Quicksand | `#c9ecdd` `#dff3d6` `#bfe6dc` | `#fdeeb5` | `#bfe0c8` |
| 3 | Lavanda | Violet | 300 | 0.60 | 0.13 | Baloo 2 | Nunito Sans | `#ddd0f5` `#f3d3ee` `#cfc6f2` | `#fdeeb5` | `#d3e8d2` |
| 4 | Céu | Blue | 235 | 0.60 | 0.12 | Figtree | Figtree | `#cfe3f8` `#d9eef7` `#c3d8f5` | `#fdeeb5` | `#cfe6d6` |
| 5 | Pêssego | Orange | 50 | 0.66 | 0.13 | Fredoka | DM Sans | `#fcd7bf` `#fde4c4` `#f9c9b6` | `#fff0b8` | `#d5e8cd` |
| 6 | Jardim | — (verde-água) | 195 | 0.60 | 0.10 | Nunito | Nunito | `#f9c6d3` `#ddd0f5` `#fde7a8` | `#ffffff` | `#c9e8d6` |

Pesos usados: 400, 600 e 700 (Nunito também 800; Quicksand e Figtree 500; Fredoka 400–600).

## Papel de parede

Ladrilho SVG de 180×180 com quatro flores de cinco pétalas (círculos em volta de um
miolo, raios 9, 7, 5 e 5), três folhas (elipses 9×3,6 giradas) e dois pontos soltos.
É um desenho provisório: no tema escolhido, refazer com mais cuidado.

## O que foi entregue (fase 9.3)

| Tema | id | Primária entregue | Fontes (`@fontsource-variable`) | Bytes das fontes (latin + latin-ext) |
|---|---|---|---|---|
| Lavanda (padrão) | `lavanda` | `oklch(0.53 0.13 300)` | Baloo 2 (títulos) + Nunito Sans (texto) | 119.556 |
| Rosa Algodão | `rosa-algodao` | `oklch(0.53 0.14 5)` | Nunito | 74.716 |
| Menta | `menta` | `oklch(0.51 0.1 165)` | Quicksand | 54.860 |
| Céu | `ceu` | `oklch(0.52 0.11 235)` | Figtree | 30.436 |

Diferenças da proposta, todas por contraste (WCAG AA, conferido em
`src/lib/theme-contrast.test.ts` e pelo axe):

- primária mais escura (L 0,51–0,53 em vez de 0,58–0,63): o branco sobre ela (5,25 a
  5,53) e ela sobre branco (5,40 a 5,70), sobre `--accent` (4,61 a 4,71) e sobre
  `--secondary` passam de 4,5:1; o hover do botão escurece mais 0,05 (`--primary-hover`,
  branco sobre ele 6,43 a 6,86); Céu com croma 0,11 (0,12 sai do sRGB);
- `--ring` igual à primária (a proposta, `oklch(0.78 0.09 H)`, dava ~2:1): ao menos
  4,57:1 sobre branco, tons do tema e cada cor das flores do cabeçalho;
- `--input` em `oklch(0.63 0.04 H)` (a proposta, 0,9, dava 1,35:1): o contorno dos
  campos tem 3,4–3,6:1;
- `--destructive` e as cores de situação e de urgência são as mesmas em todos os temas;
  nenhum selo usa a tinta do tema. "Agendado" é pêssego (`--status-scheduled`) e
  "Inativo" cinza; "Parcial" e "Pago" ficaram mais saturados que a tinta de Céu e de
  Menta. Um tema novo precisa manter cada selo a 0,03 (OKLab) da sua `--secondary`
  (teste de contraste): **Pêssego (matiz 50) bate com "Agendado"** e pediria outra cor
  para ele.

Papel de parede refeito: pétalas em elipse em volta do miolo, folhas pontudas, as
mesmas cores da tabela acima, 60% de opacidade, ladrilho de 180 px desenhado a 220 px.
Fica só nas margens (dentro da clínica, de `xl` em diante; no login, de `lg`) e no
cabeçalho; nunca atrás do conteúdo.

Pesos: as fontes variáveis têm todos os pesos num arquivo por subconjunto; o app usa
400 a 700 (Baloo 2 e Nunito Sans até 800 declarados).

## Não incluídos (podem entrar depois)

**Pêssego**, **Jardim** e **Atual** (zinc do shadcn, fonte do sistema) ficaram de fora
da 9.3. Para entrar: o id em `core/domain/clinic-theme.ts`, o bloco em
`src/styles.css` (passando no teste de contraste: a primária de Pêssego, L 0,66,
precisa escurecer como as outras), as fontes (`@fontsource-variable/fredoka` e
`dm-sans` para Pêssego) e o login dele no axe (`e2e/support/theme-clinics.ts`).

## Para depois

- **Céu parece genérico** (Figtree em tudo): considerar uma fonte de títulos mais
  arredondada (como Lavanda tem Baloo 2), conferindo bytes e contraste.

## Não conferido

Modo escuro (fora por enquanto).

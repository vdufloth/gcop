# Temas propostos (fase 9)

Propostas simuladas em 2026-12-20 por CSS injetado sobre o app em execução; nada disto
está aplicado no código. A dona da clínica vai escolher o tema padrão. Ver o item
"Tema por clínica" em `backlog-ui.md`.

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

## Não conferido

Contraste medido, modo escuro, telas além de Início, Lançamentos e Retornos.

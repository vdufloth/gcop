# Backlog de interface

O que falta conferir ou melhorar nas telas. Aqui fica só o que está aberto: ajuste de
aparência encontrado numa revisão entra como `- [ ]`, com a tela, a largura e o problema;
defeito funcional se corrige na hora, sem passar por aqui. Item resolvido sai do arquivo no
mesmo commit; se deixou uma regra, ela vai para `telas.md` ou `interface.md`, e o que foi
recusado, para "Decidido não fazer".

A lista completa das fases 9 a 15, com o que foi feito, está no commit `e17df0f`
(`git show e17df0f:docs/ai/backlog-ui.md`).

## Esperando fora do código

Dependem de um aparelho de verdade ou da dentista. Nada a mudar antes da resposta; um
defeito encontrado vira item novo.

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
- [ ] Conferir em aparelho o deslizar dos meses no Início (fase 16): se não briga com o
      "voltar" pela borda da tela, no iPhone e no Android.
- [ ] Tabela de erupção dos dentes (`core/domain/odontogram/eruption.ts`), que só alimenta
      o atalho "Comum com X anos": esperando a dentista conferir dente por dente.

## Decidido não fazer

Aceito como está pelo dono (2026-12-28); não proponha de novo sem um motivo novo. O que
já está em outro documento (modo escuro, cores livres, manifesto por clínica, recorte do
logo) não se repete aqui.

- Retornos na barra inferior do celular: fica a barra aprovada na 14a, com ele em "Mais".
- Exportar o Resumo para arquivo de dados: só impressão e PDF.
- Suavizar "Lucro líquido" na grade do Resumo (negativo realizado em vermelho ao lado de
  previsto em cinza itálico): a diferença entre realizado e previsto importa mais.
- Avisar quando dois responsáveis têm o mesmo parentesco: duas mães é um caso comum.
- Ordenar pelo valor os nomes que terminam em número ("…67" vem antes de "…7"): nome de
  pessoa não termina em número.
- Tirar do canto o aviso de "salvo" do odontograma: some sozinho.
- Trocar a leitura de `_notFound`, campo privado do roteador (`lib/page-title.ts`): não há
  alternativa pública; o acesso está num lugar só e tem teste.

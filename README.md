# GCOP — Gestão de Clínica Odontopediátrica

Sistema web para gestão financeira e de retornos de clínicas de odontopediatria.
Nasceu para substituir uma planilha de controle. É software livre e não busca ser
comercializado.

> Em construção. Veja o estado de cada parte em [docs/ai/roadmap.md](docs/ai/roadmap.md).

## Funcionalidades

Disponível hoje:

- Login por e-mail e senha (sem cadastro público; usuários são criados por comando).
- Minha conta: cada pessoa troca a própria senha (a troca encerra as outras sessões
  da conta), vê onde a conta está aberta e encerra uma sessão ou todas as outras.
- Uma área por clínica, em `/<clinica>/`, com controle de acesso por usuário, conferido
  em toda chamada ao servidor e reforçado por chaves no banco.
- Tela inicial com quatro indicadores (lucro líquido e atendimentos do mês, próximos
  atendimentos e cobranças em aberto), cada um levando à sua tela, a lista de quem vem
  nos próximos dias e a do que falta receber, com o recebimento a um toque.
  Lucro e atendimentos voltam mês a mês ali mesmo, deslizando no celular ou pelas
  setas no computador, para comparar.
- Atendimentos: lista por mês com filtros
  por situação, parceiro e nome (tabela no computador e no tablet, cartões no celular,
  50 por vez com rolagem infinita), visão "Em aberto" de tudo que falta receber, próximos atendimentos,
  formulário com prévia de imposto, comissão, repasse e lucro, preço padrão por
  procedimento, "recebido agora",
  detalhe, edição (mantendo os percentuais da época) e exclusão.
- Recebimentos parcelados: lista por mês com a comissão de cada um
  (tabela no computador e no tablet, cartões no celular, 50 por vez com rolagem infinita),
  totais por forma de pagamento, inclusão rápida a partir dos atendimentos em aberto,
  edição e exclusão. Cada recebimento guarda comissão e parceiro do momento
  em que foi registrado: editar o atendimento depois não reescreve meses fechados.
- Notas fiscais: registradas com um toque junto do atendimento ou da receita ("emitida
  hoje, valor total"), com a lista das que faltam emitir
  (no celular, as três mais antigas e "Ver todas"). Faturamento e imposto do mês
  saem delas, pela data de emissão. O app registra as notas, não as emite.
- Proteções contra engano: salvar duas vezes não duplica, duas telas editando o mesmo
  registro não se sobrescrevem, e sair de um formulário preenchido pede confirmação.
- Retornos de pacientes: atrasados, próximos, sem data, mais adiante e concluídos (com
  o dia em que cada um foi encerrado), com filtro por nome;
  marcar como agendado, compareceu ou desistiu com um toque (com "Desfazer"),
  agendar o próximo retorno ao registrar o comparecimento, link do WhatsApp do
  responsável e o número de atrasados no menu (como o de notas a emitir).
- O "voltar" do navegador desfaz a troca de mês e reencontra a lista onde ela estava,
  com a busca e a rolagem; com um diálogo aberto, fecha só o diálogo (perguntando, se
  houver algo digitado). No celular os filtros ficam recolhidos num botão.
- Despesas: cada saída com vencimento, valor, categoria e data do pagamento; as que se
  repetem geram uma despesa por mês, e mudar uma vale só para aquele mês ou para ele e
  os seguintes ainda não pagos. Pagar com outro valor (juros, desconto), desfazer o
  pagamento, aviso das vencidas e filtros por categoria e situação. Plano de contas em
  grupos e categorias, com um padrão para começar; o que é "só no caixa" (guia de
  imposto, por exemplo) vem marcado.
- Fluxo de caixa: entradas por forma de pagamento, repasses a parceiros e despesas por
  grupo e categoria, saldo do mês e acumulado no ano; o que foi pago (despesa ou
  repasse) conta no dia do pagamento e os meses futuros aparecem como previsão. As cobranças em aberto
  aparecem à parte, sem entrar no saldo. Por grupo ou geral, com a grade
  do ano no computador e um mês por vez no celular.
- Resumo mensal: faturamento, recebido, em aberto e lucro
  líquido em cada mês do ano, numa grade, com os detalhes (imposto, comissões,
  material, repasse por parceiro, despesas e pago a mais) a um toque, e o detalhe de cada
  mês, por origem, procedimento, forma de pagamento e parceiro. O total do ano soma só
  os meses até o atual; os meses futuros aparecem como previsão, com aviso quando faltam
  despesas recorrentes por gerar. O ano e o mês se imprimem ou viram PDF, com o logo.
- Relatório de comissão do parceiro por mês, com opção de ocultar os nomes dos
  pacientes, compartilhamento do resumo e impressão ou PDF direto do navegador, com
  páginas numeradas, de um parceiro ou de todos.
- Pagamento do repasse: data e valor pago por parceiro e mês, vencimento no dia escolhido
  em Configurações, aviso do que está vencido e da diferença quando o total do mês muda
  depois do pagamento.
- Logo da clínica: enviado em Configurações (PNG, JPEG ou WebP), com prévia antes de salvar; aparece no cabeçalho,
  na tela de entrada e no topo do relatório do parceiro e do Resumo impressos. É público (a tela
  de entrada o mostra antes do login), num endereço impossível de adivinhar que muda
  a cada envio.
- Tema por clínica, escolhido em Configurações: Lavanda (padrão), Rosa Algodão, Menta
  ou Céu, com cores, letras e flores próprias; conteúdo sempre em painel ou cartões brancos e as
  flores só nas margens e no cabeçalho. Cores de situação (em aberto, parcial, pago) e
  de urgência dos retornos iguais em todos. Contraste conferido (WCAG AA) em todos os
  temas; as fontes vêm do próprio sistema, sem serviço de terceiros.
- Tela de entrada com a marca da clínica: logo, nome e tema da clínica do link aberto
  ou da última em que se entrou neste navegador; sem isso, a tela neutra do GCOP. O
  aplicativo instalado continua "GCOP" com o ícone do dente.
- Pacientes: busca pelo nome do paciente ou do responsável (ignora maiúsculas e
  acentos), lista em páginas de 50 com rolagem infinita, com responsável, WhatsApp,
  idade, último atendimento e próximo retorno, cadastro rápido, cadastro completo (CPF,
  endereço, mãe, pai e outros responsáveis, com um deles como contato), ficha
  com o histórico de atendimentos e de retornos, aviso de nome repetido, desativar e
  excluir.
- Ficha de saúde do paciente: o questionário da clínica preenchido no sistema, uma ficha
  por data (concluída, não muda mais), rascunho salvo sozinho, atualização com as
  respostas da anterior e o que mudou, alertas de alergias e doenças na página do
  paciente e impressão com a marca da clínica para assinar e arquivar.
- Anotações clínicas no atendimento ou avulsas, alteráveis só no dia em que são escritas
  (depois, complementos), e o histórico do paciente numa linha do tempo.
- Odontograma com dentes de leite e permanentes, marcações por face e evolução de cada
  dente.
- Outras receitas (ex.: uma prefeitura que contrata horas): recebimentos sem atendimento,
  registrados quando o dinheiro entra ou antes, como "a receber", com aviso das
  atrasadas e recebimento parcial.
- Configurações: nome, tema e logo da clínica, alíquota de nota fiscal, antecedência do
  alerta de retorno, parceiros e % de comissão, pagadores, procedimentos, formas de pagamento e
  lista de usuários com acesso.
- Navegação de aplicativo: no computador, menu lateral em grupos, que recolhe a ícones;
  no celular e no tablet, barra inferior com os destinos principais, "+" para registrar
  atendimento, recebimento, despesa ou paciente de qualquer tela, e "Mais";
  campos de 16 px (sem zoom no iPhone) e toques de 44 px, abas que rolam de lado,
  diálogos com os botões sempre à vista, avisos embaixo, escolha de mês em português
  e contador nos campos com limite de caracteres. Enquanto a tela termina de
  carregar, os controles esperam: nada digitado se perde nem é enviado pela metade.
- Excluir sempre diz o que será perdido, com o botão em cor de perigo; encerrar uma
  despesa recorrente conta antes quantas saem. Um aviso nunca cobre um diálogo, e diz o
  mês do que foi salvo fora da tela.
- Uso pelo teclado e por leitor de tela: link "Pular para o conteúdo", foco que volta
  ao botão que abriu um diálogo, busca de paciente com setas, prévia do atendimento
  lida em voz alta, tabelas com legenda; um link aberto sem sessão volta à mesma
  página depois de entrar. Se a sessão termina ao trocar de tela, o login diz isso; ao salvar, o app pede para entrar por cima
  da tela e o salvar continua, sem perder o que foi digitado; campos com problema são
  apontados todos de uma vez, cada um com a sua mensagem. Verificado automaticamente (axe, contraste incluído) em
  todas as telas e em cada tema.
- Instalável como aplicativo (PWA) no Android e no iPhone: ícone na tela inicial,
  janela própria e uma página "Sem conexão" quando falta internet. Nenhum dado da
  clínica fica guardado no aparelho (ver "Instalar no celular").
- Pronto para publicar na internet: cabeçalhos de segurança e Content-Security-Policy
  estrita enviados pelo próprio app, limite de tentativas no login e de requisições
  nas rotas sem sessão, por endereço do visitante, e imagem Docker publicada pelo CI
  (ver "Como hospedar").
- Regras de cálculo em um núcleo sem framework, todas com teste: imposto sobre nota
  fiscal, comissão de parceiros, material a repassar, situação de pagamento, resumo
  mensal, despesas e recorrências, fluxo de caixa, urgência de retornos e relatório de comissão por parceiro.

Planejado para depois, sem data:

- API e servidor MCP para integrações.
- Novas clínicas e troca de clínica pela interface.

## Tecnologias

TypeScript, [TanStack Start](https://tanstack.com/start) (React), shadcn/ui e Tailwind,
SQLite com Drizzle ORM (migrations versionadas), better-auth, Vitest e Biome. Versões
de ferramentas gerenciadas com [mise](https://mise.jdx.dev).

## Como executar

Pré-requisito: [mise](https://mise.jdx.dev/getting-started.html).

```bash
mise install                 # instala Node e pnpm nas versões do projeto
mise run install             # instala as dependências
cp .env.example .env         # preencha BETTER_AUTH_SECRET (openssl rand -base64 32)
mise run db:migrate          # cria o banco em ./data/gcop.db
mise run user:create -- --email voce@exemplo.com --name "Seu Nome" \
  --clinic minha-clinica --clinic-name "Minha Clínica"
mise run dev                 # http://localhost:3000
```

O comando `user:create` pede a senha no terminal sem mostrá-la (10 a 128 caracteres;
também aceita a variável `GCOP_PASSWORD`), cria a clínica se ela ainda não existir e dá
acesso ao usuário, tudo junto: se algo falhar, nada fica gravado. Ele e o servidor exigem `BETTER_AUTH_SECRET` com 32 caracteres ou
mais e não sobem sem isso.

> **Banco local antigo:** as migrations foram refeitas em uma só antes da primeira
> implantação. Se você já tinha um `data/gcop.db`, apague-o
> (`rm data/gcop.db data/gcop.db-*`), rode `mise run db:migrate` e crie o usuário de
> novo.

Outros comandos:

| Comando | O que faz |
|---|---|
| `mise run check` | lint, verificação de tipos e testes |
| `mise run e2e` | testes de navegador (ver abaixo) |
| `mise run e2e:webkit` | os poucos deles que rodam também no motor do Safari |
| `mise run format` | formata o código |
| `mise run icons` | gera os PNG do ícone do app a partir de `public/icons/icon.svg` |
| `mise run build` / `mise run start` | build e execução de produção |
| `mise run db:generate -- --name <nome>` | gera uma migration após mudar o schema |
| `mise run db:migrate` | aplica as migrations pendentes |
| `GCOP_PASSWORD=<senha> "$(mise which node)" e2e/server/seed.ts --database <arquivo novo>` | cria um banco de demonstração com dados fictícios (ver abaixo) |

### Testes de navegador

```bash
pnpm exec playwright install chromium   # uma vez (no Linux, com --with-deps)
mise run e2e                            # build de produção + Playwright
pnpm e2e e2e/specs/summary.spec.ts      # um arquivo, sobre o build que já existe

pnpm exec playwright install --with-deps webkit   # opcional: o motor do Safari
mise run e2e:webkit                               # os poucos testes marcados @webkit
```

A suíte sobe o build de produção em uma porta própria (`E2E_PORT`, padrão 43117),
com um banco temporário criado na hora, dados fictícios e a data fixa em 15/03/2027.
Ela nunca usa o banco do `.env`: o caminho do banco é da própria suíte, e o servidor
de teste recusa subir com qualquer outro. O relatório fica em `e2e/playwright-report/`
(`pnpm exec playwright show-report e2e/playwright-report`). Detalhes em
`docs/ai/testes-e-ci.md`, "Testes de navegador".

### Banco de demonstração

```bash
GCOP_PASSWORD=<senha> "$(mise which node)" e2e/server/seed.ts --database /tmp/gcop-demo.db
```

Cria um banco **novo** com os dados fictícios da suíte de navegador (as datas giram em
torno de março de 2027). O arquivo é sempre dito na linha de comando: `DATABASE_URL` é
ignorada, e um arquivo que já existe é recusado sem ser aberto. Chame o `node` direto,
como acima: pelo `mise run db:seed` as variáveis do `.env` vencem as exportadas (um
`GCOP_PASSWORD` do `.env` seria usado no lugar do seu).

## Como hospedar

A aplicação é um único container com o banco SQLite em um volume.

A instância do mantenedor é publicada automaticamente a cada push no `main` com o CI
verde: o CI publica a imagem em `ghcr.io/vdufloth/gcop` (tags `sha-<commit>` e `main`)
e um publicador no servidor segue a tag `main`. Outra instalação pode fixar uma
versão (`sha-<commit>` ou `v*`) ou seguir o mesmo caminho.

```bash
cp .env.example .env
# Em .env: BETTER_AUTH_URL com o endereço público (https://...), BETTER_AUTH_SECRET
# e GCOP_CLIENT_IP_HEADER (ver "Endereço do visitante" abaixo)
docker compose up -d --build

# Primeiro usuário e clínica:
docker compose exec gcop node scripts/create-user.ts \
  --email voce@exemplo.com --name "Seu Nome" \
  --clinic minha-clinica --clinic-name "Minha Clínica"
```

- As migrations são aplicadas automaticamente a cada subida do container.
- O banco fica no volume `gcop-data` (`/data/gcop.db`). **Faça backup desse volume.**
  O logo da clínica é guardado no próprio banco, então o mesmo backup o inclui.
- Publique atrás de um proxy com HTTPS (Caddy, Traefik, nginx) **na mesma máquina**: o
  `docker-compose.yml` publica a porta só em `127.0.0.1` (`GCOP_PORT` muda a porta no
  host; padrão 3000), então o sistema não fica acessível de fora sem o proxy.
- Limite no proxy o tamanho das requisições (2 MB bastam: o maior envio é o logo,
  de até 1 MB). O app também recusa (413), antes de ler o corpo, a requisição que
  declara um tamanho maior, e interrompe com o mesmo 413 o envio sem tamanho
  declarado (em pedaços) assim que ele passa do limite; o limite do proxy continua
  recomendado, para barrar esses envios antes de chegarem ao app.
- **Endereço do visitante (obrigatório em produção).** O limite de tentativas de
  login (10 por minuto) e o limite das rotas públicas (abaixo) contam por endereço.
  Diga ao app, em `GCOP_CLIENT_IP_HEADER`, qual cabeçalho o proxy **sempre** preenche
  com o endereço real; sem ela o container não sobe.
  - Atrás do Cloudflare: `cf-connecting-ip`. **Não** use `x-forwarded-for` ali: o
    Cloudflare acrescenta o endereço real ao que o visitante mandou, e uma lista não
    serve de endereço.
  - Atrás de um proxy que **sobrescreve** `X-Forwarded-For` (nginx com
    `$remote_addr`, Caddy, Traefik): `x-forwarded-for`.

  (A troca de senha tem limite próprio, por sessão e por conta, que não depende do
  endereço.)
- **Rotas sem sessão** (a marca da clínica no login e o logo, `/api/logos/<token>`):
  até 60 requisições por minuto por endereço em cada uma; acima disso, 429 com
  `Retry-After`. Requisição sem endereço não é contada (e o servidor avisa uma vez
  no log): só acontece com o que não passou pelo proxy.
- **Cabeçalhos de segurança** saem do próprio app: `Content-Security-Policy` com
  *nonce* por página (scripts só do próprio site ou com o *nonce*),
  `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`,
  `Permissions-Policy`, `Cross-Origin-Opener-Policy` e, quando `BETTER_AUTH_URL` é
  https, `Strict-Transport-Security`. Os arquivos estáticos saem com
  `X-Content-Type-Options`. O proxy não precisa acrescentar nenhum.
- Verificação de saúde: `GET /api/health`.
- **Voltar de versão exige o backup.** As migrations só andam para a frente. A partir da
  `0014_drop_fixed_costs` (fase 11c), que apaga as tabelas dos custos fixos antigos, uma
  imagem anterior não sobe com o banco novo (`no such table: fixed_costs`): para voltar,
  restaure junto o backup do volume feito antes da atualização.
- **Custos fixos não convertidos:** se alguma clínica tiver custos fixos antigos (de antes
  da fase 11) sem prova de que viraram despesas, a subida para com "Migração interrompida,
  nada foi gravado" e só contagens. O banco fica como estava. Para seguir, com um backup
  feito:
  1. suba de novo a mesma versão que estava rodando antes: ao subir, ela converte os
     custos fixos de toda clínica que não tenha **nenhuma** despesa nem recorrência.
     Confira com `node scripts/verify-expenses.ts --clinic <slug>`, daquela versão, e
     atualize outra vez. Serve também para quem tinha convertido e excluído todas as
     despesas: elas voltam, e podem ser excluídas de novo depois da atualização;
  2. se a clínica já tem despesas e a parada continua, a versão anterior não converte
     nada: rode o `verify-expenses` dela. Mês "diferente" se compara com Despesas, e o que
     faltar é lançado ali. Com todos os meses iguais ou explicados, apague os custos
     fixos antigos daquela clínica com o app parado (no container, com o volume do banco) e
     atualize:

     ```bash
     node -e '
     const db = require("better-sqlite3")(process.env.DATABASE_URL, { fileMustExist: true });
     const ofClinic = "where clinic_id in (select id from clinics where slug = ?)";
     db.transaction((slug) => {
       db.prepare("delete from fixed_cost_overrides " + ofClinic).run(slug);
       console.log(db.prepare("delete from fixed_costs " + ofClinic).run(slug).changes);
     })(process.argv[1]);
     ' minha-clinica
     ```
- **Contratos → outras receitas e notas fiscais (fase 13):** a conversão é feita pelas
  migrations, ao subir. Contrato com material, retorno, anotação ou sem valor interrompe
  a migração, sem gravar nada.
- Variáveis de ambiente:

| Variável | Descrição |
|---|---|
| `BETTER_AUTH_URL` | endereço público do sistema |
| `BETTER_AUTH_SECRET` | segredo aleatório com 32+ caracteres |
| `DATABASE_URL` | caminho do arquivo SQLite (padrão no container: `/data/gcop.db`) |
| `GCOP_CLIENT_IP_HEADER` | obrigatória em produção: o único cabeçalho de onde ler o endereço do visitante (`cf-connecting-ip` atrás do Cloudflare; `x-forwarded-for` só atrás de proxy que o sobrescreve) |
| `GCOP_PORT` | porta publicada em `127.0.0.1` pelo docker compose (padrão 3000) |

### Imagem publicada

O CI publica a imagem em `ghcr.io/vdufloth/gcop` a cada push em `main`, depois que
os testes, os testes de navegador (Chromium) e o teste do container passam (os do motor do
Safari rodam à parte e não seguram a publicação):

- `sha-<7 primeiros caracteres do commit>`: uma por commit, nunca muda;
- `main`: acompanha o último commit de `main`;
- `v<versão>`: para cada tag de versão.

Em produção, fixe a imagem pelo *digest* (o resumo do job "publish" no GitHub Actions
mostra o valor), por exemplo `ghcr.io/vdufloth/gcop:sha-1a2b3c4@sha256:<digest>`, em
vez de `image:` com `build: .` do `docker-compose.yml`. Assim o que roda é exatamente
o que passou no CI, e uma atualização é uma troca explícita de digest.

A implantação do mantenedor (servidor, proxy, backup diário do volume) fica em um
repositório Ansible separado, fora deste.

## Instalar no celular

O sistema pode ser instalado como aplicativo a partir do navegador. Precisa estar
publicado com HTTPS (ver "Como hospedar").

- **Android (Chrome):** abra o sistema, entre e toque em "Mais" → "Instalar app"
  (também em "Minha conta"). Se o botão não aparecer, use o menu do Chrome →
  "Instalar app" ou "Adicionar à tela inicial".
- **iPhone e iPad (Safari; também Chrome e Firefox):** abra o sistema, toque em
  Compartilhar e depois em "Adicionar à Tela de Início". As instruções aparecem também em "Mais" e em "Minha
  conta".

O aplicativo abre em `/`, que leva à clínica de quem está conectado (ou ao login).
Sem internet, as telas mostram "Sem conexão" com "Tentar de novo" (e tentam de novo
sozinhas quando a conexão volta); nada é salvo para enviar depois. O aparelho guarda
só os arquivos do próprio aplicativo (código, estilos, ícones): páginas e dados vão
com `no-store`, e "Sair" limpa o cache do navegador e recarrega a página, então
nenhum dado de paciente fica no aparelho depois de sair. Ficam só dois
cookies: o endereço da clínica, para a tela de entrada seguinte mostrar o logo e o nome
dela, e `sidebar_state`, que diz se o menu lateral estava aberto (`true` ou `false`). Um
deploy novo substitui esses arquivos na próxima abertura.

## Dados e privacidade

Este repositório é público e **não contém dados de nenhuma clínica**. Bancos de dados,
planilhas e arquivos `.env` são ignorados pelo git, ficam fora da imagem Docker e são
barrados no CI (a mesma lista nos três lugares). O CI também recusa imagens e PDF
fora de `public/icons/` (os ícones do aplicativo, gerados de `public/icons/icon.svg`)
e de `e2e/specs/__screenshots__/` (capturas com dados inventados). Ao
contribuir, use apenas dados fictícios em testes e exemplos.

## Estrutura

```
src/core      regras de negócio (sem framework)
src/infra     banco de dados e autenticação
src/server    funções de servidor
src/routes    telas e rotas HTTP
src/components componentes de interface
src/test-support banco em memória para os testes
scripts       migrations e criação de usuário
tools         ferramentas de build e desenvolvimento (service worker, ícones)
public        arquivos estáticos: manifesto, página sem conexão e ícones do app
e2e           testes de navegador (Playwright), com dados fictícios próprios
drizzle       migrations
docs/ai       documentação de regras, telas, arquitetura e roadmap
```

## Licença

[MIT](LICENSE).

# Testes e CI

Os testes de navegador e o que vale para versões, dependências e CI. Os testes de regra
(Vitest, banco em memória) seguem "Onde cada coisa entra" e "Regras de dependência" de
`arquitetura.md`. O que a publicação espera do CI está em `roadmap.md`, "Como a publicação
acontece".

## Testes de navegador (`e2e/`)

`mise run check` cobre as regras (Vitest, banco em memória). `mise run e2e` cobre as
telas: Playwright contra o **build de produção**, com um banco temporário, dados
inventados e o relógio parado em um dia fixo. Fica fora do `check` (que precisa ser
rápido) e roda no CI como job próprio.

```
e2e/
  playwright.config.ts  projetos: setup (login), desktop (1280 px), phone (390 px)
  playwright.webkit.config.ts  os testes `@webkit`, no motor do Safari
  server/
    launch.ts           o `webServer`: banco novo, seed e servidor; monta o ambiente
    preload.ts          `node --import`: confere o banco e fixa o relógio do servidor
    seed.ts             comando do seed (também `mise run db:seed`)
    seed/               example-clinic.ts (grava o dataset), workshops.ts e um
                        workshop-<área>.ts por área
  model/
    dataset.ts          os dados inventados da clínica "exemplo"
    calculator.ts       os números esperados, calculados sem importar `src/`
    money.ts            formatação escrita à mão (R$, %, datas)
  support/              fixtures.ts (o `test` de todos os specs), sessions.ts,
                        suite-env.ts (porta, diretório, guarda do banco), screen.ts,
                        workshops.ts e ajudantes por área
  specs/                um arquivo por área; auth.setup.ts faz os logins
```

**Banco isolado.** Neste repositório o `mise` carrega o `.env` e **troca** qualquer
`DATABASE_URL` exportada pela do banco real. Por isso a suíte nunca lê essa variável:

- `support/suite-env.ts` deriva tudo da porta: `<tmp>/gcop-e2e-<porta>/gcop.db`
  (`E2E_PORT`, padrão 43117; nunca 3000 nem a de um servidor local);
- `server/launch.ts` apaga e recria esse diretório e inicia o seed e o servidor com um
  ambiente **montado à mão** (`suiteChildEnvironment`): nada é herdado além de `PATH`,
  `HOME` e `TMPDIR`;
- `server/preload.ts`, dentro do processo do servidor e antes de qualquer código do
  app, recusa subir se `DATABASE_URL` não estiver dentro do diretório da suíte, se o
  diretório não se chamar `gcop-e2e-<porta>` direto na pasta temporária do sistema ou
  se estiver dentro do repositório (`assertSuiteDatabase`);
- `specs/database-guard.spec.ts` prova as três coisas (e que o seed ignora
  `DATABASE_URL`).

**Relógio fixo.** Retornos, "mês atual", total do ano e previsão dependem de "hoje".
O servidor sobe com `node --import e2e/server/preload.ts`, que troca `Date` por uma
versão deslocada: "agora" começa em `SUITE_NOW` (15/03/2027, meio-dia em São Paulo, o
mesmo dia do `TEST_NOW` dos testes de caso de uso) e anda a partir daí. O preload fica
fora de `src/` e do build: nenhuma variável de ambiente liga isso em produção. O
navegador recebe o mesmo deslocamento por um script de inicialização
(`shiftBrowserClock` em `fixtures.ts`); as telas hoje leem "hoje" do servidor, mas um
componente que venha a usar o relógio do navegador já encontra a mesma data. O seed
roda com o relógio uma hora antes, para nada gravado por ele ser mais novo que o do
servidor, e passa `now` a `resolveClinicContext`.

**Dados.** `model/dataset.ts` descreve a clínica `exemplo` (parceiras com percentuais
diferentes, atendimentos com e sem nota e parceiro, parcial, pago, em aberto, pago a
mais, recebimento em outro mês e em outro ano, troca de parceiro depois do primeiro
recebimento, repasses em todas as situações de pagamento, material sem parceiro, parceira inativa com movimento, outras receitas recebidas e a receber,
despesas
avulsas e recorrentes (uma com valor só de um mês, uma encerrada), retornos em todos os grupos,
homônimos, paciente inativo) e `seed/example-clinic.ts` grava isso **pelos casos de
uso**, nunca por SQL. A clínica `outra`, de outro usuário, serve para conferir o
isolamento.

- `exemplo` é **somente leitura** nos specs: todo número conferido depende dela.
- Spec que grava usa a sua **oficina** (`support/workshops.ts`: uma clínica por
  arquivo, com os mesmos cadastros de partida) e cria registros com nome único
  (`uniqueName`), para os arquivos rodarem em paralelo e o mesmo teste passar repetido
  no mesmo banco (`--repeat-each`). O que é um só por clínica (o logo, o tema) usa um
  pequeno grupo de clínicas, uma por repetição (no logo, também por projeto: celular e desktop rodam juntos; `logoClinicOf`, `themeClinicOf`). As
  clínicas "oficina-marca-*" (`support/theme-clinics.ts`, uma por tema, algumas com
  logo) são só leitura, para o login e o axe de cada tema.
- **Valores esperados independentes:** os specs não importam `src/core`. Os números
  saem de `model/calculator.ts`, escrito a partir de `regras-de-negocio.md`, e o
  mesmo número é comparado entre telas (o lucro do Início × Resumo do mês × tabela do ano; cobranças do Início × Em aberto;
  Resumo × relatório do parceiro).

**Sessões.** O login tem limite de 10 tentativas por minuto por endereço (e a marca
do login e o logo, de 60; `security.spec.ts` prova os dois limites das rotas sem
sessão com um endereço só seu). O projeto
`setup` entra uma vez por usuário e guarda a sessão (`support/sessions.ts`, no
diretório temporário); os specs reaproveitam. Um teste que precisa sair ou trocar a
senha entra de novo com um usuário próprio: sair de uma sessão compartilhada derruba
os outros testes. Cada teste envia um `X-Forwarded-For` próprio, então o limite de um
não alcança o outro.

**Erros de console.** Todo teste falha se alguma página registrar erro no console,
exceção, requisição que falhou ou resposta HTTP de erro, a não ser o que o próprio
teste declarar (`expectProblem(/HTTP 401: POST .*sign-in/)`).

**Seletores.** Papéis, rótulos e textos; nunca classes CSS. Sem comparação de
imagem por enquanto (o tema vai mudar); a configuração já tem
`snapshotPathTemplate` para quando houver. Neste roteador o endereço muda antes de a
tela nova aparecer: espere o conteúdo, não a URL. E o servidor manda a tela inteira em
HTML: um botão aparece antes de funcionar. Por isso `page.goto` e `page.reload` já
esperam o app assumir a página (`waitForApp` em `fixtures.ts`): o `<body>` deixa de
ser `aria-busy`, a mesma marca que um leitor de tela anuncia (ver "Antes de o app
assumir a página" em `interface.md`). Campos de mês são duas listas: use `pickMonth` e `expectMonth`
de `support/screen.ts`; para sair, `signOut` de `fixtures.ts`.

**Acessibilidade.** `specs/accessibility.spec.ts` roda o axe em todas as telas (ver
"Acessibilidade" em `interface.md`); tela nova entra na lista dele.

**Projetos.** Sem marca, o teste roda só no `desktop`; com `@phone` no título, nos
dois; com `@phone-only`, só no celular.

**WebKit** (o motor do Safari). Os testes marcados `@webkit` rodam também nele, em
1280 px e, os que têm `@phone`, em 390: entrar e sair, os campos prontos quando a página deixa de estar ocupada, o atendimento e o
recebimento com data e valor, o relatório do parceiro no papel, a sessão que termina no meio de um formulário e o "voltar" com um diálogo aberto. A configuração é à parte
(`e2e/playwright.webkit.config.ts`, `mise run e2e:webkit`), para o `mise run e2e` nunca
exigir o WebKit, que pede bibliotecas do sistema (`pnpm exec playwright install --with-deps
webkit`). No CI é o job `e2e-webkit`: uma falha aparece em vermelho, com o relatório, mas não
segura a publicação (`publish` não depende dele). Quando ele se mostrar estável, basta
acrescentá-lo ao `needs` de `publish`. O que é só do Chromium (`page.pdf()`) não recebe a
marca. Sem as bibliotecas no computador, eles rodam num container da imagem
`mcr.microsoft.com/playwright` da mesma versão do `@playwright/test`, sobre uma cópia só dos
arquivos versionados (nunca a pasta do projeto: ela tem `data/` e `.env`). WebKit no Linux não é um iPhone: teclado, áreas seguras e app instalado se conferem
no aparelho.

**Banco de demonstração.** O mesmo seed serve para uma demonstração local:
`GCOP_PASSWORD=<senha> "$(mise which node)" e2e/server/seed.ts --database <arquivo>`
(pelo `node` direto: no `mise run db:seed` o `.env` vence as variáveis exportadas). O
arquivo é sempre dito na linha de comando (`DATABASE_URL` é ignorada de propósito) e
um arquivo que já existe e não está vazio é recusado **antes de ser aberto**: o
comando nunca migra nem grava em um banco que não criou.

**Porta ocupada.** `launch.ts` confere se a porta está livre antes de apagar o
diretório: duas execuções na mesma porta não se atropelam (use `E2E_PORT`).

## Observações da stack

- Versões fixadas em `mise.toml` (Node, pnpm) e no `pnpm-lock.yaml`.
- O Nitro (servidor de produção usado pelo TanStack Start) está na versão estável desde a
  15.13. A numeração leva a data (`3.0.26122300`: 23/12/2026).
- **Atualizações:** o Dependabot (`.github/dependabot.yml`) abre pull requests toda
  segunda-feira, para o npm e para as actions do CI: um com tudo o que não é versão
  *major* e um para cada *major*. Uma versão espera sete dias antes de ser proposta. Aceitar um é publicar: o
  `main` vai para produção. Node e pnpm (`mise.toml` e `Dockerfile`) não entram; mudam à mão, juntos.
- **Falha numa dependência indireta:** primeiro, atualizar a direta; se ela ainda traz a
  versão com falha, `overrides` em `pnpm-workspace.yaml`, limitado ao pacote que a traz
  (`"pai>filho"`), com um comentário dizendo quando remover.
- **Sem `pnpm audit`.** Ele falharia também por aviso que ainda não tem correção, e
  travaria a publicação por algo que ninguém pode resolver. Quem avisa de falha conhecida são
  os alertas do Dependabot, que leem o `pnpm-lock.yaml` no próprio GitHub; eles e as
  correções automáticas precisam ser ligados nas configurações do repositório.
- **Actions do CI fixadas por commit** (SHA completo), com a versão no comentário: uma tag
  pode ser movida para outro código, um commit não. Action nova entra do mesmo jeito.
- Em `package.json`, `dependencies` contém só o que os scripts precisam em produção;
  o resto é empacotado no build e fica em `devDependencies`.

# Segurança e privacidade

Quem entra, o que responde sem sessão e o que fica no aparelho. As regras curtas de
privacidade estão no `CLAUDE.md`; a conferência de clínica em toda server function, a
validação da entrada e o limite de tamanho das requisições, em "Fluxo de uma requisição" de
`arquitetura.md`; o `redirect` do login, em "Acessibilidade" de `interface.md`.

| Seção | Assuntos |
|---|---|
| "Rotas sem sessão" | logo público por token, limite por endereço, login com a marca da clínica |
| "Sessão expirada" | entrar de novo sem perder o que foi digitado, troca de conta, "voltar" |
| "Autenticação" | contas, endereço do visitante, rotas abertas da biblioteca, senha, sessões abertas |
| "Web-app instalável (PWA)" | manifesto, service worker, o que fica depois de "Sair", sem conexão, instalação |
| "Cabeçalhos de segurança e CSP" | cabeçalhos, *nonce*, estilos, arquivos estáticos, zod sem `eval` |

## Rotas sem sessão

**Rotas HTTP de clínica.** Fora das server functions há uma rota que entrega algo
de clínica: o logo, `GET /api/logos/$token` (`routes/api/logos/$token.ts`), usado
como `src` de `<img>` no cabeçalho, no relatório e no login. O logo é **público**:
identidade da clínica, nunca dado de paciente, e o login o mostra antes de alguém
entrar. O token do logo atual **não é segredo**: o login de uma clínica o mostra a
quem souber o slug. O que ele protege são os logos trocados ou removidos: o endereço
de cada um não se adivinha e deixa de responder na hora. O token tem 256 bits aleatórios
(`newSecretToken`, `core/domain/id.ts`), gravado a cada envio, trocado no envio
seguinte e apagado com a remoção; não sai do conteúdo nem do slug, e a coluna tem
índice único (`clinic_logos.version`, que guarda o token desde a migration
`0001_clinic_theme`, que também sorteou um token novo para os logos que já
existiam). A resposta é montada por `publicLogoResponse`
(`server/public-logo-response.ts`, com teste): token fora do formato, antigo ou
desconhecido respondem o mesmo 404 sem corpo (`no-store`); o logo vai com o tipo
detectado no envio, `X-Content-Type-Options: nosniff`, `Content-Disposition: inline`,
`Content-Security-Policy: default-src 'none'; sandbox`,
`Cross-Origin-Resource-Policy: same-origin` e `Cache-Control: private,
max-age=31536000, immutable` (um token é uma imagem para sempre; `private` deixa o
logo fora de cache compartilhado e de CDN, onde um logo removido continuaria no ar). Esse caminho serve
só para identidade pública: arquivo com dado de paciente precisaria de rota que
conferisse sessão e clínica (`resolveClinicContext`), com cache `private`. Rota nova
segue o mesmo desenho: função testável em `src/server`, rota só com a fiação.

**Limite das rotas sem sessão** (`server/public-request-limit.ts`, regra pura em
`core/domain/request-limit.ts`). `getLoginBranding` e `/api/logos/$token` respondem
sem sessão; para ninguém varrer slugs ou tokens, cada uma aceita até 60 requisições
por minuto por endereço (`PUBLIC_REQUEST_LIMIT`, janela fixa a partir da primeira;
recusa não empurra o fim). Uso real pede a marca uma vez por abertura do login e cada
logo uma vez por navegador (cache de um ano); a equipe de uma clínica atrás do mesmo
roteador divide o endereço e fica longe disso. Acima do limite: a rota do logo
responde 429 com `Retry-After` (`publicRequestRefusal`), e `getLoginBranding`
responde 429 com `Retry-After` **e** `null` (login neutro): a tela funciona e a
resposta não diz nada do slug; no carregamento pelo servidor, a própria página de
login sai com 429. O endereço é o do limite de login (`clientAddressOf`, abaixo).
**Sem endereço, a requisição não é contada** (e o servidor avisa uma vez no log, em
JSON): juntar todas num balde só deixaria um cliente bloquear todos, o problema
conhecido do better-auth. Em produção o proxy sempre manda o cabeçalho, então isso
só acontece com o que não passou por ele. Em memória, um contador por rota; janelas
vencidas são varridas no máximo uma vez por janela. **Rota ou server function nova
sem sessão recebe o mesmo limite** (um nome novo em `PublicEndpoint`).

**Login com a marca da clínica.** O `/login` mostra o nome, o logo (ou o dente do
app) e o tema da clínica antes de alguém entrar. A clínica vem, nesta ordem: do
`redirect` (`/login?redirect=/<slug>/…`, `clinicOfReturnPath`), quando ela existe;
senão do cookie `gcop-last-clinic` (`server/last-clinic.ts`: só o slug, `httpOnly`,
`SameSite=Lax`, `Secure` quando o `BETTER_AUTH_URL` é https, como o cookie de sessão; 400 dias), gravado pelo `loginLanding` ao entrar
(a clínica em que o login cai, `signInLanding`) e mantido no "Sair". Sem nenhum dos
dois, ou com uma clínica que não existe, o login é neutro (dente, "GCOP", tema
padrão; o dente na cor do tema). A decisão é `loginBranding` (`core/use-cases/clinic-branding.ts`), chamada
por `getLoginBranding`, que devolve `{ name, theme, logoUrl }` ou `null` e nada
mais. Ela revela, a quem souber ou tentar um slug, **se a clínica existe**, o nome, o
tema e o endereço do logo atual (aceito pelo dono: é a identidade pública, sem dado de
paciente). Por isso tem limite por endereço (ver "Limite das rotas sem sessão").
Clínica desconhecida custa
uma consulta, e a conhecida duas (o token do logo); a diferença de tempo não revela
nada que o próprio resultado já não mostre.

## Sessão expirada

**Sessão expirada.** Sem sessão, o middleware responde com um redirecionamento para
`/login`. O que acontece depende do método da server function:

- **Leitura de tela (GET):** a navegação vai ao login, recarregando a página
  (`reloadDocument`). Um pré-carregamento (mouse sobre um link) ignora a resposta e
  não tira ninguém da tela.
- **Todo o resto (POST: salvar, ações de um toque, buscas por nome):** a página fica
  como está. O lado cliente do `withClinic` passa `signInFetch()`
  (`server/sign-in-fetch.ts`) à chamada: ao receber o redirecionamento, ele pede para
  entrar (`signInAgain`, `lib/session-gate.ts`) e, depois, **manda de novo a mesma
  requisição**. Isso é seguro: a primeira foi recusada antes do handler, as criações
  levam id próprio e as edições, `version`. Quem chama só vê uma resposta demorada, e o
  limite de `inTime` não conta o tempo do diálogo.

O diálogo é o `SignInAgain` (`components/sign-in-again.tsx`), um só, no layout da
clínica, fora de qualquer `<form>`; usa a chamada e as mensagens de `/login`
(`lib/sign-in.ts`), então vale o mesmo limite de tentativas.

- **Enquanto pergunta, a página fica encoberta** (`lib/page-cover.ts`, `data-cover` no
  `<html>`): tudo fica invisível, portais do Radix inclusive, menos o que leva
  `OVER_COVER`. O formulário segue montado e reaparece em "Continuar editando".
- **Outra conta entrou:** nada do que esperava é enviado; `coverForGood()` esconde
  tudo na hora, antes da ida ao `/login`, que leva à clínica de quem entrou.
- **Outra conta entrou em outra aba** (o cookie é um só): toda chamada do `withClinic`
  leva no cabeçalho `x-gcop-page-account` a conta com que a página foi carregada
  (`lib/page-account.ts`, vinda da casca). Diferente da conta da sessão,
  `requireClinicContext` responde como sessão encerrada, antes do handler. O valor só
  nega, nunca dá acesso; não vai para a URL nem para log.
- **Desistir:** vai ao login. Com algo digitado (`lib/unsaved-input.ts`, onde os
  formulários se registram por `useDirtyGuard`/`useUnsavedInput`), pergunta antes;
  "Continuar editando" devolve o formulário com "Sua sessão terminou. Entre de novo
  para salvar." (`SignInDeclinedError`). O rascunho da ficha de saúde então para de
  salvar sozinho até "Tentar de novo".
- **Busca enquanto se digita:** depois de uma desistência não pergunta de novo sozinha
  (`signInUnlessDeclined`); diz "Entre de novo para buscar." e só "Tentar de novo"
  reabre o diálogo. A lista que não corresponde ao texto some.
- **"Voltar" recusado:** ao responder "Cancelar" à pergunta do navegador, o histórico
  avisava o roteador mesmo sem ter saído, e o GET sem sessão levava ao login.
  `ignoreRefusedMoves` (`lib/refused-moves.ts`, em `router.tsx`) descarta esse aviso.
- **"Voltar" com "Sua sessão terminou" na tela** (`onBack` do `FormDialog`): com algo
  digitado, a pergunta do navegador; recusada, o diálogo continua e a página segue
  encoberta; aceita (ou sem nada digitado), vai ao login, como em "Desistir".
- Nada digitado é guardado no aparelho.

Todo `catch` de uma chamada usa `failureText(error, "Não foi possível…")`: é ele que
separa a desistência das outras falhas. Ação de um toque nova usa `useOneTap`.

## Autenticação

better-auth com e-mail e senha, sessão em cookie. O cadastro público é desligado;
usuários são criados por `mise run user:create`, que chama o caso de uso
`grantClinicAccess` com a porta `AccessStore` (`infra/auth/accounts.ts`): conta, clínica e
vínculo numa transação só, então uma falha não deixa conta sem clínica. Papéis: `owner` e
`admin`, sem diferença de permissão.

- `createAuth` exige o segredo explícito e falha na subida se `BETTER_AUTH_SECRET`
  faltar ou tiver menos de 32 caracteres (a mensagem mostra só o tamanho).
- Cadastro nunca abre sessão (`autoSignIn: false`).
- Limite de tentativas explícito, em memória: 120 requisições por minuto por IP em
  `/api/auth/*` e 10 por minuto em `/sign-in/email`. **O IP** sai de
  `infra/auth/client-address.ts`, a mesma regra do limite das rotas sem sessão: com
  `GCOP_CLIENT_IP_HEADER` (ex.: `cf-connecting-ip`, validado e passado a minúsculas;
  valor inválido impede o container de subir, `scripts/check-config.ts`), só desse cabeçalho (`advanced.ipAddress.ipAddressHeaders`
  do better-auth). **Em produção (`NODE_ENV=production`) a variável é
  obrigatória**: o Cloudflare *acrescenta* a `X-Forwarded-For` ("o que o visitante
  escreveu, o endereço real"), uma lista não é endereço para a biblioteca, e
  requisição sem endereço passaria pelo limite das rotas públicas sem ser contada.
  `x-forwarded-for` explícito só serve atrás de proxy que sobrescreve o cabeçalho; a
  suíte de navegador (build de produção) usa assim, para dar um endereço a cada
  teste. Fora de produção, sem a variável, vale `X-Forwarded-For` como chega (o
  padrão da biblioteca). Em ambos, um endereço só e válido
  (uma lista é ignorada), IPv6 agrupado por /64 (`getIP` da própria biblioteca). Sem
  IP, o better-auth usa um balde único por rota (avisa no log), ou seja, o limite de
  login passa a valer para todos os usuários juntos.
- **Rotas da biblioteca:** por HTTP, `/api/auth/*` responde só o que está em
  `SERVED_AUTH_PATHS` (`infra/auth/served-routes.ts`): `/sign-in/email`, `/sign-out`
  (o que o cliente de autenticação do navegador usa), `/ok` e `/error`.
  Todo o resto que a biblioteca define responde 404 (plugin `onlyServedRoutes`):
  conferir senha, trocar senha ou e-mail, alterar ou excluir o usuário, listar e
  revogar sessões, redefinição de senha, contas sociais, cadastro. `/get-session` também:
  devolve o **token** da própria sessão, o endereço e o e-mail a qualquer script da página, e o
  app só lê a sessão no servidor (`auth.api.getSession`). Não use `useSession` nem
  `authClient.getSession` nas telas. Cada uma seria um
  caminho por fora das regras do app; `/verify-password`, por exemplo, diria se um
  palpite é a senha atual sem passar pelo limite da troca de senha. É lista do que
  abre, não do que fecha: rota nova de uma atualização da biblioteca nasce fechada. O
  `disabledPaths` da biblioteca não serve para isso (compara o caminho exato: não
  fecha `/reset-password/:token` nem `/callback/:id`). Um teste (`auth.test.ts`) lê
  as rotas da biblioteca instalada e falha se alguma fora da lista responder. Chamadas
  feitas no servidor (`auth.api.*`) não passam por esse filtro nem pelo limite de
  tentativas de `/api/auth/*`.
- **Troca da própria senha:** caso de uso `changeOwnPassword`
  (`use-cases/account-password.ts`, valida o formulário) sobre a porta
  `SessionAccount` (`infra/auth/session-account.ts`, montada por requisição em
  `sessionAccount()` de `server/session.ts`; scripts não têm sessão e não têm essa
  porta). A implementação chama `auth.api.changePassword` com os cabeçalhos da
  requisição e `revokeOtherSessions`: a biblioteca confere a senha atual, grava o hash
  da nova, apaga todas as sessões do usuário e abre uma nova para quem pediu (o cookie
  sai pelo `tanstackStartCookies`). Tudo isso roda em `withTransaction`, sozinho no
  banco: um login com a senha antiga no meio não sobrevive à troca, e uma falha não
  deixa a pessoa sem sessão e com a senha antiga. O hash acontece lá dentro, então as
  outras requisições esperam uma fração de segundo enquanto uma senha é trocada.
  Requisição cuja sessão sumiu entre o middleware e a troca vira `SessionEndedError`,
  que o `runAction` transforma no mesmo redirecionamento para `/login` do middleware.
- **Limite da troca de senha** (`attempt-limiter.ts`, em memória): 10 tentativas por
  minuto **por sessão** (`PASSWORD_ATTEMPT_LIMIT`, o mesmo número do login) e teto de
  30 por minuto **por conta**, somando todas as sessões
  (`ACCOUNT_PASSWORD_ATTEMPT_LIMIT`). Por sessão, para que quem tem uma sessão roubada
  não gaste as tentativas do dono e o deixe fora do formulário; o teto, para que o
  ritmo de palpites não cresça com o número de sessões. Tentativa recusada pelo limite
  da sessão não conta para a conta. Não depende de IP. Testes de caso de uso com
  contas de verdade usam `createTestAccounts` (`src/test-support/test-accounts.ts`).
- **Sessões abertas** (Minha conta, fase 15.11): casos de uso `listOwnSessions`,
  `endOwnSession` e `endOtherSessions` (`use-cases/account-sessions.ts`) sobre a mesma
  porta `SessionAccount`. A implementação lê e apaga na tabela `session`, sem
  `auth.api.listSessions` / `revokeSession`: a primeira devolve o **token** de cada sessão e recusa
  sessão aberta há mais de um dia, a segunda pede o token. O token nem é selecionado: ao navegador vão o id da linha
  (não serve para entrar), as datas, o aparelho em texto (`describeDevice`,
  `core/domain/device.ts`, nunca o `User-Agent`) e se é a atual; o IP guardado não vai. Toda consulta
  leva o usuário da sessão atual junto com o id; id de outra pessoa ou inexistente têm a
  mesma resposta, e a sessão atual não se encerra por aqui. Vale na requisição seguinte
  do outro aparelho: não há cache de sessão em cookie (`cookieCache`); se um dia for
  ligado, encerrar passa a demorar o tempo dele. O último uso (`updatedAt`) é gravado
  no máximo uma vez por dia. Leitura fora do `runAction` usa `orSignIn`
  (`server/action.ts`): sessão que sumiu no meio vira o caminho do login.
- O better-auth consulta o banco por conta própria; por isso `getSession` e o handler
  de `/api/auth/*` passam por `withConnection` (ver "Transações" em `arquitetura.md`).

## Web-app instalável (PWA)

O app pode ser instalado na tela inicial (Android/Chromium e iOS). As peças:

- **Manifesto** (`public/manifest.webmanifest`, estático): nome "GCOP", `lang`
  pt-BR, `display: standalone`, cores do tema neutro (branco, `#ffffff`), ícones
  192, 512, 512 mascarável e o SVG.
- **`start_url: "/"` e `scope: "/"`.** A raiz já leva cada pessoa ao lugar certo
  (`routes/index.tsx` → `resolveHome`): conectada, à primeira clínica a que tem
  acesso; desconectada, a `/login`. Assim um arquivo estático serve todas as
  clínicas e nunca leva slug nem nome de clínica (que seria dado de uma clínica num
  arquivo público, e errado para quem tem acesso a outra). O escopo `/` cobre
  `/login` e todas as clínicas, então entrar e sair não abre o navegador. Um
  manifesto por clínica (com `start_url` da clínica e o logo como ícone) fica para
  quando houver troca de clínica na interface.
- **Ícones** (`public/icons/`): um SVG neutro (um dente) é a fonte; `mise run icons`
  (`tools/generate-icons.ts`, Chromium do Playwright) gera os PNG, que são
  versionados. O logo da clínica não vira ícone: é dado da clínica.
- **Service worker.** O modelo é `src/lib/service-worker.js`; o plugin
  `tools/service-worker-plugin.ts`, só no `vite build` e só no ambiente `client`,
  preenche a lista do que guardar e a versão e grava `/sw.js` na saída do cliente
  (`.output/public/`), que o Nitro serve como os outros estáticos. Em
  desenvolvimento não há `/sw.js`.
  - **O que fica no cache:** só a lista fixada na build: os arquivos de `assets/`
    do bundle do cliente (JS e CSS com hash, fontes), os ícones, o manifesto e
    `offline.html`. É baixada inteira na instalação (os arquivos com hash podem vir
    do cache HTTP; os outros, com `cache: "reload"`, sempre do servidor); nada
    entra em tempo de execução (não há `cache.put`). Nunca: HTML de telas, server
    functions (`/_serverFn`), `/api/*` (logo da clínica incluído) ou qualquer dado.
  - **Pedidos:** navegação vai sempre à rede (com *navigation preload*); sem
    conexão, responde `offline.html` ("Sem conexão", "Tentar de novo" recarrega o
    mesmo endereço, e `offline.js` faz o mesmo sozinho no evento `online`). Arquivo da
    lista vem do cache (ou da rede, se faltar), comparado pelo endereço inteiro: os ícones
    estão nela com o `?v=`, e o mesmo caminho com outra consulta vai à rede. O resto
    não é tocado pelo worker. Escrita sem conexão falha como antes; nada é
    enfileirado.
  - **Atualização:** a versão é um hash (com separador `\0`) dos nomes do bundle (que já têm hash), do
    conteúdo dos arquivos públicos e do próprio modelo; o cache se chama
    `gcop-static-<versão>`. Deploy novo → `/sw.js` diferente → o worker novo baixa
    a lista, assume na hora (`skipWaiting` + `clients.claim`) e apaga **todos** os
    outros caches no `activate`. Como o HTML nunca vem do cache, a página sempre
    aponta para os arquivos do deploy atual.
  - **Registro** (`startWebApp` em `lib/web-app.ts`, chamado pelo `RootDocument`):
    só em build de produção (`import.meta.env.PROD`), só em contexto seguro (HTTPS
    ou localhost) e depois do `load`. Falha no registro é ignorada: o app funciona
    sem worker.
  - O modelo é JS puro com `// @ts-check` e os tipos de worker; o `pnpm typecheck`
    o confere com `tools/tsconfig.service-worker.json` (o tsconfig principal tem os
    tipos do DOM).
- **Nada de paciente no aparelho depois de "Sair"** (além do cache acima):
  - `src/server/privacy-headers.ts`, aplicado a toda resposta em `src/server.ts`:
    páginas (HTML), server functions e `/api/*` com `Cache-Control: no-store`
    (nada no disco; o Chromium também não guarda essas páginas no *back/forward
    cache*). O logo (`/api/logos/<token>`) mantém o próprio cache (`private`, um ano,
    `immutable`: só no navegador): é identidade da clínica, não dado de paciente,
    e o token muda a cada envio;
  - a resposta de `/api/auth/sign-out` leva `Clear-Site-Data: "cache"`: o
    navegador esvazia o cache HTTP do site. Com páginas e dados em `no-store` e o
    logo público, nada privado deveria estar lá; fica como segunda trava. O Cache
    Storage do worker (só arquivos estáticos) fica. Também ficam
    dois cookies: `gcop-last-clinic` (só o slug; o login seguinte mostra a clínica) e
    `sidebar_state` (só `true` ou `false`: menu lateral aberto ou recolhido);
  - "Sair" termina com `window.location.assign("/login")`: a página é recarregada
    e nada do que estava na memória (telas, dados do roteador) sobrevive. "Voltar"
    pede a página ao servidor, que responde o login; uma página que ainda assim
    volte do *back/forward cache* é recarregada (`pageshow` com `persisted`, em
    `lib/web-app.ts`).
- **Sem conexão dentro do app** (`lib/offline.ts`, `components/app-error.tsx`): ao
  trocar de tela sem conexão, a falha (`navigator.onLine` falso ou o `TypeError`
  do `fetch`) vira "Sem conexão" com "Tentar de novo", e a tela tenta de novo
  sozinha quando a conexão volta (evento `online`). `AppError` é o
  `defaultErrorComponent` do roteador, então dentro da clínica aparece no lugar da
  tela, com cabeçalho e menu. Para isso o `beforeLoad` e o `loader` de `$clinic`
  usam `keptWhileUnreachable`: sem conexão ou com erro do servidor, respondem a casca
  e as opções que a página já tinha (só na memória da página, nunca no servidor, e
  apagadas no "Sair"), e só a tela mostra o erro. O que foi reaproveitado fica marcado
  (`isOutdated`), e a próxima navegação pede de novo. Um redirecionamento (sessão
  encerrada) ou "não encontrado" (clínica sem acesso) nunca é coberto por elas.
- **Convite para instalar** (`components/install-app.tsx`, em "Mais" no celular e
  em "Minha conta"): no Chromium, o `beforeinstallprompt` é guardado (sem o banner
  do navegador) e "Instalar app" o abre uma vez (fecha a folha "Mais"; recusa do
  navegador é ignorada); no iPhone/iPad (Safari, Chrome ou Firefox), o texto
  "Compartilhar → Adicionar à Tela de Início"; nada quando já roda instalado
  (`display-mode: standalone` ou `navigator.standalone`). A decisão é
  `installOfferFor`, testada em `web-app.test.ts`. O evento pode vir antes de o
  React começar: um **script inline** no `<head>` (`EARLY_INSTALL_PROMPT_SCRIPT`,
  em `__root.tsx`) o guarda em `window.__gcopInstallPrompt`, e `startWebApp` o
  recolhe. Sai com o *nonce* da página (ver "Cabeçalhos de segurança e CSP").
- **Casca:** `viewport-fit=cover`, `theme-color` (a cor da faixa do cabeçalho do
  tema da clínica, `THEME_COLORS` em `lib/clinic-theme.ts`; o manifesto continua um
  só, neutro: "GCOP" e o dente), `apple-touch-icon` e as metas
  `apple-mobile-web-app-*` em `__root.tsx`; o cabeçalho, o `main` e a barra
  inferior do layout da clínica, o menu lateral, as folhas "Mais" e "Registrar" (que também têm altura máxima de
  85dvh e rolam), o `FormDialog`, o login e as páginas de erro somam
  `env(safe-area-inset-*)` ao espaçamento.
- **Testes:** `e2e/specs/pwa.spec.ts` confere manifesto e ícones, o registro, a
  página sem conexão, a troca de tela sem conexão, que o cache só tem arquivos
  estáticos, os cabeçalhos `no-store` e `Clear-Site-Data`, que "voltar" depois de
  sair não mostra a clínica e o convite para instalar. Nos outros specs o worker
  fica bloqueado (`serviceWorkers: "block"` no `playwright.config.ts`, e no
  `openBrowser`): o `page.route` não intercepta o que um worker responde.

## Cabeçalhos de segurança e CSP (fase 10a)

Não há proxy nosso para acrescentar cabeçalhos: o app os envia
(`server/security-headers.ts`, aplicado pela entrada do servidor a toda resposta que
passa por ela, recusas da própria entrada incluídas; um cabeçalho que a resposta já
tem fica, como a CSP de sandbox do logo). **Arquivos estáticos não passam por ela**
(ver abaixo):

- em toda resposta da entrada: `X-Content-Type-Options: nosniff`, `Referrer-Policy:
  same-origin` (`no-referrer` faria o navegador mandar `Origin: null` nos POSTs do
  próprio app, que as conferências de mesma origem recusam), `X-Frame-Options:
  DENY`, `Permissions-Policy` sem câmera, microfone e localização,
  `Cross-Origin-Opener-Policy: same-origin` e, quando `BETTER_AUTH_URL` é https,
  `Strict-Transport-Security: max-age=31536000` (sem `includeSubDomains`: o domínio
  tem outros serviços);
- em páginas (HTML), só no build de produção: `Content-Security-Policy` com
  `script-src 'self' 'nonce-<nonce>'` (sem `'unsafe-inline'`, sem `'unsafe-eval'`),
  `style-src 'self' 'unsafe-inline'`, `img-src 'self' data:`, `font-src 'self'`,
  `connect-src`, `worker-src` e `manifest-src 'self'`, `object-src 'none'`,
  `base-uri 'none'`, `form-action 'self'` e `frame-ancestors 'none'`. Em
  desenvolvimento não há CSP (o cliente do Vite escreve scripts inline próprios).
  Respostas que não são página (server functions, `/api`) não recebem CSP.

**O *nonce*.** 128 bits aleatórios por requisição (`newCspNonce`), entregues ao
framework como `context.nonce` (`src/server.ts`). `src/router.tsx` o lê de volta no
servidor (`getGlobalStartContext()`) e o põe em `ssr.nonce`; o roteador o escreve em
todo script que gera (estado desidratado, restauração de rolagem, entrada do
cliente, os `head().scripts` da raiz) e o React no que acrescenta. No navegador,
`ssr.nonce` vem da `<meta property="csp-nonce">` que o roteador escreve, para a
cabeça renderizada no cliente bater com a do servidor. **Script inline novo** entra
em `head().scripts` de uma rota (recebe o *nonce* sozinho) ou leva
`nonce={router.options.ssr?.nonce}`; sem isso o navegador o recusa e a suíte falha
pelo erro de console. Nada de `eval`, `new Function` nem atributo `on*` em HTML.

**Por que estilo inline fica liberado:** o React escreve atributos `style` no HTML,
o Radix posiciona menus e diálogos com eles, o sonner acrescenta um `<style>` e a
tela do relatório monta o seu (`-print-style.tsx`). Um *nonce* em `style-src`
desligaria o `'unsafe-inline'` e quebraria os atributos.

**Arquivos estáticos** (`/assets/*`, `/sw.js`, ícones, manifesto, `offline.html` e
`offline.js`) são servidos pelo Nitro antes da entrada do app e saem só com o `nosniff`,
posto pela regra `"/**"` de `routeRules` (`vite.config.ts`), que não mexe no cache deles;
os outros cabeçalhos não chegam ali, e nenhum desses arquivos leva dado. `offline.html` não tem script
inline (o "Tentar de novo" está em `offline.js`, guardado pelo worker junto com a
página), para uma CSP posta ali um dia não quebrá-lo.

**zod sem `eval`.** O zod testa `new Function("")` ao montar o primeiro esquema de
objeto, para compilar validadores mais rápidos; com a CSP, isso é uma violação a
cada página (não aparece no console). `core/use-cases/zod-setup.ts` liga
`jitless` (com o idioma pt), importado por todo módulo que monta esquema
(`zod-setup.test.ts` confere).

**Testes.** `e2e/specs/security.spec.ts` confere os cabeçalhos, que todo `<script>`
da página leva o *nonce*, que o *nonce* muda a cada página e que carregamentos
completos não disparam `securitypolicyviolation` (o evento pega o que o console não
mostra); o resto da suíte falha se a CSP bloquear algo que vá ao console. O job
`docker` do CI confere os cabeçalhos no container e que o limite conta pelo
cabeçalho configurado.

# GCOP

Gestão de clínica odontopediátrica: atendimentos, recebimentos, comissões de parceiros,
retornos, despesas e resumo mensal. Substitui uma planilha. Código em inglês,
interface em pt-BR.

## Comandos

```bash
mise install            # Node e pnpm nas versões do mise.toml
mise run install        # dependências
mise run dev            # http://localhost:3000 (lê .env)
mise run check          # lint + tipos + testes — rode antes de concluir qualquer tarefa
mise run e2e            # build + testes de navegador (Playwright); `pnpm e2e <arquivo>` roda um spec
mise run e2e:webkit     # os poucos testes @webkit, no motor do Safari (pede o WebKit do Playwright instalado)
mise run format         # formata e aplica correções seguras
mise run icons          # PNG do ícone do app a partir de public/icons/icon.svg
                        # mudou o desenho? troque APP_ICON_VERSION (src/lib/app-icons.ts)
                        # e o ?v= do manifesto e de offline.html (a CDN guarda ícones por endereço)
mise run db:generate -- --name <nome>   # nova migration a partir do schema
mise run db:migrate     # aplica migrations
mise run user:create -- --email <e> --name "<n>" --clinic <slug>
```

O `mise` carrega o `.env` (`mise.toml`) e ele **vence** variáveis já exportadas: com um
`.env` na pasta, `DATABASE_URL=outro.db mise run ...` e `mise exec -- node ...` usam o
banco do `.env`. Para rodar contra outro banco (testes manuais, roteiros de navegador),
chame o `node` direto (`"$(mise which node)" scripts/...`) com as variáveis exportadas.

## Privacidade (repositório público, dados reais de pacientes)

- Nunca versione planilhas, bancos, exports ou `.env`. O `.gitignore` e o CI barram;
  não contorne.
- Nunca escreva nomes reais de pacientes, parceiros ou valores reais em código, testes,
  docs, commits ou exemplos. Use dados inventados ("Paciente Teste", "Parceira A",
  clínica `exemplo`).
- Não registre dados de pacientes em log. Saída de comando (`scripts/`) cita aba e
  número de linha, contagens e diferenças; nunca nome, valor de linha ou total.
- **Imagens e PDF:** só os ícones do app (`public/icons/`, gerados de `icon.svg` por
  `mise run icons`) e as referências de captura dos testes de navegador
  (`e2e/specs/__screenshots__/`, só dados inventados) são versionados; o CI recusa
  imagem ou PDF em qualquer outro lugar. Uma captura, um logo ou um relatório pode
  mostrar dado real: não versione.
- **Nada de paciente fica no aparelho depois de "Sair".** O que garante isso:
  - o service worker (`src/lib/service-worker.js`) guarda só a lista fixada na
    build (JS/CSS com hash, fontes, ícones, manifesto e a página sem conexão, sem
    dado); nada entra em tempo de execução (sem `cache.put`). Nunca guarde HTML de
    tela, resposta de server function ou de `/api/*`, o logo da clínica nem nada
    com dado de paciente;
  - páginas, server functions e `/api/*` saem com `Cache-Control: no-store`
    (`src/server/privacy-headers.ts`, aplicado em `src/server.ts`); só o logo, que
    é identidade pública da clínica e nunca dado de paciente, tem cache próprio
    (`private, max-age=31536000, immutable`, pelo endereço com token: só no
    navegador, nunca em cache compartilhado ou CDN);
  - a resposta de "Sair" leva `Clear-Site-Data: "cache"` (segunda trava: esvazia o
    cache HTTP) e o app sai recarregando a página (`window.location`), sem
    memória do que foi visto; voltar ("back") pede a página ao servidor, que
    responde o login;
  - "Sair" mantém o cookie `gcop-last-clinic` (só o endereço da clínica, para o
    login seguinte mostrar o nome, o logo e o tema dela) e o `sidebar_state` (só
    `true` ou `false`: menu lateral aberto ou recolhido);
  - arquivo estático de endereço fixo (`/sw.js`, manifesto, página sem conexão) sai com
    `Cache-Control: no-cache` (`routeRules` em `vite.config.ts`): a Cloudflare guarda
    `.js` e `.html` por padrão e entregaria o service worker do deploy anterior.
    Arquivo estático novo de endereço fixo entra nessa lista;
  - fora isso, o aparelho guarda só escolhas sem dado de paciente
    (`lib/device-choices.ts`). Sem conexão, nada é guardado para enviar depois.

## Arquitetura (detalhes em `docs/ai/arquitetura.md`, `interface.md` e `seguranca.md`)

- `src/core/` são as regras, sem framework e sem banco. Regra de negócio nova entra em
  `core/domain` (função pura + teste) ou `core/use-cases`, nunca em componente, rota ou
  server function.
- `src/lib/` é o que só existe no navegador (escolhas do aparelho, preparo do logo,
  impressão, web-app e o modelo do service worker).
- `tools/` é ferramenta de build e de desenvolvimento (plugin do Vite que gera o
  `/sw.js`, gerador dos ícones); nunca roda em produção. `public/` são os arquivos
  estáticos (manifesto, página sem conexão, ícones), sem nada de uma clínica.
- `src/server/*.functions.ts` são adaptadores finos: toda server function que toca
  dados da clínica usa `.middleware([withClinic])` e lê `context.clinicContext`; uma
  server function não tem outro caminho para um `ClinicContext`. Um teste (`server-functions.test.ts`)
  falha se alguma ficar de fora.
- **Entrada é `unknown` até o Zod:** o validador (`clinicRequest<Input>()`,
  `clinicOnly` ou `clinicUpload`) entrega `{ clinicSlug, input: unknown }` ao handler; todo caso de uso
  recebe `rawInput: unknown` e começa com `esquema.parse(rawInput)`. Mensagens de
  validação em pt-BR.
- **Transações:** caso de uso que confere e depois grava, ou grava mais de uma coisa,
  roda em `repos.transaction(async (tx) => ...)` e usa só `tx` lá dentro. Nunca use
  `db.transaction()` do Drizzle (é síncrono no better-sqlite3). Alterações devolvem
  `runAction(...)` (`server/action.ts`); a validação dos campos fica no caso de uso.
- **Um arquivo por agregado** em `core/ports/`, `core/use-cases/` e
  `infra/db/repositories/`, e um `<área>.functions.ts` por área em `src/server/`. Não
  junte agregados em um arquivo só: fases são feitas em paralelo. Os pontos de montagem
  (`index.ts` dos ports e dos repositórios, lista `NAV` de `components/clinic-nav.tsx`)
  recebem uma linha por agregado/tela.
- **Cadastros não são excluídos**, são desativados (`active`); nomes são únicos por
  clínica ignorando maiúsculas e acentos (`searchKey`).
- **Multi-clínica:** toda tabela de negócio tem `clinic_id`; todo método de repositório
  recebe `clinicId` primeiro; ids vindos do cliente são sempre buscados junto com o
  `clinicId`. No banco, tabela-pai tem `UNIQUE (clinic_id, id)` e toda referência entre
  tabelas de negócio é chave estrangeira composta com `clinic_id`.
- **Nomes únicos e ordem:** unicidade pela coluna `name_key` (`searchKey`) com índice
  único; o repositório transforma a violação em `DomainError` (`rejecting`). Listas
  "por nome" ordenam por `name_key` ou por `compareNames`, nunca pela collation do banco.
- **Dinheiro:** inteiro em centavos (`amountCents`); percentuais em pontos-base
  (`rateBps`, 40% = 4000). Nunca `float` para dinheiro. Formatação com `formatBRL`.
- **Datas:** texto ISO `YYYY-MM-DD` e mês `YYYY-MM`; "hoje" via `todayIn(fuso da
  clínica)`. Não use `Date` para datas de calendário.
- **Percentuais congelados:** o atendimento guarda alíquota e % de comissão do momento
  da criação (a alíquota só para a prévia); cada recebimento guarda parceiro e % de
  comissão do registro (`receipt.terms`), e cada nota fiscal, a alíquota dela. Toda
  comissão realizada lê o recebimento; Faturamento e imposto leem as notas (`invoices`),
  pela data de emissão.
- **Escrita segura:** criação com id gerado no formulário (repetir não duplica);
  edição de atendimento, recebimento e paciente envia `version` (conflito vira
  `DomainError("conflict")`). Busca que leva nome digitado é `POST`, e nome nunca vai
  para a URL.
- **Arquivos enviados** (hoje só o logo da clínica): server function com
  `.validator(clinicUpload)`, listada em `TAKE_FILES` no teste de guarda; o tipo é
  decidido pelos bytes em `src/core` (nunca por nome, extensão ou tipo declarado), com
  limite de tamanho; SVG não. O logo é **público**: identidade da clínica (aparece
  no login, antes de entrar), nunca dado de paciente. Sai só por
  `/api/logos/<token>` (`publicLogoResponse`), um token aleatório de 256 bits
  trocado a cada envio e apagado ao remover; nunca derivado do conteúdo nem do
  endereço da clínica. O token atual não é segredo (o login o mostra a quem souber o
  slug); ele protege os logos trocados ou removidos. Arquivo com dado de paciente nunca vai por esse caminho:
  precisaria de rota que confira a clínica e a sessão.
- **Rotas sem sessão** (hoje `getLoginBranding` e `/api/logos/<token>`): toda rota ou
  server function nova que responda sem sessão passa pelo limite por endereço
  (`server/public-request-limit.ts`, um nome novo em `PublicEndpoint`). O endereço do
  visitante sai sempre de `clientAddressOf` (`infra/auth/client-address.ts`, a mesma
  regra do login); nunca leia `X-Forwarded-For` ou `CF-Connecting-IP` direto.
- **CSP** (`server/security-headers.ts`): script só do próprio site ou inline com o
  *nonce* da página. Script inline novo entra em `head().scripts` de uma rota (o
  roteador põe o *nonce*) ou leva `nonce` de `router.options.ssr`; nada de `eval`,
  `new Function` ou atributo `on*` no HTML. Imagem, fonte ou conexão de outra origem
  exige mudar a política de propósito. Um bloqueio da CSP é erro de console e
  derruba a suíte de navegador. Módulo que monta esquema zod importa
  `core/use-cases/zod-setup.ts` (ou `shared.ts`): ele liga `jitless`, senão o zod
  testa `new Function` e a CSP registra uma violação a cada página
  (`zod-setup.test.ts` confere).
- **Tema da clínica:** só temas prontos (`core/domain/clinic-theme.ts`, um bloco
  `[data-theme]` em `src/styles.css`), nunca cor livre. Cor de tela vem de token
  (`bg-primary`, `text-status-paid-foreground`, `text-urgency-overdue`), nunca de
  paleta crua (`text-red-600`); tema novo passa no teste de contraste
  (`src/lib/theme-contrast.test.ts`) e no axe de cada tema.
- **Texto com contagem:** `counted(n, "atendimento", "atendimentos")`; nunca "(s)".
- **Meses e anos:** de 2000 a 2099, definidos só em `core/domain/dates.ts`.
- **Banco portável:** nada específico de SQLite no schema ou nas consultas (regras em
  `docs/ai/arquitetura.md`). Mudou o schema, gere a migration; não edite migration
  publicada.
- Em `src/core`, `src/infra` e `scripts`: imports relativos com extensão `.ts` e sem
  `enum`/parameter properties — esses arquivos rodam com `node` puro em produção. O que
  eles importam em tempo de execução fica em `dependencies`.
- `src/core` não importa `infra`, `server`, `routes`, `components`, React, Drizzle nem
  better-auth (o Biome barra, testes incluídos). Testes de caso de uso usam
  `createTestApp()` de `src/test-support/test-app.ts`: SQLite em memória com as
  migrations reais, sem fakes de repositório.
- `src/routeTree.gen.ts` é gerado pelo roteador e **versionado** (o `tsc` precisa dele
  antes do build); não edite à mão.
- `src/components/ui/` é gerado pelo shadcn (`pnpm dlx shadcn@latest add <nome>`); não
  edite à mão. Componentes do app (`PageHeader`, `FormDialog`, `PercentInput`, ...)
  ficam em `src/components/`; reutilize antes de criar outro.
- Versões: sempre a mais recente estável; Node e pnpm em `mise.toml`.

## Testes de navegador (`e2e/`, detalhes em `docs/ai/testes-e-ci.md`)

- **Tela nova ou regra alterada vem com spec em `e2e/specs/`** (um arquivo por área).
  Mudou um número? Ele muda em `e2e/model/` (dataset ou calculadora), não no spec.
- Os specs **não importam `src/core`**: os valores esperados saem de
  `e2e/model/calculator.ts`, escrito à parte a partir das regras.
- A clínica `exemplo` é somente leitura; spec que grava usa a sua oficina
  (`e2e/support/workshops.ts`) e nomes únicos (`uniqueName`), e precisa passar com
  `--repeat-each=2`.
- **Banco:** a suíte cria o seu em `<tmp>/gcop-e2e-<porta>/` e passa o ambiente à mão
  ao servidor. Nunca leia `DATABASE_URL` em `e2e/`: o `mise` carrega o `.env` e põe ali
  o banco real, por cima do que foi exportado. O servidor de teste recusa subir com um
  banco fora do diretório da suíte (`e2e/server/preload.ts`).
- **Relógio:** servidor e navegador fixos em 15/03/2027 (`SUITE_NOW`), por um preload
  que fica fora de `src/`. Não crie no app uma chave de "data de teste".
- Seletores por papel, rótulo e texto, nunca por classe CSS; espere o conteúdo, não a
  URL; o teste falha com erro de console, salvo o que declarar com `expectProblem`.
- Não saia nem troque a senha das sessões compartilhadas (`e2e/support/sessions.ts`).
- O service worker fica bloqueado na suíte (`serviceWorkers: "block"`: o
  `page.route` não vê o que ele responde); só `pwa.spec.ts` o liga.

## Processo: quando uma funcionalidade está pronta

Uma funcionalidade (ou correção relevante) só é considerada pronta depois destes
passos, nesta ordem. Não pule etapas nem avise "pronto" antes da última.

1. **Implementar** com testes das regras (`src/core`) e, se muda tela ou regra visível,
   com o spec de navegador correspondente em `e2e/`. Atualizar `docs/ai/` e o README.
2. **Revisão independente:** um agente separado roda a skill
   `vdufloth:review-current-work` sobre o trabalho (dê a ele o código, não as suas
   conclusões; somente leitura). Aplique as correções que procedem e explique as que
   não procedem.
3. **E2E local:** `mise run check` e `mise run e2e` passando.
4. **Revisão de interface:** um agente independente abre a tela no Chromium headless
   contra o build de produção, em largura de celular (390) e de desktop (1280), usa a
   funcionalidade de ponta a ponta, olha as capturas de tela e propõe ajustes. Defeito
   funcional é corrigido agora; ajuste só de aparência vai para `docs/ai/backlog-ui.md`.
5. **Fechar:** varredura de dados sensíveis (`git ls-files` sem planilha, banco ou
   `.env`, e sem imagem ou PDF fora de `public/icons/` e `e2e/specs/__screenshots__/`;
   nenhum nome real), um commit por funcionalidade, push e CI verde no GitHub.

Regras para os agentes desse processo:

- Banco e servidor de teste sempre próprios, em pasta temporária e porta própria. Nunca
  ler nem gravar `data/` ou `.env` da pasta do projeto, que podem ter dados reais.
- Nunca abrir banco passando por `mise` (ver "Comandos": o `.env` vence as variáveis
  exportadas); chamar o `node` direto.
- Agente que implementa não faz commit, push nem stash; quem orquestra confere e
  commita.
- Relatórios e saídas nunca citam nomes de pacientes, valores por linha ou totais reais.

## Documentação para agentes (`docs/ai/`)

| Arquivo | Conteúdo |
|---|---|
| `regras-de-negocio.md` | todas as regras de cálculo, com a função correspondente |
| `telas.md` | telas, rotas e o que cada uma faz |
| `arquitetura.md` | camadas, onde cada coisa entra, fluxo, transações, multi-clínica, banco, portabilidade; índice dos três seguintes |
| `interface.md` | componentes prontos, padrões de tela, "voltar", diálogos, formulários, listas, impressão, acessibilidade, tema |
| `seguranca.md` | login e sessão, rotas sem sessão, limites, web-app e service worker, cabeçalhos e CSP |
| `testes-e-ci.md` | testes de navegador, versões, Dependabot e CI |
| `roadmap.md` | fases, estado e pendências |
| `glossario.md` | termos em português ↔ nomes no código |
| `backlog-ui.md` | o que está aberto na interface e o que foi decidido não fazer |

Ao concluir uma fase: atualize `roadmap.md`, `telas.md` (coluna Estado) e o
`README.md` (funcionalidades).

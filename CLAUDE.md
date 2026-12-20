# GCOP

Gestão de clínica odontopediátrica: lançamentos, recebimentos, comissões de parceiros,
retornos, custos fixos e resumo mensal. Substitui uma planilha. Código em inglês,
interface em pt-BR.

## Comandos

```bash
mise install            # Node e pnpm nas versões do mise.toml
mise run install        # dependências
mise run dev            # http://localhost:3000 (lê .env)
mise run check          # lint + tipos + testes — rode antes de concluir qualquer tarefa
mise run e2e            # build + testes de navegador (Playwright); `pnpm e2e <arquivo>` roda um spec
mise run format         # formata e aplica correções seguras
mise run db:generate -- --name <nome>   # nova migration a partir do schema
mise run db:migrate     # aplica migrations
mise run user:create -- --email <e> --name "<n>" --clinic <slug>
mise run import:xlsx -- --file <planilha> --clinic <slug> [--dry-run]   # planilha de 2026
mise run import:parity -- --file <planilha> --clinic <slug>             # confere com a planilha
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

## Arquitetura (detalhes em `docs/ai/arquitetura.md`)

- `src/core/` são as regras, sem framework e sem banco. Regra de negócio nova entra em
  `core/domain` (função pura + teste) ou `core/use-cases`, nunca em componente, rota ou
  server function.
- **Planilha (`.xlsx`):** só `src/infra/xlsx` conhece a biblioteca; `src/core` recebe
  grades simples (`core/domain/spreadsheet`) e grava pelos casos de uso. O que é
  específico de uma planilha real (ex.: qual procedimento é contrato) chega por
  argumento, nunca fica no código.
- `src/lib/` é o que só existe no navegador (escolhas do aparelho, preparo do logo,
  impressão).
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
- **Percentuais congelados:** o lançamento guarda alíquota e % de comissão do momento
  da criação, e cada recebimento guarda os termos do lançamento no momento do
  registro (`receipt.terms`). Todo número realizado lê os termos do recebimento.
- **Escrita segura:** criação com id gerado no formulário (repetir não duplica);
  edição de lançamento, recebimento e paciente envia `version` (conflito vira
  `DomainError("conflict")`). Busca que leva nome digitado é `POST`, e nome nunca vai
  para a URL.
- **Arquivos enviados** (hoje só o logo da clínica): server function com
  `.validator(clinicUpload)`, listada em `TAKE_FILES` no teste de guarda; o tipo é
  decidido pelos bytes em `src/core` (nunca por nome, extensão ou tipo declarado), com
  limite de tamanho; SVG não. Imagem de clínica só sai por rota que confere a
  clínica (`clinicLogoResponse`).
- **Texto com contagem:** `counted(n, "lançamento", "lançamentos")`; nunca "(s)".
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

## Testes de navegador (`e2e/`, detalhes em `docs/ai/arquitetura.md`)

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
5. **Fechar:** varredura de dados sensíveis (`git ls-files` sem planilha, banco, imagem
   ou `.env`; nenhum nome real), um commit por funcionalidade, push e CI verde no GitHub.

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
| `arquitetura.md` | camadas, fluxo, multi-clínica, banco, portabilidade |
| `roadmap.md` | fases, estado e pendências |
| `glossario.md` | termos em português ↔ nomes no código |
| `importacao-2026.md` | comandos, regras de conversão e paridade da planilha de 2026 |
| `backlog-ui.md` | refinamentos de interface, mobile e PWA (fase final) |

Ao concluir uma fase: atualize `roadmap.md`, `telas.md` (coluna Estado) e o
`README.md` (funcionalidades).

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
mise run format         # formata e aplica correções seguras
mise run db:generate -- --name <nome>   # nova migration a partir do schema
mise run db:migrate     # aplica migrations
mise run user:create -- --email <e> --name "<n>" --clinic <slug>
```

## Privacidade (repositório público, dados reais de pacientes)

- Nunca versione planilhas, bancos, exports ou `.env`. O `.gitignore` e o CI barram;
  não contorne.
- Nunca escreva nomes reais de pacientes, parceiros ou valores reais em código, testes,
  docs, commits ou exemplos. Use dados inventados ("Paciente Teste", "Parceira A",
  clínica `exemplo`).
- Não registre dados de pacientes em log.

## Arquitetura (detalhes em `docs/ai/arquitetura.md`)

- `src/core/` são as regras, sem framework e sem banco. Regra de negócio nova entra em
  `core/domain` (função pura + teste) ou `core/use-cases`, nunca em componente, rota ou
  server function.
- `src/server/*.functions.ts` são adaptadores finos: toda server function que toca
  dados da clínica começa com `requireClinicContext(slug)`. Alterações devolvem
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
  `clinicId`.
- **Dinheiro:** inteiro em centavos (`amountCents`); percentuais em pontos-base
  (`rateBps`, 40% = 4000). Nunca `float` para dinheiro. Formatação com `formatBRL`.
- **Datas:** texto ISO `YYYY-MM-DD` e mês `YYYY-MM`; "hoje" via `todayIn(fuso da
  clínica)`. Não use `Date` para datas de calendário.
- **Percentuais congelados:** o lançamento guarda alíquota e % de comissão do momento
  da criação.
- **Banco portável:** nada específico de SQLite no schema ou nas consultas (regras em
  `docs/ai/arquitetura.md`). Mudou o schema, gere a migration; não edite migration
  publicada.
- Em `src/core`, `src/infra` e `scripts`: imports relativos com extensão `.ts` e sem
  `enum`/parameter properties — esses arquivos rodam com `node` puro em produção.
- `src/components/ui/` é gerado pelo shadcn (`pnpm dlx shadcn@latest add <nome>`); não
  edite à mão. Componentes do app (`PageHeader`, `FormDialog`, `PercentInput`, ...)
  ficam em `src/components/`; reutilize antes de criar outro.
- Versões: sempre a mais recente estável; Node e pnpm em `mise.toml`.

## Documentação para agentes (`docs/ai/`)

| Arquivo | Conteúdo |
|---|---|
| `regras-de-negocio.md` | todas as regras de cálculo, com a função correspondente |
| `telas.md` | telas, rotas e o que cada uma faz |
| `arquitetura.md` | camadas, fluxo, multi-clínica, banco, portabilidade |
| `roadmap.md` | fases, estado e pendências |
| `glossario.md` | termos em português ↔ nomes no código |
| `importacao-2026.md` | como importar a planilha de 2026 e conferir a paridade |
| `backlog-ui.md` | refinamentos de interface, mobile e PWA (fase final) |

Ao concluir uma fase: atualize `roadmap.md`, `telas.md` (coluna Estado) e o
`README.md` (funcionalidades).

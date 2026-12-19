# Arquitetura

Um único app TanStack Start (React + servidor) e um banco SQLite. As regras ficam em
um núcleo sem framework; telas, API e scripts são adaptadores.

```
src/
  core/                 regras puras: sem React, sem banco, sem framework
    domain/             cálculos e tipos (dinheiro, datas, lançamento, resumo, ...)
    ports/              interfaces de repositório
    use-cases/          um arquivo por caso de uso; entrada validada com Zod
  infra/
    db/                 schema Drizzle, cliente, migrations, repositórios
    auth/               better-auth
  server/               server functions (adaptador web) e sessão
  routes/               telas ($clinic/...) e rotas HTTP (api/...)
  components/ui/        componentes shadcn/ui (gerados; não editar à mão)
scripts/                tarefas de manutenção, rodam com `node` puro
drizzle/                migrations versionadas
```

## Regras de dependência

- `core/` não importa nada de `infra/`, `server/`, `routes/` nem de React. (Os testes
  de caso de uso importam `infra/db` para rodar contra SQLite em memória.)
- `routes/` e `server/` não acessam o banco para dados de negócio: chamam casos de uso.
- `scripts/` e tudo que eles importam (`core/`, `infra/`) rodam com `node` sem
  bundler na imagem de produção. Por isso: imports relativos **com extensão `.ts`**,
  nada de sintaxe só-TypeScript que gere código (enum, parameter properties), e
  `infra/auth/auth.ts` não importa o framework web.

## Fluxo de uma requisição

1. A rota chama uma server function de `src/server/*.functions.ts`.
2. A server function começa com `requireClinicContext(slug)`: exige login e confere se
   o usuário é membro da clínica do slug. Clínica inexistente e clínica sem acesso
   respondem igual (404).
3. Ela chama o caso de uso passando `repositories()`, o `ClinicContext` e os dados.
4. O caso de uso valida a entrada com Zod, aplica as regras de `domain/` e usa os
   repositórios.

O `beforeLoad` das rotas serve só para a navegação; a autorização de verdade é a do
passo 2, em toda server function.

## Multi-clínica

- Tabelas `clinics` (slug único) e `memberships` (usuário, clínica, papel).
- Toda tabela de negócio tem `clinic_id`.
- Todo método de repositório recebe `clinicId` como primeiro parâmetro e filtra por ele.
- Ao receber um id vindo do cliente (parceiro, paciente, lançamento), o caso de uso
  busca o registro **com o `clinicId`** antes de usar.

## Banco e migrations

- SQLite (better-sqlite3, WAL, foreign keys ligadas), arquivo em `DATABASE_URL`.
- Mudou `src/infra/db/schema.ts`? Rode `mise run db:generate -- --name <nome>` e
  versione o SQL gerado em `drizzle/`. Nunca edite uma migration já publicada.
- As migrations pendentes são aplicadas na subida do container e por
  `mise run db:migrate`.

### Portabilidade para PostgreSQL

Regras para a troca custar pouco:

- ids em texto (UUID v7, `core/domain/id.ts`);
- datas de calendário em texto ISO (`YYYY-MM-DD`), meses em `YYYY-MM`;
- dinheiro em inteiro (centavos), percentuais em inteiro (pontos-base);
- nenhum default ou função no SQL; defaults ficam na aplicação;
- consultas pelo query builder do Drizzle; o único SQL cru permitido é
  `coalesce(sum(...), 0)`.

A troca exige: reescrever `schema.ts` com `pg-core`, trocar o driver em `client.ts` e
o `provider` do auth, gerar novas migrations e copiar os dados. Nada em `core/`,
`server/` ou `routes/` muda.

## Autenticação

better-auth com e-mail e senha, sessão em cookie. O cadastro público é desligado;
usuários são criados por `mise run user:create`. Papéis hoje: `owner` e `admin` (sem
diferença de permissão ainda).

## API e MCP (futuro)

Não existem ainda. Quando forem feitos, serão rotas em `src/routes/api/v1/...` e um
servidor MCP que autenticam por token de clínica, montam o mesmo `ClinicContext` e
chamam os mesmos casos de uso. Por isso nenhuma regra pode morar em componente ou em
server function.

## Observações da stack

- Versões fixadas em `mise.toml` (Node, pnpm) e no `pnpm-lock.yaml`.
- O Nitro (servidor de produção usado pelo TanStack Start) está em versão *release
  candidate*; é a única dependência que não é estável. Atualizar quando sair a 3.0.
- Em `package.json`, `dependencies` contém só o que os scripts precisam em produção;
  o resto é empacotado no build e fica em `devDependencies`.

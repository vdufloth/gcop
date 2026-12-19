# GCOP — Gestão de Clínica Odontopediátrica

Sistema web para gestão financeira e de retornos de clínicas de odontopediatria.
Nasceu para substituir uma planilha de controle. É software livre e não busca ser
comercializado.

> Em construção. Veja o estado de cada parte em [docs/ai/roadmap.md](docs/ai/roadmap.md).

## Funcionalidades

Disponível hoje:

- Login por e-mail e senha (sem cadastro público; usuários são criados por comando).
- Uma área por clínica, em `/<clinica>/`, com controle de acesso por usuário, conferido
  em toda chamada ao servidor e reforçado por chaves no banco.
- Tela inicial com os números do mês (faturamento, recebido, em aberto e lucro
  líquido), os lançamentos em aberto e atalhos para lançar e receber.
- Lançamentos (atendimentos, contratos e outras receitas): lista por mês com filtros
  por situação, parceiro, tipo e nome, visão "Em aberto" de todos os meses,
  formulário com prévia de imposto, comissão, repasse e lucro, "recebido agora",
  detalhe, edição (mantendo os percentuais da época) e exclusão.
- Recebimentos parcelados: lista por mês com imposto, comissão e lucro de cada um,
  totais por forma de pagamento, inclusão rápida a partir dos lançamentos em aberto,
  edição e exclusão. Cada recebimento guarda imposto, comissão e parceiro do momento
  em que foi registrado: editar o lançamento depois não reescreve meses fechados.
- Proteções contra engano: salvar duas vezes não duplica, duas telas editando o mesmo
  registro não se sobrescrevem, e sair de um formulário preenchido pede confirmação.
- Pacientes: busca por nome (ignora maiúsculas e acentos), cadastro, edição, ficha
  com o histórico de lançamentos, aviso de nome repetido, desativar e excluir.
- Pagadores de contratos e outras receitas: cadastro, edição, ativar/desativar e os
  lançamentos de cada um.
- Configurações: nome da clínica, alíquota de nota fiscal, antecedência do alerta de
  retorno, parceiros e % de comissão, procedimentos, formas de pagamento e lista de
  usuários com acesso.
- Navegação pensada para celular: barra inferior com os destinos principais e "Mais".
- Regras de cálculo prontas e testadas: imposto sobre nota fiscal, comissão de
  parceiros, material a repassar, situação de pagamento, resumo mensal, custos fixos,
  urgência de retornos e relatório de comissão por parceiro.

Planejado (em ordem):

- Retornos de pacientes, com alerta de atrasados e próximos.
- Custos fixos e resumo anual da clínica.
- Relatório de comissão do parceiro em PDF.
- Importação da planilha antiga.
- Instalação como aplicativo no celular (PWA).
- API e servidor MCP para integrações.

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
acesso ao usuário. Ele e o servidor exigem `BETTER_AUTH_SECRET` com 32 caracteres ou
mais e não sobem sem isso.

> **Banco local antigo:** as migrations foram refeitas em uma só antes da primeira
> implantação. Se você já tinha um `data/gcop.db`, apague-o
> (`rm data/gcop.db data/gcop.db-*`), rode `mise run db:migrate` e crie o usuário de
> novo.

Outros comandos:

| Comando | O que faz |
|---|---|
| `mise run check` | lint, verificação de tipos e testes |
| `mise run format` | formata o código |
| `mise run build` / `mise run start` | build e execução de produção |
| `mise run db:generate -- --name <nome>` | gera uma migration após mudar o schema |
| `mise run db:migrate` | aplica as migrations pendentes |

## Como hospedar

A aplicação é um único container com o banco SQLite em um volume.

```bash
cp .env.example .env
# Em .env: BETTER_AUTH_URL com o endereço público (https://...) e BETTER_AUTH_SECRET
docker compose up -d --build

# Primeiro usuário e clínica:
docker compose exec gcop node scripts/create-user.ts \
  --email voce@exemplo.com --name "Seu Nome" \
  --clinic minha-clinica --clinic-name "Minha Clínica"
```

- As migrations são aplicadas automaticamente a cada subida do container.
- O banco fica no volume `gcop-data` (`/data/gcop.db`). **Faça backup desse volume.**
- Publique atrás de um proxy com HTTPS (Caddy, Traefik, nginx) **na mesma máquina**: o
  `docker-compose.yml` publica a porta só em `127.0.0.1` (`GCOP_PORT` muda a porta no
  host; padrão 3000), então o sistema não fica acessível de fora sem o proxy.
- O proxy deve enviar `X-Forwarded-For` com o IP do visitante: é por ele que o limite
  de tentativas de login (10 por minuto) é contado por pessoa. Sem esse cabeçalho o
  limite vale para todos juntos.
- Verificação de saúde: `GET /api/health`.
- Variáveis de ambiente:

| Variável | Descrição |
|---|---|
| `BETTER_AUTH_URL` | endereço público do sistema |
| `BETTER_AUTH_SECRET` | segredo aleatório com 32+ caracteres |
| `DATABASE_URL` | caminho do arquivo SQLite (padrão no container: `/data/gcop.db`) |
| `GCOP_PORT` | porta publicada em `127.0.0.1` pelo docker compose (padrão 3000) |

A plataforma de hospedagem e o deploy automático ainda serão definidos.

## Dados e privacidade

Este repositório é público e **não contém dados de nenhuma clínica**. Bancos de dados,
planilhas e arquivos `.env` são ignorados pelo git, ficam fora da imagem Docker e são
barrados no CI (a mesma lista nos três lugares). Ao contribuir, use
apenas dados fictícios em testes e exemplos.

## Estrutura

```
src/core      regras de negócio (sem framework)
src/infra     banco de dados e autenticação
src/server    funções de servidor
src/routes    telas e rotas HTTP
src/components componentes de interface
src/test-support banco em memória para os testes
scripts       migrations e criação de usuário
drizzle       migrations
docs/ai       documentação de regras, telas, arquitetura e roadmap
```

## Licença

[MIT](LICENSE).

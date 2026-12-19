# Roadmap

Uma fase por vez. Cada fase é uma fatia vertical (caso de uso → repositório → server
function → tela → testes), termina com `mise run check` verde, README atualizado e um
commit.

| Fase | Entrega | Estado |
|---|---|---|
| 0 | Mapeamento da planilha: regras e telas | feito |
| 1 | Ambiente: mise, TanStack Start, shadcn/ui, Drizzle + migrations, login, layout por clínica, Docker, CI | feito |
| 2 | Núcleo: domínio com testes, schema completo, casos de uso de lançamento, recebimento e resumo anual | feito |
| 3 | Configurações e cadastros: parceiros, procedimentos, formas de pagamento, pacientes, pagadores, parâmetros da clínica | feito |
| 4 | Lançamentos e recebimentos (lista, formulário com prévia, detalhe, edição e exclusão) | feito |
| 4.1 | Reforço da base: transações, validação obrigatória pelo compilador, conferência de clínica por middleware, chaves compostas e `CHECK` no banco, migration única, autenticação e CI | feito |
| 5 | Retornos | a fazer |
| 6 | Custos fixos e resumo anual | a fazer |
| 7 | Relatório do parceiro com página de impressão | a fazer |
| 8 | Importação de 2026 e teste de paridade (`importacao-2026.md`) | a fazer |
| 9 | Refinamento visual, mobile e instalação como web-app (`backlog-ui.md`) | a fazer |
| 10 | Hospedagem e deploy automático | a decidir |

Fases 5, 6 e 7 não dependem uma da outra e podem ser feitas em paralelo depois da 4.
Para isso o código é dividido por agregado (ver "Onde cada coisa entra" em
`arquitetura.md`); os únicos arquivos que toda fase toca são os `index.ts` de
`core/ports` e `infra/db/repositories`, `infra/db/schema.ts` e a lista `NAV` de
`components/clinic-nav.tsx` — uma linha em cada. Tabela nova segue o padrão do schema
(`UNIQUE (clinic_id, id)` na tabela-pai e chave estrangeira composta nas referências) e
caso de uso que grava segue as regras de "Transações" em `arquitetura.md`. Além desses, cada fase tem pontos de
encaixe já marcados:

- fase 5 (retornos): o bloco "Retornos" de `routes/$clinic/index.tsx` (comentário
  `SLOT`), o botão "Agendar retorno" em `routes/$clinic/lancamentos/$entryId/index.tsx`
  e o bloco "Retornos" de `routes/$clinic/pacientes/$patientId.tsx`. A barra inferior
  do celular já tem quatro destinos principais; Retornos entra em "Mais" ou toma o
  lugar de um deles;
- fases 6 e 7: reutilizam `MonthPicker` + `useSearchFilters`, `MoneyInput`,
  `StatCards` e `OptionSelect` sem editá-los; o realizado sai de `receipt.terms`
  (nunca do lançamento); a fase 6 mexe em `server/clinic.functions.ts` só se mudar o resumo
  da tela inicial.

`docs/ai/*.md` e `README.md` são editados por todas as fases (conflitos de texto).

## Depois

- API REST `/api/v1` com token por clínica e documentação OpenAPI.
- Servidor MCP para agentes de IA.
- PostgreSQL (ver `arquitetura.md`).
- Entrada de novas clínicas e troca de clínica na interface.
- Papéis com permissões diferentes (recepção, parceiro com acesso ao próprio relatório).
- Backup automático do banco.

## Pendências técnicas conhecidas

- Nitro em *release candidate*.
- Fora do reforço da base (fase 4.1), por decisão:
  - **papéis:** `owner` e `admin` não têm diferença de permissão; nenhum caso de uso
    confere o papel (qualquer membro exclui lançamento, recebimento e paciente);
  - **cabeçalhos de segurança / CSP:** nenhum é enviado pelo app (hoje dependeria do
    proxy);
  - **log estruturado:** não há log de aplicação (nem de auditoria de alterações);
  - **backup do volume** `gcop-data`: manual, sem rotina;
  - **dependências:** sem Dependabot/Renovate nem `pnpm audit` no CI;
  - **GitHub Actions** referenciadas por tag, não por SHA;
  - **Playwright versionado:** as telas são conferidas com roteiros descartáveis, fora
    do repositório (regressão das fases 3–4 e as conferências da rodada de correção:
    edição sem dado velho, termos do recebimento, criação repetida, conflito entre
    abas, formulário sujo). Versionar e rodar no CI;
  - **`bigint` nas somas do PostgreSQL:** `coalesce(sum(...), 0)` é lido com `Number`;
    conferir ao trocar de banco.
- Conhecido depois do reforço:
  - o limite de tentativas de login fica em memória (zera ao reiniciar) e, sem
    `X-Forwarded-For` do proxy, vale para todos os usuários juntos (quem bater 10
    vezes por minuto no login bloqueia os demais por um minuto);
  - um processo, uma conexão: transações rodam uma por vez e seguram as leituras
    enquanto abertas. Sobra para o volume de uma clínica; some com o PostgreSQL;
  - `scripts/create-user.ts` cria a conta antes da clínica: se a segunda parte falhar,
    fica uma conta sem clínica (rodar de novo completa);
  - a leitura de senha sem eco (`scripts/read-hidden-line.ts`) não tem teste
    automatizado;
  - não há tela para o usuário trocar a própria senha.
- Fase 3, deixado para depois:
  - o histórico de retornos (fase 5) na ficha do paciente está como "em breve";
  - procedimentos e formas de pagamento não têm reordenação na tela (novos itens vão
    para o fim; `sort_order` já existe);
  - a busca de pacientes mostra no máximo 50 nomes, sem paginação;
  - a importação (fase 8) deve gravar pelos casos de uso, que preenchem
    `patients.search_name` e `name_key`.
- Fase 4, deixado para depois:
  - a ficha do paciente carrega todos os lançamentos do paciente, sem paginação;
  - a lista de lançamentos filtra a situação na aplicação (o mês inteiro é lido), e
    a busca por nome das listas mensais é feita no navegador, sobre o mês carregado;
  - a visão "Em aberto" para em 500 lançamentos;
  - o tipo do lançamento não pode ser alterado na edição;
  - "Agendar retorno" no detalhe do lançamento é um botão desativado (fase 5).
- Rodada de correção da fase 4 (feita): termos congelados no recebimento, "em aberto"
  só com saldos positivos, criação idempotente, `version` em lançamentos,
  recebimentos e pacientes, limites de data e valor, "recebido agora", visão "Em
  aberto", excluir/desativar paciente. Ficou para depois:
  - as escolhas lembradas no aparelho (parceiro, forma de pagamento, nota) valem
    também para contratos abertos pelo atalho de Contratos;
  - as opções de formulários e filtros ficam em cache por 5 minutos no layout da
    clínica: uma mudança feita em outro aparelho demora isso para aparecer;
  - **ideia:** preço padrão por procedimento, preenchendo o valor do lançamento.

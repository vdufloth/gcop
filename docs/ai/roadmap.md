# Roadmap

Uma fase por vez. Cada fase é uma fatia vertical (caso de uso → repositório → server
function → tela → testes), termina com `mise run check` verde, README atualizado e um
commit.

| Fase | Entrega | Estado |
|---|---|---|
| 0 | Mapeamento da planilha: regras e telas | feito |
| 1 | Ambiente: mise, TanStack Start, shadcn/ui, Drizzle + migrations, login, layout por clínica, Docker, CI | feito |
| 2 | Núcleo: domínio com testes, schema completo, casos de uso de lançamento, recebimento e resumo anual | feito |
| 3 | Configurações e cadastros: parceiros, procedimentos, formas de pagamento, pacientes, pagadores, parâmetros da clínica | a fazer |
| 4 | Lançamentos e recebimentos (lista, formulário com prévia, detalhe, edição e exclusão) | a fazer |
| 5 | Retornos | a fazer |
| 6 | Custos fixos e resumo anual | a fazer |
| 7 | Relatório do parceiro com página de impressão | a fazer |
| 8 | Importação de 2026 e teste de paridade (`importacao-2026.md`) | a fazer |
| 9 | Refinamento visual, mobile e instalação como web-app (`backlog-ui.md`) | a fazer |
| 10 | Hospedagem e deploy automático | a decidir |

Fases 5, 6 e 7 não dependem uma da outra e podem ser feitas em paralelo depois da 4.

## Depois

- API REST `/api/v1` com token por clínica e documentação OpenAPI.
- Servidor MCP para agentes de IA.
- PostgreSQL (ver `arquitetura.md`).
- Entrada de novas clínicas e troca de clínica na interface.
- Papéis com permissões diferentes (recepção, parceiro com acesso ao próprio relatório).
- Backup automático do banco.

## Pendências técnicas conhecidas

- Nitro em *release candidate*.
- Edição e exclusão de lançamentos e recebimentos ainda não têm caso de uso.
- Sem teste de ponta a ponta no navegador (Playwright) — entra junto com a fase 4.
- Sem limite de tentativas de login configurado explicitamente.

# Importação da planilha de 2026 (fase 8)

Objetivo: carregar o ano de 2026 no sistema e provar que os números batem com a
planilha.

## Privacidade

A planilha tem dados reais de pacientes e valores. Ela **nunca** entra no repositório
(`*.xlsx` está no `.gitignore` e o CI reprova se aparecer). O importador recebe o
caminho do arquivo por argumento e roda só na máquina de quem tem o arquivo. Testes e
exemplos usam dados inventados.

## Estrutura do arquivo

Cabeçalhos na linha 3 das abas de tabela; dados a partir da linha 4. Datas vêm como
número serial do Excel. Colunas calculadas são ignoradas (o sistema recalcula).

| Aba | Colunas digitadas | Destino |
|---|---|---|
| Parâmetros | parceiros e % (A6:B11), formas de pagamento (E5:E13), procedimentos (G5:G18), alíquota (B14), dias de alerta (B17) | `partners`, `payment_methods`, `procedures`, `clinics` |
| Atendimentos | A id, B data, C paciente, D procedimento, E parceiro, F valor, G nota fiscal, K material, Q observações | `patients`, `entries` |
| Recebimentos | A data, B id do atendimento, E valor recebido, F forma de pagamento, M observações | `receipts` |
| Retornos | A id do atendimento, F retorno previsto, G status | `follow_ups` |
| Custos Fixos | A descrição, B categoria, C valor padrão, D–O valor de cada mês (linhas 5–24) | `fixed_costs`, `fixed_cost_overrides` |

## Regras de conversão

- O id da planilha (`nome-do-paciente-NNN`) só serve para ligar recebimentos e
  retornos ao atendimento durante a importação; não é guardado.
- Paciente: um cadastro por nome, depois de aparar espaços e ignorar maiúsculas e
  acentos na comparação. Listar os nomes quase iguais para revisão manual antes de
  gravar.
- "Sem parceiro" ou vazio → sem parceiro.
- % de comissão e alíquota do lançamento: os valores atuais da aba Parâmetros (era o
  que a planilha aplicava ao histórico inteiro).
- Linha de atendimento cujo procedimento é o contrato com a prefeitura → lançamento do
  tipo `contract` com um pagador, e não um paciente.
- Custos fixos: célula de mês com número digitado → valor do mês; célula com a fórmula
  do padrão ou vazia → nada.
- Recebimentos: cada um guarda os próprios termos (nota, alíquota, comissão,
  parceiro). Importando pelos casos de uso (`createEntry`, depois `registerReceipt`),
  eles saem do lançamento já gravado com os valores da aba Parâmetros.
- Status do retorno vazio → Não agendado.
- Valores em reais → centavos com arredondamento.

## Execução

`node scripts/import-xlsx.ts <arquivo.xlsx> --clinic <slug> [--dry-run]`

- `--dry-run` mostra contagens e avisos sem gravar.
- Tudo em uma transação; recusa rodar se a clínica já tiver lançamentos em 2026.

## Teste de paridade

Depois de importar, comparar com os valores calculados que a própria planilha guarda:

- aba Resumo Mensal, mês a mês: faturamento, recebido, em aberto, imposto, repasse por
  parceiro, material, lucro antes dos custos, custos fixos, lucro líquido, nº de
  atendimentos;
- painel da aba Retornos: contagens por status (atrasados dependem do dia).

**Em aberto:** a planilha soma saldos negativos (lançamento pago a mais reduz o total);
o sistema mostra só saldos positivos (`MonthlySummary.openCents`) e o pago a mais à
parte (`overpaidCents`). A paridade compara a coluna da planilha com
`MonthlySummary.nettedOpenCents` (= `openCents − overpaidCents`); por lançamento, com
`nettedBalanceCents(settlement)`.

Tolerância: a planilha não arredonda imposto e comissão por linha, o sistema sim.
Aceitar diferença de até 1 centavo por recebimento nas colunas de imposto, comissão e
lucro; faturamento, recebido, em aberto, material, custos fixos e contagens têm de ser
idênticos.

O teste fica em `scripts/` ou como teste marcado para pular quando o arquivo não
existe (caso do CI).

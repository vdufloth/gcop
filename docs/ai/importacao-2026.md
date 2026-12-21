# Importação da planilha de 2026 (fase 8)

Carrega o ano de 2026, já fechado na planilha, em uma clínica do sistema e confere se
os números do sistema batem com os que a própria planilha calculou.

## Privacidade

A planilha tem nomes reais de pacientes e valores reais. Ela **nunca** entra no
repositório (`*.xlsx` está no `.gitignore` e o CI reprova se aparecer).

- Os comandos recebem o caminho do arquivo e o leem onde ele está, só para leitura;
  nada é copiado.
- O que é específico de uma planilha (qual procedimento é, na verdade, um contrato)
  chega por argumento, nunca fica escrito no código.
- A saída dos comandos cita **aba e número da linha**, contagens e diferenças. Nunca
  um nome, nunca o valor de uma linha, nunca um total. Pode ser colada em qualquer
  lugar.
- Testes versionados usam uma planilha inventada, montada em código
  (`src/test-support/spreadsheet-fixture.ts`).

## Comandos

```bash
# 1. Simular: valida tudo, lista avisos e problemas por aba e linha, não grava nada
mise run import:xlsx -- --file /caminho/2026.xlsx --clinic <slug> \
  --contract-procedure "<procedimento que é contrato>" --dry-run

# 2. Importar
mise run import:xlsx -- --file /caminho/2026.xlsx --clinic <slug> \
  --contract-procedure "<procedimento que é contrato>"

# 3. Conferir a paridade (mesmas opções da importação)
mise run import:parity -- --file /caminho/2026.xlsx --clinic <slug> \
  --contract-procedure "<procedimento que é contrato>"
```

| Opção | Efeito |
|---|---|
| `--file` | caminho do `.xlsx` (obrigatório) |
| `--clinic` | endereço da clínica; ela precisa existir e ter um usuário (`user:create`) |
| `--contract-procedure "<nome>"` | linhas de Atendimentos com esse procedimento viram **contrato** de um **pagador** (o nome na coluna Paciente), não atendimento de paciente. Sem a opção, nenhuma linha é contrato. Se nenhuma linha tiver o procedimento, a importação é recusada (nome digitado errado) |
| `--skip-without-amount` | deixa de fora as linhas sem valor (atendimento sem valor do serviço, recebimento sem valor recebido) em vez de recusar a planilha |
| `--allow-existing-entries` | importa em clínica que já tem lançamentos |
| `--dry-run` | passa por todas as gravações dentro da transação e desfaz no fim |

Código de saída: `import:xlsx` devolve 1 quando recusa; `import:parity` devolve 1
quando sobra diferença sem causa conhecida.

**Tudo ou nada.** A importação roda em uma transação: uma linha recusada desfaz tudo,
e o comando lista todas as linhas recusadas de uma vez.

**Rodar de novo não duplica.** Uma clínica que já tem lançamentos é recusada.
`--allow-existing-entries` existe para importar em clínica que já tem lançamentos
de outra origem e para repetir a importação **da mesma planilha, sem mudanças** (no
máximo com linhas novas no fim de uma aba). Cada linha grava com um id derivado de
clínica + aba + linha (`importedRecordId`); ao encontrar um registro já importado sob
o id da linha, a importação confere se ele ainda é aquela linha (lançamento: tipo,
data, valor e pessoa; recebimento: lançamento, data e valor; retorno: paciente e
lançamento; custo fixo: descrição). Se for, não grava de novo, e o que foi editado nas
telas que não entra nessa conferência (situação de um retorno, valor de um mês de
custo fixo) fica como está. Se não for — uma linha foi inserida ou removida no meio
da planilha, o que desloca todas as seguintes, ou o registro foi alterado no sistema —
a linha sai como problema ("esta linha não é mais a linha importada") e **nada** é
gravado. Para reimportar uma planilha que mudou, importe em uma clínica vazia.

**Migrations.** Os comandos não aplicam migrations (uma simulação não pode mudar o
banco): se o banco estiver atrás da pasta `drizzle/`, eles param com a mensagem para
rodar `mise run db:migrate`. No container as migrations são aplicadas ao subir.

**Erros.** Arquivo que não é um `.xlsx` legível e qualquer falha não prevista saem
com uma mensagem fixa, sem pilha e sem o texto do erro, que poderia citar uma célula.

**Onde rodar.** Os scripts rodam com `node` puro e a biblioteca de leitura (`hucre`)
está em `dependencies`, então funcionam também na imagem de produção. Dois caminhos:

- antes de o sistema estar em uso: importar na máquina de quem tem a planilha, em um
  banco local (`DATABASE_URL`), conferir a paridade e as telas, e então copiar o
  arquivo do banco para o volume do servidor;
- com o sistema já em uso: levar a planilha para dentro do container só durante o
  comando (`docker compose cp` para `/tmp`, `docker compose exec gcop node
  scripts/import-xlsx.ts ...`, apagar em seguida). Copiar o banco por cima apagaria
  o que já foi lançado.

Os comandos agem em nome do primeiro `owner` da clínica (`scripts/spreadsheet-cli.ts`),
como o `user:create`.

## Estrutura do arquivo

Sete abas. O importador confere os cabeçalhos das colunas que lê e recusa a aba que
estiver diferente, em vez de ler a coluna errada.

| Aba | O que é lido | Destino |
|---|---|---|
| Parâmetros | parceiros e % (A6:B11; "Sem parceiro" não é parceiro), formas de pagamento (coluna E, da linha 5 em diante), procedimentos (coluna G, da linha 5 em diante), alíquota (B14), dias de alerta (B17), ano de referência (B20) | `partners`, `payment_methods`, `procedures`; alíquota e % vão congelados nos lançamentos |
| Atendimentos | cabeçalho na linha 3; A id (fórmula), B data, C paciente, D procedimento, E parceiro, F valor, G nota fiscal, K material, Q observações | `patients`, `payers`, `entries` |
| Recebimentos | cabeçalho na linha 3; A data, B id do atendimento, E valor recebido, F forma de pagamento, M observações | `receipts` |
| Retornos | cabeçalho na linha 3; A id do atendimento, B paciente (fórmula, às vezes digitado por cima), F retorno previsto, G status; painel em J4:N4 | `follow_ups` |
| Custos Fixos | cabeçalho na linha 4; A descrição, B categoria, C valor padrão, D–O valor de cada mês; a linha "TOTAL DO MÊS" (rótulo exato, meses com fórmula) encerra a lista | `fixed_costs`, `fixed_cost_overrides` |
| Resumo Mensal | linhas 4–15 (meses) e 16 (total), colunas B–P | só paridade |
| Relatório Parceiro | mês (C4), parceiro (C5) e totais (C7:C9) que ficaram selecionados | só paridade |

As abas de tabela têm uma tabela do Excel; as linhas de dados vão do cabeçalho até o
fim da tabela, e a linha de totais abaixo dela não é dado. Colunas calculadas são
ignoradas (o sistema recalcula); o que conta como "digitado" é a célula sem fórmula.

## Regras de conversão

- **Datas:** número serial do Excel (sistema 1900 ou 1904) ou texto `DD/MM/AAAA` /
  `AAAA-MM-DD`. Data com hora, texto que não é data e data de atendimento fora do ano
  de referência são recusados.
- **Dinheiro:** o valor da célula × 100, arredondado ao centavo (meio para longe do
  zero) só para tirar o ruído de ponto flutuante; valor com mais de duas casas é
  recusado, não arredondado. Texto é lido como digitado no Brasil (`1.234,56`).
- **Percentuais:** fração do Excel (0,4) → pontos-base (4000).
- **Paciente:** um cadastro por nome, ignorando espaços, maiúsculas e acentos
  (`searchKey`); o primeiro jeito de escrever é o que fica. Nome que a clínica já tem
  é reaproveitado; se a clínica já tiver **dois** pacientes com o nome, a linha é
  recusada. Nomes parecidos (um contido no outro, ou uma ou duas letras de
  diferença) ficam como pacientes separados e viram **aviso** com as duas linhas.
- **Contrato:** linha cujo procedimento é o de `--contract-procedure` → lançamento
  `contract`; o nome da coluna Paciente vira o pagador e o procedimento vira a
  descrição. Esse procedimento não entra no cadastro de procedimentos.
- **Parceiro:** "Sem parceiro" ou vazio → sem parceiro. Parceiro que não está na aba
  Parâmetros é recusado.
- **Alíquota e % de comissão:** cada lançamento congela os valores da aba Parâmetros
  (era o que a planilha aplicava ao ano inteiro), **não** os que a clínica tem
  configurados hoje. Um parceiro que já existe na clínica mantém o % dele; a
  configuração da clínica (alíquota, dias de alerta) não é alterada — se for
  diferente da planilha, sai um aviso. Cada recebimento congela os termos do seu
  lançamento, como sempre (`registerReceipt`).
- **Nota fiscal:** "Sim" / "Não". Vazia → "Não", com aviso: é como a planilha calculou
  (`SE(G="Sim";...)`). Qualquer outro texto é recusado.
- **Linha sem valor:** atendimento com data e paciente mas sem valor do serviço não
  pode ser lançamento (o sistema exige valor maior que zero). Por padrão a planilha
  é recusada, listando essas linhas. Com `--skip-without-amount` a linha fica de
  fora, o paciente é cadastrado, os retornos que apontavam para ela ficam ligados só
  ao paciente, e a linha de recebimento sem valor também fica de fora. Recebimento
  **com** valor de atendimento sem valor é sempre recusado.
- **Recebimentos:** ligados ao atendimento pelo id visível; id que não existe é
  recusado. Forma de pagamento vazia fica vazia; uma que não está em Parâmetros é
  cadastrada.
- **Retornos:** status vazio → Não agendado; "Agendado" sem data é recusado. Os
  status Compareceu e Desistiu são gravados como um retorno aberto e em seguida
  fechado, pelos mesmos casos de uso das telas. Quem é o paciente:
  - sem nome digitado na coluna B, ou com o mesmo nome do atendimento → o paciente do
    atendimento, e o retorno fica ligado ao lançamento;
  - nome digitado diferente do paciente do atendimento, ou id que não existe em
    Atendimentos → vale o nome digitado (é o que a pessoa via na planilha); o retorno
    fica só com esse paciente, sem lançamento, e sai um aviso;
  - id de um contrato → recusado (contrato não tem retorno).
- **Custos fixos → despesas** (fase 11): valor padrão da coluna C; célula de mês com
  número **digitado** → valor daquele mês; célula com a fórmula do padrão → nada.
  Todos começam em janeiro do ano de referência. A linha vira despesas pela mesma
  conversão da migração (`convertFixedCosts`, ver `regras-de-negocio.md`, "Migração dos
  custos fixos"): uma despesa por mês em que contava, vencendo no último dia do mês,
  paga no vencimento nos meses antes do atual; com valor padrão, uma recorrência até
  dezembro do ano seguinte ao atual. A categoria de texto vira categoria do plano
  ("Custos fixos (migrados)" quando o plano padrão não tem uma de mesmo nome). Os ids
  saem da linha (`importedRecordId`: a recorrência pela linha, cada despesa pela linha
  e pelo mês), então importar de novo não duplica (a linha já importada é reconhecida
  pela recorrência ou por qualquer um dos seus meses, mesmo com um deles excluído
  depois). Linha sem valor em mês nenhum não
  gera nada. Um custo chamado "Total ..." continua sendo um custo; linha preenchida
  **abaixo** da linha de totais é recusada (não entra na soma da planilha); sem a linha
  de totais a importação avisa e a paridade é recusada.
- **Texto no lugar de número:** data ou valor digitado como texto é lido como está
  escrito, com aviso por linha e coluna (as fórmulas da planilha podem não ter contado
  a célula).
- **Recebimento antes do atendimento:** importado como está, com aviso.
- O id da planilha (`nome-NNN`) só liga as abas durante a importação; não é guardado.

## Teste de paridade

`import:parity` lê a clínica como está e compara com os resultados que as fórmulas da
planilha deixaram guardados no arquivo:

- **Resumo Mensal**, mês a mês e na linha do ano: faturamento, recebido, em aberto,
  imposto, repasse de cada parceiro, material, repasse total, lucro antes dos custos,
  custos fixos (as despesas do mês no sistema), lucro líquido e nº de atendimentos;
- **Custos Fixos**: o total de cada mês, contra as despesas que vencem no mês (só grupos
  "entra no resultado");
- **Retornos**: as contagens do painel por status, e a de atrasados no dia em que a
  planilha foi calculada pela última vez (esse dia sai da coluna "Dias Restantes":
  data prevista − dias; se as linhas discordarem, atrasados não é comparado);
- **Relatório Parceiro**: comissões, material e total do parceiro e mês que ficaram
  selecionados.

Cada diferença sai com a causa (`core/domain/spreadsheet/parity.ts`):

| Causa | Explicação | Como é aceita |
|---|---|---|
| arredondamento | o sistema arredonda imposto e comissão ao centavo em cada recebimento; a planilha não arredonda | **provada, não estimada:** o mesmo número é recalculado a partir dos termos congelados de cada recebimento, sem arredondar (Σ valor × alíquota), e tem de ser igual ao da planilha. Um lançamento com nota fiscal trocada ou um recebimento com % errado não passa por arredondamento, por menor que seja |
| linhas sem valor | a planilha conta toda linha com data como atendimento; a importação deixa de fora as sem valor | a diferença tem de ser exatamente o nº de linhas deixadas de fora no mês |

Faturamento, recebido, em aberto, material e custos fixos (despesas) têm de ser
**idênticos**.
Qualquer outra diferença sai como "SEM EXPLICAÇÃO" e o comando falha (código 1).

Duas diferenças de regra não são números comparados e saem à parte, por mês e **sem
valor** ("Diferenças de regra, por definição"):

- material de lançamento sem parceiro: sai do lucro nos dois, mas a planilha não tem
  coluna de repasse para ele (o sistema tem a linha "Sem parceiro"); o "repasse
  total" é comparado sem essa linha;
- pago a mais: a planilha desconta do "em aberto" o que foi pago a mais; a comparação
  usa `nettedOpenCents`, e as telas mostram `openCents` com o pago a mais à parte.

O que a saída mostra: só diferenças (sistema − planilha), nunca um total. Parceiros
aparecem pela posição da coluna no Resumo Mensal ("repasse parceiro 1") e o relatório
como "relatório do parceiro selecionado"; nomes não são impressos.

O que não pôde ser comparado é dito ("Não comparado: ..."), e a linha final deixa de
afirmar que tudo tem causa conhecida: retornos atrasados quando as linhas não
concordam sobre o dia do cálculo; o Relatório Parceiro sem seleção, sem totais ou de
um parceiro que a clínica não tem. Sem a linha de totais da aba Custos Fixos a
paridade é recusada.

O teste de paridade com o arquivo real fica em
`src/infra/xlsx/workbook-grids.test.ts` e só roda quando `GCOP_IMPORT_FILE` aponta
para o arquivo (no CI é pulado):

```bash
GCOP_IMPORT_FILE=/caminho/2026.xlsx GCOP_IMPORT_CONTRACT_PROCEDURE="<nome>" \
  mise exec -- pnpm vitest run src/infra/xlsx
```

## Onde está o código

| O quê | Onde |
|---|---|
| `.xlsx` → grades simples (valor da célula, se é fórmula, tabela) | `src/infra/xlsx/workbook-grids.ts` — o único arquivo que conhece a biblioteca |
| Leitura de células (data, dinheiro, %, texto) e notas por linha | `core/domain/spreadsheet/grid.ts` |
| Uma aba por arquivo | `parameters.ts`, `appointment-rows.ts`, `receipt-rows.ts`, `follow-up-rows.ts`, `fixed-cost-rows.ts`, `summary-sheet.ts` |
| Plano: linhas ligadas entre si, problemas e avisos | `plan.ts` (tipos), `plan-entries.ts`, `plan-links.ts`, `plan-workbook.ts` (`planSpreadsheetImport`) |
| Nomes parecidos, id por linha | `similar-names.ts`, `record-id.ts` |
| Comparação e causas | `parity.ts` |
| Casos de uso | `core/use-cases/spreadsheet-import.ts` (`importSpreadsheet`), `spreadsheet-registry.ts`, `spreadsheet-writes.ts`, `spreadsheet-run.ts`, `spreadsheet-parity.ts` (`checkSpreadsheetParity`), `spreadsheet-report.ts` (texto da saída) |
| Comandos | `scripts/import-xlsx.ts`, `scripts/parity-xlsx.ts`, `scripts/spreadsheet-cli.ts` |
| Planilha inventada dos testes | `src/test-support/spreadsheet-fixture.ts`, `spreadsheet-fixture-sheets.ts`, `xlsx-file.ts` |

Tudo em `core` é puro: recebe grades (`SpreadsheetGrids`), que os testes montam em
código. A gravação passa pelos mesmos casos de uso das telas (`createEntry`,
`registerReceipt`, `createFollowUp`, ...; os custos fixos pela conversão das despesas,
`writeConversion`), dentro de uma
`repos.transaction`, então validação, `clinic_id`, percentuais congelados e termos do
recebimento valem para o que é importado.

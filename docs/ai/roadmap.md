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
| 5 | Retornos (tela, alertas no Início, selo de atrasados no menu, WhatsApp) | feito |
| 6 | Custos fixos e resumo (ano e detalhe do mês) | feito |
| 7 | Relatório do parceiro, impresso pelo navegador | feito |
| 7.1 | Integração das fases 5–7 (navegação, ligações entre telas, impressão) e logo da clínica | feito |
| 7.2 | Rodada de correção das fases 5–7 (revisão de código e conferência no navegador) | feito |
| 8 | Importação de 2026 e teste de paridade (`importacao-2026.md`) | feito |
| 8.1 | Testes de navegador versionados (`e2e/`, Playwright) e job próprio no CI | feito |
| 9 | Refinamento visual, mobile e instalação como web-app (`backlog-ui.md`) | em andamento |
| 9.1 | Web-app instalável: manifesto, ícones, service worker só com arquivos estáticos, página sem conexão, convite para instalar, áreas seguras | feito |
| 9.2a | Atritos do dia a dia (`backlog-ui.md`): toque antes da hidratação, 16 px e 44 px no celular, abas que rolam, texto longo, diálogos com rodapé fixo, toasts embaixo, seletor de mês próprio, recarga após deploy, `/login` com sessão, títulos de erro, "Sair" único com confirmação, avisos ao ativar/desativar, contador de caracteres, "pago a mais" no ano, nascimento na lista de pacientes, retornos compactos no Início | feito |
| 9.2b | Acessibilidade (`backlog-ui.md`): voltar à página pedida depois de entrar (`redirect` validado), foco devolvido a quem abriu o diálogo, "Pular para o conteúdo", descrição dos diálogos, prévia lida pelo leitor de tela, busca com setas (combobox), tabelas com legenda e `scope`, selos fora dos títulos, anel de foco visível, axe em todas as telas no e2e (contraste fica com o tema) | feito |
| 9.3 | Tema por clínica e marca no login (`backlog-ui.md`, `temas-propostos.md`): quatro temas prontos (Lavanda padrão, Rosa Algodão, Menta, Céu) escolhidos em Configurações e aplicados pelo servidor, fontes no próprio app, flores nas margens e no cabeçalho, cores de situação e urgência comuns a todos, contraste AA conferido por teste e pelo axe em cada tema, login com nome, logo e tema da clínica (pelo `redirect` ou pelo cookie da última clínica), logo público por token, cor de acento no PDF | feito |
| 10 | Hospedagem e deploy automático | feito |
| 10a | Pronto para produção: endereço do visitante por cabeçalho configurado (`GCOP_CLIENT_IP_HEADER`), limite por endereço nas rotas sem sessão (marca do login e logo), cabeçalhos de segurança e CSP com *nonce* enviados pelo app, imagem publicada no GHCR pelo CI (`sha-<commit>`, `main`, `v*`; deploy fixa o digest) | feito |
| 10b | Implantação (repositório Ansible do mantenedor): container atrás do Cloudflare Tunnel, deploy contínuo a cada push no `main` com CI verde (um publicador no servidor segue a tag `main`, copia o banco antes, espera ficar saudável e volta sozinho banco e versão em caso de falha), backup diário do banco, importação real de 2026 com paridade conferida | feito |

| 11a | Despesas no lugar dos custos fixos: plano de contas em 2 níveis (grupo → categoria, padrão em toda clínica), despesa com vencimento e "pago em", recorrência que gera uma despesa por mês ("só este" / "este e os seguintes", encerrar, gerar até), tela Despesas, Configurações → Plano de contas, Resumo lendo despesas pelo vencimento, conversão dos custos fixos ao subir (meses passados pagos no vencimento; mesmo total mês a mês), importação e paridade pela mesma conversão, `expenses:verify` | feito |
| 11b | Fluxo de caixa (DFC): entradas por forma de pagamento, repasses calculados, despesas por grupo e categoria pelo dia do pagamento, previsão pelo vencimento, saldo e acumulado, imposto calculado como referência, "Por grupo / Geral", um mês por vez no celular; `/custos-fixos` redireciona para cá | feito |
| 11c | Limpeza: depois de `expenses:verify` dar todos os meses iguais em produção, migration que apaga `fixed_costs` e `fixed_cost_overrides` e remoção da conversão, do domínio, dos casos de uso e dos repositórios de custos fixos | pendente |
| 12a | Cadastro completo do paciente: sexo, CPF, endereço, mãe, pai e outros responsáveis (`patient_guardians`), um deles o contato; página "Editar cadastro"; cadastro rápido continua curto | feito |
| 12b | Ficha de saúde: questionário por data, rascunho e conclusão, alertas na página do paciente, impressão para assinar e arquivar (`health_forms`) | feito |
| 12c | Anotações clínicas por atendimento e histórico do paciente em linha do tempo (`clinical_notes`) | feito |
| 12d | Odontograma: arcadas, dentes decíduos e permanentes, condições por face e evolução (`tooth_records`) | feito |

As fases 5, 6 e 7 foram feitas em paralelo, cada uma no seu agregado (ver "Onde cada
coisa entra" em `arquitetura.md`), e depois integradas (7.1). Uma fase nova que seja
feita em paralelo com outra toca, de arquivos comuns, só os `index.ts` de `core/ports`
e `infra/db/repositories`, `infra/db/schema.ts` e a lista `NAV` de
`components/clinic-nav.tsx` — uma linha em cada — e deixa `docs/ai/*.md` e o
`README.md` para a integração. Tabela nova segue o padrão do schema
(`UNIQUE (clinic_id, id)` na tabela-pai e chave estrangeira composta nas referências) e
caso de uso que grava segue as regras de "Transações" em `arquitetura.md`.

## Depois

- **Controle de repasse pago** (fase 11, decidido deixar para depois): o repasse de
  cada parceiro no mês como conta a pagar consolidada (vencimento num dia do mês
  seguinte), com data e valor pagos e a diferença quando um recebimento muda depois.
  Hoje o fluxo de caixa mostra comissões e material calculados no mês do recebimento
  e do lançamento.
- **Previsão do Resumo depois do horizonte** (revisão da fase 11): as recorrências são
  geradas até dezembro do ano seguinte; num ano mais adiante, o Resumo mostra a
  previsão sem elas (o fluxo de caixa oferece "Gerar até"; o Resumo ainda não).
- **Guarda da conversão dos custos fixos** (até a 11c): ela roda numa clínica que tem
  custos fixos e nenhuma despesa nem recorrência; se a clínica excluir todas as
  despesas antes da 11c, o próximo início converte de novo. A 11c apaga as tabelas
  antigas e fecha isso.
- **Entrada prevista** no fluxo de caixa: lançamentos em aberto como previsão de
  recebimento.

- API REST `/api/v1` com token por clínica e documentação OpenAPI.
- Servidor MCP para agentes de IA.
- PostgreSQL (ver `arquitetura.md`).
- Entrada de novas clínicas e troca de clínica na interface.
- Papéis com permissões diferentes (recepção, parceiro com acesso ao próprio relatório).

## Pendências técnicas conhecidas

- **Web-app (9.1), conferir em aparelho de verdade** depois da fase 10: instalação
  no Android (Chrome) e no iPhone (Safari) com HTTPS, ícone mascarável no
  lançador, áreas seguras com notch e barra de gestos, página "Sem conexão" e a
  troca do cache depois de um deploy. Só foram testados no Chromium headless.

- **Implantação (10b), fora deste repositório:** fica no repositório Ansible do
  mantenedor. Todo push no `main` com CI verde vai para produção em poucos minutos:
  o publicador do servidor segue a tag `main`, que o CI só move depois de todos os
  jobs passarem. Uma migration nova roda sobre os dados reais nesse momento; o
  publicador copia o banco antes e volta a cópia se o container não ficar saudável.
- **(feito na 10a) endereço do visitante e limite das rotas públicas.** O login e as
  rotas sem sessão leem o endereço do mesmo jeito (`infra/auth/client-address.ts`),
  só do cabeçalho em `GCOP_CLIENT_IP_HEADER`, **obrigatório em produção** (o
  container não sobe sem ele: o Cloudflare acrescenta a `X-Forwarded-For`, e sem a
  variável o limite das rotas públicas poderia ser contornado). A suíte de navegador
  roda o build de produção com `GCOP_CLIENT_IP_HEADER=x-forwarded-for` para dar um
  endereço a cada teste. O limite das rotas públicas (`server/public-request-limit.ts`)
  não conta requisição sem endereço (avisa uma vez no log), para não repetir o balde
  único do better-auth; com o cabeçalho do Cloudflare sempre presente, isso só
  acontece com o que não passou pelo túnel.

- Testes de navegador (`e2e/`, fase 8.1): o que **não** está coberto, por decisão ou
  por depender de dados em massa:
  - comparação de imagem (o tema vai mudar; a configuração já está pronta);
  - relatório do parceiro com mais de uma página (numeração, cabeçalho repetido,
    quadro de totais que não fica sozinho) e o logo no papel;
  - limites de lista: 50 nomes de pacientes, 100 retornos concluídos, "Ver mais" e o
    teto de 500 em "Em aberto", o corte "5 primeiros" dos alertas do Início;
  - envio de logo em JPEG e WebP e a redução da imagem no navegador;
  - teto de 30 tentativas de troca de senha por conta (o de 10 por sessão está);
  - conflito entre abas em retorno e em recebimento (lançamento, paciente e custo fixo
    estão); repetição do `POST` de recebimento (a do lançamento está);
  - estilo: negrito/sublinhado do valor digitado, vermelho de negativos e atrasados,
    transbordo horizontal em 360 px;
  - importação da planilha (`import:xlsx`, coberta por testes de caso de uso) e
    `user:create` (coberto pelo job `docker` do CI);
  - só Chromium: Firefox e Safari não rodam na suíte.

- Nitro em *release candidate*.
- Fora do reforço da base (fase 4.1), por decisão:
  - **papéis:** `owner` e `admin` não têm diferença de permissão; nenhum caso de uso
    confere o papel (qualquer membro exclui lançamento, recebimento e paciente);
  - (feito na 10a) **cabeçalhos de segurança / CSP:** enviados pelo app
    (`server/security-headers.ts`); a CSP de script é estrita (`'self'` e *nonce*
    por página, sem `'unsafe-inline'` nem `'unsafe-eval'`). Estilo continua com
    `'unsafe-inline'` (o React escreve atributos `style`, o Radix posiciona menus
    com eles e o sonner acrescenta um `<style>`). Os arquivos estáticos (`/assets`,
    `/sw.js`, ícones, manifesto) são servidos pelo Nitro antes da entrada do app e
    saem sem esses cabeçalhos; nenhum é página com dado;
  - **log estruturado:** não há log de aplicação (nem de auditoria de alterações);
  - **backup do volume** `gcop-data`: nenhuma rotina no repositório; a implantação do
    mantenedor faz o backup diário (fase 10);
  - **dependências:** sem Dependabot/Renovate nem `pnpm audit` no CI;
  - **GitHub Actions** referenciadas por tag, não por SHA;
  - **`bigint` nas somas do PostgreSQL:** `coalesce(sum(...), 0)` é lido com `Number`;
    conferir ao trocar de banco.
- Conhecido depois do reforço:
  - o limite de tentativas de login fica em memória (zera ao reiniciar) e, sem
    endereço do visitante (`GCOP_CLIENT_IP_HEADER` ou `X-Forwarded-For` do proxy),
    vale para todos os usuários juntos (quem bater 10 vezes por minuto no login
    bloqueia os demais por um minuto). O limite das rotas públicas também fica em
    memória;
  - um processo, uma conexão: transações rodam uma por vez e seguram as leituras
    enquanto abertas. Sobra para o volume de uma clínica; some com o PostgreSQL;
  - `scripts/create-user.ts` cria a conta antes da clínica: se a segunda parte falhar,
    fica uma conta sem clínica (rodar de novo completa);
  - a leitura de senha sem eco (`scripts/read-hidden-line.ts`) não tem teste
    automatizado;
  - (feito) o usuário troca a própria senha em "Minha conta" (`/$clinic/conta`). O
    limite de tentativas da troca (10 por minuto por sessão, 30 por conta) também fica
    em memória; quem tiver três sessões roubadas da mesma conta consegue manter o dono
    fora do formulário de troca (e, com qualquer uma delas, já lê a clínica: encerrar
    sessões é o remédio, e ainda não há tela que liste as sessões abertas);
  - a troca de senha roda inteira dentro da transação exclusiva, incluindo o hash
    (scrypt): as outras requisições esperam esse tempo. Sobra para uma clínica; some
    com o PostgreSQL.
- Fase 3, deixado para depois:
  - procedimentos e formas de pagamento não têm reordenação na tela (novos itens vão
    para o fim; `sort_order` já existe);
  - a busca de pacientes mostra no máximo 50 nomes, sem paginação;
  - (feito na fase 8) a importação grava pelos casos de uso, que preenchem
    `patients.search_name` e `name_key`.
- Fase 4, deixado para depois:
  - a ficha do paciente carrega todos os lançamentos do paciente, sem paginação;
  - a lista de lançamentos filtra a situação na aplicação (o mês inteiro é lido), e
    a busca por nome das listas mensais é feita no navegador, sobre o mês carregado;
  - a visão "Em aberto" para em 500 lançamentos;
  - o tipo do lançamento não pode ser alterado na edição.
- Rodada de correção da fase 4 (feita): termos congelados no recebimento, "em aberto"
  só com saldos positivos, criação idempotente, `version` em lançamentos,
  recebimentos e pacientes, limites de data e valor, "recebido agora", visão "Em
  aberto", excluir/desativar paciente. Ficou para depois:
  - as opções de formulários e filtros ficam em cache por 5 minutos no layout da
    clínica: uma mudança feita em outro aparelho demora isso para aparecer;
  - **ideia:** preço padrão por procedimento, preenchendo o valor do lançamento.
- Fases 5 a 7 e integração, deixado para depois:
  - **"repasse pago em <data>"** por parceiro e mês, guardando o valor pago, para o
    relatório avisar quando o total do mês mudar depois do pagamento (um recebimento
    editado ou lançado com data antiga). Precisa de tabela nova. Em aberto: existem
    pagamentos parciais de repasse?
  - a aba Concluídos dos retornos mostra só os 100 alterados por último (os demais
    ficam na ficha do paciente);
  - a tela de Retornos não tem filtro por nome;
  - o valor de um custo fixo em um mês vale o último que gravou (não há `version` por
    mês; o item em si tem);
  - o Resumo não tem exportação nem folha de impressão (quando tiver, o logo da
    clínica entra no topo, como no relatório do parceiro);
  - **papéis:** continuam sem efeito; trocar o logo, excluir custo fixo e ver o
    relatório do parceiro valem para qualquer membro;
  - o logo é conferido pelo cabeçalho do arquivo (formato e tamanho em pixels); os
    pixels não são decodificados no servidor. A resposta da imagem vai com `nosniff`
    e CSP `default-src 'none'; sandbox`;
  - o servidor recusa pelo `Content-Length` a requisição grande demais (413, antes
    de ler o corpo); envio sem tamanho declarado (em pedaços) é contado enquanto
    chega e interrompido com 413 ao passar do limite (`bodyWithin`);
  - o logo não aparece na tela de login (ela não é de uma clínica) nem como ícone do
    app instalado (o ícone é neutro e único; ver "Web-app instalável" em
    `arquitetura.md`).
- Rodada de correção das fases 5 a 7 (7.2, feita): edição de custo fixo que não
  reescreve meses passados ("a partir de", sucessor, confirmação explícita), item
  encerrado que não se estende, linha "Sem parceiro" no repasse, total do ano só até
  o mês atual com os meses futuros como previsão, uma implementação só do repasse
  por parceiro, nomes do relatório lembrados por aparelho, selo de atrasados vindo
  com a casca da clínica, mudança de situação do retorno com um toque (uma linha por
  vez, com "Desfazer"), desativação de paciente com retornos em aberto, navegação
  com "Mais" no topo, títulos de documento por tela, "Compartilhar" e numeração de
  páginas no relatório, limite de tamanho de requisição, endereços de clínica
  reservados. Ficou para depois:
  - **data de conclusão do retorno** (`closedOn`): a aba Concluídos não diz quando o
    retorno foi concluído; precisa de coluna nova;
  - `setFixedCostMonth` em mês passado grava sem confirmação (é uma escolha explícita
    daquele mês), ao contrário de editar e encerrar;
  - renomear um item de custo fixo que foi dividido ("a partir de") vale só para a
    linha editada: o original e o sucessor podem ficar com nomes diferentes;
  - numeração de páginas e nome do parceiro nas páginas seguintes do relatório usam
    caixas de margem do `@page`: o Chrome/Edge imprimem (desde a versão 131), Firefox
    e Safari deixam de fora;
  - quando o navegador abandona um carregamento no meio (navegar de novo antes de a
    tela anterior terminar de carregar), o console do navegador registra "Failed to
    fetch"; nada é mostrado na tela;
  - `listEntryFollowUps` (caso de uso) ficou sem server function: o detalhe do
    lançamento já traz os retornos em uma leitura só;
  - os demais refinamentos de interface apontados na conferência estão em
    `backlog-ui.md`.
- Fase 8 (importação de 2026), deixado para depois ou para decisão de quem usa:
  - **linhas sem valor:** atendimentos sem valor do serviço não viram lançamento
    (`--skip-without-amount`); o paciente e os retornos são importados. Se essas
    visitas precisarem aparecer no histórico, falta um tipo de registro sem valor;
  - **retornos com paciente digitado diferente do atendimento** ficam com o paciente
    digitado, sem lançamento de origem, e saem como aviso para revisão;
  - **nomes parecidos** não são unidos: saem como aviso, e a união é manual (não há
    tela para unir dois pacientes);
  - a configuração da clínica (alíquota, dias de alerta) não é alterada pela
    importação; diferença em relação à planilha sai como aviso;
  - custos fixos da planilha sem valor em mês nenhum são importados e ficam em "Sem
    valor em 2026" (podem ser excluídos na tela);
  - o id de cada registro importado deriva de aba + linha, então só dá para repetir
    a importação da mesma planilha (uma linha que deixou de ser a importada recusa
    tudo); reimportar uma planilha alterada pede uma chave própria por linha, que a
    planilha não tem para recebimentos, retornos e custos fixos;
  - `import:xlsx` em um banco em uso segura a conexão durante a transação (segundos);
  - dados que a planilha não tem (nascimento, responsável, WhatsApp, data de
    conclusão do retorno) ficam vazios.

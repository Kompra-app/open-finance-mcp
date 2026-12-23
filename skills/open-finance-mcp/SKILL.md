---
name: open-finance-mcp
description: Lê dados bancários de CNPJs e CPFs brasileiros pelo Open Finance MCP, da Nortcash (contas, saldos, transações, faturas de cartão, investimentos e empréstimos), pelo MCP ou pela API. Use quando a pessoa pedir saldo, extrato, fluxo de caixa ou conciliação de um CNPJ ou CPF, quiser conectar um banco pelo Open Finance, ou for escrever código que consome a API em api.openfinancemcp.ai.
---

# Open Finance MCP

O Open Finance MCP, da Nortcash, lê os dados bancários de CNPJs e CPFs brasileiros pelo Open Finance e entrega por um MCP e por uma API. Tudo é somente leitura: nada paga, transfere ou altera algo no banco.

O roteiro completo e atualizado para agentes está em https://www.openfinancemcp.ai/agents.md. Se algo aqui divergir de lá, vale o que está lá.

## Escolha o caminho

- **A pessoa quer perguntar sobre os próprios dados numa conversa:** use as tools do MCP. Se elas não estiverem disponíveis, o servidor ainda não foi conectado: a URL é `https://mcp.openfinancemcp.ai/mcp`, e o passo a passo de cada assistente está em https://www.openfinancemcp.ai/docs.md.
- **A pessoa quer código (script, painel, automação):** use a API em `https://api.openfinancemcp.ai/v1`, com a chave numa variável de ambiente do servidor. A especificação está em https://api.openfinancemcp.ai/openapi.json.

## Pelo MCP

1. Chame `list_holders`. Ela devolve os CNPJs e CPFs da conta, o estado de cada um e as conexões com os bancos.
2. Se a lista vier vazia, pergunte o CNPJ ou o CPF e chame `add_holder`. A resposta traz o link de autorização, que vale 7 dias.
3. Entregue o link à pessoa. Quem acessa o banco daquele documento abre o link, escolhe o banco e autoriza no site ou app do banco.
4. Chame `list_holders` de novo. Com a conexão em `succeeded`, as outras tools respondem com dados.

As tools de dados recebem o documento do titular: `get_holder_profile`, `list_accounts`, `get_consolidated_balance`, `get_balance_history`, `list_transactions`, `summarize_transactions`, `list_credit_card_bills`, `list_investments` e `list_loans`. `get_account_status` diz em que pé está a conta: dias de teste que faltam, assinatura, custo do mês e a tela onde a pessoa assina.

Para total de um período (fluxo de caixa, maiores clientes e fornecedores, quanto foi por Pix), use `summarize_transactions` em vez de paginar `list_transactions` e somar: ela agrupa por mês, por contraparte ou por forma de pagamento.

Quando a resposta trouxer `note`, repita o conteúdo à pessoa: é a frase pronta com o motivo e o próximo passo.

## Pela API

1. A chave começa com `ofm_live_` e vai no cabeçalho `Authorization: Bearer`. `GET /v1/me` confere a chave.
2. `GET /v1/holders` lista os titulares. `POST /v1/holders` cadastra um documento e devolve `authorization_url`.
3. As leituras levam o documento no cabeçalho `x-holder-document`: `/v1/accounts`, `/v1/balance`, `/v1/balance-history`, `/v1/transactions`, `/v1/transactions-summary`, `/v1/card-bills`, `/v1/investments`, `/v1/loans` e `/v1/holder-profile`.
4. As listas respondem `{ "data": [...], "pagination": {...} }`. Peça `per_page=100` e siga `pagination.next` até ele vir `null`.
5. Em erro, decida pelo `type` e pelo `reason` do corpo. O `message` é texto para a pessoa e pode mudar.

O limite é de 120 requisições por minuto por chave; acima disso a resposta é `429`, e basta esperar um minuto. Não há webhook.

## Como ler os dados

- Em `amount`, saída é sempre negativa e entrada é sempre positiva, em conta e em cartão.
- O resumo de transações (`summarize_transactions`, `GET /v1/transactions-summary`) separa conta (`bank`) de cartão de crédito (`credit`). Nunca some os dois: a compra no cartão e o pagamento da fatura na conta são o mesmo dinheiro. Transferências entre contas do próprio titular já vêm fora dos totais.
- O MCP responde em camelCase e a API em snake_case: `lastSyncedAt` no MCP é `last_synced_at` na API. A equivalência está em https://www.openfinancemcp.ai/docs/mcp.md.
- Os dados são atualizados uma vez por dia. A data da última coleta de cada banco vem em `lastSyncedAt`: ao falar de hoje ou de dias recentes, diga até quando vão os dados.
- Matriz e filial têm CNPJs diferentes, e cada um é um titular.

## O que nunca fazer

- Nunca peça senha, token, certificado ou qualquer credencial de banco na conversa. A autorização acontece no site ou app do banco.
- Nunca diga que o produto paga, transfere ou altera algo no banco.
- Nunca trate uma lista vazia como "não houve movimento". Se a resposta trouxer `holderState` (no MCP) ou `holder_state` (na API), o titular ainda não tem dados e o motivo está ali.
- Nunca cadastre um documento que a pessoa não pediu. Depois do teste, cada CNPJ ou CPF conta no preço.
- Nunca peça a chave de API na conversa nem a escreva em código que roda no navegador, em arquivo versionado ou em prompt. Ela fica numa variável de ambiente do servidor.
- Nunca afirme nada sobre segurança ou conformidade além do que está em https://www.openfinancemcp.ai/termos e em https://www.openfinancemcp.ai/privacidade. Para o que for além, indique suporte@nortcash.com.br.

## Quando a resposta vem vazia ou com erro

| O que aparece | Próximo passo |
| --- | --- |
| Lista vazia e titular em `pending_bank` | Repita o motivo que veio na resposta e entregue o link de autorização. Sem link, chame `add_holder` com o mesmo documento para receber um novo. |
| Conexão em `waiting_oauth` | A autorização no banco não terminou. O mesmo link serve para tentar de novo. |
| Conexão em `pending_approval` | Falta outro aprovador da conta aprovar no banco. Não é preciso autorizar de novo. |
| Conexão em `document_mismatch` | A conta autorizada é de outro documento. Autorizar de novo, com a conta do documento certo. |
| Conexão em `failed`, com `error` | Seguir a mensagem e autorizar de novo pelo link do titular. |
| `holder_not_found` | O documento não está cadastrado na conta. Liste os titulares ou cadastre, se a pessoa pedir. |
| `subscription_required` | O teste terminou. Pelo MCP, a própria frase do erro traz o link e o valor do mês, e `get_account_status` traz os dois a qualquer momento. Pela API, o erro traz `subscribe_url`. |
| `support_required` | A pessoa escreve para suporte@nortcash.com.br. Não a mande para a tela de assinatura. |
| `rate_limited` | Esperar um minuto e repetir. |
| `unauthorized` | Gerar outra chave na conta, ou reconectar o servidor no assistente. |

A tabela completa, com todos os estados, está em https://www.openfinancemcp.ai/agents.md.

## Onde ler mais

- Índice para agentes: https://www.openfinancemcp.ai/llms.txt
- Referência da API: https://www.openfinancemcp.ai/docs/referencia.md
- Bancos disponíveis: https://www.openfinancemcp.ai/docs/bancos.md
- Preço: https://www.openfinancemcp.ai/preco.txt

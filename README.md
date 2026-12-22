# Open Finance MCP, da Nortcash

O Open Finance MCP lê os dados bancários de CNPJs e CPFs brasileiros pelo Open Finance e entrega por um MCP, por uma API e por um conector para plataformas. Chegam contas, saldos e histórico de saldo, transações, faturas de cartão, investimentos, empréstimos e dados cadastrais da empresa, quando o banco entrega. Tudo é somente leitura: nada paga, transfere ou altera algo no banco.

Este repositório traz a configuração de cada cliente, exemplos prontos e uma skill para agentes. O código do servidor não está aqui.

- Site: https://www.openfinancemcp.ai
- Documentação: https://www.openfinancemcp.ai/docs
- Para agentes de IA: https://www.openfinancemcp.ai/agents.md e https://www.openfinancemcp.ai/llms.txt

## Conectar a um assistente

A mesma URL serve para Claude, ChatGPT, Claude Code, Cursor, VS Code, Lovable, Bolt e n8n:

```text
https://mcp.openfinancemcp.ai/mcp
```

No Claude Code:

```bash
claude mcp add --transport http open-finance-mcp https://mcp.openfinancemcp.ai/mcp
```

Na primeira conexão, informe o e-mail e clique no link que chegar. Se o e-mail ainda não tem conta, ela é criada nesse passo. A configuração de cada cliente está em [`clients/`](clients/README.md).

Depois, peça em português:

- "Quais CNPJs e CPFs estão na minha conta e quais bancos cada um tem conectados?"
- "Quero conectar o CNPJ 11.222.333/0001-81." O assistente devolve um link, e quem acessa o banco autoriza no site ou app do próprio banco.
- "Liste as saídas acima de R$ 5.000 desse CNPJ em novembro."

## Skill para agentes

A skill ensina o agente a usar as tools e a API: o caminho até o primeiro dado, como ler uma lista vazia e o que nunca fazer.

```bash
npx skills add Kompra-app/open-finance-mcp
```

O conteúdo está em [`skills/open-finance-mcp/SKILL.md`](skills/open-finance-mcp/SKILL.md).

## API

A base é `https://api.openfinancemcp.ai/v1`. A chave começa com `ofm_live_`, é criada na sua conta e vai no cabeçalho `Authorization`. As leituras de um titular levam o CNPJ ou CPF em `x-holder-document`.

```bash
# Confira a chave
curl "https://api.openfinancemcp.ai/v1/me" \
  -H "Authorization: Bearer $OFMCP_API_KEY"

# Veja os CNPJs e CPFs da conta
curl "https://api.openfinancemcp.ai/v1/holders" \
  -H "Authorization: Bearer $OFMCP_API_KEY"

# Leia as cinco transações mais recentes de um deles
curl "https://api.openfinancemcp.ai/v1/transactions?per_page=5" \
  -H "Authorization: Bearer $OFMCP_API_KEY" \
  -H "x-holder-document: 11222333000181"
```

As listas respondem `data` e `pagination`; siga `pagination.next` até ele vir `null`. Em `amount`, saída é negativa e entrada é positiva. A [referência](https://www.openfinancemcp.ai/docs/referencia) descreve todas as rotas, e a especificação está em https://api.openfinancemcp.ai/openapi.json.

A chave fica no servidor. Nunca no navegador, num arquivo versionado ou num prompt.

## Exemplos

| Exemplo | O que mostra |
| --- | --- |
| [`examples/python`](examples/python) | Extrato de um CNPJ em CSV, com paginação e tratamento de erro, só com a biblioteca padrão |
| [`examples/nextjs`](examples/nextjs) | Rota de servidor que guarda a chave e entrega saldo, contas e transações ao navegador |
| [`examples/painel-de-caixa`](examples/painel-de-caixa) | Painel local em Node com saldo, entradas e saídas por semana e maiores despesas, feito com o Claude Code, e um simulador com dados fictícios |
| [`examples/n8n`](examples/n8n) | Fluxo importável com a paginação pronta |
| [`examples/lovable`](examples/lovable) | Prompts para a função de servidor e as telas, no Lovable e no Bolt |

## Teste e preço

O teste não pede cartão e só começa quando o primeiro banco é autorizado. O prazo e a tabela de preço estão em https://www.openfinancemcp.ai/preco.txt.

## Suporte

suporte@nortcash.com.br

## Licença

Os exemplos e a skill deste repositório estão sob a licença [MIT](LICENSE).

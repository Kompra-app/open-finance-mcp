# Configuração por cliente

A mesma URL serve para qualquer cliente de MCP:

```text
https://mcp.openfinancemcp.ai/mcp
```

Na primeira conexão o cliente abre a página de entrada do Open Finance MCP: informe o e-mail da conta e clique no link que chegar. Se o e-mail ainda não tem conta, ela é criada nesse passo.

| Cliente | Como conectar |
| --- | --- |
| Claude | Em Plugins, Adicionar › Adicionar conector personalizado, cole a URL e confira o nome `Open Finance MCP`. [Guia](https://www.openfinancemcp.ai/docs/usar-no-claude) |
| ChatGPT | Em chatgpt.com, Plugins, clique no + e escolha Add custom MCP server. Cole a URL em Connection e escolha OAuth. A OpenAI documenta o recurso nos planos Business e Enterprise/Edu. [Guia](https://www.openfinancemcp.ai/docs/usar-no-chatgpt) |
| Claude Code | `claude mcp add --transport http open-finance-mcp https://mcp.openfinancemcp.ai/mcp`, ou [`claude-code.mcp.json`](claude-code.mcp.json) como `.mcp.json` na raiz do projeto |
| Cursor | [`cursor.mcp.json`](cursor.mcp.json) em `~/.cursor/mcp.json` |
| VS Code | Comando **MCP: Add Server**, ou [`vscode.mcp.json`](vscode.mcp.json). [Guia](https://www.openfinancemcp.ai/docs/usar-no-vscode) |
| Lovable | Connectors › Add custom › MCP server, com OAuth. [Guia](https://www.openfinancemcp.ai/docs/usar-no-lovable) |
| Bolt | Connectors (MCP) › Custom MCP server, transporte HTTP e MCP OAuth. [Guia](https://www.openfinancemcp.ai/docs/usar-no-bolt) |
| n8n | Nó MCP Client Tool, transporte HTTP Streamable e a chave de API em Bearer Auth. [Guia](https://www.openfinancemcp.ai/docs/usar-no-n8n) |

Os nomes de menu são os de cada cliente em 20/12/2026 e podem mudar. O guia de cada um traz o passo a passo.

## Sem navegador

Em script ou servidor, onde não há como abrir a página de entrada, passe a chave de API no cabeçalho:

```bash
claude mcp add --transport http open-finance-mcp https://mcp.openfinancemcp.ai/mcp \
  --header "Authorization: Bearer SUA_CHAVE"
```

A chave começa com `ofm_live_`. Guarde numa variável de ambiente, nunca num arquivo versionado.

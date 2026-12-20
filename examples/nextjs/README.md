# Next.js: a chave no servidor

Três arquivos para um app Next.js com App Router. O navegador chama uma rota do seu app, e só o servidor fala com a API, com a chave numa variável de ambiente.

| Arquivo | O que faz |
| --- | --- |
| [`lib/ofmcp.ts`](lib/ofmcp.ts) | Cliente da API para código de servidor. Lê `OFMCP_API_KEY` e transforma erro em `OfmcpError`, com `type` e `reason` |
| [`lib/session.ts`](lib/session.ts) | Diz qual CNPJ ou CPF o usuário logado pode ler. Você liga à sua autenticação |
| [`app/api/ofmcp/[resource]/route.ts`](app/api/ofmcp/%5Bresource%5D/route.ts) | `GET /api/ofmcp/balance`, `/accounts` e `/transactions`, só com os filtros permitidos |

## Como usar

1. Copie os arquivos para o seu app, mantendo os caminhos.
2. Defina `OFMCP_API_KEY` no ambiente do servidor. Sem o prefixo `NEXT_PUBLIC_`: uma variável com esse prefixo vai para o navegador.
3. Implemente `holderDocumentOfSession` em `lib/session.ts` com a sua autenticação. Enquanto ela devolver `null`, a rota recusa toda chamada com `401`, de propósito: uma rota aberta aqui publicaria um extrato bancário.
4. No navegador, chame a sua rota:

```ts
const response = await fetch('/api/ofmcp/transactions?from=2026-11-01&per_page=50');
const { data, pagination, holder_state } = await response.json();
```

O documento do titular nunca vem do navegador: sai da sessão, no servidor. Num app com vários clientes, é em `holderDocumentOfSession` que você confere a quem cada CNPJ pertence.

Quando `holder_state` vier preenchido, o titular ainda não autorizou um banco, e `holder_state.message` traz a frase pronta para mostrar na tela. Para os usuários do seu app conectarem o próprio banco, veja o [guia do conector](https://www.openfinancemcp.ai/docs/conector).

Conferido com o Next.js 16.5 em 20/12/2026.

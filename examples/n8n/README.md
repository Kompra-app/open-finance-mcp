# n8n: transações com paginação

[`transacoes-paginadas.json`](transacoes-paginadas.json) é um fluxo de três nós: um gatilho manual, um HTTP Request que busca todas as páginas de `GET /v1/transactions` e um Split Out que entrega um item por transação.

## Como usar

1. No n8n, crie um fluxo novo e use **Import from File** com o arquivo.
2. Abra o nó **Buscar transações**. No campo de credencial, do tipo Bearer Auth, crie uma credencial e cole só a chave de API; o n8n põe a palavra Bearer.
3. Troque o CNPJ do cabeçalho `x-holder-document` e as datas de `from` e `to`.
4. Execute. Depois do Split Out, ligue o destino: planilha, banco de dados ou alerta.

## Por que a paginação é assim

A parada é pelo campo `pagination.next`, que vem nulo na última página:

| Campo | Valor |
| --- | --- |
| Pagination Mode | Update a Parameter in Each Request |
| Type / Name / Value | Query / `page` / `{{ $pageCount + 1 }}` |
| Pagination Complete When | Other |
| Complete Expression | `{{ !$response.body.pagination.next }}` |
| Limit Pages Fetched | Ligado, com Max Pages em 50 |

A opção padrão, **Response Is Empty**, não serve: a API sempre devolve um objeto, mesmo sem lançamentos, e o fluxo pediria páginas sem parar.

Cada banco é atualizado uma vez por dia e não há webhook, então agendar o fluxo mais de uma vez por dia não traz dado mais novo. O limite é de 120 requisições por minuto por chave.

Executado no n8n 1.123 em 20/12/2026. O guia completo está em [Usar no n8n](https://www.openfinancemcp.ai/docs/usar-no-n8n).

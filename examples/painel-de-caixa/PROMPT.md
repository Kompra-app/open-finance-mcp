Quero um painel de caixa da minha empresa, que roda no meu computador, com os dados da API do Open Finance MCP.

Antes de escrever código, leia:
- https://www.openfinancemcp.ai/agents.md
- https://www.openfinancemcp.ai/docs/referencia.md
- https://api.openfinancemcp.ai/openapi.json

O painel mostra:
1. O saldo consolidado de todas as empresas e o saldo de cada conta.
2. Entradas e saídas por semana, nas últimas 12 semanas.
3. As dez maiores despesas dos últimos 90 dias, por fornecedor.

Regras:
- Node 20 ou mais novo, sem dependências para instalar. Um servidor pequeno e uma página HTML.
- A chave da API vem da variável de ambiente OFMCP_API_KEY e o endereço base de OFMCP_BASE_URL. A chave nunca vai para o navegador, para o código nem para o log.
- Só leitura: use apenas rotas GET.
- O servidor atende só em 127.0.0.1, na porta 3000.

Quando terminar, rode, confira os números do painel contra as respostas da API e me diga o que conferiu.

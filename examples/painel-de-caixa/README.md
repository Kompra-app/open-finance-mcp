# Painel de caixa em Node, feito com o Claude Code

Um painel que roda no seu computador e mostra o saldo consolidado das empresas da conta, as entradas e saídas das últimas 12 semanas e as dez maiores despesas dos últimos 90 dias. São um servidor pequeno e uma página, sem dependências para instalar.

O código foi escrito pelo Claude Code a partir do pedido em [`PROMPT.md`](PROMPT.md) e corrigido depois de duas revisões. O passo a passo, com o que deu errado no caminho, está em https://www.openfinancemcp.ai/blog/painel-claude-code-api-open-finance.

## Rodar com dados fictícios

Não precisa de conta. O simulador responde às mesmas rotas de leitura que o painel usa, com empresas e fornecedores inventados.

```bash
node simulador.mjs
```

Em outro terminal:

```bash
OFMCP_API_KEY=chave-do-simulador OFMCP_BASE_URL=http://localhost:4010/v1 node servidor.mjs
```

Abra http://127.0.0.1:3000.

## Rodar com a sua conta

Precisa de Node 20 ou mais novo e de uma chave de API da [sua conta](https://app.openfinancemcp.ai/cadastro).

```bash
( printf 'Chave da API: '; read -rs OFMCP_API_KEY; echo; export OFMCP_API_KEY
  OFMCP_BASE_URL=https://api.openfinancemcp.ai/v1 node servidor.mjs )
```

Cole a chave e tecle Enter. Ela não aparece na tela, não fica no histórico e só existe enquanto o painel roda: os parênteses impedem que ela sobre no terminal. Para desligar, tecle Ctrl+C.

Antes de pedir mudanças a um agente de código, desligue o painel e volte ao simulador. Com o painel ligado na sua conta, qualquer programa do computador consegue ler os dados em `http://127.0.0.1:3000`.

## O que saber antes de confiar nos números

- As transações são coletadas uma vez por dia. O topo do painel diz até quando vão os dados.
- Transferências entre contas do mesmo titular ficam fora das entradas e das saídas. Num CNPJ, isso inclui matriz e filiais. Entre empresas de raízes diferentes, elas ainda contam.
- Compras no cartão ficam fora das despesas: saem do caixa no pagamento da fatura.
- Aplicações e resgates de investimento podem entrar como saída e entrada, se o banco os informar como lançamentos comuns.
- Saídas sem fornecedor informado pelo banco, como tarifas, aparecem numa linha própria.
- Cada leitura faz 13 consultas por empresa, mais duas, e vale por 5 minutos. Com 8 empresas ou mais, ela passa de um minuto, por causa do limite de requisições.

## Segurança

O servidor só atende em `127.0.0.1`, só faz leituras e guarda a chave fora da página. O CPF chega à página com parte dos números escondida. Ele não tem login: não o publique na internet como está.

A chave da API também cadastra e remove empresas da sua conta. Se ela vazar, revogue-a e crie outra.

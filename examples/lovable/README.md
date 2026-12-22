# Lovable: prompts prontos

No Lovable, o conector MCP dá contexto ao chat enquanto ele constrói, e o app publicado lê pela API, numa função de servidor. Os prompts abaixo cobrem a parte da API. Servem também no Bolt, com os menus descritos em [Usar no Bolt](https://www.openfinancemcp.ai/docs/usar-no-bolt).

## 1. Guarde a chave

No projeto, abra **More › Secrets** e crie o segredo `OFMCP_API_KEY` com a sua chave de API. A chave nunca vai para o código do navegador, para uma variável `VITE_` nem para o prompt.

## 2. Peça a função de servidor

> Crie uma função de servidor (edge function) chamada `ofmcp` que só aceita chamadas de usuários logados. Ela lê o segredo `OFMCP_API_KEY` e repassa pedidos GET para `https://api.openfinancemcp.ai/v1`, com os cabeçalhos `Authorization: Bearer <segredo>` e `x-holder-document: <CNPJ ou CPF>`. A chave nunca aparece na resposta nem no front-end.

## 3. Peça as telas

> Crie uma tela "Caixa" que chama a função `ofmcp` e mostra o saldo de `/v1/balance` e as contas de `/v1/accounts`.

> Crie uma tela "Extrato" com as transações de `/v1/transactions`, paginadas com `page` e `per_page`, com filtro de período em `from` e `to`. Em `amount`, saída é negativa e entrada é positiva. Se a resposta trouxer `holder_state`, mostre `holder_state.message` no lugar da tabela vazia.

## 4. Deixe o Lovable ver o dado real

Com o conector MCP ligado no chat do Lovable, ele consulta o formato real antes de montar a tela:

> Use o Open Finance MCP para ler as últimas transações do CNPJ 10.203.040/0001-00 e monte a tabela com esses campos.

O passo a passo do conector está em [Usar no Lovable](https://www.openfinancemcp.ai/docs/usar-no-lovable), e um painel completo em [Painel de caixa multi-CNPJ com Lovable e Open Finance](https://www.openfinancemcp.ai/blog/painel-financeiro-lovable-open-finance).

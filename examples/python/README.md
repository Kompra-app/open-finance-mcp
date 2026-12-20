# Python: extrato em CSV

[`extrato_csv.py`](extrato_csv.py) exporta as transações de um CNPJ ou CPF para CSV. Só usa a biblioteca padrão, em Python 3.9 ou mais novo.

```bash
export OFMCP_API_KEY=ofm_live_...
python3 extrato_csv.py 11222333000181 --from 2026-11-01 --to 2026-11-30 > novembro.csv
```

O que o script mostra:

- **Paginação.** Pede 100 itens por página e segue `pagination.next` até ele vir `null`.
- **Lista vazia que não é "sem movimento".** Quando o titular ainda não tem banco autorizado, a resposta traz `holder_state` com o motivo e o link de autorização. O script escreve os dois na saída de erro.
- **Até quando vão os dados.** `connections` traz a data da última coleta de cada banco, em `last_synced_at`.
- **Erros.** A decisão é pelo `type` e pelo `reason`. No 402, o corpo já traz `subscribe_url` e o valor do mês.
- **Limite.** No `429`, espera um minuto e repete uma vez.

Em `amount`, saída é negativa e entrada é positiva. Os campos de cada rota estão na [referência da API](https://www.openfinancemcp.ai/docs/referencia).

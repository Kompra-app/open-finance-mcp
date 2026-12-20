#!/usr/bin/env python3
"""Exporta as transações de um CNPJ ou CPF para CSV pela API do Open Finance MCP.

Uso:
    export OFMCP_API_KEY=ofm_live_...
    python3 extrato_csv.py 11222333000181 --from 2026-11-01 --to 2026-11-30 > novembro.csv

Só usa a biblioteca padrão do Python 3.9 ou mais novo.
"""

import argparse
import csv
import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

API_URL = os.environ.get("OFMCP_API_URL", "https://api.openfinancemcp.ai").rstrip("/")
PER_PAGE = 100  # the API accepts 1 to 100
RATE_LIMIT_WAIT_SECONDS = 60

COLUMNS = [
    "date",
    "description",
    "amount",
    "currency",
    "type",
    "status",
    "payment_method",
    "account",
    "institution",
    "payer_name",
    "payer_document",
    "receiver_name",
    "receiver_document",
    "is_internal_transfer",
]


class ApiError(Exception):
    """An error answered by the API: the HTTP status and the `error` object of the body."""

    def __init__(self, status, error):
        super().__init__(error.get("message") or f"HTTP {status}")
        self.status = status
        self.error = error


def api_get(path, api_key, document=None, params=None):
    query = urllib.parse.urlencode({key: value for key, value in (params or {}).items() if value is not None})
    url = f"{API_URL}/v1{path}" + (f"?{query}" if query else "")
    headers = {"Authorization": f"Bearer {api_key}", "Accept": "application/json"}
    if document:
        headers["x-holder-document"] = document

    for attempt in range(2):
        request = urllib.request.Request(url, headers=headers)
        try:
            with urllib.request.urlopen(request, timeout=30) as response:
                return json.load(response)
        except urllib.error.HTTPError as http_error:
            try:
                body = json.load(http_error)
            except ValueError:
                body = {}
            error = body.get("error") or {}
            # 120 requests per minute per key: wait a minute and repeat once.
            if http_error.code == 429 and attempt == 0:
                print("Limite de requisições por minuto. Esperando um minuto.", file=sys.stderr)
                time.sleep(RATE_LIMIT_WAIT_SECONDS)
                continue
            raise ApiError(http_error.code, error) from None


def iter_transactions(api_key, document, date_from, date_to):
    """Yields every transaction of the period, following `pagination.next` until it comes null."""
    page = 1
    while page:
        body = api_get(
            "/transactions",
            api_key,
            document,
            {"from": date_from, "to": date_to, "per_page": PER_PAGE, "page": page},
        )
        if page == 1:
            report_context(body)
        yield from body["data"]
        page = body["pagination"]["next"]


def report_context(body):
    """Says, on stderr, why the list is empty or up to when the data goes."""
    holder_state = body.get("holder_state")
    if holder_state:
        # An empty list of a holder without a bank is not "no movement": the reason comes here.
        print(holder_state.get("message") or holder_state.get("reason"), file=sys.stderr)
        if holder_state.get("authorization_url"):
            print(f"Link de autorização: {holder_state['authorization_url']}", file=sys.stderr)
    for connection in body.get("connections") or []:
        institution = (connection.get("institution") or {}).get("name") or "banco"
        print(f"{institution}: dados coletados até {connection.get('last_synced_at')}", file=sys.stderr)


def to_row(transaction):
    account = transaction.get("account") or {}
    institution = transaction.get("institution") or {}
    payer = transaction.get("payer") or {}
    receiver = transaction.get("receiver") or {}
    return {
        "date": transaction.get("date"),
        "description": transaction.get("description"),
        # Negative on the way out, positive on the way in, for accounts and cards.
        "amount": transaction.get("amount"),
        "currency": transaction.get("currency"),
        "type": transaction.get("type"),
        "status": transaction.get("status"),
        "payment_method": transaction.get("payment_method"),
        "account": account.get("name"),
        "institution": institution.get("name"),
        "payer_name": payer.get("name"),
        "payer_document": payer.get("document"),
        "receiver_name": receiver.get("name"),
        "receiver_document": receiver.get("document"),
        "is_internal_transfer": transaction.get("is_internal_transfer"),
    }


def explain(api_error):
    """Turns the error into the next step, deciding by `type` and `reason`, never by the message."""
    error = api_error.error
    lines = [f"Erro {api_error.status} ({error.get('type')}): {error.get('message')}"]
    if error.get("type") == "payment_required" and error.get("subscribe_url"):
        lines.append(f"Onde resolver: {error['subscribe_url']}")
        if error.get("monthly_total") is not None:
            lines.append(f"Valor do mês: R$ {error['monthly_total']} para {error.get('holder_count')} documento(s)")
    elif error.get("type") == "holder_not_found":
        lines.append("O documento não está cadastrado nesta conta. Veja os titulares em GET /v1/holders.")
    elif error.get("type") == "unauthorized":
        lines.append("Confira a chave em OFMCP_API_KEY. Ela começa com ofm_live_.")
    return "\n".join(lines)


def main():
    parser = argparse.ArgumentParser(description="Exporta as transações de um CNPJ ou CPF para CSV.")
    parser.add_argument("document", help="CNPJ ou CPF do titular, com ou sem máscara")
    parser.add_argument("--from", dest="date_from", help="Data inicial, AAAA-MM-DD")
    parser.add_argument("--to", dest="date_to", help="Data final, AAAA-MM-DD")
    args = parser.parse_args()

    api_key = os.environ.get("OFMCP_API_KEY")
    if not api_key:
        sys.exit("Defina a chave de API na variável de ambiente OFMCP_API_KEY.")

    writer = csv.DictWriter(sys.stdout, fieldnames=COLUMNS)
    writer.writeheader()
    count = 0
    try:
        for transaction in iter_transactions(api_key, args.document, args.date_from, args.date_to):
            writer.writerow(to_row(transaction))
            count += 1
    except ApiError as api_error:
        sys.exit(explain(api_error))
    print(f"{count} transações exportadas.", file=sys.stderr)


if __name__ == "__main__":
    main()

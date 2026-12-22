// Simulador local da API do Open Finance MCP, com dados fictícios. Só para testar o painel sem conta e sem banco.
// Segue as rotas, os campos e os limites de https://api.openfinancemcp.ai/openapi.json (lido em 22/12/2026).
// Uso: node simulador.mjs  (porta 4010, chave chave-do-simulador)
import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';

const CHAVE = 'chave-do-simulador';
const dia = (d) => d.toISOString().slice(0, 10);
const hojeBR = () => dia(new Date(Date.now() - 3 * 3600e3));
const somaDias = (iso, n) => dia(new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86400e3));
let semente = 7;
const sorteia = () => ((semente = (semente * 1103515245 + 12345) % 2147483648) / 2147483648);
const r2 = (n) => Math.round(n * 100) / 100;

const ITAU = { id: 601, name: 'Itaú Empresas' };
const NU = { id: 612, name: 'Nubank Empresas' };
// Os CNPJs têm dígito verificador inválido de propósito: não podem ser de uma empresa real.
const FORN = [
  ['Aluguel Sala Comercial Ltda', '10444777000100', 'boleto', 8200], ['Folha Exemplo Serviços', '22555888000172', 'ted', 21000],
  ['Distribuidora Modelo SA', '33666999000183', 'boleto', 6400], ['Energia Fictícia SA', '44777000000194', 'boleto', 1350],
  ['Contabilidade Exemplo', '55888111000105', 'pix', 1800], ['Transporte Modelo Ltda', '66999222000116', 'pix', 2700],
  ['Internet Exemplo SA', '77000333000127', 'boleto', 480], ['Marketing Fictício Ltda', '88111444000138', 'pix', 3900],
  ['Manutenção Modelo ME', '99222555000149', 'pix', 950], ['Seguros Exemplo SA', '10333666000150', 'boleto', 1120],
  ['Embalagens Fictícias Ltda', '21444777000161', 'pix', 2150], ['Limpeza Modelo ME', '32555888000172', 'pix', 700]
];
const CLI = [['Cliente Alfa Ltda', '12345678000100'], ['Cliente Beta ME', '23456789000106'], ['Cliente Gama SA', '34567890000117'], ['Cliente Delta Ltda', '45678901000128']];
const parte = (p) => (p ? { name: p[0], document: p[1], document_type: 'cnpj', activity_code: null, activity_description: null } : null);

function empresa(document, name, escala, prefixo) {
  const conta = (n, inst, type, nome, saldo) => ({
    id: `${prefixo}-acc-${n}`, connection_id: `${prefixo}-con-${inst.id}`, institution: inst, type, subtype: type === 'bank' ? 'checking_account' : 'credit_card',
    name: nome, number: `000${n}-0`, currency: 'BRL', balance: r2(saldo * escala), balance_observed_at: `${hojeBR()}T12:04:11.000Z`, balance_source: n === 1 ? 'realtime' : 'snapshot',
    credit_limit: type === 'credit' ? 50000 : null, available_credit_limit: type === 'credit' ? 31000 : null, closing_date: null, due_date: null
  });
  const accounts = [conta(1, ITAU, 'bank', 'Conta corrente', 84210.35), conta(2, NU, 'bank', 'Conta PJ', 23117.8), conta(3, ITAU, 'credit', 'Cartão empresarial', 7431.9)];
  const tx = [];
  const add = (d, hora, valor, ac, desc, outra, metodo, extra = {}) => tx.push({
    id: `${prefixo}-tx-${String(tx.length + 1).padStart(4, '0')}`, date: `${d}T${hora}:00.000-03:00`, description: desc, amount: r2(valor), currency: 'BRL', original_amount: null, original_currency: null,
    type: valor < 0 ? 'debit' : 'credit', status: 'posted', account: { id: ac.id, name: ac.name, number: ac.number }, connection_id: ac.connection_id, institution: ac.institution,
    payer: valor > 0 ? parte(outra) : null, receiver: valor < 0 ? parte(outra) : null, payment_method: metodo, is_internal_transfer: false, ...extra
  });
  const [itau, nu, cartao] = accounts;
  for (let i = 100; i >= 0; i--) {
    const d = somaDias(hojeBR(), -i);
    const sem = new Date(`${d}T00:00:00Z`).getUTCDay();
    if (sem !== 0) for (let k = 0; k < 2; k++) add(d, k ? '15:20' : '09:12', (900 + sorteia() * 1700) * escala, k ? nu : itau, 'PIX RECEBIDO', CLI[Math.floor(sorteia() * 4)], 'pix');
    if (sem === 0) add(d, '23:40', 640 * escala, nu, 'PIX RECEBIDO', CLI[0], 'pix'); // domingo tarde: erra a semana quem converte para UTC
    FORN.forEach((f, j) => { if (Number(d.slice(8)) === 3 + j * 2) add(d, '10:05', -f[3] * escala, j % 3 ? itau : nu, `PAGAMENTO ${f[0].toUpperCase()}`, f, f[2]); });
    if (sem === 3) add(d, '11:30', -(180 + sorteia() * 400) * escala, cartao, 'COMPRA CARTAO', ['Loja Exemplo', null], null);
    if (d.slice(8) === '10') add(d, '08:00', -1900 * escala, itau, 'PAGAMENTO FATURA CARTAO', null, 'other');
    if (d.slice(8) === '15') { // transferência entre contas próprias: não é receita nem despesa
      add(d, '14:00', -15000 * escala, itau, 'TED MESMA TITULARIDADE', [name, document], 'ted', { is_internal_transfer: true });
      add(d, '14:00', 15000 * escala, nu, 'TED MESMA TITULARIDADE', [name, document], 'ted', { is_internal_transfer: true });
    }
    if (d.slice(8) === '20') add(d, '07:00', -49.9 * escala, itau, 'TARIFA PACOTE', null, null);
  }
  add(hojeBR(), '08:30', -3300 * escala, itau, 'PAGAMENTO AGENDADO', FORN[2], 'boleto', { status: 'pending' });
  tx.sort((a, b) => b.date.localeCompare(a.date));
  return { document, name, accounts, tx };
}
export const EMPRESAS = [empresa('10203040000100', 'Comercial Exemplo Ltda', 1, 'a'), empresa('10203040000200', 'Comercial Exemplo Filial', 0.4, 'b')];
const SEM_BANCO = { document: '99888777000166', name: 'Empresa Sem Banco Ltda' };
const estado = { reason: 'no_bank', action_by: 'holder', message: 'Nenhum banco autorizado ainda. Envie o link de autorização ao titular.', institution: null, error: null, failed_at: null, authorization_url: null };
const conexoes = (e) => [ITAU, NU].map((i) => ({ id: `${e.accounts[0].id.slice(0, 1)}-con-${i.id}`, institution: i, last_synced_at: `${hojeBR()}T12:04:11.000Z` }));

function resumo(e, q) {
  const por = q.get('group_by') ?? 'month'; const limite = Number(q.get('limit') ?? 20);
  const to = q.get('to') ?? hojeBR(); const from = q.get('from') ?? somaDias(to, -90);
  const soma = (l) => ({ inflow: r2(l.filter((t) => t.amount > 0).reduce((s, t) => s + t.amount, 0)), outflow: r2(l.filter((t) => t.amount < 0).reduce((s, t) => s + t.amount, 0)), net: r2(l.reduce((s, t) => s + t.amount, 0)), count: l.length });
  const data = ['bank', 'credit'].map((tipo) => {
    const ids = e.accounts.filter((a) => a.type === tipo).map((a) => a.id);
    const todas = filtra(e, q, from, to).filter((t) => ids.includes(t.account.id));
    const fora = todas.filter((t) => t.is_internal_transfer); const l = todas.filter((t) => !t.is_internal_transfer);
    if (!todas.length) return null;
    const g = new Map();
    for (const t of l) {
      const p = t.amount < 0 ? t.receiver : t.payer;
      const key = por === 'month' ? t.date.slice(0, 7) : por === 'counterparty' ? p?.document ?? p?.name ?? null : t.payment_method;
      if (!g.has(key)) g.set(key, { p: por === 'counterparty' && p ? { name: p.name, document: p.document, document_type: p.document_type } : null, l: [] });
      g.get(key).l.push(t);
    }
    let groups = [...g].map(([key, v]) => ({ key, counterparty: v.p, ...soma(v.l) }));
    if (por === 'month') groups.sort((a, b) => a.key.localeCompare(b.key)); else groups.sort((a, b) => b.inflow - b.outflow - (a.inflow - a.outflow));
    let others = null;
    if (por !== 'month' && groups.length > limite) { const r = groups.slice(limite); groups = groups.slice(0, limite); others = { groups: r.length, inflow: r2(r.reduce((s, x) => s + x.inflow, 0)), outflow: r2(r.reduce((s, x) => s + x.outflow, 0)), net: r2(r.reduce((s, x) => s + x.net, 0)), count: r.reduce((s, x) => s + x.count, 0) }; }
    return { account_type: tipo, currency: 'BRL', ...soma(l), internal_transfers: soma(fora), pending: soma(l.filter((t) => t.status === 'pending')), groups, others };
  }).filter(Boolean);
  return { period: { from, to, truncated: false }, group_by: por, data, connections: conexoes(e) };
}
function filtra(e, q, from, to) {
  return e.tx.filter((t) => { const d = t.date.slice(0, 10); const v = Math.abs(t.amount);
    return (!from || d >= from) && (!to || d <= to) && (!q.get('type') || t.type === q.get('type')) && (!q.get('account_id') || t.account.id === q.get('account_id')) &&
      (!q.get('connection_id') || t.connection_id === q.get('connection_id')) && (!q.get('description') || t.description.toLowerCase().includes(q.get('description').toLowerCase())) &&
      (!q.get('min_amount') || v >= Number(q.get('min_amount'))) && (!q.get('max_amount') || v <= Number(q.get('max_amount'))); });
}
const pedidos = []; export const registro = [];
export const servidor = createServer((req, res) => {
  if (!URL.canParse(req.url, 'http://x')) { res.writeHead(400); return res.end(); }
  const u = new URL(req.url, 'http://x'); const q = u.searchParams;
  const envia = (status, corpo) => { registro.push(`${status} ${req.url} doc=${req.headers['x-holder-document'] ?? '-'}`); if (process.env.LOG) console.log(registro.at(-1)); res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(corpo)); };
  const erro = (code, type, message, mais = {}) => envia(code, { error: { code, type, message, ...mais } });
  const chave = (req.headers.authorization ?? '').replace(/^Bearer /, '') || req.headers['x-api-key'];
  if (chave !== CHAVE) return erro(401, 'unauthorized', 'Chave ausente, revogada ou inválida.');
  const agora = Date.now(); while (pedidos[0] < agora - 60e3) pedidos.shift();
  if (pedidos.length >= 120) return erro(429, 'rate_limited', 'Limite de requisições por minuto. Espere um minuto.');
  pedidos.push(agora);
  if (req.method !== 'GET') return erro(404, 'not_found', 'Rota não existe.');
  const page = Number(q.get('page') ?? 1); const per = Number(q.get('per_page') ?? 20);
  if (!(page >= 1) || !(per >= 1 && per <= 100)) return erro(400, 'invalid_request', 'Parâmetro inválido.', { details: ['per_page vai de 1 a 100'] });
  for (const k of ['from', 'to']) if (q.get(k) && !/^\d{4}-\d{2}-\d{2}$/.test(q.get(k))) return erro(400, 'invalid_request', 'Data inválida.', { details: [k] });
  const lista = (l, mais = {}) => { const n = Math.max(1, Math.ceil(l.length / per)); return envia(200, { data: l.slice((page - 1) * per, page * per), pagination: { page, per_page: per, total: l.length, total_pages: n, prev: page > 1 ? page - 1 : null, next: page < n ? page + 1 : null }, ...mais }); };
  if (u.pathname === '/v1/me') return envia(200, { api_key_id: 'k1', user: { id: 'u1', name: 'Teste', email: 'teste@example.com' }, scopes: ['read'], rate_limit_per_minute: 120 });
  if (u.pathname === '/v1/holders') return lista([...EMPRESAS.map((e) => ({ id: e.document, document: e.document, document_type: 'cnpj', name: e.name, reference: null, source: 'screen', status: 'trial', connections: conexoes(e).map((c) => ({ ...c, state: 'succeeded', error: null, data_groups: ['accounts', 'transactions', 'identity', 'credit_cards'] })), last_failed_attempt: null })), { id: 's', ...SEM_BANCO, document_type: 'cnpj', reference: null, source: 'screen', status: 'pending_bank', connections: [], last_failed_attempt: null }]);
  const doc = (req.headers['x-holder-document'] ?? '').replace(/[^0-9A-Za-z]/g, '');
  if (!doc) return erro(400, 'invalid_request', 'Envie o cabeçalho x-holder-document.');
  const saldoDe = (e) => { const c = e.accounts.filter((a) => a.type === 'bank'); return { document: e.document, document_type: 'cnpj', name: e.name, total: r2(c.reduce((s, a) => s + a.balance, 0)), accounts: c }; };
  if (doc === 'all') {
    if (u.pathname !== '/v1/balance') return erro(400, 'invalid_request', 'O valor all vale só em GET /v1/balance.');
    const h = EMPRESAS.map(saldoDe);
    return envia(200, { total: r2(h.reduce((s, x) => s + x.total, 0)), currency: 'BRL', observed_at: `${hojeBR()}T12:04:11.000Z`, holders: h, holders_without_data: [{ ...SEM_BANCO, document_type: 'cnpj', holder_state: estado }] });
  }
  const e = EMPRESAS.find((x) => x.document === doc);
  if (!e && doc !== SEM_BANCO.document) return erro(403, 'holder_not_found', 'O documento não é titular da conta.');
  if (u.pathname === '/v1/balance') return e ? envia(200, { total: saldoDe(e).total, currency: 'BRL', observed_at: `${hojeBR()}T12:04:11.000Z`, holders: [saldoDe(e)], holders_without_data: [], holder_state: null }) : envia(200, { total: null, currency: null, observed_at: null, holders: [], holders_without_data: [], holder_state: estado });
  if (u.pathname === '/v1/accounts') return lista(e ? e.accounts : [], { holder_state: e ? null : estado });
  if (u.pathname === '/v1/transactions') return lista(e ? filtra(e, q, q.get('from'), q.get('to')) : [], e ? { connections: conexoes(e), holder_state: null } : { connections: [], holder_state: estado });
  if (u.pathname === '/v1/transactions-summary') return envia(200, e ? { ...resumo(e, q), holder_state: null } : { period: { from: q.get('from'), to: q.get('to'), truncated: false }, group_by: q.get('group_by') ?? 'month', data: [], connections: [], holder_state: estado });
  return erro(404, 'not_found', 'Rota não existe.');
});
if (import.meta.url === pathToFileURL(process.argv[1]).href) servidor.listen(4010, '127.0.0.1', () => console.log('Simulador em http://localhost:4010 com a chave chave-do-simulador'));

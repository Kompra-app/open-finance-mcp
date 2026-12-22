// Painel de caixa: lê a API do Open Finance MCP e serve uma página em http://127.0.0.1:3000.
// Uso: OFMCP_API_KEY=... OFMCP_BASE_URL=https://api.openfinancemcp.ai/v1 node servidor.mjs
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const HOST = '127.0.0.1';
const PORTA = 3000;
const SEMANAS = 12;
const DIAS_DESPESAS = 90;
const CACHE_MS = 5 * 60_000; // os dados do banco mudam uma vez por dia
const CACHE_INCOMPLETO_MS = 30_000; // com falha, tenta de novo logo, mas sem gastar o limite da chave
const COLETA_VELHA_MS = 36 * 3600_000; // a coleta é diária: mais que isso merece aviso
const REQUISICOES_POR_MINUTO = 100; // a API aceita 120 por chave

const CHAVE = process.env.OFMCP_API_KEY?.trim();
const BASE = process.env.OFMCP_BASE_URL?.trim().replace(/\/+$/, '');

function sair(mensagem) {
  console.error(mensagem);
  process.exit(1);
}
if (!CHAVE) sair('Falta a variável de ambiente OFMCP_API_KEY.');
if (!BASE) sair('Falta a variável de ambiente OFMCP_BASE_URL (ex.: https://api.openfinancemcp.ai/v1).');
if (!URL.canParse(BASE)) sair('OFMCP_BASE_URL não é um endereço válido.');
const base = new URL(BASE);
const baseLocal = ['localhost', '127.0.0.1', '[::1]'].includes(base.hostname);
if (base.protocol !== 'https:' && !(base.protocol === 'http:' && baseLocal)) {
  sair('OFMCP_BASE_URL precisa ser https (http só para localhost), senão a chave viaja sem criptografia.');
}

// ---------- Acesso à API (só GET) ----------

const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));

class ErroApi extends Error {
  constructor(status, tipo, mensagem) {
    super(mensagem);
    this.status = status;
    this.tipo = tipo;
  }
}

// Reserva uma vaga na janela de 60 segundos, para não passar do limite da chave.
const envios = [];
async function aguardarVaga() {
  for (;;) {
    const agora = Date.now();
    while (envios.length && agora - envios[0] >= 60_000) envios.shift();
    if (envios.length < REQUISICOES_POR_MINUTO) {
      envios.push(agora);
      return;
    }
    await esperar(60_000 - (agora - envios[0]) + 50);
  }
}

async function apiGet(rota, { titular, ...parametros } = {}) {
  const url = new URL(BASE + rota);
  for (const [nome, valor] of Object.entries(parametros)) url.searchParams.set(nome, valor);
  const headers = { authorization: `Bearer ${CHAVE}`, accept: 'application/json' };
  if (titular) headers['x-holder-document'] = titular;

  for (let tentativa = 1; ; tentativa++) {
    await aguardarVaga();
    let resposta, corpo;
    try {
      resposta = await fetch(url, { headers, redirect: 'error', signal: AbortSignal.timeout(20_000) });
      corpo = await resposta.json().catch(() => null);
    } catch (erro) {
      if (tentativa < 3) { await esperar(1000 * tentativa); continue; }
      throw new ErroApi(0, 'sem_resposta', `A API não respondeu (${erro.cause?.code ?? erro.name}).`);
    }
    if (resposta.ok && corpo) return corpo;
    if (resposta.status === 429 && tentativa < 3) {
      await esperar((Number(resposta.headers.get('retry-after')) || 60) * 1000);
      continue;
    }
    if (resposta.status >= 500 && tentativa < 3) { await esperar(1000 * tentativa); continue; }
    throw new ErroApi(
      resposta.status,
      corpo?.error?.type ?? 'resposta_invalida',
      corpo?.error?.message ?? `A API respondeu ${resposta.status}.`,
    );
  }
}

async function listarTudo(rota, opcoes) {
  const itens = [];
  for (let page = 1; ; page++) {
    const r = await apiGet(rota, { ...opcoes, page, per_page: 100 });
    itens.push(...r.data);
    if (!r.pagination?.next) return itens;
  }
}

// ---------- Datas (dia civil de Brasília, AAAA-MM-DD) ----------

const formatoDia = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' });
const hojeEmBrasilia = () => formatoDia.format(new Date());

function somarDias(dia, n) {
  const d = new Date(`${dia}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

// Semanas de segunda a domingo; a última é a corrente e vai até hoje.
function ultimasSemanas(hoje) {
  const diaDaSemana = (new Date(`${hoje}T00:00:00Z`).getUTCDay() + 6) % 7; // segunda = 0
  const segunda = somarDias(hoje, -diaDaSemana);
  return Array.from({ length: SEMANAS }, (_, i) => {
    const de = somarDias(segunda, -7 * (SEMANAS - 1 - i));
    const domingo = somarDias(de, 6);
    return domingo > hoje ? { de, ate: hoje, parcial: true } : { de, ate: domingo, parcial: false };
  });
}

// ---------- Contas do painel (somas em centavos) ----------

// O CPF completo não sai deste servidor: a página só recebe o documento já formatado.
function documento(d) {
  if (!d) return null;
  if (/^\d{11}$/.test(d)) return `CPF ***.${d.slice(3, 6)}.${d.slice(6, 9)}-**`;
  return d.length === 14 ? d.replace(/^(.{2})(.{3})(.{3})(.{4})(.{2})$/, '$1.$2.$3/$4-$5') : d;
}

const nomeIgual = (nome) => nome?.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();

// Às vezes o banco informa o nome sem o documento. Se só um fornecedor com documento tem o mesmo nome, é ele.
function juntarSemDocumento(fornecedores) {
  const comDocumento = fornecedores.filter((f) => f.documento);
  return fornecedores.filter((f) => {
    if (f.documento || !f.nome) return true;
    const iguais = comDocumento.filter((o) => nomeIgual(o.nome) === nomeIgual(f.nome));
    if (iguais.length !== 1) return true;
    iguais[0].valor += f.valor;
    iguais[0].lancamentos += f.lancamentos;
    return false;
  });
}

const centavos = (valor) => Math.round((valor ?? 0) * 100);
const reais = (c) => c / 100;
const itemDoResumo = (resumo, tipo) =>
  resumo.data.find((i) => i.account_type === tipo && i.currency === 'BRL');

async function resumosDoTitular(titular, semanas, periodo) {
  const [despesas, ...porSemana] = await Promise.all([
    apiGet('/transactions-summary', {
      titular, group_by: 'counterparty', type: 'debit', from: periodo.de, to: periodo.ate, limit: 100,
    }),
    ...semanas.map((s) => apiGet('/transactions-summary', { titular, from: s.de, to: s.ate })),
  ]);
  return { despesas, porSemana };
}

function somarSemanas(semanas, resumos) {
  return semanas.map((s, i) => {
    let entradas = 0, saidas = 0;
    for (const r of resumos) {
      const conta = itemDoResumo(r.porSemana[i], 'bank');
      entradas += centavos(conta?.inflow);
      saidas -= centavos(conta?.outflow);
    }
    return { ...s, entradas: reais(entradas), saidas: reais(saidas), resultado: reais(entradas - saidas) };
  });
}

function somarDespesas(periodo, resumos) {
  const fornecedores = new Map();
  const total = { saidas: 0, semFornecedor: 0, demais: 0, internas: 0, pendentes: 0, cartao: 0 };
  for (const { despesas } of resumos) {
    total.cartao -= centavos(itemDoResumo(despesas, 'credit')?.outflow);
    const conta = itemDoResumo(despesas, 'bank');
    if (!conta) continue;
    total.saidas -= centavos(conta.outflow);
    total.internas -= centavos(conta.internal_transfers?.outflow);
    total.pendentes -= centavos(conta.pending?.outflow);
    total.demais -= centavos(conta.others?.outflow);
    for (const g of conta.groups) {
      if (g.key === null) { total.semFornecedor -= centavos(g.outflow); continue; }
      const f = fornecedores.get(g.key) ?? {
        nome: g.counterparty?.name ?? null,
        documento: g.counterparty?.document ?? null,
        valor: 0,
        lancamentos: 0,
      };
      f.nome ??= g.counterparty?.name ?? null;
      f.valor -= centavos(g.outflow);
      f.lancamentos += g.count;
      fornecedores.set(g.key, f);
    }
  }
  const ordenados = juntarSemDocumento([...fornecedores.values()]).sort((a, b) => b.valor - a.valor);
  const maiores = ordenados.slice(0, 10);
  total.demais += ordenados.slice(10).reduce((soma, f) => soma + f.valor, 0);
  return {
    ...periodo,
    maiores: maiores.map((f) => ({ ...f, documento: documento(f.documento), valor: reais(f.valor) })),
    total: Object.fromEntries(Object.entries(total).map(([k, v]) => [k, reais(v)])),
  };
}

async function montarPainel() {
  const hoje = hojeEmBrasilia();
  const semanas = ultimasSemanas(hoje);
  const periodo = { de: somarDias(hoje, 1 - DIAS_DESPESAS), ate: hoje };

  const [saldo, titulares] = await Promise.all([
    apiGet('/balance', { titular: 'all' }),
    listarTudo('/holders'),
  ]);
  const comDados = titulares.filter((t) => t.status !== 'pending_bank' && t.status !== 'removed');

  // Um titular com erro não derruba o painel, mas aparece como aviso.
  const avisos = [];
  const resultados = await Promise.allSettled(
    comDados.map((t) => resumosDoTitular(t.document, semanas, periodo)),
  );
  const resumos = [];
  resultados.forEach((r, i) => {
    if (r.status === 'fulfilled') return resumos.push(r.value);
    if (!(r.reason instanceof ErroApi)) throw r.reason;
    avisos.push(`${comDados[i].name ?? documento(comDados[i].document)}: fora das entradas, saídas e despesas. ${r.reason.message}`);
  });
  const completo = avisos.length === 0;

  const coletas = [];
  for (const t of comDados) {
    if (!saldo.holders.some((h) => h.document === t.document)) {
      avisos.push(`${t.name ?? documento(t.document)}: a API não devolveu o saldo desta empresa.`);
    }
    for (const c of t.connections) {
      if (c.last_synced_at) coletas.push(c.last_synced_at);
      // Banco instável vem como succeeded com error preenchido: os dados existem, mas podem estar parados.
      const velha = c.last_synced_at && Date.now() - Date.parse(c.last_synced_at) > COLETA_VELHA_MS;
      if (c.state !== 'succeeded' || c.error || velha) {
        avisos.push(`${t.name ?? documento(t.document)}, ${c.institution?.name ?? 'banco'}: conexão com problema, os dados podem estar desatualizados. ${c.error?.message ?? ''}`.trim());
      }
    }
  }

  // O saldo de caixa soma só contas. Se a API listar um cartão, ele fica de fora: a fatura é dívida, não saldo.
  const empresas = saldo.holders.map((h) => {
    const contas = h.accounts.filter((c) => c.type === 'bank');
    const total = contas.reduce((s, c) => s + ((c.currency ?? 'BRL') === 'BRL' ? centavos(c.balance) : 0), 0);
    return { ...h, contas, total };
  });

  return {
    completo,
    dados: {
      simulador: baseLocal,
      avisos,
      coletaMaisAntiga: coletas.sort()[0] ?? null,
      saldo: {
        total: reais(empresas.reduce((s, e) => s + e.total, 0)),
        empresas: empresas.map((h) => ({
          nome: h.name,
          documento: documento(h.document),
          total: reais(h.total),
          contas: h.contas.map((c) => ({
            banco: c.institution?.name ?? null,
            nome: c.name,
            numero: c.number,
            moeda: c.currency ?? 'BRL',
            saldo: c.balance,
            lidoEm: c.balance_observed_at,
          })),
        })),
        semDados: (saldo.holders_without_data ?? []).map((h) => ({
          nome: h.name,
          documento: documento(h.document),
          motivo: h.holder_state?.message ?? null,
        })),
      },
      semanas: somarSemanas(semanas, resumos),
      despesas: somarDespesas(periodo, resumos),
    },
  };
}

let cache = null; // { ate, dados }
let emAndamento = null;
function obterPainel() {
  if (cache && Date.now() < cache.ate) return Promise.resolve(cache.dados);
  emAndamento ??= montarPainel()
    .then(({ completo, dados }) => {
      cache = { ate: Date.now() + (completo ? CACHE_MS : CACHE_INCOMPLETO_MS), dados };
      return dados;
    })
    .finally(() => { emAndamento = null; });
  return emAndamento;
}

// ---------- Servidor local ----------

const pagina = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
const script = pagina.match(/<script type="module">([\s\S]*?)<\/script>/)[1];
const hashDoScript = createHash('sha256').update(script).digest('base64');

const CABECALHOS = {
  'cache-control': 'no-store',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'cross-origin-resource-policy': 'same-origin',
  'content-security-policy':
    `default-src 'none'; script-src 'sha256-${hashDoScript}'; style-src 'unsafe-inline'; ` +
    `img-src data:; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`,
};
const HOSTS_ACEITOS = new Set([`127.0.0.1:${PORTA}`, `localhost:${PORTA}`]);

const servidor = createServer(async (req, res) => {
  const responder = (status, tipo, corpo) => {
    res.writeHead(status, { ...CABECALHOS, 'content-type': `${tipo}; charset=utf-8` });
    res.end(corpo);
  };
  // Recusa outro Host: impede que um site aponte o próprio domínio para 127.0.0.1 e leia os saldos.
  if (!HOSTS_ACEITOS.has(req.headers.host)) return responder(403, 'text/plain', 'Host não permitido.');
  if (req.method !== 'GET') return responder(405, 'text/plain', 'Só GET.');

  // Uma página de outro site não lê a resposta, mas poderia gastar o limite da chave.
  const origem = req.headers['sec-fetch-site'];
  if (origem && origem !== 'same-origin' && origem !== 'none') return responder(403, 'text/plain', 'Origem não permitida.');

  const caminho = req.url.split('?')[0];
  if (caminho === '/') return responder(200, 'text/html', pagina);
  if (caminho === '/dados') {
    try {
      return responder(200, 'application/json', JSON.stringify(await obterPainel()));
    } catch (erro) {
      const daApi = erro instanceof ErroApi;
      console.error(daApi ? `Erro da API: ${erro.status} ${erro.tipo}` : erro);
      const mensagem = daApi ? erro.message : 'Erro inesperado no painel. Veja o terminal.';
      return responder(502, 'application/json', JSON.stringify({ erro: mensagem }));
    }
  }
  return responder(404, 'text/plain', 'Não encontrado.');
});

servidor.on('error', (erro) =>
  sair(erro.code === 'EADDRINUSE' ? `A porta ${PORTA} já está em uso.` : `Não deu para abrir o servidor: ${erro.code}`),
);
servidor.listen(PORTA, HOST, () => console.log(`Painel em http://${HOST}:${PORTA}`));

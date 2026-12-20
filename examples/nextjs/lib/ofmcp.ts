// Server-side client for the Open Finance MCP API. Import it only from server code (route handlers,
// server components, server actions): the API key must never reach the browser.

const API_URL = (process.env.OFMCP_API_URL ?? 'https://api.openfinancemcp.ai').replace(/\/$/, '');

/** The `error` object of every failed answer. Decide by `type` and `reason`; `message` is for people. */
export interface OfmcpErrorBody {
  code?: number;
  type?: string;
  reason?: string;
  message?: string;
  subscribe_url?: string;
  holder_count?: number;
  monthly_total?: number;
}

export class OfmcpError extends Error {
  constructor(
    readonly status: number,
    readonly body: OfmcpErrorBody
  ) {
    super(body.message ?? `HTTP ${status}`);
  }
}

export type Query = Record<string, string | number | undefined>;

export async function ofmcpGet<T>(path: string, options: { document?: string; query?: Query } = {}): Promise<T> {
  const apiKey = process.env.OFMCP_API_KEY;
  if (!apiKey) throw new Error('OFMCP_API_KEY is not set');

  const url = new URL(`${API_URL}/v1${path}`);
  for (const [name, value] of Object.entries(options.query ?? {})) {
    if (value !== undefined) url.searchParams.set(name, String(value));
  }

  const headers: Record<string, string> = { authorization: `Bearer ${apiKey}`, accept: 'application/json' };
  if (options.document) headers['x-holder-document'] = options.document;

  // Bank data of one person: never cache it across users.
  const response = await fetch(url, { headers, cache: 'no-store' });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new OfmcpError(response.status, body.error ?? {});
  return body as T;
}

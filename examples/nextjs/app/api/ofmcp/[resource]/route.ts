import { OfmcpError, ofmcpGet, type Query } from '../../../../lib/ofmcp';
import { holderDocumentOfSession } from '../../../../lib/session';

// What the browser may read, and the filters it may send. Everything else answers 404.
const RESOURCES: Record<string, { path: string; filters: string[] }> = {
  balance: { path: '/balance', filters: [] },
  accounts: { path: '/accounts', filters: ['page', 'per_page'] },
  transactions: { path: '/transactions', filters: ['page', 'per_page', 'from', 'to', 'account_id', 'type'] }
};

export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const resource = RESOURCES[url.pathname.split('/').pop() ?? ''];
  if (!resource) return Response.json({ error: { type: 'not_found' } }, { status: 404 });

  const document = await holderDocumentOfSession(request);
  if (!document) return Response.json({ error: { type: 'unauthorized' } }, { status: 401 });

  const query: Query = {};
  for (const name of resource.filters) query[name] = url.searchParams.get(name) ?? undefined;

  try {
    return Response.json(await ofmcpGet(resource.path, { document, query }));
  } catch (error) {
    if (!(error instanceof OfmcpError)) throw error;
    // A refused key is a problem of this server, not of the person logged in.
    if (error.status === 401) return Response.json({ error: { type: 'misconfigured' } }, { status: 502 });
    // Pass on what the screen needs to explain the error, and nothing about the key.
    const { type, reason, message, subscribe_url, holder_count, monthly_total } = error.body;
    return Response.json(
      { error: { type, reason, message, subscribe_url, holder_count, monthly_total } },
      { status: error.status }
    );
  }
}

// Wire this to your own auth (Auth.js, Clerk, Supabase, a session cookie of yours). It answers which
// CNPJ or CPF the logged-in user may read, or null when there is no session.
//
// Until you implement it, every call is refused: an open route here would publish a bank statement.
// Never take the document from the browser without checking that it belongs to the logged-in user.
export async function holderDocumentOfSession(request: Request): Promise<string | null> {
  void request;
  return null;
}

/**
 * Works around a bug in better-auth 0.3.x.
 *
 * When a browser has no CSRF cookie yet, GET /csrf stores `token!hash` in the cookie
 * but returns only `token` in the body. The POST check then compares the two for
 * equality, so the first sign-in or sign-up always fails with "Invalid CSRF Token".
 * Later attempts pass because an existing cookie is returned in full.
 *
 * This returns the full cookie value on the first response too. The check itself is
 * untouched. Remove this once better-auth is upgraded past 0.3.x.
 */
export async function withFullCsrfToken(res: Response): Promise<Response> {
  if (!res.ok) return res;

  const cookie = res.headers
    .getSetCookie()
    .find((entry) => entry.split('=', 1)[0].endsWith('better-auth.csrf_token'));
  // No new cookie means the browser already had one, and the body is already correct.
  if (!cookie) return res;

  // Signed cookie format: encodeURIComponent(`${token}!${hash}.${signature}`)
  const signed = decodeURIComponent(cookie.slice(cookie.indexOf('=') + 1).split(';', 1)[0]);
  const csrfToken = signed.slice(0, signed.lastIndexOf('.'));
  if (!csrfToken.includes('!')) return res;

  const headers = new Headers(res.headers);
  headers.delete('content-length');
  headers.set('content-type', 'application/json');
  return new Response(JSON.stringify({ csrfToken }), { status: res.status, headers });
}

import { getAuth } from './_lib/auth.js'

/**
 * Every /api/auth/* route (rewritten here by vercel.json, with the sub-path in `__path`).
 * Better Auth handles: POST sign-in/magic-link, GET magic-link/verify, GET get-session, POST sign-out.
 */
export function restoreAuthUrl(url: string): string {
  const u = new URL(url)
  const rest = u.searchParams.get('__path')
  if (rest === null) return url
  u.searchParams.delete('__path')
  u.pathname = `/api/auth/${rest.replace(/^\/+/, '')}`
  return u.toString()
}

export default {
  async fetch(request: Request) {
    const url = restoreAuthUrl(request.url)
    const forwarded = url === request.url ? request : new Request(url, request)
    try {
      return await getAuth().handler(forwarded)
    } catch (e) {
      console.error('[api/auth]', e)
      return Response.json({ error: 'Connexion indisponible' }, { status: 503, headers: { 'Cache-Control': 'no-store' } })
    }
  },
}

import { listPacks, ShopifyConfigError, type ShopifyEnv } from '../_lib/shopify.js'

/**
 * GET /api/packs: the packs on sale, read from Shopify.
 * Public and identical for everyone, so it is cached briefly on the CDN.
 * Ownership (`owned`) arrives with player accounts.
 */
export async function handlePacks(
  request: Request,
  env: ShopifyEnv = process.env,
  fetchImpl: typeof fetch = fetch
): Promise<Response> {
  if (request.method !== 'GET') {
    return Response.json({ error: 'Méthode non autorisée' }, { status: 405, headers: { Allow: 'GET' } })
  }
  try {
    const packs = await listPacks(env, fetchImpl)
    return Response.json(
      { packs },
      { headers: { 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600' } }
    )
  } catch (e) {
    console.error('[api/packs]', e)
    if (e instanceof ShopifyConfigError) {
      return Response.json({ error: 'Boutique non configurée' }, { status: 500, headers: { 'Cache-Control': 'no-store' } })
    }
    return Response.json({ error: 'Catalogue indisponible' }, { status: 502, headers: { 'Cache-Control': 'no-store' } })
  }
}

export default {
  fetch(request: Request) {
    return handlePacks(request)
  },
}

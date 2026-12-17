import { loadSignedPack, PACK_ID_PATTERN, blobPackStore, type PackStore } from '../../_lib/packStore.js'
import { getUserId } from '../../_lib/auth.js'
import { getPool } from '../../_lib/db.js'
import { hasPurchased } from '../../_lib/purchases.js'

/**
 * GET /api/packs/:id/pairs: the pairs of a pack the player owns, with image URLs valid about 1 h.
 *
 * Order of checks: method, pack id, session (401), purchase (403), content (404).
 * Purchases are recorded by the verified Shopify webhook (api/webhooks/shopify.ts).
 */
export interface PairsDeps {
  /** Signed-in player id (Better Auth session cookie), or null. */
  getUserId(request: Request): Promise<string | null>
  /** Whether this player has a paid, non-refunded purchase of the pack. */
  hasPurchased(userId: string, packId: string): Promise<boolean>
  store: PackStore
}

export const defaultDeps: PairsDeps = {
  getUserId,
  hasPurchased: (userId, packId) => hasPurchased(getPool(), userId, packId),
  store: blobPackStore,
}

const noStore = { 'Cache-Control': 'private, no-store' }

export function packIdFromUrl(url: string): string | null {
  const match = new URL(url).pathname.match(/^\/api\/packs\/([^/]+)\/pairs\/?$/)
  return match ? decodeURIComponent(match[1]) : null
}

export async function handlePackPairs(request: Request, deps: PairsDeps = defaultDeps): Promise<Response> {
  if (request.method !== 'GET') {
    return Response.json({ error: 'Méthode non autorisée' }, { status: 405, headers: { ...noStore, Allow: 'GET' } })
  }
  const packId = packIdFromUrl(request.url)
  if (!packId || !PACK_ID_PATTERN.test(packId)) {
    return Response.json({ error: 'Pack inconnu' }, { status: 404, headers: noStore })
  }
  let userId: string | null
  try {
    userId = await deps.getUserId(request)
  } catch (e) {
    console.error('[api/packs/:id/pairs] session', e)
    return Response.json({ error: 'Connexion indisponible' }, { status: 503, headers: noStore })
  }
  if (!userId) {
    return Response.json({ error: 'Connexion requise' }, { status: 401, headers: noStore })
  }
  if (!(await deps.hasPurchased(userId, packId))) {
    return Response.json({ error: 'Pack non acheté' }, { status: 403, headers: noStore })
  }
  try {
    const pack = await loadSignedPack(packId, deps.store)
    if (!pack) return Response.json({ error: 'Pack inconnu' }, { status: 404, headers: noStore })
    return Response.json(pack, { headers: noStore })
  } catch (e) {
    console.error('[api/packs/:id/pairs]', e)
    return Response.json({ error: 'Pack indisponible' }, { status: 502, headers: noStore })
  }
}

export default {
  fetch(request: Request) {
    return handlePackPairs(request)
  },
}

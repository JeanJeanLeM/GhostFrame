import { CATALOGUE, STYLES, HUMOURS, findPack } from './_lib/catalogue.js'
import { getUserId } from './_lib/auth.js'
import { getPool, type Db } from './_lib/db.js'
import { voteCounts, myVotes, setVote } from './_lib/votes.js'

/**
 * GET  /api/shop                 catalogue, filters, vote counts, and the player's votes when signed in.
 * POST /api/shop { packId, vote } adds (vote: true) or removes (false) the signed-in player's vote.
 */
export interface ShopDeps {
  getUserId(request: Request): Promise<string | null>
  db(): Db
}

export const defaultShopDeps: ShopDeps = { getUserId, db: () => getPool() }

const noStore = { 'Cache-Control': 'private, no-store' }

export async function handleShop(request: Request, deps: ShopDeps = defaultShopDeps): Promise<Response> {
  if (request.method === 'GET') {
    let counts: Record<string, number> = {}
    let mine: string[] = []
    let signedIn = false
    let votesAvailable = true
    try {
      const db = deps.db()
      counts = await voteCounts(db)
      const userId = await deps.getUserId(request)
      signedIn = Boolean(userId)
      if (userId) mine = await myVotes(db, userId)
    } catch (e) {
      // The catalogue stays visible when the database or accounts are down.
      console.error('[api/shop] votes', e)
      votesAvailable = false
    }
    return Response.json(
      {
        styles: STYLES,
        humours: HUMOURS,
        packs: CATALOGUE.map((p) => ({ ...p, votes: counts[p.id] ?? 0, voted: mine.includes(p.id) })),
        signedIn,
        votesAvailable,
      },
      { headers: noStore }
    )
  }

  if (request.method === 'POST') {
    let body: { packId?: unknown; vote?: unknown }
    try {
      body = (await request.json()) as typeof body
    } catch {
      return Response.json({ error: 'Requête invalide' }, { status: 400, headers: noStore })
    }
    if (typeof body.packId !== 'string' || !findPack(body.packId) || typeof body.vote !== 'boolean') {
      return Response.json({ error: 'Pack inconnu' }, { status: 404, headers: noStore })
    }
    try {
      const userId = await deps.getUserId(request)
      if (!userId) return Response.json({ error: 'Connexion requise' }, { status: 401, headers: noStore })
      const db = deps.db()
      await setVote(db, userId, body.packId, body.vote)
      const counts = await voteCounts(db)
      return Response.json({ packId: body.packId, voted: body.vote, votes: counts[body.packId] ?? 0 }, { headers: noStore })
    } catch (e) {
      console.error('[api/shop] vote', e)
      return Response.json({ error: 'Vote indisponible' }, { status: 503, headers: noStore })
    }
  }

  return Response.json({ error: 'Méthode non autorisée' }, { status: 405, headers: { ...noStore, Allow: 'GET, POST' } })
}

export default {
  fetch(request: Request) {
    return handleShop(request)
  },
}

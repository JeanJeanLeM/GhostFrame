import { getUserId } from '../_lib/auth.js'
import { getPool } from '../_lib/db.js'
import { listOwnedPackIds } from '../_lib/purchases.js'

/** GET /api/me/packs: ids of the packs the signed-in player owns ({ packs: [] } when signed out). */
export default {
  async fetch(request: Request) {
    const headers = { 'Cache-Control': 'private, no-store' }
    try {
      const userId = await getUserId(request)
      if (!userId) return Response.json({ signedIn: false, packs: [] }, { headers })
      return Response.json({ signedIn: true, packs: await listOwnedPackIds(getPool(), userId) }, { headers })
    } catch (e) {
      console.error('[api/me/packs]', e)
      return Response.json({ error: 'Indisponible' }, { status: 503, headers })
    }
  },
}

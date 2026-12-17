import { getAuth } from './_lib/auth.js'
import { getPool, type Db } from './_lib/db.js'
import { hasPurchased } from './_lib/purchases.js'
import { listPacks, createPackCheckout, type Pack } from './_lib/shopify.js'

/**
 * POST /api/checkout { packId }: creates a Shopify cart for the signed-in player and returns its checkout URL.
 * 401 signed out, 404 unknown pack, 409 already owned, 502 Shopify error.
 */
export interface CheckoutDeps {
  getUser(request: Request): Promise<{ id: string; email: string } | null>
  db(): Db
  listPacks(): Promise<Pack[]>
  createCheckout(input: { variantId: string; email: string; userId: string }): Promise<string>
}

export const defaultCheckoutDeps: CheckoutDeps = {
  async getUser(request) {
    const session = await getAuth().api.getSession({ headers: request.headers })
    return session?.user ? { id: session.user.id, email: session.user.email } : null
  },
  db: () => getPool(),
  listPacks: () => listPacks(process.env),
  createCheckout: (input) => createPackCheckout(input, process.env),
}

const noStore = { 'Cache-Control': 'no-store' }

export async function handleCheckout(request: Request, deps: CheckoutDeps = defaultCheckoutDeps): Promise<Response> {
  if (request.method !== 'POST') {
    return Response.json({ error: 'Méthode non autorisée' }, { status: 405, headers: { ...noStore, Allow: 'POST' } })
  }
  let packId: unknown
  try {
    packId = ((await request.json()) as { packId?: unknown }).packId
  } catch {
    return Response.json({ error: 'Requête invalide' }, { status: 400, headers: noStore })
  }
  if (typeof packId !== 'string' || !/^[a-z0-9][a-z0-9-]{0,62}$/.test(packId)) {
    return Response.json({ error: 'Pack inconnu' }, { status: 404, headers: noStore })
  }
  try {
    const user = await deps.getUser(request)
    if (!user) return Response.json({ error: 'Connexion requise' }, { status: 401, headers: noStore })
    const pack = (await deps.listPacks()).find((p) => p.id === packId)
    if (!pack?.variantId) return Response.json({ error: 'Pack inconnu' }, { status: 404, headers: noStore })
    if (await hasPurchased(deps.db(), user.id, packId)) {
      return Response.json({ error: 'Pack déjà acheté' }, { status: 409, headers: noStore })
    }
    const checkoutUrl = await deps.createCheckout({ variantId: pack.variantId, email: user.email, userId: user.id })
    return Response.json({ checkoutUrl }, { headers: noStore })
  } catch (e) {
    console.error('[api/checkout]', e)
    return Response.json({ error: 'Paiement indisponible' }, { status: 502, headers: noStore })
  }
}

export default {
  fetch(request: Request) {
    return handleCheckout(request)
  },
}

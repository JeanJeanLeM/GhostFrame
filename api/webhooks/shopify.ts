import { createHmac, timingSafeEqual } from 'node:crypto'
import { getPool, type Db } from '../_lib/db.js'
import { recordPurchase, toCents } from '../_lib/purchases.js'
import { packIdForProduct, USER_ID_ATTRIBUTE } from '../_lib/shopify.js'

/**
 * POST /api/webhooks/shopify: Shopify "orders/paid" notifications.
 * Verified by HMAC-SHA256 of the raw body with SHOPIFY_WEBHOOK_SECRET (key shown in Shopify admin,
 * Settings > Notifications > Webhooks), and by the shop domain. Idempotent: one purchase per (order, pack).
 */
export function verifyShopifyHmac(rawBody: string, header: string | null, secret: string): boolean {
  if (!header || !secret) return false
  const expected = Buffer.from(createHmac('sha256', secret).update(rawBody, 'utf8').digest('base64'), 'utf8')
  const given = Buffer.from(header, 'utf8')
  return expected.length === given.length && timingSafeEqual(expected, given)
}

interface OrderPayload {
  id?: number | string
  financial_status?: string
  currency?: string
  note_attributes?: { name?: string; value?: string }[]
  line_items?: { product_id?: number | string | null; price?: string; quantity?: number }[]
}

export interface WebhookDeps {
  env: Record<string, string | undefined>
  db(): Db
  packIdForProduct(productId: string | number): Promise<string | null>
}

export const defaultWebhookDeps: WebhookDeps = {
  env: process.env,
  db: () => getPool(),
  packIdForProduct: (id) => packIdForProduct(id, process.env),
}

export async function handleShopifyWebhook(request: Request, deps: WebhookDeps = defaultWebhookDeps): Promise<Response> {
  if (request.method !== 'POST') return new Response('Method Not Allowed', { status: 405, headers: { Allow: 'POST' } })
  const raw = await request.text()
  if (!verifyShopifyHmac(raw, request.headers.get('x-shopify-hmac-sha256'), deps.env.SHOPIFY_WEBHOOK_SECRET ?? '')) {
    return new Response('Unauthorized', { status: 401 })
  }
  const shop = request.headers.get('x-shopify-shop-domain')
  if (!shop || shop !== deps.env.SHOPIFY_STORE_DOMAIN?.trim()) return new Response('Unknown shop', { status: 403 })
  const topic = request.headers.get('x-shopify-topic')
  if (topic !== 'orders/paid') return new Response(null, { status: 204 })

  let order: OrderPayload
  try {
    order = JSON.parse(raw) as OrderPayload
  } catch {
    return new Response('Bad Request', { status: 400 })
  }
  const userId = order.note_attributes?.find((a) => a.name === USER_ID_ATTRIBUTE)?.value?.trim()
  if (!order.id || !userId || order.financial_status !== 'paid') {
    // Not a game purchase (e.g. bought outside the game): acknowledge so Shopify stops retrying.
    console.warn('[webhooks/shopify] commande ignorée', { order: order.id, status: order.financial_status, hasUser: Boolean(userId) })
    return new Response(null, { status: 204 })
  }
  try {
    let recorded = 0
    for (const line of order.line_items ?? []) {
      if (!line.product_id) continue
      const packId = await deps.packIdForProduct(line.product_id)
      if (!packId) continue
      const created = await recordPurchase(deps.db(), {
        orderId: String(order.id),
        packId,
        userId,
        amountCents: toCents(line.price ?? '0'),
        currency: order.currency ?? 'EUR',
      })
      if (created) recorded++
    }
    console.log('[webhooks/shopify] commande traitée', { order: String(order.id), recorded })
    return new Response(null, { status: 200 })
  } catch (e) {
    // 500 makes Shopify retry later; the insert is idempotent.
    console.error('[webhooks/shopify]', e)
    return new Response('Error', { status: 500 })
  }
}

export default {
  fetch(request: Request) {
    return handleShopifyWebhook(request)
  },
}

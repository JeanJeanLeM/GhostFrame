// @vitest-environment node
import { describe, it, expect, vi } from 'vitest'
import { createHmac } from 'node:crypto'
import { readFileSync } from 'node:fs'
import type { Db } from '../../../api/_lib/db.js'
import { recordPurchase, hasPurchased, listOwnedPackIds, toCents, PURCHASE_TABLE_SQL } from '../../../api/_lib/purchases.js'
import { verifyShopifyHmac, handleShopifyWebhook, type WebhookDeps } from '../../../api/webhooks/shopify.js'
import { handleCheckout, type CheckoutDeps } from '../../../api/checkout.js'
import { createPackCheckout, packIdForProduct, USER_ID_ATTRIBUTE } from '../../../api/_lib/shopify.js'

/** In-memory stand-in for the purchase table, enforcing the (order_id, pack_id) key. */
function memoryDb() {
  const rows: { order_id: string; pack_id: string; user_id: string; status: string }[] = []
  const db: Db = {
    async query(text: string, values: unknown[] = []) {
      if (text.startsWith('insert into purchase')) {
        const [order_id, pack_id, user_id] = values as string[]
        if (rows.some((r) => r.order_id === order_id && r.pack_id === pack_id)) return { rows: [], rowCount: 0 }
        rows.push({ order_id, pack_id, user_id, status: 'paid' })
        return { rows: [], rowCount: 1 }
      }
      if (text.startsWith('select 1 from purchase')) {
        const [user_id, pack_id] = values as string[]
        const found = rows.filter((r) => r.user_id === user_id && r.pack_id === pack_id && r.status === 'paid')
        return { rows: found.map(() => ({})) as never[], rowCount: found.length }
      }
      if (text.startsWith('select distinct pack_id')) {
        const ids = [...new Set(rows.filter((r) => r.user_id === values[0]).map((r) => r.pack_id))].sort()
        return { rows: ids.map((pack_id) => ({ pack_id })) as never[], rowCount: ids.length }
      }
      throw new Error(`requête inattendue : ${text}`)
    },
  }
  return { db, rows }
}

describe('purchases', () => {
  it('records once per (order, pack) and answers ownership', async () => {
    const { db } = memoryDb()
    const p = { orderId: '1001', packId: 'pack-test', userId: 'u1', amountCents: 499, currency: 'EUR' }
    expect(await recordPurchase(db, p)).toBe(true)
    expect(await recordPurchase(db, p)).toBe(false)
    expect(await hasPurchased(db, 'u1', 'pack-test')).toBe(true)
    expect(await hasPurchased(db, 'u2', 'pack-test')).toBe(false)
    expect(await listOwnedPackIds(db, 'u1')).toEqual(['pack-test'])
  })

  it('converts Shopify amounts to cents', () => {
    expect(toCents('4.99')).toBe(499)
    expect(toCents('0.1')).toBe(10)
    expect(() => toCents('abc')).toThrow()
  })

  it('keeps the migration script SQL identical to the module SQL', () => {
    const script = readFileSync('scripts/migrate-auth.mjs', 'utf8')
    expect(script).toContain(PURCHASE_TABLE_SQL.trim())
  })
})

const secret = 'whsec_test'
const sign = (body: string, key = secret) => createHmac('sha256', key).update(body, 'utf8').digest('base64')

function order(overrides: Record<string, unknown> = {}) {
  return JSON.stringify({
    id: 5550001,
    financial_status: 'paid',
    currency: 'EUR',
    note_attributes: [{ name: USER_ID_ATTRIBUTE, value: 'u1' }],
    line_items: [{ product_id: 10749458481488, price: '4.99', quantity: 1 }],
    ...overrides,
  })
}

function webhook(body: string, headers: Record<string, string> = {}) {
  return new Request('https://ghostframe.test/api/webhooks/shopify', {
    method: 'POST',
    body,
    headers: {
      'x-shopify-hmac-sha256': sign(body),
      'x-shopify-shop-domain': 'ghost-frame.myshopify.com',
      'x-shopify-topic': 'orders/paid',
      ...headers,
    },
  })
}

describe('POST /api/webhooks/shopify', () => {
  const setup = () => {
    const mem = memoryDb()
    const deps: WebhookDeps = {
      env: { SHOPIFY_WEBHOOK_SECRET: secret, SHOPIFY_STORE_DOMAIN: 'ghost-frame.myshopify.com' },
      db: () => mem.db,
      packIdForProduct: vi.fn(async (id) => (String(id) === '10749458481488' ? 'pack-test' : null)),
    }
    return { mem, deps }
  }

  it('verifies the HMAC in constant time and rejects tampering', () => {
    const body = order()
    expect(verifyShopifyHmac(body, sign(body), secret)).toBe(true)
    expect(verifyShopifyHmac(body + ' ', sign(body), secret)).toBe(false)
    expect(verifyShopifyHmac(body, sign(body, 'other'), secret)).toBe(false)
    expect(verifyShopifyHmac(body, 'short', secret)).toBe(false)
    expect(verifyShopifyHmac(body, null, secret)).toBe(false)
    expect(verifyShopifyHmac(body, sign(body), '')).toBe(false)
  })

  it('records the purchase for the player, once even if replayed', async () => {
    const { mem, deps } = setup()
    expect((await handleShopifyWebhook(webhook(order()), deps)).status).toBe(200)
    expect((await handleShopifyWebhook(webhook(order()), deps)).status).toBe(200)
    expect(mem.rows).toEqual([{ order_id: '5550001', pack_id: 'pack-test', user_id: 'u1', status: 'paid' }])
  })

  it('rejects a bad signature (401) and another shop (403) without writing', async () => {
    const { mem, deps } = setup()
    const body = order()
    expect((await handleShopifyWebhook(webhook(body, { 'x-shopify-hmac-sha256': sign(body, 'nope') }), deps)).status).toBe(401)
    expect((await handleShopifyWebhook(webhook(body, { 'x-shopify-shop-domain': 'evil.myshopify.com' }), deps)).status).toBe(403)
    expect(mem.rows).toHaveLength(0)
  })

  it('acknowledges without writing: other topics, unpaid orders, orders without a player, non-pack products', async () => {
    const { mem, deps } = setup()
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect((await handleShopifyWebhook(webhook(order(), { 'x-shopify-topic': 'orders/create' }), deps)).status).toBe(204)
    expect((await handleShopifyWebhook(webhook(order({ financial_status: 'pending' })), deps)).status).toBe(204)
    expect((await handleShopifyWebhook(webhook(order({ note_attributes: [] })), deps)).status).toBe(204)
    expect((await handleShopifyWebhook(webhook(order({ line_items: [{ product_id: 1, price: '9.00' }] })), deps)).status).toBe(200)
    expect(mem.rows).toHaveLength(0)
  })

  it('answers 500 on a database error so that Shopify retries', async () => {
    const { deps } = setup()
    vi.spyOn(console, 'error').mockImplementation(() => {})
    deps.db = () => ({ query: async () => { throw new Error('down') } })
    expect((await handleShopifyWebhook(webhook(order()), deps)).status).toBe(500)
  })
})

describe('POST /api/checkout', () => {
  const pack = { id: 'pack-test', productId: 'p', variantId: 'gid://shopify/ProductVariant/1', title: 'Pack test', description: '', price: '4.99', currency: 'EUR', pairCount: 15, cover: null }
  const deps = (over: Partial<CheckoutDeps> = {}): CheckoutDeps => ({
    getUser: async () => ({ id: 'u1', email: 'a@b.fr' }),
    db: () => memoryDb().db,
    listPacks: async () => [pack],
    createCheckout: vi.fn(async () => 'https://ghost-frame.myshopify.com/cart/c/abc'),
    ...over,
  })
  const post = (body: unknown) => new Request('https://ghostframe.test/api/checkout', { method: 'POST', body: JSON.stringify(body) })

  it('creates a checkout for the player with their id and email', async () => {
    const d = deps()
    const res = await handleCheckout(post({ packId: 'pack-test' }), d)
    expect(res.status).toBe(200)
    expect((await res.json()).checkoutUrl).toBe('https://ghost-frame.myshopify.com/cart/c/abc')
    expect(d.createCheckout).toHaveBeenCalledWith({ variantId: pack.variantId, email: 'a@b.fr', userId: 'u1' })
  })

  it('answers 401 signed out, 404 unknown pack, 409 already owned, 405 for GET', async () => {
    expect((await handleCheckout(post({ packId: 'pack-test' }), deps({ getUser: async () => null }))).status).toBe(401)
    expect((await handleCheckout(post({ packId: 'nope' }), deps())).status).toBe(404)
    expect((await handleCheckout(post({ packId: '../x' }), deps())).status).toBe(404)
    const owned = memoryDb()
    await recordPurchase(owned.db, { orderId: '1', packId: 'pack-test', userId: 'u1', amountCents: 499, currency: 'EUR' })
    expect((await handleCheckout(post({ packId: 'pack-test' }), deps({ db: () => owned.db }))).status).toBe(409)
    expect((await handleCheckout(new Request('https://ghostframe.test/api/checkout'), deps())).status).toBe(405)
  })
})

describe('Shopify cart and product lookup', () => {
  const env = { SHOPIFY_STORE_DOMAIN: 'ghost-frame.myshopify.com', SHOPIFY_STOREFRONT_ACCESS_TOKEN: 't' }

  it('sends the player id as a cart attribute and returns the checkout URL', async () => {
    const f = vi.fn(async () => new Response(JSON.stringify({ data: { cartCreate: { cart: { id: 'c', checkoutUrl: 'https://x/checkout' }, userErrors: [] } } })))
    expect(await createPackCheckout({ variantId: 'v', email: 'a@b.fr', userId: 'u1' }, env, f as unknown as typeof fetch)).toBe('https://x/checkout')
    const input = JSON.parse((f.mock.calls[0] as unknown as [string, RequestInit])[1].body as string).variables.input
    expect(input.attributes).toEqual([{ key: USER_ID_ATTRIBUTE, value: 'u1' }])
    expect(input.buyerIdentity).toEqual({ email: 'a@b.fr', countryCode: 'FR' })
    expect(input.lines).toEqual([{ merchandiseId: 'v', quantity: 1 }])
  })

  it('throws on cart user errors', async () => {
    const f = async () => new Response(JSON.stringify({ data: { cartCreate: { cart: null, userErrors: [{ message: 'épuisé' }] } } }))
    await expect(createPackCheckout({ variantId: 'v', email: 'a@b.fr', userId: 'u1' }, env, f as typeof fetch)).rejects.toThrow('épuisé')
  })

  it('maps a numeric product id to its pack id', async () => {
    const f = vi.fn(async () => new Response(JSON.stringify({ data: { product: { packId: { value: 'pack-test' } } } })))
    expect(await packIdForProduct(10749458481488, env, f as unknown as typeof fetch)).toBe('pack-test')
    expect(JSON.parse((f.mock.calls[0] as unknown as [string, RequestInit])[1].body as string).variables.id).toBe('gid://shopify/Product/10749458481488')
    const none = async () => new Response(JSON.stringify({ data: { product: null } }))
    expect(await packIdForProduct(1, env, none as typeof fetch)).toBeNull()
  })
})

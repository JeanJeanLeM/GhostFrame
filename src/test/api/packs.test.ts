// @vitest-environment node
import { describe, it, expect, vi } from 'vitest'
import { listPacks, toPack, ShopifyConfigError, ShopifyRequestError } from '../../../api/_lib/shopify.js'
import { handlePacks } from '../../../api/packs/index.js'

const env = { SHOPIFY_STORE_DOMAIN: 'https://test-shop.myshopify.com/', SHOPIFY_STOREFRONT_ACCESS_TOKEN: 'tok' }

function product(overrides: Record<string, unknown> = {}) {
  return {
    id: 'gid://shopify/Product/1',
    title: 'Tapis rouge',
    description: 'Dix paires sur le tapis rouge.',
    availableForSale: true,
    featuredImage: { url: 'https://cdn.shopify.com/cover.webp', altText: 'Couverture' },
    variants: { nodes: [{ id: 'gid://shopify/ProductVariant/11' }] },
    priceRange: { minVariantPrice: { amount: '2.99', currencyCode: 'EUR' } },
    packId: { value: 'tapis-rouge' },
    pairCount: { value: '10' },
    ...overrides,
  }
}

function shopifyFetch(body: unknown, status = 200) {
  return vi.fn(async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch & ReturnType<typeof vi.fn>
}

const collection = (nodes: unknown[]) => ({ data: { collection: { products: { nodes } } } })

describe('toPack', () => {
  it('maps a Shopify product to a pack', () => {
    expect(toPack(product() as never)).toEqual({
      id: 'tapis-rouge',
      productId: 'gid://shopify/Product/1',
      variantId: 'gid://shopify/ProductVariant/11',
      title: 'Tapis rouge',
      description: 'Dix paires sur le tapis rouge.',
      price: '2.99',
      currency: 'EUR',
      pairCount: 10,
      cover: { url: 'https://cdn.shopify.com/cover.webp', alt: 'Couverture' },
    })
  })

  it('drops products without a valid pack id or not for sale', () => {
    expect(toPack(product({ packId: null }) as never)).toBeNull()
    expect(toPack(product({ packId: { value: '../secret' } }) as never)).toBeNull()
    expect(toPack(product({ availableForSale: false }) as never)).toBeNull()
  })

  it('tolerates a missing pair count and cover', () => {
    const pack = toPack(product({ pairCount: { value: 'abc' }, featuredImage: null }) as never)
    expect(pack?.pairCount).toBeNull()
    expect(pack?.cover).toBeNull()
  })
})

describe('listPacks', () => {
  it('queries the Storefront API with the token and keeps collection order', async () => {
    const f = shopifyFetch(collection([product(), product({ id: 'gid://shopify/Product/2', packId: { value: 'keynote' } })]))
    const packs = await listPacks(env, f)
    expect(packs.map((p) => p.id)).toEqual(['tapis-rouge', 'keynote'])
    const [url, init] = f.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('https://test-shop.myshopify.com/api/2026-10/graphql.json')
    expect((init.headers as Record<string, string>)['X-Shopify-Storefront-Access-Token']).toBe('tok')
    expect(JSON.parse(init.body as string).variables).toEqual({ handle: 'ghostframe-packs' })
  })

  it('returns an empty list when the collection does not exist', async () => {
    expect(await listPacks(env, shopifyFetch({ data: { collection: null } }))).toEqual([])
  })

  it('throws on missing configuration, HTTP errors and GraphQL errors', async () => {
    await expect(listPacks({}, shopifyFetch({}))).rejects.toBeInstanceOf(ShopifyConfigError)
    await expect(listPacks(env, shopifyFetch({}, 401))).rejects.toBeInstanceOf(ShopifyRequestError)
    await expect(listPacks(env, shopifyFetch({ errors: [{ message: 'boom' }] }))).rejects.toBeInstanceOf(ShopifyRequestError)
  })
})

describe('GET /api/packs', () => {
  const get = new Request('https://ghostframe.test/api/packs')

  it('returns the packs with a short CDN cache', async () => {
    const res = await handlePacks(get, env, shopifyFetch(collection([product()])))
    expect(res.status).toBe(200)
    expect(res.headers.get('Cache-Control')).toContain('s-maxage=300')
    const body = await res.json()
    expect(body.packs).toHaveLength(1)
    expect(body.packs[0]).toMatchObject({ id: 'tapis-rouge', price: '2.99', currency: 'EUR' })
  })

  it('answers 502 without caching when Shopify fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const res = await handlePacks(get, env, shopifyFetch({}, 500))
    expect(res.status).toBe(502)
    expect(res.headers.get('Cache-Control')).toBe('no-store')
  })

  it('answers 500 when the shop is not configured', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const res = await handlePacks(get, {}, shopifyFetch({}))
    expect(res.status).toBe(500)
  })

  it('rejects other methods', async () => {
    const res = await handlePacks(new Request('https://ghostframe.test/api/packs', { method: 'POST' }), env, shopifyFetch({}))
    expect(res.status).toBe(405)
  })
})

import { describe, it, expect, vi } from 'vitest'
import { isShopEnabled, fetchShopCatalogue, formatPrice, renderShopCatalogue, type ShopPack } from '../../../games/ghost-frame/shop'

const pack: ShopPack = {
  id: 'tapis-rouge',
  title: 'Tapis rouge',
  description: 'Quinze paires sur le tapis rouge.',
  price: '4.99',
  currency: 'EUR',
  pairCount: 15,
  cover: { url: 'https://cdn.shopify.com/cover.webp', alt: 'Couverture' },
}

describe('isShopEnabled', () => {
  it('is on only when VITE_SHOP_ENABLED is "1"', () => {
    expect(isShopEnabled({ VITE_SHOP_ENABLED: '1' })).toBe(true)
    expect(isShopEnabled({ VITE_SHOP_ENABLED: 'true' })).toBe(false)
    expect(isShopEnabled({})).toBe(false)
  })

  it('is off in the default test build', () => {
    expect(isShopEnabled()).toBe(false)
  })
})

describe('formatPrice', () => {
  it('formats euros the French way', () => {
    expect(formatPrice('4.99', 'EUR').replace(/\s/g, ' ')).toBe('4,99 €')
  })

  it('falls back to raw values', () => {
    expect(formatPrice('abc', 'EUR')).toBe('abc EUR')
    expect(formatPrice('4.99', 'NOPE')).toBe('4.99 NOPE')
  })
})

describe('fetchShopCatalogue', () => {
  it('returns the packs from /api/packs', async () => {
    const f = vi.fn(async () => new Response(JSON.stringify({ packs: [pack] }))) as unknown as typeof fetch
    expect(await fetchShopCatalogue(f)).toEqual({ ok: true, packs: [pack] })
    expect((f as unknown as ReturnType<typeof vi.fn>).mock.calls[0][0]).toBe('/api/packs')
  })

  it('never throws: HTTP errors, bad bodies and network errors give ok: false', async () => {
    expect(await fetchShopCatalogue((async () => new Response('', { status: 502 })) as typeof fetch)).toEqual({ ok: false })
    expect(await fetchShopCatalogue((async () => new Response('<html>')) as typeof fetch)).toEqual({ ok: false })
    expect(await fetchShopCatalogue((async () => { throw new TypeError('offline') }) as typeof fetch)).toEqual({ ok: false })
  })
})

describe('renderShopCatalogue', () => {
  it('lists packs with price, pair count and a disabled buy button', () => {
    const el = document.createElement('div')
    el.innerHTML = renderShopCatalogue({ ok: true, packs: [pack] })
    const item = el.querySelector('[data-shop-pack="tapis-rouge"]')!
    expect(item.textContent).toContain('Tapis rouge')
    expect(item.textContent).toContain('15 paires')
    expect(item.querySelector('[data-shop-price]')!.textContent!.replace(/\s/g, ' ')).toBe('4,99 €')
    expect(item.querySelector('button')!.hasAttribute('disabled')).toBe(true)
    expect(item.querySelector('img')!.getAttribute('src')).toBe(pack.cover!.url)
  })

  it('escapes text and refuses non-https covers', () => {
    const el = document.createElement('div')
    el.innerHTML = renderShopCatalogue({
      ok: true,
      packs: [{ ...pack, title: '<img src=x onerror=alert(1)>', cover: { url: 'javascript:alert(1)', alt: null } }],
    })
    expect(el.querySelector('img')).toBeNull()
    expect(el.textContent).toContain('<img src=x onerror=alert(1)>')
  })

  it('shows an empty state and an error state', () => {
    expect(renderShopCatalogue({ ok: true, packs: [] })).toContain('data-shop-empty')
    expect(renderShopCatalogue({ ok: false })).toContain('data-shop-error')
  })
})

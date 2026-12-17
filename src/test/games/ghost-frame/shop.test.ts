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

import { fetchShopAccount, requestMagicLink, renderShopAccount } from '../../../games/ghost-frame/shop'

describe('shop account', () => {
  it('reads the session email, and treats errors as signed out', async () => {
    const ok = (async () => new Response(JSON.stringify({ user: { email: 'a@b.fr' } }))) as typeof fetch
    expect(await fetchShopAccount(ok)).toEqual({ signedIn: true, email: 'a@b.fr' })
    expect(await fetchShopAccount((async () => new Response('null')) as typeof fetch)).toEqual({ signedIn: false })
    expect(await fetchShopAccount((async () => { throw new Error('offline') }) as typeof fetch)).toEqual({ signedIn: false })
  })

  it('requests a magic link that comes back to the shop', async () => {
    const f = vi.fn(async () => new Response('{}')) as unknown as typeof fetch
    expect(await requestMagicLink('  a@b.fr ', f)).toBe('sent')
    const [u, init] = (f as unknown as ReturnType<typeof vi.fn>).mock.calls[0] as [string, RequestInit]
    expect(u).toBe('/api/auth/sign-in/magic-link')
    expect(JSON.parse(init.body as string)).toMatchObject({ email: 'a@b.fr', callbackURL: '/?boutique=1' })
    expect(await requestMagicLink('pas-un-email', f)).toBe('invalid')
    expect(await requestMagicLink('a@b.fr', (async () => new Response('', { status: 500 })) as typeof fetch)).toBe('error')
  })

  it('renders the form or the signed-in state, escaping the email', () => {
    expect(renderShopAccount({ signedIn: false })).toContain('id="shop-sign-in"')
    expect(renderShopAccount({ signedIn: false }, 'sent')).toContain('data-shop-notice="sent"')
    const html = renderShopAccount({ signedIn: true, email: '<b>x</b>@y.fr' })
    expect(html).toContain('&lt;b&gt;')
    expect(html).toContain('shop-sign-out')
  })
})

import { fetchOwnedPacks, startCheckout } from '../../../games/ghost-frame/shop'

describe('shop purchases (client)', () => {
  const pack = { id: 'pack-test', title: 'Pack test', description: '', price: '4.99', currency: 'EUR', pairCount: 15, cover: null }

  it('shows Acheter disabled when signed out, active when signed in, Acheté when owned', () => {
    const el = document.createElement('div')
    el.innerHTML = renderShopCatalogue({ ok: true, packs: [pack] }, { signedIn: false, owned: new Set() })
    expect(el.querySelector('button')!.hasAttribute('disabled')).toBe(true)
    el.innerHTML = renderShopCatalogue({ ok: true, packs: [pack] }, { signedIn: true, owned: new Set() })
    expect(el.querySelector('[data-shop-buy="pack-test"]')).not.toBeNull()
    el.innerHTML = renderShopCatalogue({ ok: true, packs: [pack] }, { signedIn: true, owned: new Set(['pack-test']) })
    expect(el.querySelector('[data-shop-owned]')).not.toBeNull()
    expect(el.querySelector('[data-shop-buy]')).toBeNull()
  })

  it('reads owned packs and starts a checkout that only accepts https URLs', async () => {
    expect(await fetchOwnedPacks((async () => new Response(JSON.stringify({ packs: ['pack-test', 3] }))) as typeof fetch)).toEqual(new Set(['pack-test']))
    expect(await fetchOwnedPacks((async () => { throw new Error('x') }) as typeof fetch)).toEqual(new Set())
    const ok = (async () => new Response(JSON.stringify({ checkoutUrl: 'https://ghost-frame.myshopify.com/c' }))) as typeof fetch
    expect(await startCheckout('pack-test', ok)).toEqual({ ok: true, url: 'https://ghost-frame.myshopify.com/c' })
    const js = (async () => new Response(JSON.stringify({ checkoutUrl: 'javascript:alert(1)' }))) as typeof fetch
    expect(await startCheckout('pack-test', js)).toEqual({ ok: false, reason: 'error' })
    expect(await startCheckout('pack-test', (async () => new Response('', { status: 401 })) as typeof fetch)).toEqual({ ok: false, reason: 'signed-out' })
    expect(await startCheckout('pack-test', (async () => new Response('', { status: 409 })) as typeof fetch)).toEqual({ ok: false, reason: 'owned' })
  })
})

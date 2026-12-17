import { describe, it, expect, vi } from 'vitest'
import {
  isShopEnabled, fetchShop, sendVote, filterPacks, formatPrice, renderShopFilters, renderShopPacks,
  DEFAULT_FILTERS, type ShopData, type ShopPack,
} from '../../../games/ghost-frame/shop'

const pack = (over: Partial<ShopPack> = {}): ShopPack => ({
  id: 'paparazzi', title: 'Paparazzi', pitch: 'Des stars inventées.', example: 'Une star sur le tapis rouge.',
  pairCount: 15, price: 4.99, styles: ['photo'], humours: ['incongru'], status: 'soon',
  visual: { emoji: '📸', from: '#111111', to: '#b91c1c' }, votes: 3, voted: false, ...over,
})

const data = (packs: ShopPack[] = [pack()], over: Partial<ShopData> = {}): ShopData => ({
  styles: { photo: 'Photo réaliste', peinture: 'Peinture' },
  humours: { incongru: 'Situation incongrue', histoire: 'Histoire de France' },
  packs, signedIn: true, votesAvailable: true, ...over,
})

describe('isShopEnabled', () => {
  it('is on only when VITE_SHOP_ENABLED is "1"', () => {
    expect(isShopEnabled({ VITE_SHOP_ENABLED: '1' })).toBe(true)
    expect(isShopEnabled({ VITE_SHOP_ENABLED: 'true' })).toBe(false)
    expect(isShopEnabled({})).toBe(false)
  })
})

describe('filterPacks', () => {
  const packs = [
    pack({ id: 'a', title: 'Animaux', votes: 1, styles: ['photo'], humours: ['incongru'] }),
    pack({ id: 'h', title: 'Histoire', votes: 9, styles: ['peinture'], humours: ['histoire'] }),
    pack({ id: 'z', title: 'Zoo', votes: 1, styles: ['photo', 'peinture'], humours: ['histoire', 'incongru'] }),
  ]

  it('sorts by votes (ties by title) or alphabetically', () => {
    expect(filterPacks(packs, DEFAULT_FILTERS).map((p) => p.id)).toEqual(['h', 'a', 'z'])
    expect(filterPacks(packs, { ...DEFAULT_FILTERS, sort: 'title' }).map((p) => p.id)).toEqual(['a', 'h', 'z'])
  })

  it('combines the style and humour filters', () => {
    expect(filterPacks(packs, { ...DEFAULT_FILTERS, style: 'peinture' }).map((p) => p.id)).toEqual(['h', 'z'])
    expect(filterPacks(packs, { ...DEFAULT_FILTERS, style: 'photo', humour: 'histoire' }).map((p) => p.id)).toEqual(['z'])
    expect(filterPacks(packs, { ...DEFAULT_FILTERS, humour: 'politique' })).toEqual([])
  })
})

describe('shop rendering', () => {
  it('renders one card per pack with votes, tags, price and a Bientôt badge', () => {
    const el = document.createElement('div')
    el.innerHTML = renderShopPacks(data(), DEFAULT_FILTERS)
    const card = el.querySelector('[data-shop-pack="paparazzi"]')!
    expect(card.textContent).toContain('Paparazzi')
    expect(card.textContent).toContain('Bientôt')
    expect(card.textContent).toContain('Photo réaliste')
    expect(card.textContent).toContain('Situation incongrue')
    expect(card.textContent!.replace(/\s/g, ' ')).toContain('15 paires · 4,99 €')
    expect(card.querySelector('[data-shop-votes]')!.textContent).toBe('3')
    expect(card.querySelector('[data-shop-vote]')!.getAttribute('aria-pressed')).toBe('false')
  })

  it('marks my vote and disables voting when votes are unavailable', () => {
    const el = document.createElement('div')
    el.innerHTML = renderShopPacks(data([pack({ voted: true })], { votesAvailable: false }), DEFAULT_FILTERS)
    const button = el.querySelector('[data-shop-vote]')!
    expect(button.getAttribute('aria-pressed')).toBe('true')
    expect(button.hasAttribute('disabled')).toBe(true)
  })

  it('shows the filter chips with the active one pressed, and an empty state', () => {
    const el = document.createElement('div')
    el.innerHTML = renderShopFilters(data(), { ...DEFAULT_FILTERS, style: 'peinture' })
    expect(el.querySelector('[data-shop-filter="style"][data-value="peinture"]')!.getAttribute('aria-pressed')).toBe('true')
    expect(el.querySelector('[data-shop-filter="style"][data-value=""]')!.getAttribute('aria-pressed')).toBe('false')
    expect(renderShopPacks(data(), { ...DEFAULT_FILTERS, style: 'peinture' })).toContain('data-shop-empty')
  })

  it('escapes text and ignores unsafe colours and preview URLs', () => {
    const el = document.createElement('div')
    el.innerHTML = renderShopPacks(
      data([pack({ title: '<img src=x onerror=alert(1)>', visual: { emoji: '📸', from: 'red;background:url(x)', to: '#fff' }, previewImage: 'javascript:alert(1)' })]),
      DEFAULT_FILTERS
    )
    expect(el.querySelector('img')).toBeNull()
    expect(el.textContent).toContain('<img src=x onerror=alert(1)>')
    expect(el.innerHTML).not.toContain('url(x)')
  })

  it('formats prices in euros', () => {
    expect(formatPrice(4.99).replace(/\s/g, ' ')).toBe('4,99 €')
  })
})

describe('shop network', () => {
  it('loads the shop and never throws', async () => {
    const ok = (async () => new Response(JSON.stringify(data()))) as typeof fetch
    const loaded = await fetchShop(ok)
    expect('data' in loaded && loaded.data.packs[0].id).toBe('paparazzi')
    expect(await fetchShop((async () => new Response('', { status: 500 })) as typeof fetch)).toEqual({ ok: false })
    expect(await fetchShop((async () => { throw new Error('offline') }) as typeof fetch)).toEqual({ ok: false })
  })

  it('sends a vote and maps 401 to signed-out', async () => {
    const f = vi.fn(async () => new Response(JSON.stringify({ voted: true, votes: 4 })))
    expect(await sendVote('paparazzi', true, f as unknown as typeof fetch)).toEqual({ ok: true, voted: true, votes: 4 })
    expect(JSON.parse((f.mock.calls[0] as unknown as [string, RequestInit])[1].body as string)).toEqual({ packId: 'paparazzi', vote: true })
    expect(await sendVote('paparazzi', true, (async () => new Response('', { status: 401 })) as typeof fetch)).toEqual({ ok: false, reason: 'signed-out' })
    expect(await sendVote('paparazzi', true, (async () => { throw new Error('x') }) as typeof fetch)).toEqual({ ok: false, reason: 'error' })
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

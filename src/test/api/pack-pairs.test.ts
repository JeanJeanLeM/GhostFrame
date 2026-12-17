// @vitest-environment node
import { describe, it, expect, vi } from 'vitest'
import { parsePackManifest, loadSignedPack, SIGNED_URL_TTL_MS, type PackStore } from '../../../api/_lib/packStore.js'
import { handlePackPairs, packIdFromUrl, type PairsDeps } from '../../../api/packs/[id]/pairs.js'

const manifest = {
  pairs: [
    { id: 'paire-01', label: 'Le chat', images: ['P01A.webp', 'P01B.webp'] },
    { id: 'paire-03', images: ['P03A.webp', 'P03B.webp'] },
  ],
}

function fakeStore(raw: unknown = manifest): PackStore & { signGet: ReturnType<typeof vi.fn> } {
  return {
    readManifest: vi.fn(async () => raw),
    signGet: vi.fn(async (paths: string[]) => paths.map((p) => `https://signed.test/${p}?sig=x`)),
  }
}

const url = (id: string) => `https://ghostframe.test/api/packs/${id}/pairs`

describe('parsePackManifest', () => {
  it('keeps valid entries and drops malformed or path-traversing ones', () => {
    const entries = parsePackManifest({
      pairs: [
        ...manifest.pairs,
        { id: '../x', images: ['a.webp', 'b.webp'] },
        { id: 'p', images: ['../../secret', 'b.webp'] },
        { id: 'p', images: ['only-one.webp'] },
      ],
    })
    expect(entries.map((e) => e.id)).toEqual(['paire-01', 'paire-03'])
  })

  it('rejects a document without pairs', () => {
    expect(() => parsePackManifest({})).toThrow()
  })
})

describe('loadSignedPack', () => {
  it('signs both images of every pair under packs/<id>/ for about one hour', async () => {
    const store = fakeStore()
    const pack = await loadSignedPack('pack-test', store, 1_000)
    expect(pack).toEqual({
      packId: 'pack-test',
      expiresAt: 1_000 + SIGNED_URL_TTL_MS,
      pairs: [
        {
          id: 'paire-01',
          label: 'Le chat',
          images: [
            'https://signed.test/packs/pack-test/paire-01/P01A.webp?sig=x',
            'https://signed.test/packs/pack-test/paire-01/P01B.webp?sig=x',
          ],
        },
        {
          id: 'paire-03',
          images: [
            'https://signed.test/packs/pack-test/paire-03/P03A.webp?sig=x',
            'https://signed.test/packs/pack-test/paire-03/P03B.webp?sig=x',
          ],
        },
      ],
    })
    expect(store.signGet).toHaveBeenCalledTimes(1)
    expect(store.signGet.mock.calls[0][1]).toBe(1_000 + SIGNED_URL_TTL_MS)
  })

  it('returns null for an unknown pack or a bad id, without signing anything', async () => {
    const store = fakeStore(null)
    expect(await loadSignedPack('absent', store)).toBeNull()
    expect(await loadSignedPack('../etc', fakeStore())).toBeNull()
    expect(store.signGet).not.toHaveBeenCalled()
  })
})

describe('GET /api/packs/:id/pairs', () => {
  const deps = (over: Partial<PairsDeps> = {}): PairsDeps => ({
    getUserId: async () => 'user-1',
    hasPurchased: async () => true,
    store: fakeStore(),
    ...over,
  })

  it('extracts the pack id from the path', () => {
    expect(packIdFromUrl(url('pack-test'))).toBe('pack-test')
    expect(packIdFromUrl('https://ghostframe.test/api/packs')).toBeNull()
  })

  it('answers 401 without a session, without reading Blob', async () => {
    const store = fakeStore()
    const res = await handlePackPairs(new Request(url('pack-test')), deps({ getUserId: async () => null, store }))
    expect(res.status).toBe(401)
    expect(store.readManifest).not.toHaveBeenCalled()
  })

  it('answers 503 when the session cannot be checked', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const res = await handlePackPairs(new Request(url('pack-test')), deps({ getUserId: async () => { throw new Error('db down') } }))
    expect(res.status).toBe(503)
  })

  it('refuses a signed-in player while purchases do not exist (default deps)', async () => {
    const { defaultDeps } = await import('../../../api/packs/[id]/pairs.js')
    expect(await defaultDeps.hasPurchased('user-1', 'pack-test')).toBe(false)
  })

  it('answers 403 for a pack the player has not bought, without reading Blob', async () => {
    const store = fakeStore()
    const hasPurchased = vi.fn(async () => false)
    const res = await handlePackPairs(new Request(url('pack-test')), deps({ hasPurchased, store }))
    expect(res.status).toBe(403)
    expect(hasPurchased).toHaveBeenCalledWith('user-1', 'pack-test')
    expect(store.readManifest).not.toHaveBeenCalled()
  })

  it('returns signed pairs for an owned pack, never cached', async () => {
    const res = await handlePackPairs(new Request(url('pack-test')), deps())
    expect(res.status).toBe(200)
    expect(res.headers.get('Cache-Control')).toBe('private, no-store')
    const body = await res.json()
    expect(body.pairs).toHaveLength(2)
    expect(body.pairs[0].images[0]).toContain('packs/pack-test/paire-01/P01A.webp')
  })

  it('answers 404 for a bad id or a pack without content', async () => {
    expect((await handlePackPairs(new Request(url('Bad_Id')), deps())).status).toBe(404)
    expect((await handlePackPairs(new Request(url('absent')), deps({ store: fakeStore(null) }))).status).toBe(404)
  })

  it('answers 502 when storage fails, and 405 for other methods', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const broken: PackStore = { readManifest: async () => { throw new Error('down') }, signGet: async () => [] }
    expect((await handlePackPairs(new Request(url('pack-test')), deps({ store: broken }))).status).toBe(502)
    expect((await handlePackPairs(new Request(url('pack-test'), { method: 'POST' }), deps())).status).toBe(405)
  })
})

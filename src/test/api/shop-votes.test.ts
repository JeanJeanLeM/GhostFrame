// @vitest-environment node
import { describe, it, expect, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import type { Db } from '../../../api/_lib/db.js'
import { CATALOGUE, STYLES, HUMOURS } from '../../../api/_lib/catalogue.js'
import { VOTE_TABLE_SQL } from '../../../api/_lib/votes.js'
import { handleShop, type ShopDeps } from '../../../api/shop.js'

function memoryDb() {
  const votes = new Set<string>()
  const db: Db = {
    async query(text: string, values: unknown[] = []) {
      const [user, pack] = values as string[]
      if (text.startsWith('insert into pack_vote')) { votes.add(`${user}|${pack}`); return { rows: [], rowCount: 1 } }
      if (text.startsWith('delete from pack_vote')) { votes.delete(`${user}|${pack}`); return { rows: [], rowCount: 1 } }
      if (text.startsWith('select pack_id, count(*)')) {
        const counts: Record<string, number> = {}
        for (const v of votes) { const p = v.split('|')[1]; counts[p] = (counts[p] ?? 0) + 1 }
        return { rows: Object.entries(counts).map(([pack_id, n]) => ({ pack_id, votes: String(n) })) as never[], rowCount: 0 }
      }
      if (text.startsWith('select pack_id from pack_vote')) {
        return { rows: [...votes].filter((v) => v.startsWith(`${user}|`)).map((v) => ({ pack_id: v.split('|')[1] })) as never[], rowCount: 0 }
      }
      throw new Error(`requête inattendue : ${text}`)
    },
  }
  return db
}

const url = 'https://ghostframe.test/api/shop'
const post = (body: unknown) => new Request(url, { method: 'POST', body: JSON.stringify(body) })

describe('catalogue', () => {
  it('has unique ids, known styles and humours, and covers every filter', () => {
    const ids = CATALOGUE.map((p) => p.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const p of CATALOGUE) {
      expect(p.id).toMatch(/^[a-z0-9][a-z0-9-]*$/)
      expect(p.styles.every((s) => s in STYLES)).toBe(true)
      expect(p.humours.every((h) => h in HUMOURS)).toBe(true)
      expect(p.styles.length && p.humours.length).toBeTruthy()
    }
    for (const s of Object.keys(STYLES)) expect(CATALOGUE.some((p) => p.styles.includes(s as never))).toBe(true)
    for (const h of Object.keys(HUMOURS)) expect(CATALOGUE.some((p) => p.humours.includes(h as never))).toBe(true)
  })

  it('keeps the migration script SQL identical to the module SQL', () => {
    expect(readFileSync('scripts/migrate-auth.mjs', 'utf8')).toContain(VOTE_TABLE_SQL.trim())
  })
})

describe('/api/shop', () => {
  it('lists the catalogue with counts, and my votes when signed in', async () => {
    const db = memoryDb()
    const deps: ShopDeps = { getUserId: async () => 'u1', db: () => db }
    await handleShop(post({ packId: 'animaux', vote: true }), deps)
    await handleShop(post({ packId: 'animaux', vote: true }), { ...deps, getUserId: async () => 'u2' })
    const body = await (await handleShop(new Request(url), deps)).json()
    const animaux = body.packs.find((p: { id: string }) => p.id === 'animaux')
    expect(animaux).toMatchObject({ votes: 2, voted: true })
    expect(body.packs.find((p: { id: string }) => p.id === 'contes')).toMatchObject({ votes: 0, voted: false })
    expect(body.signedIn).toBe(true)
    expect(body.styles).toEqual(STYLES)
  })

  it('votes once per account, and removing is idempotent', async () => {
    const db = memoryDb()
    const deps: ShopDeps = { getUserId: async () => 'u1', db: () => db }
    expect(await (await handleShop(post({ packId: 'contes', vote: true }), deps)).json()).toMatchObject({ voted: true, votes: 1 })
    expect(await (await handleShop(post({ packId: 'contes', vote: true }), deps)).json()).toMatchObject({ votes: 1 })
    expect(await (await handleShop(post({ packId: 'contes', vote: false }), deps)).json()).toMatchObject({ voted: false, votes: 0 })
    expect(await (await handleShop(post({ packId: 'contes', vote: false }), deps)).json()).toMatchObject({ votes: 0 })
  })

  it('refuses votes signed out (401), for unknown packs (404) or malformed bodies (404/400)', async () => {
    const deps: ShopDeps = { getUserId: async () => null, db: () => memoryDb() }
    expect((await handleShop(post({ packId: 'contes', vote: true }), deps)).status).toBe(401)
    expect((await handleShop(post({ packId: 'nope', vote: true }), { ...deps, getUserId: async () => 'u1' })).status).toBe(404)
    expect((await handleShop(post({ packId: 'contes', vote: 'yes' }), deps)).status).toBe(404)
    expect((await handleShop(new Request(url, { method: 'POST', body: '{' }), deps)).status).toBe(400)
    expect((await handleShop(new Request(url, { method: 'PUT' }), deps)).status).toBe(405)
  })

  it('still shows the catalogue when the database is down', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const deps: ShopDeps = { getUserId: async () => 'u1', db: () => ({ query: async () => { throw new Error('down') } }) }
    const res = await handleShop(new Request(url), deps)
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.packs).toHaveLength(CATALOGUE.length)
    expect(body.votesAvailable).toBe(false)
    expect((await handleShop(post({ packId: 'contes', vote: true }), deps)).status).toBe(503)
  })
})

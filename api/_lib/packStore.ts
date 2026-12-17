/**
 * Paid pack content in the private Blob store.
 *
 * Layout (same manifest format as public/playing-pairs/pairs.json):
 *   packs/<pack_id>/pairs.json            { "pairs": [{ "id", "label"?, "images": [a, b] }] }
 *   packs/<pack_id>/<pair_id>/<image>     WebP images
 * Nothing here is public: images leave the store only as short-lived presigned URLs.
 */
import { get, issueSignedToken, presignUrl } from '@vercel/blob'

export const PACK_ID_PATTERN = /^[a-z0-9][a-z0-9-]{0,62}$/
/** Lifetime of the image URLs handed to a buyer. */
export const SIGNED_URL_TTL_MS = 60 * 60 * 1000

export interface PackManifestEntry {
  id: string
  label?: string
  images: [string, string]
}

export interface SignedPair {
  id: string
  label?: string
  images: [string, string]
}

export interface SignedPack {
  packId: string
  expiresAt: number
  pairs: SignedPair[]
}

const SEGMENT = /^[A-Za-z0-9][A-Za-z0-9._-]*$/

/** Keeps only well-formed entries: two images, file and pair names without path tricks. */
export function parsePackManifest(raw: unknown): PackManifestEntry[] {
  const pairs = (raw as { pairs?: unknown })?.pairs
  if (!Array.isArray(pairs)) throw new Error('Manifeste de pack invalide')
  return pairs.flatMap((p): PackManifestEntry[] => {
    const entry = p as { id?: unknown; label?: unknown; images?: unknown }
    if (typeof entry.id !== 'string' || !SEGMENT.test(entry.id) || entry.id.includes('..')) return []
    if (!Array.isArray(entry.images) || entry.images.length !== 2) return []
    const [a, b] = entry.images
    if (typeof a !== 'string' || typeof b !== 'string') return []
    if (![a, b].every((f) => SEGMENT.test(f) && !f.includes('..'))) return []
    return [{ id: entry.id, ...(typeof entry.label === 'string' ? { label: entry.label } : {}), images: [a, b] }]
  })
}

export const manifestPath = (packId: string) => `packs/${packId}/pairs.json`
export const imagePath = (packId: string, pairId: string, file: string) => `packs/${packId}/${pairId}/${file}`

/** Storage operations, injectable for tests. */
export interface PackStore {
  readManifest(packId: string): Promise<unknown | null>
  signGet(pathnames: string[], validUntil: number): Promise<string[]>
}

export const blobPackStore: PackStore = {
  async readManifest(packId) {
    const result = await get(manifestPath(packId), { access: 'private' })
    if (!result || result.statusCode !== 200) return null
    return JSON.parse(await new Response(result.stream).text())
  },
  async signGet(pathnames, validUntil) {
    // One read-only delegation per request; the signing key never leaves the function.
    const token = await issueSignedToken({ operations: ['get'], validUntil })
    return Promise.all(
      pathnames.map(async (pathname) => {
        const { presignedUrl } = await presignUrl(token, { operation: 'get', pathname, access: 'private', validUntil })
        return presignedUrl
      })
    )
  },
}

/** Reads a pack manifest and returns it with presigned image URLs. Null when the pack has no content. */
export async function loadSignedPack(packId: string, store: PackStore = blobPackStore, now = Date.now()): Promise<SignedPack | null> {
  if (!PACK_ID_PATTERN.test(packId)) return null
  const raw = await store.readManifest(packId)
  if (raw === null) return null
  const entries = parsePackManifest(raw)
  const expiresAt = now + SIGNED_URL_TTL_MS
  const paths = entries.flatMap((e) => e.images.map((f) => imagePath(packId, e.id, f)))
  const urls = await store.signGet(paths, expiresAt)
  return {
    packId,
    expiresAt,
    pairs: entries.map((e, i) => ({
      id: e.id,
      ...(e.label ? { label: e.label } : {}),
      images: [urls[2 * i], urls[2 * i + 1]],
    })),
  }
}

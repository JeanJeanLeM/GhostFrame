#!/usr/bin/env node
/**
 * Uploads one pack to the private Blob store.
 *
 *   BLOB_READ_WRITE_TOKEN=... node scripts/upload-pack.mjs <pack-id> <folder>
 *   BLOB_READ_WRITE_TOKEN=... node scripts/upload-pack.mjs <pack-id> --from-public <pair-id,pair-id,...>
 *
 * <folder> holds pairs.json (same format as public/playing-pairs/pairs.json) and one sub-folder per pair.
 * --from-public builds a test pack from free pairs already in public/playing-pairs (never sold).
 * Everything is written with access "private"; existing files at the same path are replaced.
 * Add --dry-run to list what would be uploaded without sending anything.
 */
import { readFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { put } from '@vercel/blob'

const PACK_ID = /^[a-z0-9][a-z0-9-]{0,62}$/
const SEGMENT = /^[A-Za-z0-9][A-Za-z0-9._-]*$/

const args = process.argv.slice(2)
const dryRun = args.includes('--dry-run')
const rest = args.filter((a) => a !== '--dry-run')
const [packId, source, list] = rest

if (!packId || !PACK_ID.test(packId) || !source) {
  console.error('Usage: node scripts/upload-pack.mjs <pack-id> <folder> | --from-public <ids> [--dry-run]')
  process.exit(1)
}
if (!dryRun && !process.env.BLOB_READ_WRITE_TOKEN) {
  console.error('BLOB_READ_WRITE_TOKEN manquant')
  process.exit(1)
}

let folder
let pairs
if (source === '--from-public') {
  folder = resolve('public/playing-pairs')
  const wanted = (list ?? '').split(',').filter(Boolean)
  const all = JSON.parse(await readFile(join(folder, 'pairs.json'), 'utf8')).pairs
  pairs = wanted.map((id) => {
    const found = all.find((p) => p.id === id)
    if (!found) throw new Error(`Paire inconnue : ${id}`)
    return found
  })
} else {
  folder = resolve(source)
  pairs = JSON.parse(await readFile(join(folder, 'pairs.json'), 'utf8')).pairs
}

for (const p of pairs) {
  if (!SEGMENT.test(p.id) || !Array.isArray(p.images) || p.images.length !== 2 || !p.images.every((f) => SEGMENT.test(f))) {
    throw new Error(`Entrée invalide : ${JSON.stringify(p)}`)
  }
}

const upload = async (pathname, body, contentType) => {
  if (dryRun) return console.log(`[dry-run] ${pathname} (${body.length} octets)`)
  await put(pathname, body, { access: 'private', contentType, allowOverwrite: true, addRandomSuffix: false })
  console.log(`ok ${pathname}`)
}

for (const p of pairs) {
  for (const file of p.images) {
    await upload(`packs/${packId}/${p.id}/${file}`, await readFile(join(folder, p.id, file)), 'image/webp')
  }
}
const manifest = { pairs: pairs.map(({ id, label, images }) => ({ id, ...(label ? { label } : {}), images })) }
await upload(`packs/${packId}/pairs.json`, Buffer.from(JSON.stringify(manifest, null, 2)), 'application/json')
console.log(`${pairs.length} paires ${dryRun ? 'prêtes' : 'envoyées'} pour packs/${packId}/`)

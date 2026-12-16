import { ImagePair } from './game.state'

/** Played catalogue: the 32 portrait pairs of the Figma "Playing pairs" frame. */
export const PAIRS_THEME = 'playing-pairs'
const PAIRS_ROOT = '/playing-pairs'
const PAIRS_MANIFEST = `${PAIRS_ROOT}/pairs.json`

export interface PairManifestEntry {
  id: string
  images: string[]
  /** Short label, e.g. "Le chat". */
  label?: string
}

interface PairsManifest {
  pairs: PairManifestEntry[]
}

/**
 * Loads the played pairs, in manifest order. Entries without exactly two images are skipped.
 * Returns an empty list when the manifest is missing or invalid.
 */
export async function fetchPairs(): Promise<PairManifestEntry[]> {
  try {
    const res = await fetch(PAIRS_MANIFEST)
    if (!res.ok) {
      console.warn('[Images] Manifeste introuvable:', res.status, PAIRS_MANIFEST)
      return []
    }
    const text = await res.text()
    if (text.trimStart().startsWith('<')) {
      console.warn('[Images] HTML reçu au lieu du manifeste JSON:', PAIRS_MANIFEST)
      return []
    }
    const data = JSON.parse(text) as PairsManifest
    return (data?.pairs ?? []).filter((p) => Array.isArray(p.images) && p.images.length === 2)
  } catch (e) {
    console.warn('[Images] Erreur de chargement du manifeste:', PAIRS_MANIFEST, e)
    return []
  }
}

/**
 * Builds the image pair for one manifest entry. Which image goes to the Experts
 * (civil) and which to the Novices (impostor) is drawn at random.
 */
export function toImagePair(entry: PairManifestEntry, random: () => number = Math.random): ImagePair {
  const base = `${PAIRS_ROOT}/${entry.id}`
  const [imgA, imgB] = entry.images
  const swap = random() < 0.5
  return {
    id: entry.id,
    civil: `${base}/${swap ? imgB : imgA}`,
    impostor: `${base}/${swap ? imgA : imgB}`,
    ...(entry.label ? { label: entry.label } : {}),
  }
}

/**
 * One pair per round, starting after the pairs the group has already played.
 * With N games played the first N pairs are skipped; the list wraps past the last pair.
 */
export function pickPairsFromGamesPlayed(
  pairs: PairManifestEntry[],
  gamesPlayed: number,
  rounds: number,
  random: () => number = Math.random
): ImagePair[] {
  if (pairs.length === 0) return []
  const start = Math.max(0, Math.floor(gamesPlayed || 0))
  const total = Math.max(1, rounds)
  return Array.from({ length: total }, (_, i) => toImagePair(pairs[(start + i) % pairs.length], random))
}

export async function getImagePairsFromGamesPlayed(gamesPlayed: number, rounds: number): Promise<ImagePair[]> {
  return pickPairsFromGamesPlayed(await fetchPairs(), gamesPlayed, rounds)
}

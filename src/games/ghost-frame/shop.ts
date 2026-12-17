import { escapeHtml } from './escapeHtml'

/** One pack as returned by GET /api/packs. */
export interface ShopPack {
  id: string
  title: string
  description: string
  price: string
  currency: string
  pairCount: number | null
  cover: { url: string; alt: string | null } | null
}

export type ShopCatalogue = { ok: true; packs: ShopPack[] } | { ok: false }

/** The shop stays hidden unless the build sets VITE_SHOP_ENABLED=1 (Preview only for now). */
export function isShopEnabled(env: Record<string, unknown> = import.meta.env): boolean {
  return env.VITE_SHOP_ENABLED === '1'
}

/** Loads the catalogue. Never throws: offline or server errors give { ok: false }. */
export async function fetchShopCatalogue(fetchImpl: typeof fetch = fetch): Promise<ShopCatalogue> {
  try {
    const res = await fetchImpl('/api/packs', { headers: { Accept: 'application/json' } })
    if (!res.ok) return { ok: false }
    const body = (await res.json()) as { packs?: unknown }
    if (!Array.isArray(body.packs)) return { ok: false }
    return { ok: true, packs: body.packs as ShopPack[] }
  } catch {
    return { ok: false }
  }
}

/** "4.99" + "EUR" → "4,99 €". Falls back to the raw values if the currency is unknown. */
export function formatPrice(amount: string, currency: string): string {
  const value = Number(amount)
  if (!Number.isFinite(value)) return `${amount} ${currency}`.trim()
  try {
    return new Intl.NumberFormat('fr-FR', { style: 'currency', currency }).format(value)
  } catch {
    return `${amount} ${currency}`.trim()
  }
}

function coverHtml(pack: ShopPack): string {
  const url = pack.cover?.url ?? ''
  if (!/^https:\/\//.test(url)) {
    return '<div class="w-20 h-28 flex-shrink-0 rounded-lg bg-beige-300" aria-hidden="true"></div>'
  }
  return `<img src="${escapeHtml(url)}" alt="${escapeHtml(pack.cover?.alt ?? '')}" class="w-20 h-28 flex-shrink-0 rounded-lg object-cover" loading="lazy" />`
}

/** Body of the shop overlay for a loaded catalogue. Buying is not open yet. */
export function renderShopCatalogue(catalogue: ShopCatalogue): string {
  if (!catalogue.ok) {
    return `<p data-shop-error class="text-beige-800 text-sm text-center py-6">La boutique est indisponible pour le moment. Le jeu reste jouable avec toutes ses paires gratuites.</p>`
  }
  if (catalogue.packs.length === 0) {
    return `<p data-shop-empty class="text-beige-800 text-sm text-center py-6">Aucun pack pour l'instant. Revenez bientôt !</p>`
  }
  const items = catalogue.packs
    .map((pack) => {
      const pairs = pack.pairCount ? `${pack.pairCount} paires` : ''
      return `
        <li data-shop-pack="${escapeHtml(pack.id)}" class="flex gap-3 bg-beige-100/80 rounded-xl p-3 border border-beige-400 text-left">
          ${coverHtml(pack)}
          <div class="flex flex-col min-w-0 flex-1">
            <h3 class="font-bold text-beige-900">${escapeHtml(pack.title)}</h3>
            ${pairs ? `<p class="text-xs text-beige-700 mb-1">${escapeHtml(pairs)}</p>` : ''}
            <p class="text-sm text-beige-800 line-clamp-3 mb-2">${escapeHtml(pack.description)}</p>
            <div class="mt-auto flex items-center justify-between gap-2">
              <span data-shop-price class="font-semibold text-beige-900">${escapeHtml(formatPrice(pack.price, pack.currency))}</span>
              <button type="button" disabled class="py-2 px-3 rounded-lg bg-beige-400 text-beige-800 text-sm font-semibold cursor-not-allowed" title="Bientôt disponible">
                Bientôt
              </button>
            </div>
          </div>
        </li>`
    })
    .join('')
  return `<ul class="flex flex-col gap-3">${items}</ul>`
}

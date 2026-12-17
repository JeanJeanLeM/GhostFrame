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

function buyButtonHtml(pack: ShopPack, view: ShopViewState): string {
  if (view.owned.has(pack.id)) {
    return `<span data-shop-owned class="py-2 px-3 rounded-lg bg-green-100 text-green-900 text-sm font-semibold">Acheté ✓</span>`
  }
  if (!view.signedIn) {
    return `<button type="button" disabled class="py-2 px-3 rounded-lg bg-beige-400 text-beige-800 text-sm font-semibold cursor-not-allowed" title="Connectez-vous pour acheter">Acheter</button>`
  }
  return `<button type="button" data-shop-buy="${escapeHtml(pack.id)}" class="py-2 px-3 rounded-lg bg-[#2E6BB0] hover:bg-[#255a96] text-white text-sm font-semibold">Acheter</button>`
}

function coverHtml(pack: ShopPack): string {
  const url = pack.cover?.url ?? ''
  if (!/^https:\/\//.test(url)) {
    return '<div class="w-20 h-28 flex-shrink-0 rounded-lg bg-beige-300" aria-hidden="true"></div>'
  }
  return `<img src="${escapeHtml(url)}" alt="${escapeHtml(pack.cover?.alt ?? '')}" class="w-20 h-28 flex-shrink-0 rounded-lg object-cover" loading="lazy" />`
}

export interface ShopViewState {
  signedIn: boolean
  owned: ReadonlySet<string>
}

/** Body of the shop overlay. Buying needs an account; owned packs show as bought. */
export function renderShopCatalogue(catalogue: ShopCatalogue, view: ShopViewState = { signedIn: false, owned: new Set() }): string {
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
${buyButtonHtml(pack, view)}
            </div>
          </div>
        </li>`
    })
    .join('')
  return `<ul class="flex flex-col gap-3">${items}</ul>`
}

// --- Player account (Better Auth, magic link) ---

export type ShopAccount = { signedIn: true; email: string } | { signedIn: false }

/** Current session from /api/auth/get-session. Errors count as signed out. */
export async function fetchShopAccount(fetchImpl: typeof fetch = fetch): Promise<ShopAccount> {
  try {
    const res = await fetchImpl('/api/auth/get-session', { credentials: 'same-origin', headers: { Accept: 'application/json' } })
    if (!res.ok) return { signedIn: false }
    const body = (await res.json()) as { user?: { email?: unknown } } | null
    const email = body?.user?.email
    return typeof email === 'string' && email ? { signedIn: true, email } : { signedIn: false }
  } catch {
    return { signedIn: false }
  }
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** Asks for a magic link. The link brings the player back to the home screen with the shop open. */
export async function requestMagicLink(email: string, fetchImpl: typeof fetch = fetch): Promise<'sent' | 'invalid' | 'error'> {
  const clean = email.trim()
  if (!EMAIL_PATTERN.test(clean)) return 'invalid'
  try {
    const res = await fetchImpl('/api/auth/sign-in/magic-link', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: clean, callbackURL: '/?boutique=1', errorCallbackURL: '/?boutique=1&connexion=erreur' }),
    })
    return res.ok ? 'sent' : 'error'
  } catch {
    return 'error'
  }
}

export async function signOut(fetchImpl: typeof fetch = fetch): Promise<void> {
  try {
    await fetchImpl('/api/auth/sign-out', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: '{}' })
  } catch {
    // Offline: the cookie stays; the next attempt will sign out.
  }
}

/** Account block at the top of the shop overlay. */
export function renderShopAccount(account: ShopAccount, notice: '' | 'sent' | 'invalid' | 'error' | 'link-error' = ''): string {
  if (account.signedIn) {
    return `
      <div data-shop-account="in" class="flex items-center justify-between gap-2 text-xs text-beige-800 bg-beige-100/80 rounded-lg px-3 py-2 border border-beige-400">
        <span class="truncate">Connecté : <strong>${escapeHtml(account.email)}</strong></span>
        <button type="button" id="shop-sign-out" class="underline flex-shrink-0">Se déconnecter</button>
      </div>`
  }
  const messages: Record<string, string> = {
    sent: 'Lien envoyé ! Ouvrez l\u2019e-mail sur ce téléphone pour vous connecter.',
    invalid: 'Adresse e-mail invalide.',
    error: 'Envoi impossible pour le moment. Réessayez plus tard.',
    'link-error': 'Ce lien de connexion n\u2019est plus valable. Demandez-en un nouveau.',
  }
  const message = notice ? `<p data-shop-notice="${notice}" class="text-xs mt-2 ${notice === 'sent' ? 'text-green-800' : 'text-red-800'}">${messages[notice]}</p>` : ''
  return `
    <form data-shop-account="out" id="shop-sign-in" class="bg-beige-100/80 rounded-lg px-3 py-2 border border-beige-400" novalidate>
      <label for="shop-email" class="block text-xs text-beige-800 mb-1">Connectez-vous pour retrouver vos packs sur tous vos appareils (sans mot de passe) :</label>
      <div class="flex gap-2">
        <input id="shop-email" name="email" type="email" autocomplete="email" required placeholder="vous@exemple.fr" class="flex-1 min-w-0 rounded-lg border border-beige-400 px-2 py-1.5 text-sm" />
        <button type="submit" class="py-1.5 px-3 rounded-lg bg-[#2E6BB0] text-white text-sm font-semibold flex-shrink-0">Recevoir un lien</button>
      </div>
      ${message}
    </form>`
}

// --- Purchases ---

/** Ids of the packs the signed-in player owns. Errors give an empty list. */
export async function fetchOwnedPacks(fetchImpl: typeof fetch = fetch): Promise<Set<string>> {
  try {
    const res = await fetchImpl('/api/me/packs', { credentials: 'same-origin', headers: { Accept: 'application/json' } })
    if (!res.ok) return new Set()
    const body = (await res.json()) as { packs?: unknown }
    return new Set(Array.isArray(body.packs) ? body.packs.filter((p): p is string => typeof p === 'string') : [])
  } catch {
    return new Set()
  }
}

export type CheckoutResult = { ok: true; url: string } | { ok: false; reason: 'signed-out' | 'owned' | 'error' }

/** Asks the server for a Shopify checkout URL for one pack. Only Shopify checkout URLs are accepted. */
export async function startCheckout(packId: string, fetchImpl: typeof fetch = fetch): Promise<CheckoutResult> {
  try {
    const res = await fetchImpl('/api/checkout', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ packId }),
    })
    if (res.status === 401) return { ok: false, reason: 'signed-out' }
    if (res.status === 409) return { ok: false, reason: 'owned' }
    if (!res.ok) return { ok: false, reason: 'error' }
    const url = ((await res.json()) as { checkoutUrl?: unknown }).checkoutUrl
    return typeof url === 'string' && /^https:\/\//.test(url) ? { ok: true, url } : { ok: false, reason: 'error' }
  } catch {
    return { ok: false, reason: 'error' }
  }
}

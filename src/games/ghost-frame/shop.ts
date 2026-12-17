import { escapeHtml } from './escapeHtml'

// --- Explore: catalogue, filters, votes (no payment yet) ---

export interface ShopPack {
  id: string
  title: string
  pitch: string
  example: string
  pairCount: number
  price: number
  styles: string[]
  humours: string[]
  status: 'soon' | 'available'
  visual: { emoji: string; from: string; to: string }
  previewImage?: string
  votes: number
  voted: boolean
}

export interface ShopData {
  styles: Record<string, string>
  humours: Record<string, string>
  packs: ShopPack[]
  signedIn: boolean
  votesAvailable: boolean
}

export type ShopLoad = { ok: true; data: ShopData } | { ok: false }

/** The shop stays hidden unless the build sets VITE_SHOP_ENABLED=1 (Preview only for now). */
export function isShopEnabled(env: Record<string, unknown> = import.meta.env): boolean {
  return env.VITE_SHOP_ENABLED === '1'
}

/** Loads catalogue + votes from /api/shop. Never throws. */
export async function fetchShop(fetchImpl: typeof fetch = fetch): Promise<ShopLoad> {
  try {
    const res = await fetchImpl('/api/shop', { credentials: 'same-origin', headers: { Accept: 'application/json' } })
    if (!res.ok) return { ok: false }
    const data = (await res.json()) as ShopData
    if (!Array.isArray(data?.packs)) return { ok: false }
    return { ok: true, data }
  } catch {
    return { ok: false }
  }
}

export type VoteResult = { ok: true; voted: boolean; votes: number } | { ok: false; reason: 'signed-out' | 'error' }

export async function sendVote(packId: string, vote: boolean, fetchImpl: typeof fetch = fetch): Promise<VoteResult> {
  try {
    const res = await fetchImpl('/api/shop', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ packId, vote }),
    })
    if (res.status === 401) return { ok: false, reason: 'signed-out' }
    if (!res.ok) return { ok: false, reason: 'error' }
    const body = (await res.json()) as { voted?: unknown; votes?: unknown }
    return { ok: true, voted: Boolean(body.voted), votes: Number(body.votes) || 0 }
  } catch {
    return { ok: false, reason: 'error' }
  }
}

export interface ShopFilters {
  style: string | null
  humour: string | null
  sort: 'votes' | 'title'
}

export const DEFAULT_FILTERS: ShopFilters = { style: null, humour: null, sort: 'votes' }

/** Applies the style and humour filters, then sorts (most wanted first by default). */
export function filterPacks(packs: ShopPack[], f: ShopFilters): ShopPack[] {
  const list = packs.filter((p) => (!f.style || p.styles.includes(f.style)) && (!f.humour || p.humours.includes(f.humour)))
  return [...list].sort((a, b) =>
    f.sort === 'title' ? a.title.localeCompare(b.title, 'fr') : b.votes - a.votes || a.title.localeCompare(b.title, 'fr')
  )
}

export function formatPrice(price: number): string {
  return new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(price)
}

const COLOR = /^#[0-9a-fA-F]{3,8}$/

function previewHtml(pack: ShopPack): string {
  if (pack.previewImage && /^(https:\/\/|\/)/.test(pack.previewImage)) {
    return `<img src="${escapeHtml(pack.previewImage)}" alt="Aperçu du pack ${escapeHtml(pack.title)}" class="w-full h-full object-cover" loading="lazy" />`
  }
  const from = COLOR.test(pack.visual.from) ? pack.visual.from : '#6b7280'
  const to = COLOR.test(pack.visual.to) ? pack.visual.to : '#9ca3af'
  return `<div class="w-full h-full flex items-center justify-center text-5xl" style="background:linear-gradient(135deg, ${from}, ${to})" aria-hidden="true">${escapeHtml(pack.visual.emoji)}</div>`
}

function chip(group: 'style' | 'humour' | 'sort', value: string, label: string, active: boolean): string {
  return `<button type="button" data-shop-filter="${group}" data-value="${escapeHtml(value)}" aria-pressed="${active}" class="px-3 py-1 rounded-full text-xs font-semibold border whitespace-nowrap transition-colors ${active ? 'bg-[#2E6BB0] border-[#2E6BB0] text-white' : 'bg-white/70 border-beige-400 text-beige-800'}">${escapeHtml(label)}</button>`
}

export function renderShopFilters(data: ShopData, f: ShopFilters): string {
  const styles = [chip('style', '', 'Tous les styles', !f.style), ...Object.entries(data.styles).map(([id, label]) => chip('style', id, label, f.style === id))]
  const humours = [chip('humour', '', 'Tous les humours', !f.humour), ...Object.entries(data.humours).map(([id, label]) => chip('humour', id, label, f.humour === id))]
  return `
    <div class="flex flex-col gap-2 mb-3" data-shop-filters>
      <div class="flex gap-1.5 overflow-x-auto no-scrollbar -mx-1 px-1" role="group" aria-label="Style">${styles.join('')}</div>
      <div class="flex gap-1.5 overflow-x-auto no-scrollbar -mx-1 px-1" role="group" aria-label="Humour">${humours.join('')}</div>
      <div class="flex items-center gap-1.5 text-xs text-beige-700" role="group" aria-label="Tri">
        <span>Trier :</span>${chip('sort', 'votes', 'Les plus demandés', f.sort === 'votes')}${chip('sort', 'title', 'A → Z', f.sort === 'title')}
      </div>
    </div>`
}

export function renderShopPacks(data: ShopData, f: ShopFilters): string {
  const packs = filterPacks(data.packs, f)
  if (packs.length === 0) {
    return `<p data-shop-empty class="text-beige-800 text-sm text-center py-6">Aucun pack ne correspond à ces filtres.</p>`
  }
  const label = (map: Record<string, string>, ids: string[]) => ids.map((id) => map[id]).filter(Boolean)
  return `<ul class="grid grid-cols-1 gap-3">${packs
    .map((p) => {
      const tags = [...label(data.styles, p.styles), ...label(data.humours, p.humours)]
        .map((t) => `<span class="px-2 py-0.5 rounded-full bg-beige-200 text-[10px] text-beige-800">${escapeHtml(t)}</span>`)
        .join('')
      const voteLabel = p.voted ? 'Retirer mon vote' : 'Je veux ce pack'
      return `
      <li data-shop-pack="${escapeHtml(p.id)}" class="rounded-xl overflow-hidden border border-beige-400 bg-beige-50/90 shadow-sm">
        <div class="relative h-32">
          ${previewHtml(p)}
          <span class="absolute top-2 left-2 px-2 py-0.5 rounded-full text-[10px] font-semibold ${p.status === 'available' ? 'bg-green-600 text-white' : 'bg-black/60 text-white'}">${p.status === 'available' ? 'Disponible' : 'Bientôt'}</span>
        </div>
        <div class="p-3">
          <div class="flex items-start justify-between gap-2">
            <h3 class="font-bold text-beige-900 leading-tight">${escapeHtml(p.title)}</h3>
            <button type="button" data-shop-vote="${escapeHtml(p.id)}" aria-pressed="${p.voted}" aria-label="${voteLabel} (${p.votes} vote${p.votes > 1 ? 's' : ''})" title="${voteLabel}" ${data.votesAvailable ? '' : 'disabled'}
              class="flex flex-col items-center min-w-[3rem] px-2 py-1 rounded-lg border text-xs font-bold flex-shrink-0 ${p.voted ? 'bg-[#2E6BB0] border-[#2E6BB0] text-white' : 'bg-white border-beige-400 text-beige-900'}">
              <span aria-hidden="true">▲</span><span data-shop-votes>${p.votes}</span>
            </button>
          </div>
          <p class="text-sm text-beige-800 mt-1">${escapeHtml(p.pitch)}</p>
          <p class="text-xs text-beige-700 mt-2 italic">Exemple : ${escapeHtml(p.example)}</p>
          <div class="flex flex-wrap gap-1 mt-2">${tags}</div>
          <p class="text-xs text-beige-700 mt-2">${p.pairCount} paires · ${escapeHtml(formatPrice(p.price))} (prix indicatif)</p>
        </div>
      </li>`
    })
    .join('')}</ul>`
}

export function renderShopError(): string {
  return `<p data-shop-error class="text-beige-800 text-sm text-center py-6">La boutique est indisponible pour le moment. Le jeu reste jouable avec toutes ses paires gratuites.</p>`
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
export function renderShopAccount(account: ShopAccount, notice: '' | 'sent' | 'invalid' | 'error' | 'link-error' | 'vote-needs-account' = ''): string {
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
    'vote-needs-account': 'Connectez-vous pour voter : un vote par compte et par pack.',
  }
  const message = notice ? `<p data-shop-notice="${notice}" class="text-xs mt-2 ${notice === 'sent' ? 'text-green-800' : 'text-red-800'}">${messages[notice]}</p>` : ''
  return `
    <form data-shop-account="out" id="shop-sign-in" class="bg-beige-100/80 rounded-lg px-3 py-2 border border-beige-400" novalidate>
      <label for="shop-email" class="block text-xs text-beige-800 mb-1">Connectez-vous pour voter pour vos packs préférés (sans mot de passe) :</label>
      <div class="flex gap-2">
        <input id="shop-email" name="email" type="email" autocomplete="email" required placeholder="vous@exemple.fr" class="flex-1 min-w-0 rounded-lg border border-beige-400 px-2 py-1.5 text-sm" />
        <button type="submit" class="py-1.5 px-3 rounded-lg bg-[#2E6BB0] text-white text-sm font-semibold flex-shrink-0">Recevoir un lien</button>
      </div>
      ${message}
    </form>`
}

/**
 * Player accounts: Better Auth with email magic links, accounts in Neon Postgres, emails sent by Resend.
 * There is no password and no profile: an account is an email address that owns packs.
 */
import { betterAuth } from 'better-auth'
import { magicLink } from 'better-auth/plugins/magic-link'
import { Pool } from 'pg'

/** Hosts allowed to build magic links: production and this project's previews only. */
export const ALLOWED_HOSTS = [
  'ghostframe-mocha.vercel.app',
  'ghostframe-*-charles-projects-382ca0b1.vercel.app',
  'localhost:3000',
]

export type Env = Record<string, string | undefined>

export interface MagicLinkEmail {
  to: string
  url: string
}

/** Builds the French magic-link email. Exported for tests. */
export function magicLinkEmail({ to, url }: MagicLinkEmail, env: Env) {
  const domain = env.RESEND_EMAIL_DOMAIN?.trim()
  if (!domain) throw new Error('RESEND_EMAIL_DOMAIN manquant')
  const safeUrl = url.replace(/"/g, '%22')
  return {
    from: `Ghost Frame <connexion@${domain}>`,
    to: [to],
    subject: 'Votre lien de connexion Ghost Frame',
    text: `Bonjour,\n\nPour vous connecter à Ghost Frame, ouvrez ce lien (valable 15 minutes) :\n${url}\n\nSi vous n'avez rien demandé, ignorez ce message.`,
    html: `<p>Bonjour,</p><p>Pour vous connecter à Ghost Frame, cliquez sur ce lien (valable 15 minutes) :</p><p><a href="${safeUrl}">Me connecter</a></p><p>Si vous n'avez rien demandé, ignorez ce message.</p>`,
  }
}

/** Sends the email through the Resend HTTP API. Throws on failure so Better Auth reports it. */
export async function sendMagicLinkEmail(email: MagicLinkEmail, env: Env = process.env, fetchImpl: typeof fetch = fetch) {
  const key = env.RESEND_API_KEY?.trim()
  if (!key) throw new Error('RESEND_API_KEY manquant')
  const res = await fetchImpl('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(magicLinkEmail(email, env)),
  })
  if (!res.ok) throw new Error(`Resend a répondu ${res.status}`)
}

let pool: Pool | undefined
function getPool(env: Env): Pool {
  if (!pool) {
    const connectionString = env.DATABASE_URL
    if (!connectionString) throw new Error('DATABASE_URL manquant')
    pool = new Pool({ connectionString, max: 3 })
  }
  return pool
}

function createAuth(env: Env = process.env) {
  return betterAuth({
    appName: 'Ghost Frame',
    secret: env.BETTER_AUTH_SECRET,
    basePath: '/api/auth',
    baseURL: { allowedHosts: ALLOWED_HOSTS, fallback: 'https://ghostframe-mocha.vercel.app' },
    database: getPool(env),
    emailAndPassword: { enabled: false },
    session: { expiresIn: 60 * 60 * 24 * 90, updateAge: 60 * 60 * 24 },
    plugins: [
      magicLink({
        expiresIn: 60 * 15,
        storeToken: 'hashed',
        sendMagicLink: async ({ email, url }) => sendMagicLinkEmail({ to: email, url }, env),
      }),
    ],
  })
}

let auth: ReturnType<typeof createAuth> | undefined
/** Lazily built so that importing this module (tests, catalogue) needs no database. */
export function getAuth(): ReturnType<typeof createAuth> {
  auth ??= createAuth()
  return auth
}

/** Signed-in player id from the request cookies, or null. */
export async function getUserId(request: Request): Promise<string | null> {
  const session = await getAuth().api.getSession({ headers: request.headers })
  return session?.user?.id ?? null
}

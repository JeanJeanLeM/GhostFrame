// @vitest-environment node
import { describe, it, expect, vi } from 'vitest'
import { magicLinkEmail, sendMagicLinkEmail, ALLOWED_HOSTS } from '../../../api/_lib/auth.js'
import { restoreAuthUrl } from '../../../api/auth.js'

const env = { RESEND_API_KEY: 're_test', RESEND_EMAIL_DOMAIN: 'mail.example.fr' }
const link = 'https://ghostframe-mocha.vercel.app/api/auth/magic-link/verify?token=abc&callbackURL=%2F%3Fboutique%3D1'

describe('magicLinkEmail', () => {
  it('sends from the Resend domain, in French, with the link', () => {
    const mail = magicLinkEmail({ to: 'joueur@example.fr', url: link }, env)
    expect(mail.from).toBe('Ghost Frame <connexion@mail.example.fr>')
    expect(mail.to).toEqual(['joueur@example.fr'])
    expect(mail.subject).toContain('Ghost Frame')
    expect(mail.text).toContain(link)
    expect(mail.html).toContain(`href="${link}"`)
  })

  it('cannot break out of the href attribute', () => {
    const mail = magicLinkEmail({ to: 'a@b.fr', url: 'https://x.test/?a="><script>' }, env)
    expect(mail.html).not.toContain('"><script>')
  })

  it('requires the sending domain', () => {
    expect(() => magicLinkEmail({ to: 'a@b.fr', url: link }, {})).toThrow()
  })
})

describe('sendMagicLinkEmail', () => {
  it('posts to the Resend API with the key', async () => {
    const f = vi.fn(async () => new Response('{}', { status: 200 })) as unknown as typeof fetch
    await sendMagicLinkEmail({ to: 'a@b.fr', url: link }, env, f)
    const [u, init] = (f as unknown as ReturnType<typeof vi.fn>).mock.calls[0] as [string, RequestInit]
    expect(u).toBe('https://api.resend.com/emails')
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer re_test')
  })

  it('throws when Resend refuses or the key is missing', async () => {
    await expect(sendMagicLinkEmail({ to: 'a@b.fr', url: link }, env, (async () => new Response('', { status: 403 })) as typeof fetch)).rejects.toThrow('403')
    await expect(sendMagicLinkEmail({ to: 'a@b.fr', url: link }, { RESEND_EMAIL_DOMAIN: 'x.fr' })).rejects.toThrow()
  })
})

describe('auth routing and hosts', () => {
  it('restores the sub-path passed by the vercel.json rewrite', () => {
    expect(restoreAuthUrl('https://h.test/api/auth?__path=magic-link/verify&token=t')).toBe('https://h.test/api/auth/magic-link/verify?token=t')
    expect(restoreAuthUrl('https://h.test/api/auth/get-session')).toBe('https://h.test/api/auth/get-session')
  })

  it('only trusts production, this project\u2019s previews and local dev', () => {
    expect(ALLOWED_HOSTS).toContain('ghostframe-mocha.vercel.app')
    expect(ALLOWED_HOSTS.some((h) => h === '*.vercel.app')).toBe(false)
  })
})

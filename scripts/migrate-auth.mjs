#!/usr/bin/env node
/**
 * Creates or updates the Better Auth tables (user, session, account, verification) in Postgres.
 * Additive only: Better Auth adds missing tables and columns, it never drops anything.
 *
 * Runs at the end of `npm run build` on Vercel (VERCEL_ENV set) when DATABASE_URL_UNPOOLED is present,
 * and does nothing elsewhere. Run by hand with: DATABASE_URL_UNPOOLED=... node scripts/migrate-auth.mjs --force
 * Note: Preview and Production share the same Neon database today.
 */
import { Pool } from 'pg'
import { getMigrations } from 'better-auth/db/migration'

const force = process.argv.includes('--force')
const url = process.env.DATABASE_URL_UNPOOLED
if (!force && !process.env.VERCEL_ENV) {
  console.log('[migrate-auth] hors Vercel : rien à faire (ajouter --force pour lancer)')
  process.exit(0)
}
if (!url) {
  console.log('[migrate-auth] DATABASE_URL_UNPOOLED absent : migration ignorée')
  process.exit(0)
}

const pool = new Pool({ connectionString: url, max: 1 })
try {
  const { toBeCreated, toBeAdded, runMigrations } = await getMigrations({ database: pool })
  const changes = toBeCreated.length + toBeAdded.length
  if (changes === 0) {
    console.log('[migrate-auth] schéma à jour')
  } else {
    console.log(`[migrate-auth] tables à créer : ${toBeCreated.map((t) => t.table).join(', ') || 'aucune'} ; colonnes à ajouter : ${toBeAdded.length}`)
    await runMigrations()
    console.log('[migrate-auth] migration appliquée')
  }
} finally {
  await pool.end()
}

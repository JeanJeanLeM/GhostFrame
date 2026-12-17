#!/usr/bin/env node
/**
 * Creates or updates the Better Auth tables (user, session, account, verification) and the purchase table.
 * Additive only: Better Auth adds missing tables and columns, it never drops anything.
 *
 * Runs at the end of `npm run build` on Vercel (VERCEL_ENV set) when DATABASE_URL_UNPOOLED is present,
 * and does nothing elsewhere. Run by hand with: DATABASE_URL_UNPOOLED=... node scripts/migrate-auth.mjs --force
 * Note: Preview and Production share the same Neon database today.
 *
 * A failure never fails the build: the free game must stay deployable even if Neon is down.
 * The error is logged, and the account routes answer 503 until the next successful migration.
 */
import { Pool } from 'pg'
import { getMigrations } from 'better-auth/db/migration'

export const PURCHASE_TABLE_SQL = `
create table if not exists purchase (
  order_id      text not null,
  pack_id       text not null,
  user_id       text not null,
  amount_cents  integer not null,
  currency      text not null,
  status        text not null default 'paid',
  created_at    timestamptz not null default now(),
  primary key (order_id, pack_id)
);
create index if not exists purchase_user_idx on purchase (user_id);
`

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

const pool = new Pool({ connectionString: url, max: 1, connectionTimeoutMillis: 10_000 })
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
  // Keep in sync with PURCHASE_TABLE_SQL in api/_lib/purchases.ts (tested).
  await pool.query(PURCHASE_TABLE_SQL)
  console.log('[migrate-auth] table purchase prête')
} catch (e) {
  console.error(`[migrate-auth] ÉCHEC, build poursuivi sans migration : ${e instanceof Error ? e.message : e}`)
} finally {
  await pool.end().catch(() => {})
}

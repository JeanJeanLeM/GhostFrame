/**
 * Pack purchases, written only by the verified Shopify webhook.
 * One row per (order, pack): replaying a webhook never creates a second purchase.
 */
import type { Db } from './db.js'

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

export interface PurchaseInput {
  orderId: string
  packId: string
  userId: string
  amountCents: number
  currency: string
}

/** Inserts a paid purchase. Returns false when this (order, pack) was already recorded. */
export async function recordPurchase(db: Db, p: PurchaseInput): Promise<boolean> {
  const res = await db.query(
    `insert into purchase (order_id, pack_id, user_id, amount_cents, currency, status)
     values ($1, $2, $3, $4, $5, 'paid')
     on conflict (order_id, pack_id) do nothing`,
    [p.orderId, p.packId, p.userId, p.amountCents, p.currency]
  )
  return (res.rowCount ?? 0) > 0
}

export async function hasPurchased(db: Db, userId: string, packId: string): Promise<boolean> {
  const res = await db.query(`select 1 from purchase where user_id = $1 and pack_id = $2 and status = 'paid' limit 1`, [userId, packId])
  return res.rows.length > 0
}

export async function listOwnedPackIds(db: Db, userId: string): Promise<string[]> {
  const res = await db.query<{ pack_id: string }>(
    `select distinct pack_id from purchase where user_id = $1 and status = 'paid' order by pack_id`,
    [userId]
  )
  return res.rows.map((r) => r.pack_id)
}

/** "4.99" → 499. Shopify amounts are decimal strings. */
export function toCents(amount: string | number): number {
  const n = typeof amount === 'number' ? amount : Number.parseFloat(amount)
  if (!Number.isFinite(n) || n < 0) throw new Error(`Montant invalide : ${amount}`)
  return Math.round(n * 100)
}

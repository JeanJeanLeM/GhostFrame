/** Pack votes: one per (player, pack), removable. */
import type { Db } from './db.js'

export const VOTE_TABLE_SQL = `
create table if not exists pack_vote (
  user_id     text not null,
  pack_id     text not null,
  created_at  timestamptz not null default now(),
  primary key (user_id, pack_id)
);
create index if not exists pack_vote_pack_idx on pack_vote (pack_id);
`

export async function voteCounts(db: Db): Promise<Record<string, number>> {
  const res = await db.query<{ pack_id: string; votes: string | number }>(
    'select pack_id, count(*) as votes from pack_vote group by pack_id'
  )
  return Object.fromEntries(res.rows.map((r) => [r.pack_id, Number(r.votes)]))
}

export async function myVotes(db: Db, userId: string): Promise<string[]> {
  const res = await db.query<{ pack_id: string }>('select pack_id from pack_vote where user_id = $1', [userId])
  return res.rows.map((r) => r.pack_id)
}

/** Adds or removes the player's vote. Idempotent either way. */
export async function setVote(db: Db, userId: string, packId: string, on: boolean): Promise<void> {
  if (on) {
    await db.query('insert into pack_vote (user_id, pack_id) values ($1, $2) on conflict do nothing', [userId, packId])
  } else {
    await db.query('delete from pack_vote where user_id = $1 and pack_id = $2', [userId, packId])
  }
}

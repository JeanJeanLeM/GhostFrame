/** One small Postgres pool per function instance (Neon, pooled DATABASE_URL). */
import { Pool } from 'pg'

let pool: Pool | undefined

export function getPool(env: Record<string, string | undefined> = process.env): Pool {
  if (!pool) {
    const connectionString = env.DATABASE_URL
    if (!connectionString) throw new Error('DATABASE_URL manquant')
    pool = new Pool({ connectionString, max: 3 })
  }
  return pool
}

/** Minimal query interface, so tests can pass a fake. */
export interface Db {
  query<R = Record<string, unknown>>(text: string, values?: unknown[]): Promise<{ rows: R[]; rowCount: number | null }>
}

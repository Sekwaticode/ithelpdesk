import pg from "pg";

export type Db = {
  query<T>(sql: string, params?: unknown[]): Promise<T[]>;
  /** Runs `fn` atomically. Transactions run one at a time, so checks made inside stay true until commit. */
  transaction<T>(fn: (tx: Db) => Promise<T>): Promise<T>;
};

type Client = { query(sql: string, params?: unknown[]): Promise<{ rows: unknown[] }> };

/** Wraps a connection that is already inside a transaction. */
export async function lockedTransaction(client: Client): Promise<Db> {
  await client.query("SELECT pg_advisory_xact_lock(4357)");
  const tx: Db = {
    query: async <T>(sql: string, params?: unknown[]) => (await client.query(sql, params)).rows as T[],
    transaction: (fn) => fn(tx),
  };
  return tx;
}

function openPool(): pg.Pool {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not set. See “Set up the database” in README.md.");
  const url = new URL(process.env.DATABASE_URL);
  const local = ["localhost", "127.0.0.1"].includes(url.hostname);
  url.searchParams.delete("sslmode"); // It would override the ssl option below.
  const ca = process.env.DATABASE_CA_CERT;
  const pool = new pg.Pool({
    connectionString: url.href,
    // Supabase signs with its own CA, so its certificate can only be verified when that CA is supplied.
    ssl: local ? false : ca ? { ca } : { rejectUnauthorized: false },
    max: 5,
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 10_000,
  });
  // Without a listener, a dropped idle connection would crash the process.
  pool.on("error", (error) => console.error("Idle database connection failed:", error.message));
  return pool;
}

function poolDb(pool: pg.Pool): Db {
  return {
    query: async <T>(sql: string, params?: unknown[]) => (await pool.query(sql, params)).rows as T[],
    async transaction(fn) {
      const client = await pool.connect();
      let broken: Error | undefined;
      try {
        await client.query("BEGIN");
        const result = await fn(await lockedTransaction(client));
        await client.query("COMMIT");
        return result;
      } catch (error) {
        await client.query("ROLLBACK").catch((failure: Error) => { broken = failure; });
        throw error;
      } finally {
        client.release(broken);
      }
    },
  };
}

// Kept on globalThis so dev-server reloads reuse one pool.
const store = globalThis as typeof globalThis & { helpdeskPool?: pg.Pool };
const getPool = () => (store.helpdeskPool ??= openPool());

export const getDb = (): Db => poolDb(getPool());

/** For scripts, which would otherwise wait for idle connections before exiting. */
export async function closeDb() {
  await store.helpdeskPool?.end();
  store.helpdeskPool = undefined;
}

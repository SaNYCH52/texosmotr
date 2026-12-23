import pg from "pg";

const { Pool } = pg;
let pool;
let schemaPromise;

function getPool() {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not configured");
  if (!pool) {
    pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      max: Number(process.env.PG_POOL_MAX || 5),
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 10000,
      ...(process.env.DATABASE_SSL === "true"
        ? { ssl: { rejectUnauthorized: process.env.DATABASE_SSL_REJECT_UNAUTHORIZED !== "false" } }
        : {}),
    });
  }
  return pool;
}

export async function ensureSchema() {
  if (!schemaPromise) {
    schemaPromise = (async () => {
      const client = await getPool().connect();
      try {
        await client.query(\`
          CREATE TABLE IF NOT EXISTS bookings (
            id TEXT PRIMARY KEY,
            booking_date DATE NOT NULL,
            start_minute INTEGER NOT NULL,
            duration INTEGER NOT NULL,
            payload JSONB NOT NULL
          );
          CREATE INDEX IF NOT EXISTS bookings_date_idx ON bookings (booking_date);
          CREATE TABLE IF NOT EXISTS rate_limits (
            bucket_key TEXT PRIMARY KEY,
            hit_count INTEGER NOT NULL,
            expires_at TIMESTAMPTZ NOT NULL
          );
          CREATE INDEX IF NOT EXISTS rate_limits_expiry_idx ON rate_limits (expires_at);
        \`);
      } finally {
        client.release();
      }
    })().catch((error) => {
      schemaPromise = null;
      throw error;
    });
  }
  return schemaPromise;
}

export async function query(sql, values = []) {
  await ensureSchema();
  return getPool().query(sql, values);
}

export async function withTransaction(callback) {
  await ensureSchema();
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    const result = await callback(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function withDatabaseLock(callback) {
  await ensureSchema();
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock($1)", [731904221]);
    const result = await callback(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function incrementRateLimit(key, windowSeconds) {
  const result = await query(
    \`INSERT INTO rate_limits (bucket_key, hit_count, expires_at)
     VALUES ($1, 1, now() + ($2 * interval '1 second'))
     ON CONFLICT (bucket_key) DO UPDATE SET
       hit_count = CASE WHEN rate_limits.expires_at <= now() THEN 1 ELSE rate_limits.hit_count + 1 END,
       expires_at = CASE WHEN rate_limits.expires_at <= now()
         THEN now() + ($2 * interval '1 second') ELSE rate_limits.expires_at END
     RETURNING hit_count, GREATEST(1, CEIL(EXTRACT(EPOCH FROM (expires_at - now()))))::integer AS retry_after\`,
    [key, windowSeconds]
  );
  return { count: Number(result.rows[0].hit_count), retryAfter: Number(result.rows[0].retry_after) };
}

export async function readRateLimit(key) {
  const result = await query(
    "SELECT hit_count, GREATEST(0, CEIL(EXTRACT(EPOCH FROM (expires_at - now()))))::integer AS retry_after FROM rate_limits WHERE bucket_key = $1 AND expires_at > now()",
    [key]
  );
  if (!result.rows.length) return { count: 0, retryAfter: 0 };
  return { count: Number(result.rows[0].hit_count), retryAfter: Number(result.rows[0].retry_after) };
}

export async function clearRateLimit(key) {
  await query("DELETE FROM rate_limits WHERE bucket_key = $1", [key]);
}

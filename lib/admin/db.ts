import "server-only";
import postgres from "postgres";

// One client per server instance. Production is Supabase Postgres, used as a
// plain database (Supabase Auth isn't used; lib/admin/auth.ts signs people in).
// Use its transaction-pooler string (port 6543) for serverless; locally it's any Postgres (see .env.example).
let client: postgres.Sql | null = null;

/** The database, or null when DATABASE_URL isn't set (the public site keeps working). */
export function db(): postgres.Sql | null {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) return null;
  if (!client) {
    const local = /localhost|127\.0\.0\.1|\/tmp/.test(url);
    client = postgres(url, {
      max: 3,
      idle_timeout: 20,
      ssl: local ? false : "require",
      // Supabase's transaction pooler can't hold prepared statements across calls.
      prepare: false,
    });
  }
  return client;
}

/** Same as db(), for admin code that can't run without one. */
export function mustDb(): postgres.Sql {
  const sql = db();
  if (!sql) throw new Error("DATABASE_URL is not set");
  return sql;
}

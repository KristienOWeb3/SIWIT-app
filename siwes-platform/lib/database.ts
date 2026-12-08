import "server-only";
import { Pool, types, type QueryResultRow } from "pg";

let pool: Pool | undefined;

export function databaseConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL);
}

export async function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  values: readonly unknown[] = [],
): Promise<T[]> {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("Neon database configuration is missing");

  if (!pool) {
    pool = new Pool({
      connectionString,
      max: 4,
      connectionTimeoutMillis: 5_000,
      idleTimeoutMillis: 10_000,
      types: {
        getTypeParser: (type, format) =>
          type === types.builtins.DATE && format !== "binary"
          ? (value: string) => value
            : types.getTypeParser(type, format),
      },
    });
    pool.on("error", () => console.error("An idle Neon database connection was lost"));
  }

  try {
    return (await pool.query<T>(text, [...values])).rows;
  } catch (error) {
    const failure = error as { code?: string; constraint?: string } | null;
    // Avoid logging driver details, which can contain record values or credentials.
    throw Object.assign(new Error("Database query failed"), {
      code: failure?.code,
      constraint: failure?.constraint,
    });
  }
}

export async function maybeOne<T extends QueryResultRow = QueryResultRow>(
  text: string,
  values?: readonly unknown[],
): Promise<T | null> {
  const rows = await query<T>(text, values);
  if (rows.length > 1) throw new Error("Expected at most one database row");
  return rows[0] ?? null;
}

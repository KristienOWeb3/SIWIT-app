import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";

const settlementFunctions = [
  "public.settle_opay_payment(text,text)",
  "public.settle_team_payment(uuid,bigint,text,text,date,text,text,integer,text)",
];

class BootstrapError extends Error {}

function prepareSchema(source) {
  const tables = [...source.matchAll(/^create table public\.([a-z_]+) \(/gm)]
    .map(([, name]) => name);
  if (!tables.includes("institutions") || new Set(tables).size !== tables.length) {
    throw new BootstrapError("Could not identify the SIWIT tables in db/schema.sql.");
  }

  const schema = source
    .replace(/^-- Run once in a new Supabase project\..*\n-- All privileged operations.*\n/, "")
    .replace(/^create extension if not exists pgcrypto;$/m, "create extension if not exists pgcrypto with schema public;")
    .replace(/^create extension if not exists btree_gist with schema extensions;$/m, "create extension if not exists btree_gist with schema public;")
    // The server validates external user IDs against Supabase Auth.
    .replace(/ references auth\.users\(id\)(?: on delete (?:set null|cascade))?/g, "")
    .replace(/^create or replace function /gm, "create function ")
    .replace(/^revoke all on function (.+) from public, anon, authenticated;$/gm, "revoke all on function $1 from public;")
    .replace(/^grant execute on function .+ to service_role;\n/gm, "")
    .replace(/^-- No anon\/authenticated table grants\..*\nrevoke all on all tables in schema public from anon, authenticated;$/m,
      `revoke all on ${tables.map((name) => `public.${name}`).join(", ")} from public;`)
    .replace(/^insert into storage\.buckets \([^\n]*\)\n[\s\S]*?^on conflict \(id\) do nothing;\n/gm, "")
    .replace(/^-- Keep this bucket private\..*\n-- checking the student's membership.*\n?/m, "")
    .trim();

  if (/\b(?:auth\.users|storage\.buckets|anon|authenticated|service_role)\b/.test(schema)) {
    throw new BootstrapError("db/schema.sql contains Supabase-specific SQL that needs a Neon equivalent.");
  }
  return { schema, tables };
}

async function inspectTables(client, tables) {
  const { rows } = await client.query(`
    select c.relname as name, c.relkind as kind, c.relrowsecurity as rls,
      obj_description(c.oid, 'pg_class') as comment
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname = any($1::text[])
  `, [tables]);
  return rows;
}

async function verifyInstalledSchema(client, tables, fingerprint) {
  const installed = await inspectTables(client, tables);
  if (installed.length !== tables.length || installed.some(({ kind, rls }) => kind !== "r" || !rls)
      || installed.find(({ name }) => name === "institutions")?.comment !== fingerprint) {
    throw new BootstrapError("The existing SIWIT schema does not match this bootstrap. No existing tables were changed.");
  }

  const { rows } = await client.query(`
    select p.prosecdef as definer, exists (
      select 1 from aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) acl
      where acl.grantee = 0 and acl.privilege_type = 'EXECUTE'
    ) as public_execute
    from pg_proc p
    where p.oid in (select to_regprocedure(signature) from unnest($1::text[]) as f(signature))
  `, [settlementFunctions]);
  if (rows.length !== settlementFunctions.length || rows.some(({ definer, public_execute }) => definer || public_execute)) {
    throw new BootstrapError("The Neon settlement functions are missing or their execution permissions differ from the schema.");
  }
}

async function bootstrap(schema, tables) {
  const connectionString = process.env.DATABASE_URL_UNPOOLED;
  let endpoint;
  try {
    endpoint = new URL(connectionString ?? "");
  } catch {
    throw new BootstrapError("Set DATABASE_URL_UNPOOLED in the application's .env.local file.");
  }
  if (!['postgres:', 'postgresql:'].includes(endpoint.protocol) || !endpoint.hostname
      || endpoint.hostname.split(".")[0].endsWith("-pooler")) {
    throw new BootstrapError("DATABASE_URL_UNPOOLED must be a direct Postgres connection.");
  }

  const fingerprint = `SIWIT Neon schema SHA-256: ${createHash("sha256").update(schema).digest("hex")}`;
  const { Client } = await import("pg");
  const client = new Client({ connectionString, connectionTimeoutMillis: 10_000 });
  try {
    await client.connect();
    await client.query("begin");
    try {
      await client.query("set local search_path = pg_catalog, public, extensions");
      await client.query("set local lock_timeout = '10s'");
      await client.query("select pg_advisory_xact_lock(1397315412, 1)");
      const existing = await inspectTables(client, tables);
      if (!existing.length) {
        await client.query(schema);
        await client.query(`comment on table public.institutions is '${fingerprint}'`);
      }
      await verifyInstalledSchema(client, tables, fingerprint);
      await client.query("commit");
      console.log(existing.length ? `Verified ${tables.length} existing SIWIT tables on Neon.`
        : `Created and verified ${tables.length} SIWIT tables on Neon.`);
    } catch (error) {
      await client.query("rollback").catch(() => {});
      throw error;
    }
  } finally {
    await client.end().catch(() => {});
  }
}

try {
  const args = process.argv.slice(2);
  if (args.length > 1 || (args.length && args[0] !== "--check")) {
    throw new BootstrapError("Usage: node --env-file=.env.local db/bootstrap-neon.mjs [--check]");
  }
  const source = (await readFile(new URL("./schema.sql", import.meta.url), "utf8")).replace(/\r\n/g, "\n");
  const { schema, tables } = prepareSchema(source);
  if (args[0] === "--check") {
    console.log(`Prepared Neon-compatible SQL for ${tables.length} SIWIT tables.`);
  } else {
    await bootstrap(schema, tables);
  }
} catch (error) {
  if (error instanceof BootstrapError) {
    console.error(error.message);
  } else {
    const sqlState = /^[0-9A-Z]{5}$/.test(error?.code) ? ` (Postgres ${error.code})` : "";
    console.error(`Could not initialize the Neon schema${sqlState}.`);
  }
  process.exitCode = 1;
}

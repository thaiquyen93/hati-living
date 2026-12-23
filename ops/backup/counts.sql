-- Exact row counts of the tables a restore must reproduce: one "schema.table|count" line each (psql -At).
-- Run as hati_backup on Production (BYPASSRLS → exact) and as postgres on the restored copy.
select format('select %L || ''|'' || count(*) from %I.%I', n.nspname || '.' || c.relname, n.nspname, c.relname)
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where c.relkind in ('r', 'p')
  and (n.nspname in ('public', 'hati', 'hati_ops')
       or (n.nspname = 'auth' and c.relname in ('users', 'identities'))
       or (n.nspname = 'storage' and c.relname in ('buckets', 'objects'))
       or (n.nspname = 'supabase_migrations' and c.relname = 'schema_migrations'))
order by 1
\gexec

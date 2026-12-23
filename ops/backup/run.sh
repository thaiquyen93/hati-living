#!/usr/bin/env bash
# HATI DB backup: dump Production with the read-only role hati_backup, restore the dump into a fresh local Supabase
# stack on this runner (independent of Production), compare exact row counts, then encrypt for upload.
# Needs: DB_URL (session pooler URI for hati_backup), PASSPHRASE, supabase CLI, docker, psql, gpg.
# Writes backup/status.json ({stage, ok, verify, sha256, bytes}) for report.sh — never the URI or passphrase.
set -euo pipefail
: "${DB_URL:?}" "${PASSPHRASE:?}"
out=backup; mkdir -p "$out"; stage=init
status() { python3 - "$out" "$stage" "$1" <<'PY'
import json, os, sys
d, stage, ok = sys.argv[1], sys.argv[2], sys.argv[3] == "true"
s = {"stage": stage, "ok": ok}
for f, k in (("verify.json", "verify"),):
    p = os.path.join(d, f)
    if os.path.exists(p):
        try: s[k] = json.load(open(p))
        except Exception: pass
p = os.path.join(d, "SHA256SUMS")
if os.path.exists(p):
    s["sha256"] = {l.split()[1]: l.split()[0] for l in open(p) if l.strip()}
s["bytes"] = {f: os.path.getsize(os.path.join(d, f)) for f in ("roles.sql", "schema.sql", "data.sql") if os.path.exists(os.path.join(d, f))}
json.dump(s, open(os.path.join(d, "status.json"), "w"))
PY
}
trap 'status false' ERR

stage=counts_before; psql "$DB_URL" -X -At -v ON_ERROR_STOP=1 -f ops/backup/counts.sql > "$out/counts.before"
stage=dump_roles;  supabase db dump --db-url "$DB_URL" -f "$out/roles.sql" --role-only
stage=dump_schema; supabase db dump --db-url "$DB_URL" -f "$out/schema.sql"
# Job definitions, HTTP queues and Vault secrets are not restorable elsewhere (Vault key is per project) and restored
# cron jobs could call Production: re-create them from the migrations instead (ops/backup/RESTORE.md).
stage=dump_data;   supabase db dump --db-url "$DB_URL" -f "$out/data.sql" --use-copy --data-only \
  -x cron.job -x cron.job_run_details -x net.http_request_queue -x net._http_response -x vault.secrets
stage=counts_after; psql "$DB_URL" -X -At -v ON_ERROR_STOP=1 -f ops/backup/counts.sql > "$out/counts.after"
(cd "$out" && sha256sum roles.sql schema.sql data.sql > SHA256SUMS)

stage=restore_stack; work="$(mktemp -d)"
(cd "$work" && supabase init --force >/dev/null && sed -i 's/^major_version = .*/major_version = 17/' supabase/config.toml && supabase start >/dev/null)
local_db=postgresql://postgres:postgres@127.0.0.1:54322/postgres
stage=restore; psql "$local_db" -X -q --single-transaction -v ON_ERROR_STOP=1 \
  -f "$out/roles.sql" -f "$out/schema.sql" -c 'SET session_replication_role = replica' -f "$out/data.sql" > /dev/null
stage=verify; psql "$local_db" -X -At -v ON_ERROR_STOP=1 -f ops/backup/counts.sql > "$out/counts.restored"
python3 ops/backup/compare_counts.py "$out" > "$out/verify.json"
(cd "$work" && supabase stop --no-backup >/dev/null) || true

stage=encrypt
tar -C "$out" -cf - roles.sql schema.sql data.sql SHA256SUMS counts.before counts.after verify.json \
  | gzip -9 | gpg --batch --yes --pinentry-mode loopback --passphrase-fd 3 --symmetric --cipher-algo AES256 \
      -o "$out/hati-db.tar.gz.gpg" 3<<<"$PASSPHRASE"
rm -f "$out"/roles.sql "$out"/schema.sql "$out"/data.sql
stage=done; status true

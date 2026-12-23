#!/usr/bin/env bash
# Report the run to Production (hati_ops.backup_report). The DB watchdog raises the 'backup' incident when no
# successful run is recent. Usage: report.sh <upload outcome> ; reads backup/status.json. Never sends secrets.
set -uo pipefail
: "${DB_URL:?}"
payload=$(python3 - "${1:-skipped}" <<'PY'
import json, os, sys
s = {"stage": "init", "ok": False}
try: s = json.load(open("backup/status.json"))
except Exception: pass
upload = sys.argv[1]
s["upload"] = upload
s["ok"] = bool(s.get("ok")) and upload == "success"
if s["stage"] == "done" and upload != "success": s["stage"] = "upload"
s["run"] = os.environ.get("RUN_ID", "manual")
s["commit"] = os.environ.get("GITHUB_SHA", "")[:12]
s["artifact"] = os.environ.get("ARTIFACT", "")
print(json.dumps(s))
PY
)
psql "$DB_URL" -X -At -v ON_ERROR_STOP=1 -v payload="$payload" <<'SQL'
begin read write;
select hati_ops.backup_report(:'payload'::jsonb);
commit;
SQL

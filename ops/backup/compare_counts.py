#!/usr/bin/env python3
"""Compare Production row counts (before/after the dump) with the restored copy.
A table whose count changed while dumping is reported as 'changed', not as a failure.
Usage: compare_counts.py <dir with counts.before counts.after counts.restored>  → prints JSON, exit 1 on mismatch."""
import json, sys
d = sys.argv[1]
def load(name):
    out = {}
    for line in open(f"{d}/{name}", encoding="utf-8"):
        if "|" in line:
            k, v = line.rstrip("\n").rsplit("|", 1)
            out[k] = int(v)
    return out
before, after, restored = load("counts.before"), load("counts.after"), load("counts.restored")
changed = sorted(k for k in before if after.get(k) != before[k])
stable = [k for k in before if after.get(k) == before[k]]
missing = sorted(k for k in stable if k not in restored)
mismatch = sorted(f"{k}: prod {before[k]} restored {restored[k]}" for k in stable if k in restored and restored[k] != before[k])
rows = sum(before[k] for k in stable)
res = {"tables": len(before), "compared": len(stable) - len(missing), "rows": rows, "changed_during_dump": changed[:20],
       "missing_in_restore": missing[:20], "mismatches": mismatch[:20], "ok": not missing and not mismatch and len(stable) > 0}
print(json.dumps(res, ensure_ascii=False))
sys.exit(0 if res["ok"] else 1)

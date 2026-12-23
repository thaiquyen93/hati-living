#!/usr/bin/env node
// Download every object of every Supabase Storage bucket into <outDir>/<bucket>/<path>, read-only.
// Writes <outDir>/MANIFEST.tsv (bucket, path, bytes, sha256) and <outDir>/SUMMARY.json.
// Env: SUPABASE_URL (https://<ref>.supabase.co), SUPABASE_KEY (service_role or sb_secret_… key).
// Usage: node storage-backup.mjs <outDir>   → exit 1 if any object failed to download.
import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const base = (process.env.SUPABASE_URL || '').replace(/\/+$/, '');
const key = process.env.SUPABASE_KEY || '';
const outDir = process.argv[2];
if (!base || !key || !outDir) {
  console.error('SUPABASE_URL, SUPABASE_KEY and <outDir> are required');
  process.exit(2);
}
const headers = { apikey: key, Authorization: `Bearer ${key}` };
const PAGE = 1000;
const CONCURRENCY = 8;

async function api(method, urlPath, body, attempt = 1) {
  const res = await fetch(`${base}/storage/v1${urlPath}`, {
    method,
    headers: body ? { ...headers, 'Content-Type': 'application/json' } : headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  if ((res.status === 429 || res.status >= 500) && attempt < 5) {
    await new Promise((r) => setTimeout(r, 1000 * 2 ** attempt));
    return api(method, urlPath, body, attempt + 1);
  }
  return res;
}

const enc = (p) => p.split('/').map(encodeURIComponent).join('/');

async function listAll(bucket, prefix = '') {
  const files = [];
  for (let offset = 0; ; offset += PAGE) {
    const res = await api('POST', `/object/list/${encodeURIComponent(bucket)}`, {
      prefix,
      limit: PAGE,
      offset,
      sortBy: { column: 'name', order: 'asc' },
    });
    if (!res.ok) throw new Error(`list ${bucket}/${prefix}: HTTP ${res.status} ${await res.text()}`);
    const items = await res.json();
    for (const it of items) {
      const full = prefix ? `${prefix}/${it.name}` : it.name;
      if (it.id === null || it.id === undefined) files.push(...(await listAll(bucket, full)));
      else if (it.name !== '.emptyFolderPlaceholder') files.push({ path: full, size: it.metadata?.size ?? null });
    }
    if (items.length < PAGE) break;
  }
  return files;
}

async function download(bucket, file) {
  const res = await api('GET', `/object/authenticated/${encodeURIComponent(bucket)}/${enc(file.path)}`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  const root = path.resolve(outDir);
  const dest = path.resolve(root, bucket, ...file.path.split('/'));
  if (!dest.startsWith(root + path.sep)) throw new Error('unsafe path');
  await mkdir(path.dirname(dest), { recursive: true });
  await writeFile(dest, buf);
  return { bytes: buf.length, sha256: createHash('sha256').update(buf).digest('hex') };
}

const bucketsRes = await api('GET', '/bucket');
if (!bucketsRes.ok) {
  console.error(`list buckets: HTTP ${bucketsRes.status} ${await bucketsRes.text()}`);
  process.exit(1);
}
const buckets = (await bucketsRes.json()).map((b) => b.id);
await mkdir(outDir, { recursive: true });

const manifest = [];
const summary = { startedAt: new Date().toISOString(), buckets: {}, failed: [] };
for (const bucket of buckets) {
  const files = await listAll(bucket);
  const stat = { objects: files.length, downloaded: 0, bytes: 0 };
  summary.buckets[bucket] = stat;
  let next = 0;
  await Promise.all(
    Array.from({ length: CONCURRENCY }, async () => {
      while (next < files.length) {
        const file = files[next++];
        try {
          const r = await download(bucket, file);
          stat.downloaded += 1;
          stat.bytes += r.bytes;
          manifest.push(`${bucket}\t${file.path}\t${r.bytes}\t${r.sha256}`);
        } catch (e) {
          summary.failed.push(`${bucket}/${file.path}: ${e.message}`);
        }
      }
    }),
  );
  console.log(`${bucket}: ${stat.downloaded}/${stat.objects} objects, ${(stat.bytes / 1048576).toFixed(1)} MB`);
}
summary.finishedAt = new Date().toISOString();
await writeFile(path.join(outDir, 'MANIFEST.tsv'), ['bucket\tpath\tbytes\tsha256', ...manifest.sort()].join('\n') + '\n');
await writeFile(path.join(outDir, 'SUMMARY.json'), JSON.stringify(summary, null, 2) + '\n');
if (summary.failed.length) {
  console.error(`${summary.failed.length} objects failed:\n` + summary.failed.slice(0, 50).join('\n'));
  process.exit(1);
}

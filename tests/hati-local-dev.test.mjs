import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

test('Flyway 3NF schema & seed contain no production Supabase secrets or cron jobs', () => {
  for (const f of [
    'backend/src/main/resources/db/migration/V1__hati_3nf_schema.sql',
    'backend/src/main/resources/db/migration/V2__seed_defaults.sql',
    'backend/src/main/resources/application.yml',
  ]) {
    const s = read(f);
    assert.doesNotMatch(s, /cron\.schedule|vault\.create_secret/i, f);
    assert.doesNotMatch(s, /hlqwcifhjgvuljbpafgl\.supabase\.co/, f);
  }
});

test('Spring Boot main sources contain zero hardcoded demo users or passwords', () => {
  const mainFiles = readdirSync(new URL('../backend/src/main', import.meta.url), { recursive: true })
    .map(String)
    .filter(f => /\.(java|yml|sql)$/.test(f));
  for (const f of mainFiles) {
    const content = read(`backend/src/main/${f.replace(/\\/g, '/')}`);
    assert.doesNotMatch(content, /Hati@12345|saler@hati\.local|ctv@hati\.local|admin@hati\.local/, f);
  }
  const runner = read('backend/src/main/java/com/hatiliving/backend/service/ReferenceBootstrapRunner.java');
  assert.match(runner, /if\s*\(userRepo\.count\(\)\s*>\s*0\)\s*return;/);
  assert.match(runner, /getAdminEmail\(\)/);
});

test('Next.js middleware validates hati_session against Spring Boot backend', () => {
  const mw = read('src/middleware.ts');
  assert.match(mw, /hati_session/);
  assert.match(mw, /\/api\/v1\/auth\/me/);
  assert.match(mw, /mustChangePassword/);
});

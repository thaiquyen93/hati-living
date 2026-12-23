// Server pages: refusals vs backend unavailability + Next.js server API usage.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isRefusal, throwIfUnavailable } from '../src/lib/hati-page-access.mjs';

test('RPC/API refusals are recognised', () => {
  for (const code of ['P0001', 'P0002', '42501', 'PGRST116']) assert.equal(isRefusal({ code, message: 'denied' }), true, code);
});

test('transport and server failures are not refusals', () => {
  for (const e of [{ code: '', message: 'TypeError: fetch failed' }, { message: 'fetch failed' }, { code: '57014' },
    { code: 'PGRST301' }, { code: '08006' }]) {
    assert.equal(isRefusal(e), false, JSON.stringify(e));
    assert.throws(() => throwIfUnavailable(e), /HATI_DATA_UNAVAILABLE/);
  }
  assert.equal(isRefusal(null), false);
});

test('success and refusals do not throw', () => {
  assert.doesNotThrow(() => throwIfUnavailable(null));
  assert.doesNotThrow(() => throwIfUnavailable(undefined));
  assert.doesNotThrow(() => throwIfUnavailable({ code: 'P0002' }));
});

test('Server pages route data strictly through Next.js BFF -> Spring Boot API', () => {
  for (const page of ['visits/page.tsx', 'buildings/page.tsx', 'buildings/[id]/page.tsx', 'buildings/suggestions/page.tsx', 'partner/page.tsx']) {
    const src = readFileSync(new URL('../src/app/' + page, import.meta.url), 'utf8');
    assert.match(src, /serverApiFetch|property\(/, page);
    assert.doesNotMatch(src, /supabase/, page);
  }
});

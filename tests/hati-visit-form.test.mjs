import test from 'node:test';
import assert from 'node:assert/strict';
import { checkVisit, normalPhone, validPhone } from '../src/lib/hati-visit-form.mjs';

const now = Date.parse('2026-12-18T10:00:00Z'); // 17:00 VN
test('phone is normalised like hati_v3', () => {
  assert.equal(normalPhone('+84 912.345-678'), '0912345678');
  assert.equal(normalPhone('0912 345 678'), '0912345678');
});
test('form check mirrors the RPC rules', () => {
  assert.equal(checkVisit('2026-12-18T17:30', 'Anh Nam', '0912345678', now), '');
  assert.equal(checkVisit('2026-12-18T18:00', 'Chị Lan', '+84 912 345 678', now), '');
  assert.match(checkVisit('2026-12-18T17:00', 'A', '0912345678', now), /tương lai/);
  assert.match(checkVisit('2026-12-18T16:59', 'A', '0912345678', now), /tương lai/);
  assert.match(checkVisit('', 'A', '0912345678', now), /tương lai/);
  assert.match(checkVisit('2026-12-18T18:00', '   ', '0912345678', now), /tên khách/);
  assert.match(checkVisit('2026-12-18T18:00', 'x'.repeat(121), '0912345678', now), /tên khách/);
  for (const bad of ['912345678', '09123456789', '1912345678', '09-12-34-56-7x', '+84 12', '+0123456789', '+1234567890123456']) assert.match(checkVisit('2026-12-18T18:00', 'A', bad, now), /Số điện thoại/);
  assert.match(checkVisit('2026-12-18T18:00', 'A', '  ', now), /bắt buộc/);
});
test('foreign numbers are accepted and stored as E.164, like hati_v3', () => {
  assert.equal(normalPhone('+44 7911 123456'), '+447911123456');
  assert.equal(normalPhone('0044 20 7946 0958'), '+442079460958');
  assert.equal(normalPhone('+1 (415) 555-2671'), '+14155552671');
  assert.equal(normalPhone('0084912345680'), '0912345680');
  for (const ok of ['+44 7911 123456', '+1 (415) 555-2671', '+86 138 0013 8000', '0912345678']) assert.equal(validPhone(ok), true, ok);
});

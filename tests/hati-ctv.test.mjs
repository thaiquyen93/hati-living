import test from 'node:test';
import assert from 'node:assert/strict';
import { ctvError, ctvSummary, matchCtv, proposalPayload, visitState } from '../src/lib/hati-ctv.mjs';

test('ctvError maps database codes and falls back to account messages', () => {
  assert.match(ctvError({ message: 'already_proposed' }), /đang chờ Admin/);
  assert.match(ctvError({ message: 'invalid_email' }), /Email không hợp lệ/);
  assert.match(ctvError({ message: 'something odd' }), /Tải lại trang/);
});

test('visitState: cancelled, upcoming, done', () => {
  const now = Date.parse('2026-12-18T12:00:00Z');
  assert.equal(visitState({ cancelled: true, starts: '2026-12-20T00:00:00Z' }, now).key, 'cancelled');
  assert.equal(visitState({ cancelled: false, starts: '2026-12-20T00:00:00Z' }, now).key, 'upcoming');
  assert.equal(visitState({ cancelled: false, starts: '2026-12-17T00:00:00Z' }, now).key, 'done');
});

test('ctvSummary counts CTVs, unlocked ones and showings this month', () => {
  assert.deepEqual(ctvSummary([{ status: 'active', month: 2 }, { status: 'new', month: 1 }, { status: 'locked', month: 0 }]),
    { total: 3, active: 2, month: 3 });
  assert.deepEqual(ctvSummary(null), { total: 0, active: 0, month: 0 });
});

test('matchCtv ignores case and Vietnamese accents', () => {
  const p = { name: 'Nguyễn Đức Anh', code: 'HT-CTV-0007' };
  assert.ok(matchCtv(p, 'duc anh'));
  assert.ok(matchCtv(p, 'ctv-0007'));
  assert.ok(matchCtv(p, ''));
  assert.ok(!matchCtv(p, 'tran'));
});

test('proposalPayload trims, lowercases the email and drops empty optional fields', () => {
  assert.deepEqual(proposalPayload({ full_name: '  Lê   Văn A ', email: ' A@B.VN ', phone: '', note: '' }),
    { data: { full_name: 'Lê Văn A', email: 'a@b.vn' } });
  assert.ok(proposalPayload({ full_name: 'A', email: 'abc' }).error);
  assert.ok(proposalPayload({ full_name: '', email: 'a@b.vn' }).error);
});

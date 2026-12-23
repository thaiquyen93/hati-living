// SMART PROPERTY client helpers. fold() must give the same keys as hati_property.fold() in the database
// (expected values below were produced by the database function on the same inputs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fold, matchesQuery, propertyError, buildingPayload, buildingTags, newRequestId, NETWORK_MESSAGE } from '../src/lib/hati-property.mjs';

test('fold: same output as the database function', () => {
  assert.equal(fold('  Tòa  Thử Nghiệm  HP '), 'toa thu nghiem hp');
  assert.equal(fold('99/9 Đường Thử Nghiệm, Phường 25, Bình Thạnh'), '99/9 duong thu nghiem phuong 25 binh thanh');
  assert.equal(fold('ĐƯỜNG LÊ QUANG ĐỊNH – P.14'), 'duong le quang dinh p 14');
  assert.equal(fold('ÀÁẢÃẠĂẰẮẲẴẶÂẦẤẨẪẬÈÉẺẼẸÊỀẾỂỄỆÌÍỈĨỊÒÓỎÕỌÔỒỐỔỖỘƠỜỚỞỠỢÙÚỦŨỤƯỪỨỬỮỰỲÝỶỸỴĐ'),
    'aaaaaaaaaaaaaaaaaeeeeeeeeeeeiiiiiooooooooooooooooouuuuuuuuuuuyyyyyd');
  assert.equal(fold('Nhà\tTrọ #12 (CHDV) Gò Vấp'), 'nha tro 12 chdv go vap');
});

test('fold: decomposed input, empty values', () => {
  assert.equal(fold('Tho\u0300a nha\u0300'), 'thoa nha');
  assert.equal(fold(null), '');
  assert.equal(fold(undefined), '');
  assert.equal(fold('  --  '), '');
});

test('matchesQuery: every word, accents ignored', () => {
  const text = 'Tòa Sunrise · Nguyễn Gia Trí, Phường 25, Bình Thạnh';
  assert.equal(matchesQuery(text, 'sunrise nguyen'), true);
  assert.equal(matchesQuery(text, 'NGUYỄN gia'), true);
  assert.equal(matchesQuery(text, 'sunrise go vap'), false);
  assert.equal(matchesQuery(text, '   '), true);
});

test('propertyError: codes, submit_room messages, everything else generic', () => {
  assert.match(propertyError({ message: 'stale' }), /người khác cập nhật/);
  assert.match(propertyError({ message: 'denied' }), /không có quyền/);
  assert.match(propertyError('missing_owner_phone'), /số điện thoại chủ nhà/);
  assert.equal(propertyError({ message: 'Giá thuê không hợp lệ' }), 'Giá thuê không hợp lệ');
  const generic = propertyError({ message: 'duplicate key value violates unique constraint "audit_post_request"' });
  assert.match(generic, /Không thể hoàn tất/);
  assert.equal(propertyError({ message: '<b>Lỗi</b>' }), generic);
  assert.equal(propertyError(null), '');
  assert.match(NETWORK_MESSAGE, /Mất kết nối/);
});

test('buildingPayload: only known fields, strings only', () => {
  const out = buildingPayload({ name: 'Tòa A', city: 'TP. Hồ Chí Minh', owner_phone: 901234567, extra: 'x', rev: 3 });
  assert.deepEqual(Object.keys(out).sort(), ['city', 'district', 'name', 'owner_name', 'owner_phone', 'owner_zalo',
    'private_note', 'public_note', 'real_address', 'street', 'ward']);
  assert.equal(out.name, 'Tòa A');
  assert.equal(out.owner_phone, '');
  assert.equal(buildingPayload(null).name, '');
});

test('buildingTags: room → building, archived and malformed skipped', () => {
  const map = buildingTags([
    { room: 'r1', building: 'b1', name: 'Tòa A' },
    { room: 'r2', building: 'b2', name: 'Tòa B', archived: true },
    { room: 'r3', building: 5, name: 'x' },
    { room: 'r4', building: 'b4', name: 'Tòa D', code: 'TD', floor: 3, unit: 'P301' },
    { room: 'r5', building: 'b5', name: 'Tòa E', code: 7, floor: 1.5, unit: {} },
    null,
  ]);
  assert.deepEqual([...map.entries()], [
    ['r1', { id: 'b1', name: 'Tòa A', code: null, floor: null, unit: null }],
    ['r4', { id: 'b4', name: 'Tòa D', code: 'TD', floor: 3, unit: 'P301' }],
    ['r5', { id: 'b5', name: 'Tòa E', code: null, floor: null, unit: null }],
  ]);
  assert.equal(buildingTags('nope').size, 0);
});

test('newRequestId: v4 UUID the database accepts, also without randomUUID', () => {
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
  assert.match(newRequestId(), uuid);
  const legacy = { getRandomValues: a => { for (let i = 0; i < a.length; i++) a[i] = (i * 37 + 11) & 255; return a; } };
  const id = newRequestId(legacy);
  assert.match(id, uuid);
  assert.notEqual(newRequestId(), newRequestId());
});

test('unitLabel, normalizeCode and suggestCode follow the database rules', async () => {
  const { unitLabel, normalizeCode, suggestCode } = await import('../src/lib/hati-property.mjs');
  assert.equal(unitLabel('HDV', 'P101'), 'HDV · P101');
  assert.equal(unitLabel('HDV', ''), 'HDV');
  assert.equal(unitLabel(null, 'P1'), 'P1');
  assert.equal(normalizeCode(' hoàng 1 '), 'HOANG-1');
  assert.equal(normalizeCode('lh-2'), 'LH-2');
  assert.equal(normalizeCode('a'), '');
  assert.equal(normalizeCode('a b c d e f g h'), '');
  assert.equal(normalizeCode('x--y'), '');
  assert.equal(suggestCode('Tòa nhà HATI Dịch Vọng'), 'HDV');
  assert.equal(suggestCode('Chung cư mini Láng Hạ 2'), 'LH2');
  assert.equal(suggestCode('Toà'), 'TOA');
});

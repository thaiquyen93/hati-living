// Posting into a building: recent buildings, next room number, room-number clashes, floor-map states, copying a room.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pushRecent, suggestUnit, unitClashes, tileState, copyFrom, RECENT_MAX, unitKey, planFloor, batchClashes } from '../src/app/rooms/new/building-step.mjs';

const r = (floor, unit, extra = {}) => ({ floor, unit, code: null, ...extra });

test('pushRecent: newest first, no duplicates, capped, junk dropped', () => {
  const a = { id: 'a', name: 'Tòa A', place: 'Q1' }, b = { id: 'b', name: 'Tòa B', place: '' };
  assert.deepEqual(pushRecent([a], b).map((x) => x.id), ['b', 'a']);
  assert.deepEqual(pushRecent([a, b], a).map((x) => x.id), ['a', 'b']);
  const many = Array.from({ length: 10 }, (_, i) => ({ id: 'x' + i, name: 'T' + i, place: '' }));
  assert.equal(pushRecent(many).length, RECENT_MAX);
  assert.deepEqual(pushRecent('not a list'), []);
  assert.deepEqual(pushRecent([null, 3, { id: '', name: 'x' }, { id: 'c' }, { id: 'd', name: 'D', place: 7, extra: 1 }]), [{ id: 'd', name: 'D', place: '' }]);
});

test('suggestUnit: next number on the floor, same prefix and width', () => {
  const rooms = [r(3, 'P.301'), r(3, 'P.305'), r(3, 'P.302'), r(4, 'P.401')];
  assert.equal(suggestUnit(rooms, 3), 'P.306');
  assert.equal(suggestUnit([r(2, 'A9'), r(2, 'A10')], 2), 'A11');
  assert.equal(suggestUnit([r(1, '007')], 1), '008');
});

test('suggestUnit: skips numbers already used anywhere in the building', () => {
  assert.equal(suggestUnit([r(3, 'P.301'), r(null, 'p 302')], 3), 'P.303');
});

test('suggestUnit: empty floor follows the building pattern <prefix><floor><2 digits>', () => {
  assert.equal(suggestUnit([r(3, 'P.301'), r(3, 'P.302')], 5), 'P.501');
  assert.equal(suggestUnit([r(2, '201')], 7), '701');
  assert.equal(suggestUnit([r(10, 'A1002')], 11), 'A1101');
});

test('suggestUnit: nothing to go by', () => {
  assert.equal(suggestUnit([], 3), '');
  assert.equal(suggestUnit([r(3, 'Phòng góc')], 3), '');
  assert.equal(suggestUnit([r(3, 'P.301')], null), '');
  assert.equal(suggestUnit([r(3, 'P.301')], 0), '');
  assert.equal(suggestUnit([r(3, 'P1')], 4), '');
});

test('unitClashes: same number ignoring case, accents and punctuation; floors must match when both known', () => {
  const rooms = [r(3, 'P.302', { code: 'A' }), r(4, 'P1', { code: 'B' }), r(null, 'Phòng Góc', { code: 'C' })];
  assert.deepEqual(unitClashes(rooms, 3, 'p 302').map((x) => x.code), ['A']);
  assert.deepEqual(unitClashes(rooms, null, 'P302').map((x) => x.code), ['A']);  // same as the database unit_key since v2
  assert.deepEqual(unitClashes(rooms, null, 'p.302').map((x) => x.code), ['A']);
  assert.deepEqual(unitClashes(rooms, 2, 'P1').map((x) => x.code), []);
  assert.deepEqual(unitClashes(rooms, 9, 'phong goc').map((x) => x.code), ['C']);
  assert.deepEqual(unitClashes(rooms, 3, '  '), []);
});

test('tileState: open, pending, closed', () => {
  assert.equal(tileState({ status: 'available', approval: 'approved' }, true), 'open');
  assert.equal(tileState({ status: 'available', approval: 'pending' }, true), 'pending');
  assert.equal(tileState({ status: 'available', approval: 'rejected' }, true), 'closed');
  assert.equal(tileState({ status: 'rented', approval: 'approved' }, true), 'closed');
  assert.equal(tileState({ status: 'available' }, false), 'open');
  assert.equal(tileState({ status: 'reserved' }, false), 'closed');
});

test('copyFrom: price in dong, never the room number', () => {
  assert.deepEqual(copyFrom({ price: 5200000, area: 28, design: 'studio', floor: 3 }), { price: '5200000', area: '28', design: 'studio', floor: '3' });
  assert.deepEqual(copyFrom({ price: 4750000, area: null, design: 'other', floor: null }), { price: '4750000', area: '', design: '', floor: '' });
  assert.deepEqual(copyFrom({ price: 0, area: 0, design: null, floor: 0 }), { price: '', area: '', design: '', floor: '0' });
  assert.equal('unit' in copyFrom({ price: 1, area: 1, design: null, floor: 1 }), false);
});

test('unitKey matches the database unit_key (spaces, case, accents, dashes)', () => {
  assert.equal(unitKey('P 101'), 'p101');
  assert.equal(unitKey('P-101'), 'p101');
  assert.equal(unitKey('Phòng 1'), 'phong1');
  assert.deepEqual(unitClashes([{ floor: 1, unit: 'P101' }], 1, 'p 101').length, 1);
});

test('planFloor continues the floor, follows the building pattern, or starts <floor>01', () => {
  const rooms = [{ floor: 1, unit: 'P101' }, { floor: 1, unit: 'P102' }];
  assert.deepEqual(planFloor(rooms, 1, 3), ['P103', 'P104', 'P105']);
  assert.deepEqual(planFloor(rooms, 2, 2), ['P201', 'P202']);
  assert.deepEqual(planFloor([], 3, 2), ['301', '302']);
  assert.deepEqual(planFloor([], null, 2), ['1', '2']);
  assert.equal(planFloor([], 2, 999).length, 50);
});

test('batchClashes flags rows sharing a unit on compatible floors only', () => {
  const rows = [{ floor: 1, unit: 'P101' }, { floor: 1, unit: 'p-101' }, { floor: 2, unit: 'P101' }, { floor: null, unit: 'P201' }, { floor: 2, unit: 'P201' }];
  assert.deepEqual([...batchClashes(rows)].sort(), [0, 1, 3, 4]);
});

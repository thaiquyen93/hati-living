// Building page helpers: rooms grouped by floor, floor labels and phone links.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { groupByFloor, floorLabel, phoneDigits } from '../src/app/buildings/floors.mjs';

const r = (code, floor, unit) => ({ code, floor, unit });

test('groupByFloor: floors ascending, no floor last, units in natural order', () => {
  const groups = groupByFloor([r('A', 2, 'P10'), r('B', null, null), r('C', 1, 'P2'), r('D', 2, 'P2'), r('E', -1, 'H1'), r('F', 1, null), r('G', 0, 'G1')]);
  assert.deepEqual(groups.map((g) => g.floor), [-1, 0, 1, 2, null]);
  assert.deepEqual(groups.find((g) => g.floor === 2).rooms.map((x) => x.code), ['D', 'A']);
  assert.deepEqual(groups.find((g) => g.floor === 1).rooms.map((x) => x.code), ['C', 'F']);
});

test('groupByFloor: empty input, input left unchanged', () => {
  assert.deepEqual(groupByFloor([]), []);
  const input = [r('B', 1, '2'), r('A', 1, '1')];
  groupByFloor(input);
  assert.deepEqual(input.map((x) => x.code), ['B', 'A']);
});

test('floorLabel', () => {
  assert.equal(floorLabel(3), 'Tầng 3');
  assert.equal(floorLabel(0), 'Tầng trệt');
  assert.equal(floorLabel(-2), 'Tầng hầm 2');
  assert.equal(floorLabel(null), 'Chưa ghi tầng');
});

test('phoneDigits: only phone-like values', () => {
  assert.equal(phoneDigits('0912 000 111'), '0912000111');
  assert.equal(phoneDigits('+84 912.000.111'), '+84912000111');
  assert.equal(phoneDigits('gọi sau 18h'), '');
  assert.equal(phoneDigits('123'), '');
  assert.equal(phoneDigits(null), '');
});

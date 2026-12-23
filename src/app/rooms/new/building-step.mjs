// Posting into a building (/rooms/new): pure helpers for the building picker and the floor map.
// Data comes from public.hati_property ('list' and 'get'); nothing here talks to the database.
import { fold } from '../../../lib/hati-property.mjs';

export const RECENT_KEY = 'hati:post-buildings:v1';
export const RECENT_MAX = 6;

/** Design codes of the posting form → labels (same list as the form's select). */
export const DESIGN_LABEL = Object.freeze({ studio: 'Studio', duplex: 'Duplex', '1pn': '1 phòng ngủ', '2pn': '2 phòng ngủ', '3pn': '3 phòng ngủ', gac: 'Có gác' });

/**
 * Recent buildings, newest first, without duplicates, at most `max`.
 * @param {unknown} list stored value (anything: it may be stale or hand-edited)
 * @param {{id:string;name:string;place:string}|null} [entry] building just used
 */
export function pushRecent(list, entry = null, max = RECENT_MAX) {
  const ok = (x) => x && typeof x === 'object' && typeof x.id === 'string' && typeof x.name === 'string' && x.id && x.name;
  const old = Array.isArray(list) ? list.filter(ok).map((x) => ({ id: x.id, name: x.name, place: typeof x.place === 'string' ? x.place : '' })) : [];
  const next = entry && ok(entry) ? [{ id: entry.id, name: entry.name, place: entry.place ?? '' }, ...old] : old;
  const seen = new Set();
  return next.filter((x) => (seen.has(x.id) ? false : (seen.add(x.id), true))).slice(0, max);
}

/** Room numbers compare as text with numbers in natural order: P2 before P10. */
const natural = new Intl.Collator('vi', { numeric: true, sensitivity: 'base' });
const NUMBERED = /^(.*?)(\d+)$/;

/**
 * Suggests the next free room number on a floor from the numbers already used in the building.
 * - Numbers on the floor: the highest + 1, same prefix and width (P.302, P.305 → P.306).
 * - None on the floor: the building's pattern "<prefix><floor><2 digits>" (P.301 on floor 3 → P.401 on floor 4).
 * Returns '' when there is nothing to go by.
 * @param {readonly {floor:number|null;unit:string|null}[]} rooms
 * @param {number|null} floor
 */
export function suggestUnit(rooms, floor) {
  const used = new Set(rooms.map((r) => fold(r.unit)).filter(Boolean));
  const free = (unit) => unit && unit.length <= 30 && !used.has(fold(unit));
  const onFloor = rooms.filter((r) => r.floor === floor && r.unit && NUMBERED.test(r.unit.trim()));
  if (onFloor.length) {
    const top = onFloor.map((r) => r.unit.trim()).sort(natural.compare).at(-1);
    const [, prefix, digits] = top.match(NUMBERED);
    for (let n = Number(digits) + 1, i = 0; i < 200; n++, i++) {
      const unit = prefix + String(n).padStart(digits.length, '0');
      if (free(unit)) return unit;
    }
    return '';
  }
  if (typeof floor !== 'number' || floor < 1) return '';
  for (const r of rooms) {
    const m = typeof r.floor === 'number' && r.floor >= 1 && r.unit ? r.unit.trim().match(/^(\D*)(\d+)$/) : null;
    if (!m || !m[2].startsWith(String(r.floor)) || m[2].length !== String(r.floor).length + 2) continue;
    for (let n = 1; n < 100; n++) {
      const unit = m[1] + floor + String(n).padStart(2, '0');
      if (free(unit)) return unit;
    }
  }
  return '';
}

/**
 * Rooms of the building already using this room number (accents, case and punctuation ignored).
 * When both floors are known they must match too: "P1" on two different floors is not a clash.
 * @template {{floor:number|null;unit:string|null}} R
 * @param {readonly R[]} rooms @param {number|null} floor @param {string} unit @returns {R[]}
 */
export function unitClashes(rooms, floor, unit) {
  const key = unitKey(unit);
  if (!key) return [];
  return rooms.filter((r) => unitKey(r.unit) === key && (floor === null || r.floor === null || r.floor === floor));
}

/** Same key as hati_property.unit_key in the database: folded, without spaces ("P 101" = "p101" = "P-101"). */
export function unitKey(unit) {
  return fold(unit).replace(/ /g, '');
}

/**
 * Room numbers for `count` new rooms on one floor, after the rooms already there (and the batch so far).
 * Uses suggestUnit; with nothing to go by: "<prefix><floor><01..>" from floor 1 up, else "<prefix>1, 2…".
 * @param {readonly {floor:number|null;unit:string|null}[]} rooms @param {number|null} floor @param {number} count
 * @param {string} [prefix] @returns {string[]}
 */
export function planFloor(rooms, floor, count, prefix = '') {
  const all = [...rooms];
  const out = [];
  const used = () => new Set(all.map((r) => unitKey(r.unit)).filter(Boolean));
  for (let i = 0, n = 1; out.length < Math.min(Math.max(count, 0), 50) && i < 500; i++) {
    let unit = suggestUnit(all, floor);
    if (!unit) {
      const taken = used();
      do { unit = typeof floor === 'number' && floor >= 1 ? `${prefix}${floor}${String(n).padStart(2, '0')}` : `${prefix}${n}`; n++; }
      while (taken.has(unitKey(unit)) && n < 1000);
    }
    out.push(unit);
    all.push({ floor, unit });
  }
  return out;
}

/**
 * Indexes of rows in one batch that share a room number with another row of the batch (floors compatible).
 * @param {readonly {floor:number|null;unit:string|null}[]} rows @returns {Set<number>}
 */
export function batchClashes(rows) {
  const out = new Set();
  rows.forEach((a, i) => rows.forEach((b, j) => {
    if (i < j && unitKey(a.unit) && unitKey(a.unit) === unitKey(b.unit) && (a.floor === null || b.floor === null || a.floor === b.floor)) {
      out.add(i); out.add(j);
    }
  }));
  return out;
}

/**
 * How one room of the building shows on the floor map.
 * @param {{status:string|null;approval?:string|null}} room @param {boolean} manage
 * @returns {'open'|'pending'|'closed'}
 *   open: listed and visible to customers · pending: waiting for approval · closed: rented, reserved, under repair or rejected
 */
export function tileState(room, manage) {
  if (manage && room.approval === 'pending') return 'pending';
  if (room.status === 'available' && (!manage || room.approval === 'approved')) return 'open';
  return 'closed';
}

/**
 * Form values copied from a room of the building to post a similar one (never its number: that is another room).
 * Prices come from the database in đồng; the form asks for millions.
 * @param {{price:number|null;area:number|null;design:string|null;floor:number|null}} room
 */
export function copyFrom(room) {
  const million = typeof room.price === 'number' && room.price > 0 ? String(Math.round(room.price / 10000) / 100) : '';
  return {
    price: million,
    area: typeof room.area === 'number' && room.area > 0 ? String(room.area) : '',
    design: room.design && Object.hasOwn(DESIGN_LABEL, room.design) ? room.design : '',
    floor: typeof room.floor === 'number' ? String(room.floor) : '',
  };
}

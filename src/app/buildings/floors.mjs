// Groups the rooms of one building by floor for the building page: floors in ascending order (rooms without a floor
// last), rooms inside a floor by room number in natural order (P2 before P10), then by code.
const units = new Intl.Collator('vi', { numeric: true, sensitivity: 'base' });

/** @template {{floor:number|null;unit:string|null;code:string|null}} R @param {readonly R[]} rooms @returns {{floor:number|null;rooms:R[]}[]} */
export function groupByFloor(rooms) {
  const groups = new Map();
  for (const room of rooms) {
    const floor = typeof room.floor === 'number' && Number.isFinite(room.floor) ? room.floor : null;
    if (!groups.has(floor)) groups.set(floor, []);
    groups.get(floor).push(room);
  }
  const byUnit = (a, b) => units.compare(a.unit ?? '\uffff', b.unit ?? '\uffff') || units.compare(a.code ?? '', b.code ?? '');
  return [...groups.entries()]
    .sort(([a], [b]) => (a === null ? 1 : b === null ? -1 : a - b))
    .map(([floor, list]) => ({ floor, rooms: list.sort(byUnit) }));
}

/** Label of one floor group. */
export const floorLabel = (floor) => (floor === null ? 'Chưa ghi tầng' : floor === 0 ? 'Tầng trệt' : floor < 0 ? `Tầng hầm ${-floor}` : `Tầng ${floor}`);

/** Digits of a Vietnamese phone number for tel: and Zalo links, or '' when it does not look like one. */
export function phoneDigits(value) {
  const raw = String(value ?? '').trim();
  if (!/^[+0-9 .()-]+$/.test(raw)) return '';
  const digits = raw.replace(/\D/g, '');
  if (digits.length < 9 || digits.length > 15) return '';
  return raw.startsWith('+') ? '+' + digits : digits;
}

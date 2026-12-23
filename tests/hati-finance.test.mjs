import test from 'node:test';
import assert from 'node:assert/strict';
import {
  vnd, pct, cleanMoney, financeError, issueText, reasonText, suggestionText, bonusText, holderName, parseSlots, dealPayload,
  monthOf, todayVN, monthLabel, dayLabel, csvCell, toCsv, exportRows,
  POLICY_EDITABLE, policyFields, policyField, policyInput, policyParse, policyShow, policyDiff, policyState,
} from '../src/lib/hati-finance.mjs';

const people = [
  { id: 'a', code: 'HT-NV-001', name: 'Nguyễn Văn An' },
  { id: 'b', code: 'HT-NV-002', name: 'Trần Thị Bình' },
  { id: 'c', code: 'HT-MG-001', name: 'Lê Văn Cường' },
  { id: 'd', code: 'HT-NV-003', name: 'Phạm Dũng' },
  { id: 'e', code: 'HT-NV-004', name: 'Phạm Dũng' },
];

test('money and percent formatting never turns an unknown into 0', () => {
  assert.equal(vnd(1323000).replace(/\s/g, ' '), '1.323.000 ₫');
  assert.equal(vnd(null), '—');
  assert.equal(vnd(undefined), '—');
  assert.equal(vnd(''), '—');
  assert.equal(vnd(0).replace(/\s/g, ' '), '0 ₫');
  assert.equal(pct(2500), '25%');
  assert.equal(pct(7500), '75%');
  assert.equal(pct(null), '—');
  assert.equal(cleanMoney('4.900.000 ₫'), '4900000');
  assert.equal(cleanMoney('4,900,000'), '4900000');
  assert.equal(cleanMoney(''), '');
});

test('M/S quick syntax covers the agreed cases', () => {
  assert.deepEqual(parseSlots('M(HT-NV-001)+S(HT-NV-002)', people).slots, { M1: 'a', M2: 'a', S1: 'b', S2: 'b' });
  assert.deepEqual(parseSlots('M(nv001)+S(NV-002, HT-MG-001)', people).slots, { M1: 'a', M2: 'a', S1: 'b', S2: 'c' });
  assert.deepEqual(parseSlots('M(NV-001)+S(NV-001,NV-002)', people).slots, { M1: 'a', M2: 'a', S1: 'a', S2: 'b' });
  assert.deepEqual(parseSlots('M(NV-001,NV-002)+S(MG-001,NV-003)', people).slots, { M1: 'a', M2: 'b', S1: 'c', S2: 'd' });
  assert.deepEqual(parseSlots('MS(Nguyen Van An)', people).slots, { M1: 'a', M2: 'a', S1: 'a', S2: 'a' });
  assert.deepEqual(parseSlots('M(CTY)+S(NV-001,NV-002)', people).slots, { M1: 'company', M2: 'company', S1: 'a', S2: 'b' });
  assert.deepEqual(parseSlots('M(công ty)', people).slots, { M1: 'company', M2: 'company' });
});

test('M/S quick syntax refuses what it cannot resolve exactly', () => {
  assert.match(parseSlots('M(Phạm Dũng)', people).error, /trùng nhiều người/);
  assert.match(parseSlots('M(L18)', people).error, /Không tìm thấy/);
  assert.match(parseSlots('M(NV-001,NV-002,MG-001)', people).error, /tối đa 2/);
  assert.match(parseSlots('MS(NV-001,NV-002)', people).error, /một người/);
  assert.match(parseSlots('M(NV-001)+M(NV-002)', people).error, /một lần/);
  assert.match(parseSlots('MS(NV-001)+S(NV-002)', people).error, /một lần/);
  assert.match(parseSlots('X(NV-001)', people).error, /Không hiểu/);
  assert.match(parseSlots('', people).error, /M\(A\)/);
  assert.match(parseSlots('M()', people).error, /Thiếu người/);
});

test('error, issue, reason and suggestion texts', () => {
  assert.match(financeError({ message: 'conflict_of_interest' }), /không được tự duyệt/);
  assert.match(financeError({ message: 'invalid_slot_s2' }), /suất S2/);
  assert.match(financeError({ message: 'permission denied for function hati_finance' }), /không có quyền/);
  assert.match(financeError(new Error('Failed to fetch')), /kết nối/);
  assert.match(financeError({ message: 'something_new' }), /something_new/);
  assert.match(issueText({ code: 'remainder', remainder: 2 }), /dư 2/);
  assert.match(issueText({ code: 'slot_unassigned', slot: 'S1' }), /S1$/);
  assert.match(issueText('ctv_cost_unconfirmed'), /ghi 0 nếu không có/);
  assert.match(reasonText({ code: 'maintenance_failed_rate', above: 10000000 }), /trên 10\.000\.000/);
  assert.match(reasonText('gdtc_event'), /GDTC/);
  assert.match(suggestionText({ code: 'promote_review', to: 2, at: 20000000 }), /lên cấp 2/);
  assert.match(suggestionText({ code: 'official_review_2m', pending: true }), /chờ quy tắc/);
  assert.equal(bonusText({ code: 'target_first', amount: 1000000, pending: true }), 'Thưởng đạt mốc doanh thu lần đầu 1.000.000 ₫ — chờ Admin duyệt');
  assert.match(bonusText({ code: 'best_month_candidate', pending: true }), /chờ xếp hạng.*chờ Admin duyệt/);
  assert.equal(holderName('company'), 'Công ty (CTY)');
  assert.equal(holderName('x', { x: 'An' }), 'An');
  assert.equal(holderName(null), 'Chưa gán');
});

test('deal payload keeps unknown costs empty (never 0) and cleans money', () => {
  const p = dealPayload({ request_id: 'r', room_label: ' P1 ', customer_name: 'A', customer_phone: '0912 000 111', rent: '4.900.000',
    rate_pct: '27', support: '', ctv_cost: '323.000', slots: { M1: 'a', M2: 'a' } });
  assert.equal(p.request_id, 'r');
  assert.equal(p.id, undefined);
  assert.equal(p.room_label, 'P1');
  assert.equal(p.rent, '4900000');
  assert.equal(p.support, '');
  assert.equal(p.ctv_cost, '323000');
  assert.deepEqual(p.slots, { M1: 'a', M2: 'a', S1: null, S2: null });
  const e = dealPayload({ id: 'x', revision: 3, request_id: 'r' });
  assert.equal(e.id, 'x');
  assert.equal(e.revision, 3);
  assert.equal(e.request_id, undefined);
});

test('dates in Vietnam time', () => {
  const lateUtc = new Date('2026-11-30T18:30:00Z');   // 01:30 on 1 Dec in Vietnam
  assert.equal(monthOf(lateUtc), '2026-12-01');
  assert.equal(todayVN(lateUtc), '2026-12-01');
  assert.equal(monthLabel('2026-12-01'), 'Tháng 12/2026');
  assert.equal(dayLabel('2026-12-10'), '10/12/2026');
  assert.equal(dayLabel(null), '—');
});

test('CSV for Excel: BOM, numbers kept, formulas neutralised', () => {
  assert.equal(csvCell(1323000), '1323000');
  assert.equal(csvCell(-223000), '-223000');
  assert.equal(csvCell('=SUM(A1)'), `"'=SUM(A1)"`);
  assert.equal(csvCell('a"b'), '"a""b"');
  assert.equal(csvCell(null), '');
  const csv = toCsv(['A', 'B'], [[1, 'x']]);
  assert.ok(csv.startsWith('\uFEFF"A","B"\r\n'));
  const { header, rows } = exportRows([{ code: 'GD000001', status: 'approved', rent: 4900000, gross: '1323000', net: '1000000', remainder: '0',
    slots: { M1: { holder: 'An', amount: 250000 }, S2: { holder: 'CTY', amount: 250000 } } }]);
  assert.equal(header.length, rows[0].length);
  assert.equal(rows[0][1], 'Đã duyệt');
  assert.equal(rows[0][9], 1323000);
  assert.equal(rows[0][16], 'An');
  assert.equal(rows[0][23], 250000);
  assert.equal(rows[0][19], null);
});

// ── Phiên bản chính sách: only whitelisted numbers are editable; formulas, rounding and clauses never are ──
const policyBody = {
  name: 'P', open: { gdtc_event: 'x' }, decided: { tier1_rounding: 'y' },
  tier1: { slots: { M1: 2500, M2: 2500, S1: 2500, S2: 2500 }, rounding: 'floor_company' },
  tier2: { attendance_included_bp: 500, rounding: 'floor',
    FT: { probation: { rate_bp: 4000, high_from: 20000000 }, grades: { 1: { above: 10000000, rate_bp: 4500 } }, promote_at: { 1: 20000000 },
      bonus: { best_month: { above: 30000000, amounts: [2000000, 1500000, 1000000] } }, review: { leader_6m: 120000000 } },
    PT: { review: { to_full_time_day: 30 } } },
};

test('policy editor lists exactly the whitelisted numbers, labelled and grouped', () => {
  const f = policyFields(policyBody);
  assert.deepEqual(f.map(x => x.path), ['tier1.slots.M1', 'tier1.slots.M2', 'tier1.slots.S1', 'tier1.slots.S2', 'tier2.attendance_included_bp',
    'tier2.FT.probation.rate_bp', 'tier2.FT.probation.high_from', 'tier2.FT.grades.1.above', 'tier2.FT.grades.1.rate_bp', 'tier2.FT.promote_at.1',
    'tier2.FT.bonus.best_month.above', 'tier2.FT.bonus.best_month.amounts.0', 'tier2.FT.bonus.best_month.amounts.1', 'tier2.FT.bonus.best_month.amounts.2',
    'tier2.FT.review.leader_6m', 'tier2.PT.review.to_full_time_day']);
  assert.equal(f.some(x => /rounding|open|decided|name/.test(x.path)), false);
  assert.deepEqual(policyField('tier2.FT.grades.3.rate_bp'), { group: 'Full-time · Cấp', label: 'Cấp 3 · tỷ lệ' });
  assert.deepEqual(policyField('tier2.PT.promote_at.2'), { group: 'Part-time · Cấp', label: 'Mốc xét từ cấp 2 lên cấp 3' });
  assert.equal(policyField('tier2.FT.bonus.best_month.amounts.2').label, 'Thưởng tháng xuất sắc · hạng 3');
  assert.equal(f.find(x => x.path === 'tier2.PT.review.to_full_time_day').unit, 'day');
  assert.equal(POLICY_EDITABLE.test('tier1.rounding'), false);
  assert.equal(POLICY_EDITABLE.test('tier2.FT.grades.7.rate_bp'), false);
});

test('policy numbers: % in and out of basis points, money and day checked like the database', () => {
  assert.equal(policyInput(2500, 'bp'), '25');
  assert.equal(policyInput(667, 'bp'), '6,67');
  assert.equal(policyParse('25', 'bp'), 2500);
  assert.equal(policyParse('6,67', 'bp'), 667);
  assert.equal(policyParse('45%', 'bp'), 4500);
  assert.equal(policyParse('100', 'bp'), 10000);
  assert.equal(policyParse('100,5', 'bp'), null);
  assert.equal(policyParse('6,675', 'bp'), null);
  assert.equal(policyParse('-5', 'bp'), null);
  assert.equal(policyParse('20.000.000 ₫', 'vnd'), 20000000);
  assert.equal(policyParse('1e6', 'vnd'), null);
  assert.equal(policyParse('', 'vnd'), null);
  assert.equal(policyParse('31', 'day'), 31);
  assert.equal(policyParse('0', 'day'), null);
  assert.equal(policyShow(4500, 'bp'), '45%');
  assert.equal(policyShow(30, 'day'), 'ngày 30');
});

test('policy diff and version state', () => {
  const next = structuredClone(policyBody);
  next.tier1.slots.M1 = 3000; next.tier1.slots.S2 = 2000; next.open = {};
  assert.deepEqual(policyDiff(policyBody, next).map(d => `${d.path}:${d.from}>${d.to}`), ['tier1.slots.M1:2500>3000', 'tier1.slots.S2:2500>2000']);
  assert.equal(policyState({ id: 'a', status: 'draft', effective_from: '2027-01-01' }, 'b', '2026-12-18'), 'draft');
  assert.equal(policyState({ id: 'b', status: 'active', effective_from: '2026-12-01' }, 'b', '2026-12-18'), 'current');
  assert.equal(policyState({ id: 'c', status: 'active', effective_from: '2027-01-01' }, 'b', '2026-12-18'), 'scheduled');
  assert.equal(policyState({ id: 'd', status: 'active', effective_from: '2026-11-01' }, 'b', '2026-12-18'), 'replaced');
  assert.equal(policyState({ id: 'e', status: 'discarded', effective_from: '2027-01-01' }, 'b', '2026-12-18'), 'discarded');
});

test('new error codes have Vietnamese messages', () => {
  for (const code of ['allocation_mismatch', 'invalid_path', 'invalid_value', 'invalid_slots', 'invalid_effective_from', 'period_closed',
    'clauses_changed', 'in_use', 'too_many_drafts', 'invalid_chat', 'too_soon', 'test_not_sent', 'invalid_base_id', 'invalid_values', 'invalid_name']) {
    assert.doesNotMatch(financeError({ message: code }), /Không thực hiện được/, code);
  }
});

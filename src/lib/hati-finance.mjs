// HATI FINANCE — pure helpers for the finance screens (public.hati_finance).
// No money is computed here: every amount on screen comes from the server engine. These helpers only format,
// label, parse the M/S quick syntax into slot holders and build request payloads.

const fold = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().trim();

/** "1.323.000 ₫", or an em dash when there is no amount (never 0 for an unknown value). */
export function vnd(n) {
  if (n === null || n === undefined || n === '' || !Number.isFinite(Number(n))) return '—';
  return new Intl.NumberFormat('vi-VN').format(Number(n)) + ' ₫';
}

/** Share in basis points as a percent: 2500 -> "25%", 4500 -> "45%". */
export function pct(bp) {
  if (bp === null || bp === undefined || !Number.isFinite(Number(bp))) return '—';
  return new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 }).format(Number(bp) / 100) + '%';
}

/** Digits of a money field as typed ("4.900.000 ₫", "4,900,000") -> "4900000"; empty stays empty. */
export function cleanMoney(v) {
  return String(v ?? '').replace(/[\s.,₫đĐ]/g, '').replace(/vnd$/i, '');
}

const MESSAGES = Object.freeze({
  auth_required: 'Phiên đăng nhập đã hết. Hãy đăng nhập lại.',
  forbidden: 'Bạn không có quyền thực hiện thao tác này.',
  not_found: 'Không tìm thấy mục này hoặc bạn không có quyền xem.',
  stale: 'Dữ liệu vừa được người khác cập nhật. Hãy tải lại rồi thao tác lại.',
  bad_status: 'Trạng thái hiện tại không cho phép thao tác này.',
  incomplete: 'Còn thiếu thông tin bắt buộc (ngày giao dịch, giá thuê, hỗ trợ, chi phí CTV hoặc người nhận suất). Hoàn thiện rồi gửi duyệt.',
  blocked: 'Phân bổ chưa hợp lệ nên chưa thể duyệt. Xem các cảnh báo trong bảng phân bổ.',
  conflict_of_interest: 'Bạn có quyền lợi trong mục này nên không được tự duyệt. Cần một người duyệt khác.',
  visit_has_deal: 'Báo dẫn này đã có báo cọc. Mở báo cọc đã có thay vì tạo mới.',
  invalid_visit_id: 'Báo dẫn không hợp lệ hoặc bạn không có quyền dùng.',
  invalid_room_id: 'Phòng không hợp lệ.',
  invalid_room_code: 'Không tìm thấy mã phòng này trong kho phòng.',
  invalid_room_label: 'Cần chọn phòng hoặc nhập mã/địa chỉ phòng.',
  invalid_customer_name: 'Cần nhập tên khách (tối đa 150 ký tự).',
  invalid_customer_phone: 'Số điện thoại khách không hợp lệ (VN 10 số bắt đầu bằng 0, hoặc số quốc tế dạng +…).',
  invalid_rent: 'Giá thuê phải là số nguyên VND.',
  invalid_deposit: 'Tiền cọc phải là số nguyên VND.',
  invalid_rate_pct: 'Tỷ lệ hoa hồng chủ nhà là số phần trăm, tối đa 4 chữ số thập phân (ví dụ 27 hoặc 6,67).',
  invalid_gross_fixed: 'Hoa hồng cố định phải là số nguyên VND.',
  invalid_support: 'Hỗ trợ phải là số nguyên VND.',
  invalid_ctv_cost: 'Chi phí CTV phải là số nguyên VND.',
  invalid_saler_id: 'Saler phụ trách không hợp lệ.',
  invalid_ctv_user: 'CTV không hợp lệ.',
  invalid_deal_date: 'Ngày giao dịch không hợp lệ.',
  invalid_doc_ref: 'Mã/đường dẫn chứng từ tối đa 300 ký tự.',
  invalid_note: 'Ghi chú quá dài.',
  invalid_reason: 'Cần nhập lý do.',
  invalid_request_id: 'Yêu cầu không hợp lệ. Hãy tải lại trang.',
  invalid_revision: 'Phiên bản dữ liệu không hợp lệ. Hãy tải lại trang.',
  invalid_id: 'Mã mục không hợp lệ.',
  invalid_month: 'Tháng không hợp lệ.',
  invalid_offset: 'Trang không hợp lệ.',
  invalid_profile: 'Hồ sơ CVTV không hợp lệ: chính thức cần cấp 1–6, thử việc không có cấp.',
  invalid_status: 'Trạng thái không hợp lệ.',
  invalid_staff_id: 'Nhân viên không hợp lệ hoặc không có dòng trong kỳ.',
  invalid_amount: 'Số tiền phải là số nguyên VND lớn hơn 0.',
  invalid_paid_on: 'Ngày thanh toán không hợp lệ hoặc ở tương lai.',
  invalid_method: 'Chọn hình thức thanh toán.',
  invalid_category: 'Chi phí vận hành cần có hạng mục.',
  invalid_kind: 'Loại khoản không hợp lệ.',
  invalid_deal_id: 'Giao dịch không hợp lệ.',
  invalid_period_id: 'Kỳ lương không hợp lệ.',
  invalid_reference: 'Mã chứng từ tối đa 100 ký tự.',
  over_amount: 'Số tiền vượt quá phần còn lại được phép ghi nhận.',
  duplicate_reference: 'Mã chứng từ / mã giao dịch ngân hàng này đã được ghi nhận cho loại khoản này.',
  refund_exceeds: 'Không thể hủy khoản thu này vì số đã hoàn lớn hơn phần còn lại.',
  pending_lines: 'Còn dòng thu nhập chưa xác định (điều khoản chưa được xác nhận) nên chưa thể phê duyệt kỳ.',
  allocation_mismatch: 'Tổng các suất và phần dư không khớp quỹ hoa hồng nên không duyệt. Tải lại rồi thử lại.',
  unknown_op: 'Thao tác không được hỗ trợ.',
  // Phiên bản chính sách (Admin)
  invalid_base_id: 'Phiên bản gốc không hợp lệ.',
  too_many_drafts: 'Đã có 5 bản nháp chính sách. Kích hoạt hoặc hủy bớt bản nháp trước.',
  invalid_values: 'Dữ liệu chính sách không hợp lệ.',
  invalid_path: 'Mục chính sách này không được sửa trên giao diện.',
  invalid_value: 'Giá trị không hợp lệ: tỷ lệ tối đa 100%, số tiền là số nguyên VND, ngày từ 1 đến 31.',
  invalid_slots: 'Tổng tỷ lệ 4 suất M1, M2, S1, S2 phải đúng 100%.',
  invalid_effective_from: 'Ngày hiệu lực phải là ngày 1 của một tháng, không trước tháng hiện tại và sau mọi phiên bản đang có hiệu lực.',
  invalid_name: 'Tên phiên bản tối đa 200 ký tự.',
  period_closed: 'Đã có kỳ lương được phê duyệt hoặc khóa từ tháng hiệu lực này. Chọn tháng hiệu lực sau đó.',
  clauses_changed: 'Bản nháp có điều khoản khác phiên bản gốc. Điều khoản chỉ đổi khi có quyết định nghiệp vụ.',
  in_use: 'Phiên bản đã có hiệu lực hoặc đã được giao dịch/kỳ lương sử dụng nên không thể thu hồi.',
  // Telegram báo cọc (Admin)
  invalid_chat: 'Nhóm không hợp lệ: chỉ chọn được nhóm có bot, tên chứa “BÁO CỌC”, khác nhóm báo dẫn và nhóm cảnh báo.',
  too_soon: 'Vừa gửi tin TEST. Chờ khoảng 1 phút rồi thử lại.',
  test_not_sent: 'Tin TEST chưa được xác nhận đã gửi. Kiểm tra nhóm, chờ trạng thái “Đã gửi” rồi xác nhận.',
});

/** Vietnamese message for an error of public.hati_finance (or a network/auth failure). */
export function financeError(error) {
  const code = typeof error === 'string' ? error : typeof error?.message === 'string' ? error.message : '';
  if (Object.prototype.hasOwnProperty.call(MESSAGES, code)) return MESSAGES[code];
  if (/^invalid_slot_(m1|m2|s1|s2)$/.test(code)) return `Người nhận suất ${code.slice(13).toUpperCase()} không hợp lệ (chỉ nhân sự đang hoạt động hoặc CTY).`;
  if (/permission denied/i.test(code) || error?.code === '42501') return MESSAGES.forbidden;
  if (/fetch|network|Failed to fetch|timeout/i.test(code)) return 'Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.';
  if (/JWT|session/i.test(code)) return MESSAGES.auth_required;
  return code ? `Không thực hiện được: ${code}` : 'Không thực hiện được. Thử lại sau.';
}

export const DEAL_STATUS = Object.freeze({ draft: 'Nháp', submitted: 'Chờ duyệt', approved: 'Đã duyệt', cancelled: 'Đã hủy' });
export const PERIOD_STATUS = Object.freeze({ draft: 'Nháp', reconciling: 'Đối soát', approved: 'Đã phê duyệt', locked: 'Đã khóa kỳ' });
export const METHOD = Object.freeze({ bank: 'Chuyển khoản', cash: 'Tiền mặt', other: 'Khác' });
export const ENTRY_KIND = Object.freeze({
  landlord_in: 'Thu HH chủ nhà', other_in: 'Thu khác', ctv_out: 'Chi hoa hồng CTV', support_out: 'Chi hỗ trợ khách',
  staff_out: 'Chi thu nhập NV', refund_out: 'Hoàn tiền chủ nhà', expense_out: 'Chi phí vận hành',
});
export const ENTRY_IN = Object.freeze(['landlord_in', 'other_in']);

const ISSUE = Object.freeze({
  gross_conflict: 'HH cố định khác Giá thuê × Tỷ lệ — cần xác nhận một con số',
  gross_fraction: 'HH gốc lẻ đồng — chưa có quy tắc làm tròn',
  rent_missing: 'Chưa có giá thuê',
  gross_missing: 'Chưa có tỷ lệ HH chủ nhà hoặc HH cố định',
  support_unconfirmed: 'Chưa xác nhận hỗ trợ (ghi 0 nếu không có)',
  ctv_cost_unconfirmed: 'Chưa xác nhận chi phí CTV (ghi 0 nếu không có)',
  net_negative: 'Quỹ âm: hỗ trợ + chi phí CTV lớn hơn HH gốc',
  slot_unassigned: 'Chưa gán người nhận suất',
  policy_shares: 'Tổng tỷ lệ các suất khác 100%',
  remainder: 'Quỹ không chia hết cho 4 suất — chưa có quy tắc làm tròn',
  no_policy: 'Chưa có chính sách hiệu lực cho ngày này',
});

/** One allocation issue from the engine as text. */
export function issueText(i) {
  const code = typeof i === 'string' ? i : i?.code;
  const base = ISSUE[code] ?? code ?? '';
  if (code === 'slot_unassigned' && i?.slot) return `${base} ${i.slot}`;
  if (code === 'remainder' && i?.remainder != null) return `${base} (dư ${vnd(i.remainder)})`;
  if (code === 'net_negative' && i?.net != null) return `${base} (${vnd(i.net)})`;
  return base;
}

const REASON = Object.freeze({
  gdtc_event: 'Chưa xác nhận sự kiện ghi nhận GDTC',
  no_profile: 'Chưa có hồ sơ CVTV (FT/PT, thử việc/chính thức, cấp)',
  no_policy: 'Chưa có chính sách hiệu lực',
  probation_high_period: 'Đạt 20 triệu thử việc — chưa xác nhận kỳ áp dụng 50% + 1 triệu',
  maintenance_failed_rate: 'Chưa đạt doanh thu duy trì của cấp — chưa có quy tắc tỷ lệ',
  attendance_unknown: 'Chưa có dữ liệu chuyên cần tháng',
  attendance_failed_rate: 'Không đạt chuyên cần — chưa có quy tắc tỷ lệ',
  bonus_rules: 'Có thưởng đang chờ quy tắc xếp hạng/kỳ trả',
  vnd_rounding: 'Thu nhập lẻ đồng — chưa có quy tắc làm tròn',
});

/** Why an income is still "chưa xác định". */
export function reasonText(r) {
  const code = typeof r === 'string' ? r : r?.code;
  const base = REASON[code] ?? code ?? '';
  if (code === 'maintenance_failed_rate' && r?.above != null) return `${base} (cần trên ${vnd(r.above)})`;
  return base;
}

const SUGGESTION = Object.freeze({
  official_review_1m: 'Đề xuất xét lên chính thức (đạt mốc tháng đầu)',
  official_review_2m: 'Đề xuất xét lên chính thức (mốc 2 tháng)',
  probation_stop_review: 'Xem xét ngưng thử việc (tháng 3 của quý dưới mốc)',
  promote_review: 'Đề xuất xét thăng cấp',
  demote_review: 'Xem xét hạ cấp (doanh thu quý dưới mốc)',
  leader_review: 'Đề xuất xét Leader (6 tháng)',
  maintenance_review: 'Chưa đạt doanh thu duy trì — xem xét cấp',
});

/** A promotion/review suggestion (never applied automatically). */
export function suggestionText(s) {
  const code = typeof s === 'string' ? s : s?.code;
  const base = SUGGESTION[code] ?? code ?? '';
  if (code === 'promote_review' && s?.to) return `${base} lên cấp ${s.to} (mốc ${vnd(s.at)})`;
  if (code === 'demote_review' && s?.quarter != null) return `${base}: quý ${vnd(s.quarter)}`;
  if (code === 'leader_review' && s?.six_months != null) return `${base}: ${vnd(s.six_months)}`;
  return s?.pending ? `${base} — chờ quy tắc xét cấp` : base;
}

const BONUS = Object.freeze({
  target_first: 'Thưởng đạt mốc doanh thu lần đầu',
  best_month_candidate: 'Ứng viên thưởng tháng xuất sắc (chờ xếp hạng)',
  best_quarter_candidate: 'Ứng viên thưởng quý xuất sắc (chờ xếp hạng)',
});

/** A bonus the month may earn. Every bonus waits for the Admin: the system never adds one to income by itself. */
export function bonusText(b) {
  const code = typeof b === 'string' ? b : b?.code;
  const base = BONUS[code] ?? code ?? '';
  const amount = b?.amount != null ? ` ${vnd(b.amount)}` : '';
  return `${base}${amount}${b?.pending ? ' — chờ Admin duyệt' : ''}`;
}

/** Display code of a staff member or the company in an allocation table. */
export function holderName(holder, names) {
  if (!holder) return 'Chưa gán';
  if (holder === 'company') return 'Công ty (CTY)';
  return names?.[holder] ?? 'Nhân sự';
}

/**
 * M/S quick syntax -> slot holders. "M(A)+S(B,C)", "MS(A)", "M(CTY)+S(A,B)". A token is a staff code
 * ("HT-NV-002", "NV002", "nv-002") or an exact full name (accents ignored); CTY = the company.
 * A token that matches nobody or more than one person is refused, never guessed.
 */
export function parseSlots(text, people) {
  const src = String(text ?? '').trim();
  if (!src) return { error: 'Nhập theo mẫu M(A)+S(B) hoặc MS(A).' };
  const norm = s => String(s ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const resolve = token => {
    const t = token.trim();
    if (!t) return { error: 'Thiếu người trong ngoặc.' };
    if (/^(cty|công ty|cong ty|company)$/i.test(t)) return { id: 'company' };
    const n = norm(t);
    const byCode = (people ?? []).filter(p => p.code && (norm(p.code) === n || norm(p.code).replace(/^HT/, '') === n));
    const hits = byCode.length ? byCode : (people ?? []).filter(p => fold(p.name) === fold(t));
    if (hits.length === 1) return { id: hits[0].id };
    return { error: hits.length ? `"${t}" trùng nhiều người — dùng mã nhân viên.` : `Không tìm thấy "${t}".` };
  };
  const slots = {};
  const seen = new Set();
  for (const part of src.split('+')) {
    const m = part.trim().match(/^(MS|M|S)\s*\(([^()]*)\)$/i);
    if (!m) return { error: `Không hiểu "${part.trim()}". Dùng mẫu M(A)+S(B,C).` };
    const group = m[1].toUpperCase();
    const names = m[2].split(',');
    if (seen.has(group) || (group === 'MS' && (seen.has('M') || seen.has('S'))) || (group !== 'MS' && seen.has('MS'))) {
      return { error: 'Mỗi nhóm M, S chỉ khai báo một lần.' };
    }
    seen.add(group);
    const ids = [];
    for (const name of names) {
      const r = resolve(name);
      if (r.error) return { error: r.error };
      ids.push(r.id);
    }
    const max = group === 'MS' ? 1 : 2;
    if (ids.length > max) return { error: group === 'MS' ? 'MS(…) chỉ nhận một người.' : `${group}(…) tối đa 2 người.` };
    const pair = ids.length === 1 ? [ids[0], ids[0]] : ids;
    if (group === 'M' || group === 'MS') { slots.M1 = pair[0]; slots.M2 = pair[1]; }
    if (group === 'S' || group === 'MS') { slots.S1 = pair[0]; slots.S2 = pair[1]; }
  }
  return { slots };
}

/** The save/preview payload from the form state (strings in, strings out; the server validates everything). */
export function dealPayload(form) {
  const s = k => String(form?.[k] ?? '').trim();
  const money = k => cleanMoney(form?.[k]);
  return {
    ...(form?.id ? { id: form.id, revision: form.revision } : { request_id: form?.request_id }),
    visit_id: s('visit_id') || null, room_id: s('room_id') || null, room_label: s('room_label'),
    customer_name: s('customer_name'), customer_phone: s('customer_phone'),
    rent: money('rent'), deposit: money('deposit'), rate_pct: s('rate_pct'), gross_fixed: money('gross_fixed'),
    support: money('support'), ctv_cost: money('ctv_cost'),
    ctv_user: s('ctv_user') || null, ctv_label: s('ctv_label'), saler_id: s('saler_id') || null,
    deal_date: s('deal_date'), doc_ref: s('doc_ref'), note: s('note'),
    slots: { M1: form?.slots?.M1 || null, M2: form?.slots?.M2 || null, S1: form?.slots?.S1 || null, S2: form?.slots?.S2 || null },
  };
}

/** First day of the month of a date, in Vietnam time: "2026-12-01". */
export function monthOf(date = new Date()) {
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit' }).formatToParts(date);
  return `${p.find(x => x.type === 'year').value}-${p.find(x => x.type === 'month').value}-01`;
}

/** Today in Vietnam time: "2026-12-18". */
export function todayVN(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
}

/** "2026-12-01" -> "Tháng 12/2026". */
export function monthLabel(m) {
  const r = String(m ?? '').match(/^(\d{4})-(\d{2})/);
  return r ? `Tháng ${Number(r[2])}/${r[1]}` : '—';
}

/** "2026-12-10" -> "10/12/2026". */
export function dayLabel(d) {
  const r = String(d ?? '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  return r ? `${r[3]}/${r[2]}/${r[1]}` : '—';
}

/** CSV cell for Excel: numbers stay numbers; text that could start a formula is neutralised. */
export function csvCell(v) {
  if (v === null || v === undefined) return '';
  if (typeof v === 'number' && Number.isFinite(v)) return String(v);
  let s = String(v);
  if (/^[\s\uFEFF]*[=+\-@\t\r\n]/.test(s)) s = "'" + s;
  return '"' + s.replace(/"/g, '""') + '"';
}

/** CSV (UTF-8 with BOM, CRLF) that Excel opens with Vietnamese text intact. */
export function toCsv(header, rows) {
  return '\uFEFF' + [header, ...rows].map(r => r.map(csvCell).join(',')).join('\r\n');
}

/** Rows of the 'export' op as a CSV table (one line per deal, the four slots side by side). */
export function exportRows(list) {
  const header = ['Mã GD', 'Trạng thái', 'Ngày', 'Phòng', 'Khách', 'Giá thuê', 'Tiền cọc', 'Tỷ lệ HH (%)', 'HH cố định', 'HH gốc',
    'Hỗ trợ', 'Chi phí CTV', 'Quỹ M/S', 'Phần dư làm tròn (Công ty)', 'CTV', 'Saler',
    'M1', 'Tiền M1', 'M2', 'Tiền M2', 'S1', 'Tiền S1', 'S2', 'Tiền S2', 'Người duyệt', 'Thời điểm duyệt'];
  const num = v => (v === null || v === undefined || v === '' ? null : Number(v));
  const rows = (list ?? []).map(r => [r.code, DEAL_STATUS[r.status] ?? r.status, r.deal_date, r.room, r.customer, num(r.rent), num(r.deposit),
    r.rate_pct ?? null, num(r.gross_fixed), num(r.gross), num(r.support), num(r.ctv_cost), num(r.net), num(r.remainder), r.ctv, r.saler,
    ...['M1', 'M2', 'S1', 'S2'].flatMap(k => [r.slots?.[k]?.holder ?? '', num(r.slots?.[k]?.amount)]),
    r.approved_by, r.approved_at]);
  return { header, rows };
}

// ── Phiên bản chính sách (Admin) ─────────────────────────────────────────────────────────────────────────────
// Only these numbers of a policy body can change from the screen; the database checks the same list (policy_save).
// Formulas, rounding rules and clauses (open / decided) are never editable here.
export const POLICY_EDITABLE = /^(tier1\.slots\.(M1|M2|S1|S2)|tier2\.attendance_included_bp|tier2\.(FT|PT)\.(probation\.(rate_bp|high_rate_bp|high_from|high_bonus|official_after_2m|official_after_1m|stop_below_q3)|grades\.[1-6]\.(above|rate_bp)|promote_at\.[1-5]|bonus\.(target_first\.(at|amount)|best_month\.(above|amounts\.[0-2])|best_quarter\.(above|amount))|review\.(demote_quarter_below|leader_6m|leader_month_min|to_full_time_day)))$/;

const PROBATION = Object.freeze({
  rate_bp: 'Tỷ lệ thử việc', high_rate_bp: 'Tỷ lệ thử việc khi đạt mốc', high_from: 'Mốc doanh thu thử việc',
  high_bonus: 'Thưởng thêm khi đạt mốc thử việc', official_after_1m: 'Mốc xét chính thức (tháng đầu)',
  official_after_2m: 'Mốc xét chính thức (2 tháng)', stop_below_q3: 'Mốc xem xét ngưng thử việc (tháng 3)',
});
const REVIEW = Object.freeze({
  demote_quarter_below: 'Xem xét hạ cấp khi doanh thu quý dưới', leader_6m: 'Xét Leader: doanh thu 6 tháng',
  leader_month_min: 'Xét Leader: doanh thu tối thiểu mỗi tháng', to_full_time_day: 'Ngày chuyển Part-time lên Full-time',
});

/** Unit of an editable policy number: 'bp' (shown as %), 'day' or 'vnd'. */
export function policyUnit(path) {
  if (/(_bp|slots\.(M1|M2|S1|S2))$/.test(path)) return 'bp';
  if (/to_full_time_day$/.test(path)) return 'day';
  return 'vnd';
}

/** Group and Vietnamese label of an editable policy number ("tier2.FT.grades.3.rate_bp" -> Full-time · Cấp / "Cấp 3 · tỷ lệ"). */
export function policyField(path) {
  const p = String(path ?? '').split('.');
  if (p[0] === 'tier1') return { group: 'Tầng 1 · Suất M/S', label: `Suất ${p[2]}` };
  if (p[1] === 'attendance_included_bp') return { group: 'Tầng 2 · Chung', label: 'Chuyên cần đã gồm trong tỷ lệ cấp' };
  const kind = p[1] === 'FT' ? 'Full-time' : 'Part-time';
  if (p[2] === 'probation') return { group: `${kind} · Thử việc`, label: PROBATION[p[3]] ?? p[3] };
  if (p[2] === 'grades') return { group: `${kind} · Cấp`, label: `Cấp ${p[3]} · ${p[4] === 'rate_bp' ? 'tỷ lệ' : 'doanh thu duy trì (trên)'}` };
  if (p[2] === 'promote_at') return { group: `${kind} · Cấp`, label: `Mốc xét từ cấp ${p[3]} lên cấp ${Number(p[3]) + 1}` };
  if (p[2] === 'bonus') {
    const b = p[3];
    const label = b === 'target_first' ? (p[4] === 'at' ? 'Mốc thưởng doanh thu lần đầu' : 'Thưởng đạt mốc lần đầu')
      : b === 'best_month' ? (p[4] === 'above' ? 'Thưởng tháng xuất sắc · ngưỡng (trên)' : `Thưởng tháng xuất sắc · hạng ${Number(p[5]) + 1}`)
      : p[4] === 'above' ? 'Thưởng quý xuất sắc · ngưỡng (trên)' : 'Thưởng quý xuất sắc';
    return { group: `${kind} · Thưởng`, label };
  }
  if (p[2] === 'review') return { group: `${kind} · Xét cấp`, label: REVIEW[p[3]] ?? p[3] };
  return { group: 'Khác', label: String(path ?? '') };
}

/** Every editable number in a policy body, in body order: { path, value, unit, group, label }. */
export function policyFields(body) {
  const out = [];
  const walk = (v, path) => {
    if (typeof v === 'number') { if (POLICY_EDITABLE.test(path)) out.push({ path, value: v, unit: policyUnit(path), ...policyField(path) }); return; }
    if (Array.isArray(v)) { v.forEach((x, i) => walk(x, `${path}.${i}`)); return; }
    if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) walk(x, path ? `${path}.${k}` : k);
  };
  walk({ tier1: body?.tier1, tier2: body?.tier2 }, '');
  return out;
}

/** A policy number as typed into the form: % for 'bp' (2500 -> "25"), digits otherwise. */
export function policyInput(value, unit) {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) return '';
  if (unit === 'bp') return String(Number(value) / 100).replace('.', ',');
  return String(value);
}

/** Typed text -> the integer the database stores ("25" -> 2500 for %, "1.000.000" -> 1000000), or null when it is not valid. */
export function policyParse(text, unit) {
  const t = String(text ?? '').trim();
  if (unit === 'bp') {
    const m = t.replace(/\s|%/g, '').replace(',', '.').match(/^(\d{1,3})(?:\.(\d{1,2}))?$/);
    if (!m) return null;
    const bp = Number(m[1]) * 100 + Number((m[2] ?? '').padEnd(2, '0'));
    return bp <= 10000 ? bp : null;
  }
  const d = unit === 'day' ? t : cleanMoney(t);
  if (!/^\d{1,12}$/.test(d)) return null;
  const n = Number(d);
  return unit === 'day' ? (n >= 1 && n <= 31 ? n : null) : n;
}

/** A policy number for reading: "25%", "1.000.000 ₫", "ngày 30". */
export function policyShow(value, unit) {
  if (unit === 'bp') return pct(value);
  if (unit === 'day') return value == null ? '—' : `ngày ${value}`;
  return vnd(value);
}

/** Editable numbers that differ between two bodies (a draft against its base): { path, label, group, unit, from, to }. */
export function policyDiff(base, body) {
  const before = new Map(policyFields(base).map(f => [f.path, f.value]));
  return policyFields(body).filter(f => before.get(f.path) !== f.value)
    .map(f => ({ path: f.path, label: f.label, group: f.group, unit: f.unit, from: before.get(f.path) ?? null, to: f.value }));
}

/** How a version stands on a given day: draft, scheduled (active, not in force yet), current, replaced, discarded. */
export function policyState(v, current, today) {
  if (v?.status === 'draft') return 'draft';
  if (v?.status === 'discarded') return 'discarded';
  if (v?.status === 'retired') return 'replaced';
  if (v?.id === current) return 'current';
  return String(v?.effective_from ?? '') > String(today ?? '') ? 'scheduled' : 'replaced';
}
export const POLICY_STATE = Object.freeze({
  draft: 'Bản nháp', scheduled: 'Chờ hiệu lực', current: 'Đang áp dụng', replaced: 'Đã thay thế', discarded: 'Đã hủy',
});
export const POLICY_ACTION = Object.freeze({
  policy_draft: 'Tạo bản nháp', policy_save: 'Lưu bản nháp', policy_activate: 'Kích hoạt', policy_withdraw: 'Thu hồi về nháp', policy_discard: 'Hủy bản nháp',
});

// ── Telegram báo cọc (Admin) ─────────────────────────────────────────────────────────────────────────────────
export const TELEGRAM_STATE = Object.freeze({
  off: 'Chưa bật', chosen: 'Đã chọn nhóm · chưa gửi TEST', testing: 'Đã gửi TEST · chờ xác nhận', verified: 'Đã xác minh · đang gửi báo cọc',
});
export const NOTICE_STATE = Object.freeze({
  pending: 'Đang chờ gửi', sending: 'Đang gửi', sent: 'Đã gửi', failed: 'Gửi lỗi', uncertain: 'Không rõ kết quả (không gửi lại)', cancelled: 'Đã hủy',
});

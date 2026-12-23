// HATI P2 — account administration helpers shared by the Account Center, /account/password and the middleware.
// No Node or browser-only imports: the middleware may run on the Edge runtime.

export const PASSWORD_PATH = '/account/password';
export const ACCOUNT_FUNCTION = 'hati-account-v1';

/** True while the user still has the temporary password an Admin set (app_metadata flag, cleared by the database). */
export function mustChangePassword(user) {
  const meta = user && typeof user === 'object' ? user.app_metadata : null;
  return !!meta && typeof meta === 'object' && meta.must_change_password === true;
}

export const NETWORK_MESSAGE = 'Mất kết nối. Tải lại để kiểm tra kết quả trước khi thử lại.';
const GENERIC = 'Không thực hiện được thao tác. Tải lại trang rồi thử lại.';

// Codes raised by public.hati_account / the Edge Function, plus the English messages of the older account functions.
const MESSAGES = Object.freeze({
  admin_only: 'Chỉ Admin đang hoạt động được thực hiện thao tác này.',
  auth_required: 'Phiên đăng nhập đã hết. Hãy đăng nhập lại.',
  invalid: 'Dữ liệu gửi lên không hợp lệ. Tải lại trang rồi thử lại.',
  invalid_kind: 'Loại tài khoản không hợp lệ.',
  invalid_email: 'Email không hợp lệ.',
  invalid_name: 'Họ tên không hợp lệ (tối đa 120 ký tự, CTV tối đa 100, không chứa ký tự điều khiển).',
  invalid_phone: 'Số điện thoại không hợp lệ (6–24 ký tự: số, dấu cách, + - . ( )).',
  invalid_reason: 'Lý do cần từ 3 đến 500 ký tự.',
  missing_seller: 'Hãy chọn Saler phụ trách hoặc "Công ty".',
  invalid_seller: 'Saler phụ trách không hợp lệ hoặc đã ngừng hoạt động.',
  staff_email_conflict: 'Email này đã thuộc một hồ sơ nhân sự khác.',
  email_exists: 'Email này đã có tài khoản đăng nhập. Nếu là nhân sự mới, dùng "Liên kết tài khoản có sẵn".',
  not_new_account: 'Tài khoản vừa tạo không liên kết được. Tải lại danh sách để kiểm tra trước khi thử lại.',
  auth_create_failed: 'Không tạo được tài khoản đăng nhập. Thử lại sau ít phút.',
  protected_account: 'Không thể thao tác trên tài khoản này (Admin, chính bạn, chưa liên kết hoặc đã ngừng hoạt động).',
  account_not_eligible: 'Tài khoản đăng nhập chưa xác nhận email, đã bị xóa hoặc đang bị khóa ngoài HATI.',
  stale: 'Dữ liệu đã thay đổi ở nơi khác. Tải lại rồi thử lại.',
  link_first: 'Nhân sự chưa liên kết tài khoản đăng nhập nên chưa thể kích hoạt.',
  team_transfer_first: 'Nhân sự đang thuộc hoặc quản lý một đội. Chuyển đội trước khi đổi vai trò hoặc ngừng hoạt động.',
  not_found: 'Không tìm thấy nhân sự.',
  invalid_op: 'Thao tác không được hỗ trợ.',
  failed: 'Không thực hiện được. Thử lại sau ít phút.',
  origin_not_allowed: 'Trang hiện tại không được phép gọi chức năng này.',
  not_configured: 'Chức năng tạo tài khoản chưa sẵn sàng. Liên hệ kỹ thuật.',
  too_large: 'Dữ liệu gửi lên quá lớn.',
  method_not_allowed: 'Yêu cầu không hợp lệ (phương thức không được hỗ trợ).',
  network: NETWORK_MESSAGE,
  'Admin only': 'Chỉ Admin đang hoạt động được thực hiện thao tác này.',
  'Invalid account details': 'Thông tin tài khoản không hợp lệ (email, họ tên, số điện thoại hoặc lý do).',
  'Create and confirm the Auth account first (unique email required)': 'Chưa có tài khoản đăng nhập đã xác nhận với email này (email phải duy nhất).',
  'Auth account already linked': 'Tài khoản này đã được liên kết với nhân sự.',
  'Duplicate staff email; resolve first': 'Email trùng với nhiều hồ sơ nhân sự. Cần xử lý trùng trước.',
  'Existing staff record protected or role differs': 'Hồ sơ nhân sự có sẵn được bảo vệ hoặc khác vai trò.',
});

/** Vietnamese message for an error code, an Error / PostgREST error ({message}) or an Edge Function body ({error}). */
export function accountError(error) {
  if (!error) return '';
  const code = typeof error === 'string' ? error
    : typeof error.error === 'string' ? error.error
      : typeof error.message === 'string' ? error.message : '';
  if (Object.prototype.hasOwnProperty.call(MESSAGES, code)) return MESSAGES[code];
  // Some database functions raise their own Vietnamese messages, e.g. 'Số điện thoại không hợp lệ'.
  if (/[À-ỹ]/.test(code) && code.length <= 300 && !/[<>]/.test(code)) return code;
  return GENERIC;
}

/** Like accountError, but '' for anything that is not a known code or a Vietnamese message. */
export function knownAccountError(error) {
  const text = accountError(error);
  return text === GENERIC ? '' : text;
}

/**
 * What a failed supabase.functions.invoke() means: the {error, cleanup} body of an HTTP error, 'network' when the request
 * did not complete. A FunctionsHttpError carries the Response in .context; cleanup is 'failed' when a new Auth user could
 * not be removed after a failed link.
 */
export async function functionFailure(error) {
  if (!error) return { code: '', cleanup: '' };
  const response = error.context;
  if (response && typeof response.json === 'function' && typeof response.status === 'number') {
    try {
      const body = await response.clone().json();
      if (body && typeof body.error === 'string') {
        return { code: body.error, cleanup: typeof body.cleanup === 'string' ? body.cleanup : '' };
      }
    } catch { /* not JSON: fall through */ }
    return { code: response.status === 401 ? 'auth_required' : 'failed', cleanup: '' };
  }
  return { code: error.name === 'FunctionsHttpError' ? 'failed' : 'network', cleanup: '' };
}

const utf8 = (s) => new TextEncoder().encode(s).length;

/** '' when the new password is acceptable, else the reason in Vietnamese (same 10–72 byte rule as /profile). */
export function passwordProblem(current, next, confirm) {
  if (typeof current !== 'string' || !current) return 'Nhập mật khẩu hiện tại (mật khẩu tạm Admin đã gửi).';
  if (typeof next !== 'string' || utf8(next) < 10 || utf8(next) > 72) return 'Mật khẩu mới cần từ 10 đến 72 byte.';
  if (next !== confirm) return 'Xác nhận mật khẩu chưa khớp.';
  if (next === current) return 'Mật khẩu mới phải khác mật khẩu hiện tại.';
  if (next.trim() !== next) return 'Mật khẩu không bắt đầu hoặc kết thúc bằng khoảng trắng.';
  return '';
}

/** Vietnamese message for a Supabase Auth error from auth.updateUser({password, current_password}). */
export function passwordUpdateError(error) {
  const code = error && typeof error.code === 'string' ? error.code : '';
  switch (code) {
    case 'same_password': return 'Mật khẩu mới phải khác mật khẩu hiện tại.';
    case 'weak_password': return 'Mật khẩu mới quá yếu. Dùng mật khẩu dài hơn, có chữ hoa, chữ thường và số.';
    case 'current_password_mismatch':
    case 'current_password_required':
    case 'invalid_credentials': return 'Mật khẩu hiện tại không đúng.';
    case 'reauthentication_needed': return 'Phiên đăng nhập đã cũ. Đăng xuất, đăng nhập lại rồi đổi mật khẩu.';
    case 'session_not_found':
    case 'session_expired':
    case 'user_banned': return 'Phiên đăng nhập không còn hiệu lực. Đăng nhập lại.';
    case 'over_request_rate_limit': return 'Thử quá nhiều lần. Chờ vài phút rồi thử lại.';
    default: return error ? 'Không đổi được mật khẩu. Thử lại sau ít phút.' : '';
  }
}

/** Vietnamese message for a failed auth.signInWithPassword. A locked account reads like a wrong password on purpose:
 *  GoTrue checks the lock before the password, so a separate message would reveal locked accounts to anyone. */
export function loginErrorMessage(error) {
  if (!error) return '';
  const code = typeof error.code === 'string' ? error.code : '';
  const status = typeof error.status === 'number' ? error.status : undefined;
  if (code === 'over_request_rate_limit' || code === 'over_email_send_rate_limit' || status === 429)
    return 'Đăng nhập sai quá nhiều lần. Chờ vài phút rồi thử lại.';
  if (error.name === 'AuthRetryableFetchError' || status === 0 || (status !== undefined && status >= 500))
    return 'Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.';
  return 'Email hoặc mật khẩu không chính xác. Tài khoản bị khóa cũng báo như vậy: liên hệ Admin nếu cần.';
}

export const KINDS = Object.freeze({ staff: 'Saler', manager: 'Manager', partner: 'CTV' });
export const ROLE_LABEL = Object.freeze({ admin: 'Admin', manager: 'Manager', staff: 'Saler', partner: 'CTV' });

/** The Edge Function body for a new account, from the create form (CTV: Saler or 'company'; phone optional for every kind). */
export function createPayload(form) {
  const f = form && typeof form === 'object' ? form : {};
  const text = (v) => (typeof v === 'string' ? v.trim() : '');
  const kind = Object.prototype.hasOwnProperty.call(KINDS, f.kind) ? f.kind : '';
  const body = { op: 'create', kind, email: text(f.email).toLowerCase(), full_name: text(f.full_name).replace(/\s+/g, ' ') };
  if (kind === 'partner') body.seller = text(f.seller);
  if (text(f.phone)) body.phone = text(f.phone);
  if (text(f.reason)) body.reason = text(f.reason);
  return body;
}

const AUDIT = Object.freeze({
  account_create: 'Tạo tài khoản',
  password_reset: 'Đặt lại mật khẩu tạm',
  password_changed: 'Đã thay mật khẩu tạm',
  staff_update: 'Cập nhật nhân sự',
  partner_access: 'Khóa / mở khóa CTV',
  partner_update: 'Cập nhật CTV',
  staff_link: 'Liên kết tài khoản',
});
export function auditLabel(action) {
  return Object.prototype.hasOwnProperty.call(AUDIT, action) ? AUDIT[action] : String(action ?? '');
}

const FIELDS = Object.freeze({ full_name: 'Họ tên', phone: 'Điện thoại', role: 'Vai trò', is_active: 'Trạng thái' });
function shown(key, value) {
  if (key === 'role') return Object.prototype.hasOwnProperty.call(ROLE_LABEL, value) ? ROLE_LABEL[value] : String(value ?? '—');
  if (key === 'is_active') return value === true ? 'Hoạt động' : value === false ? 'Ngừng hoạt động' : '—';
  return value === null || value === undefined || value === '' ? '—' : String(value);
}
/** 'Vai trò: Saler → Manager · Trạng thái: Hoạt động → Ngừng hoạt động' from an audit row's old/new values. */
export function auditChanges(oldData, newData) {
  if (!oldData || !newData || typeof oldData !== 'object' || typeof newData !== 'object') return '';
  return Object.keys(FIELDS)
    .filter((k) => k in oldData && k in newData && JSON.stringify(oldData[k]) !== JSON.stringify(newData[k]))
    .map((k) => `${FIELDS[k]}: ${shown(k, oldData[k])} → ${shown(k, newData[k])}`)
    .join(' · ');
}

/** dd/MM/yyyy HH:mm in Vietnam time (UTC+7, no daylight saving); '' for missing or invalid input. */
export function vnTime(value) {
  const t = typeof value === 'string' || value instanceof Date ? new Date(value).getTime() : NaN;
  if (!Number.isFinite(t)) return '';
  const d = new Date(t + 7 * 3600 * 1000);
  const p = (n) => String(n).padStart(2, '0');
  return `${p(d.getUTCDate())}/${p(d.getUTCMonth() + 1)}/${d.getUTCFullYear()} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`;
}

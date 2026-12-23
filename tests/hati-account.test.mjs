// HATI P2 — account administration helpers & Spring Boot Security verification.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  PASSWORD_PATH, mustChangePassword, accountError, knownAccountError, passwordProblem,
  createPayload, auditLabel, auditChanges, vnTime, NETWORK_MESSAGE, loginErrorMessage,
} from '../src/lib/hati-account.mjs';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const AUTH_CONTROLLER = read('backend/src/main/java/com/hatiliving/backend/controller/AuthController.java');
const USER_SERVICE = read('backend/src/main/java/com/hatiliving/backend/service/UserAdminService.java');
const SECURITY_CONFIG = read('backend/src/main/java/com/hatiliving/backend/config/SecurityConfig.java');

test('Spring Boot authentication & password enforcement architecture', () => {
  assert.match(AUTH_CONTROLLER, /@PostMapping\("\/login"\)/);
  assert.match(AUTH_CONTROLLER, /@PostMapping\("\/change-password"\)/);
  assert.match(SECURITY_CONFIG, /BCryptPasswordEncoder/);
  assert.match(USER_SERVICE, /MustChangePassword/);
});

test('mustChangePassword helper handles metadata safely', () => {
  assert.equal(mustChangePassword({ app_metadata: { must_change_password: true } }), true);
  for (const u of [null, undefined, {}, { app_metadata: null }, { app_metadata: { must_change_password: 'true' } },
    { app_metadata: { must_change_password: false } }, { user_metadata: { must_change_password: true } }]) {
    assert.equal(mustChangePassword(u), false, JSON.stringify(u));
  }
  assert.equal(PASSWORD_PATH, '/account/password');
});

test('accountError & knownAccountError map codes to Vietnamese', () => {
  const generic = accountError('something unexpected');
  for (const c of ['admin_only', 'auth_required', 'email_exists', 'stale', 'invalid_seller', 'missing_seller', 'network']) {
    assert.notEqual(accountError(c), generic, c);
  }
  assert.equal(accountError({ error: 'stale' }), accountError('stale'));
  assert.equal(accountError({ message: 'admin_only' }), accountError('admin_only'));
  assert.equal(accountError({ message: 'Số điện thoại không hợp lệ' }), 'Số điện thoại không hợp lệ');
  assert.equal(accountError({ message: '<b>Lỗi</b>' }), generic);
  assert.equal(accountError(null), '');
  assert.equal(accountError('network'), NETWORK_MESSAGE);
  assert.equal(knownAccountError({ message: 'Auth account already linked' }), 'Tài khoản này đã được liên kết với nhân sự.');
  assert.equal(knownAccountError({ message: 'permission denied for function x' }), '');
});

test('passwordProblem: 10–72 byte rule, must differ and match', () => {
  assert.equal(passwordProblem('Abcd-efgh-2345', 'Mat-khau-moi-2027', 'Mat-khau-moi-2027'), '');
  assert.match(passwordProblem('', 'Mat-khau-moi-2027', 'Mat-khau-moi-2027'), /hiện tại/);
  assert.match(passwordProblem('x', 'short', 'short'), /10 đến 72/);
  assert.match(passwordProblem('x', 'ă'.repeat(37), 'ă'.repeat(37)), /10 đến 72/);
  assert.equal(passwordProblem('x', 'ă'.repeat(36), 'ă'.repeat(36)), '');
  assert.match(passwordProblem('x', 'Mat-khau-moi-2027', 'Mat-khau-moi-2028'), /chưa khớp/);
  assert.match(passwordProblem('Mat-khau-moi-2027', 'Mat-khau-moi-2027', 'Mat-khau-moi-2027'), /khác/);
  assert.match(passwordProblem('x', ' Mat-khau-moi-2027', ' Mat-khau-moi-2027'), /khoảng trắng/);
});

test('createPayload & audit formatters', () => {
  assert.deepEqual(createPayload({ kind: 'partner', email: ' CTV@Example.com ', full_name: ' CTV   A ', phone: ' 0901 234 567 ', seller: 'company', reason: '' }),
    { op: 'create', kind: 'partner', email: 'ctv@example.com', full_name: 'CTV A', seller: 'company', phone: '0901 234 567' });
  assert.deepEqual(createPayload(null), { op: 'create', kind: '', email: '', full_name: '' });
  assert.equal(auditLabel('password_reset'), 'Đặt lại mật khẩu tạm');
  assert.equal(vnTime('2026-12-18T01:42:42Z'), '18/12/2026 08:42');
  assert.equal(auditChanges({ is_active: true }, { is_active: false, sessions_revoked: 0 }), 'Trạng thái: Hoạt động → Ngừng hoạt động');
});

test('login error messages mask account lock identically to invalid credentials', () => {
  const wrong = loginErrorMessage({ code: 'invalid_credentials', status: 400 });
  assert.equal(loginErrorMessage({ code: 'user_banned', status: 400 }), wrong);
  assert.match(wrong, /không chính xác/);
  assert.match(loginErrorMessage({ status: 429 }), /quá nhiều lần/);
  assert.match(loginErrorMessage({ status: 503 }), /kết nối/);
});

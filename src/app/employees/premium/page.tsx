'use client';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import Link from 'next/link';
import {
  ArrowLeft, Copy, History, KeyRound, Layers, Lock, LockOpen, Pencil,
  RefreshCw, Search, ShieldCheck, Trash2, UserPlus, UsersRound, X,
} from 'lucide-react';
import { apiFetch, ApiError, type AuthActor } from '@/lib/api-client';
import { auditLabel, vnTime } from '@/lib/hati-account.mjs';
import './workforce-center.css';
import './account-center.css';
import './admin-table.css';

type LevelOpt = {
  id: string;
  role: 'saler' | 'ctv';
  code: string;
  name: string;
  sortOrder: number;
  is_active?: boolean;
  staff_count?: number;
};
type UserRow = {
  id: string;
  code: string;
  email: string;
  full_name: string;
  phone: string | null;
  role: 'admin' | 'saler' | 'ctv';
  permissions?: string[];
  is_active: boolean;
  locked: boolean;
  must_change: boolean;
  last_sign_in_at: string | null;
  created_at: string;
  level: { id: string; code: string; name: string; role?: string } | null;
  visits_total?: number;
  visits_closed?: number;
};
type AuditRow = {
  id: string;
  at: string;
  action: string;
  target: string | null;
  actor: string | null;
  reason: string | null;
};
type Issued = { name: string; email: string; code: string; password: string };

const ROLE_LABEL: Record<string, string> = { admin: 'Admin', saler: 'Saler', ctv: 'CTV' };

const PERMISSION_OPTIONS: Array<{ code: string; label: string }> = [
  { code: 'rooms.manage', label: 'Đăng / Sửa phòng' },
  { code: 'rooms.approve', label: 'Duyệt phòng' },
  { code: 'visits.manage', label: 'Điều phối lịch dẫn' },
  { code: 'finance.view', label: 'Xem tài chính' },
  { code: 'finance.manage', label: 'Duyệt cọc & Lương' },
  { code: 'users.manage', label: 'Quản lý nhân sự' },
  { code: 'banners.manage', label: 'Quản lý Banner' },
  { code: 'news.manage', label: 'Quản lý bản tin' },
];

const PERM_LABEL = Object.fromEntries(PERMISSION_OPTIONS.map(p => [p.code, p.label]));

type CreateState = {
  role: 'admin' | 'saler' | 'ctv';
  email: string;
  full_name: string;
  phone: string;
  level_id: string;
  password: string;
  permissions: string[];
  reason: string;
};

type EditState = {
  id: string;
  email: string;
  code: string;
  full_name: string;
  phone: string;
  role: 'admin' | 'saler' | 'ctv';
  level_id: string;
  is_active: boolean;
  permissions: string[];
  reason: string;
};

export default function EmployeesCenterPage() {
  const [me, setMe] = useState<AuthActor | null>(null);
  const [users, setUsers] = useState<UserRow[]>([]);
  const [levels, setLevels] = useState<LevelOpt[]>([]);
  const [audit, setAudit] = useState<AuditRow[]>([]);
  const [auditLoaded, setAuditLoaded] = useState(false);
  const [auditLoading, setAuditLoading] = useState(false);

  const [tab, setTab] = useState<'users' | 'levels' | 'audit'>('users');
  const [roleFilter, setRoleFilter] = useState<'all' | 'admin' | 'saler' | 'ctv'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'locked'>('all');
  const [keyword, setKeyword] = useState('');

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [issued, setIssued] = useState<Issued | null>(null);

  const [showCreate, setShowCreate] = useState(false);
  const [createForm, setCreateForm] = useState<CreateState>({
    role: 'saler',
    email: '',
    full_name: '',
    phone: '',
    level_id: '',
    password: '',
    permissions: [],
    reason: '',
  });
  const [editing, setEditing] = useState<EditState | null>(null);
  const [deletingUser, setDeletingUser] = useState<UserRow | null>(null);

  const [levelForm, setLevelForm] = useState<{ role: 'saler' | 'ctv'; code: string; name: string; sort_order: string }>({
    role: 'saler', code: '', name: '', sort_order: '10',
  });
  const [editingLevel, setEditingLevel] = useState<{ id: string; role: 'saler' | 'ctv'; code: string; name: string; sort_order: string; is_active: boolean } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [meRes, uRes, lRes] = await Promise.all([
        apiFetch<AuthActor>('/api/v1/auth/me'),
        apiFetch<UserRow[]>('/api/v1/users'),
        apiFetch<LevelOpt[]>('/api/v1/levels?all=true'),
      ]);
      setMe(meRes);
      setUsers(uRes);
      setLevels(lRes);
    } catch (e) {
      setError(
        e instanceof ApiError && e.status === 403
          ? 'Chỉ Admin được quản lý nhân sự & CTV.'
          : e instanceof Error ? e.message : 'Không tải được dữ liệu.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  const loadAudit = useCallback(async () => {
    setAuditLoading(true);
    try {
      const aRes = await apiFetch<AuditRow[]>('/api/v1/users/audit?limit=50');
      setAudit(aRes);
      setAuditLoaded(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không tải được nhật ký bảo mật.');
    } finally {
      setAuditLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (tab === 'audit' && !auditLoaded && !auditLoading) {
      void loadAudit();
    }
  }, [tab, auditLoaded, auditLoading, loadAudit]);

  const togglePerm = (list: string[], code: string) =>
    list.includes(code) ? list.filter(x => x !== code) : [...list, code];

  const activeLevelsForRole = (role: string) =>
    levels.filter(l => l.role === role && l.is_active !== false);

  async function submitCreate(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    setIssued(null);
    try {
      const r = await apiFetch<{ code: string; email: string; full_name: string; temp_password: string | null }>('/api/v1/users', {
        method: 'POST',
        body: JSON.stringify({
          role: createForm.role,
          email: createForm.email,
          full_name: createForm.full_name,
          phone: createForm.phone,
          level_id: createForm.role === 'admin' ? null : (createForm.level_id || null),
          password: createForm.password.trim() || null,
          permissions: createForm.permissions,
          reason: createForm.reason || 'Admin tạo tài khoản mới',
        }),
      });
      if (r.temp_password) {
        setIssued({ name: r.full_name, email: r.email, code: r.code, password: r.temp_password });
      }
      setCreateForm({ role: 'saler', email: '', full_name: '', phone: '', level_id: '', password: '', permissions: [], reason: '' });
      setShowCreate(false);
      setNotice(`Đã tạo tài khoản ${r.code} (${r.email}) thành công.`);
      setAuditLoaded(false);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tạo tài khoản.');
    } finally {
      setBusy(false);
    }
  }

  async function saveEdit(e: FormEvent) {
    e.preventDefault();
    if (!editing || busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await apiFetch(`/api/v1/users/${encodeURIComponent(editing.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({
          full_name: editing.full_name,
          phone: editing.phone,
          role: editing.role,
          level_id: editing.role === 'admin' ? null : (editing.level_id || null),
          is_active: editing.is_active,
          permissions: editing.permissions,
          reason: editing.reason || 'Admin cập nhật hồ sơ, quyền & Level',
        }),
      });
      setEditing(null);
      setNotice('Đã cập nhật thông tin, vai trò, quyền & cấp bậc nhân sự.');
      setAuditLoaded(false);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không cập nhật được.');
    } finally {
      setBusy(false);
    }
  }

  async function toggleLock(u: UserRow) {
    if (busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await apiFetch(`/api/v1/users/${encodeURIComponent(u.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({
          is_active: !u.is_active,
          reason: u.is_active ? 'Admin khóa tài khoản' : 'Admin mở khóa tài khoản',
        }),
      });
      setNotice(u.is_active ? `Đã khóa ${u.full_name}.` : `Đã mở khóa ${u.full_name}.`);
      setAuditLoaded(false);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Thao tác thất bại.');
    } finally {
      setBusy(false);
    }
  }

  async function resetTempPassword(u: UserRow) {
    if (busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    setIssued(null);
    try {
      const r = await apiFetch<{ temp_password: string; email: string; full_name: string; code: string }>(
        `/api/v1/users/${encodeURIComponent(u.id)}/reset-password`,
        { method: 'POST', body: JSON.stringify({ reason: 'Admin cấp lại mật khẩu tạm' }) }
      );
      setIssued({ name: r.full_name, email: r.email, code: r.code, password: r.temp_password });
      setNotice(`Đã cấp lại mật khẩu tạm cho ${u.full_name}.`);
      setAuditLoaded(false);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không đặt lại được mật khẩu.');
    } finally {
      setBusy(false);
    }
  }

  async function confirmDeleteUser() {
    if (!deletingUser || busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await apiFetch(`/api/v1/users/${encodeURIComponent(deletingUser.id)}?reason=${encodeURIComponent('Admin xóa tài khoản')}`, {
        method: 'DELETE',
      });
      setNotice(`Đã xóa tài khoản ${deletingUser.full_name} (${deletingUser.code}). Lịch sử giao dịch vẫn được lưu trữ.`);
      setDeletingUser(null);
      setAuditLoaded(false);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể xóa tài khoản.');
    } finally {
      setBusy(false);
    }
  }

  async function createLevel(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await apiFetch('/api/v1/levels', {
        method: 'POST',
        body: JSON.stringify({
          role: levelForm.role,
          code: levelForm.code,
          name: levelForm.name,
          sort_order: Number(levelForm.sort_order) || 0,
          is_active: true,
        }),
      });
      setLevelForm({ role: levelForm.role, code: '', name: '', sort_order: String((Number(levelForm.sort_order) || 0) + 1) });
      setNotice('Đã thêm cấp bậc (Level) mới.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể thêm Level.');
    } finally {
      setBusy(false);
    }
  }

  async function saveLevelEdit(e: FormEvent) {
    e.preventDefault();
    if (!editingLevel || busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await apiFetch(`/api/v1/levels/${encodeURIComponent(editingLevel.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({
          code: editingLevel.code,
          name: editingLevel.name,
          sort_order: Number(editingLevel.sort_order) || 0,
          is_active: editingLevel.is_active,
        }),
      });
      setEditingLevel(null);
      setNotice('Đã cập nhật cấp bậc (Level).');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không cập nhật được Level.');
    } finally {
      setBusy(false);
    }
  }

  async function deleteLevel(l: LevelOpt) {
    if (busy) return;
    if (!window.confirm(`Xóa cấp bậc "${l.code} · ${l.name}"?`)) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await apiFetch(`/api/v1/levels/${encodeURIComponent(l.id)}`, { method: 'DELETE' });
      setNotice(`Đã xóa cấp bậc ${l.code}.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể xóa Level.');
    } finally {
      setBusy(false);
    }
  }

  const counts = useMemo(() => ({
    total: users.length,
    admin: users.filter(u => u.role === 'admin').length,
    saler: users.filter(u => u.role === 'saler').length,
    ctv: users.filter(u => u.role === 'ctv').length,
    active: users.filter(u => u.is_active).length,
  }), [users]);

  const visibleUsers = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    return users.filter(u => {
      if (roleFilter !== 'all' && u.role !== roleFilter) return false;
      if (statusFilter === 'active' && !u.is_active) return false;
      if (statusFilter === 'locked' && u.is_active) return false;
      if (!q) return true;
      return (
        u.full_name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.code.toLowerCase().includes(q) ||
        (u.phone && u.phone.toLowerCase().includes(q)) ||
        (u.level?.code && u.level.code.toLowerCase().includes(q))
      );
    });
  }, [users, roleFilter, statusFilter, keyword]);

  return (
    <main className="lw">
      <header className="lw-header">
        <Link href="/workspace"><ArrowLeft size={18} /> Không gian làm việc</Link>
        <span><b>HATI<em>LIVING</em></b> · Quản trị Nhân sự</span>
        <Link href="/admin/banners">Quản lý Banner →</Link>
      </header>

      <section className="lw-hero">
        <div>
          <small>ADMIN · PHÂN QUYỀN &amp; CẤP BẬC</small>
          <h1>Quản lý Nhân sự, User &amp; Cấp bậc</h1>
          <p>Thêm, sửa, xóa tài khoản · Phân vai trò (Admin / Saler / CTV) · Cấp quyền chi tiết &amp; cấu hình Level tính lương.</p>
        </div>
        <button type="button" onClick={() => { setAuditLoaded(false); void load(); }} disabled={loading}>
          <RefreshCw size={16} /> Làm mới
        </button>
      </section>

      <div className="lw-stats">
        <div className="lw-metric"><small>Tổng tài khoản</small><strong>{counts.total}</strong></div>
        <div className="lw-metric"><small>Admin / Quản trị</small><strong>{counts.admin}</strong></div>
        <div className="lw-metric"><small>Saler</small><strong>{counts.saler}</strong></div>
        <div className="lw-metric"><small>Cộng tác viên (CTV)</small><strong>{counts.ctv}</strong></div>
      </div>

      {error && <div className="lw-error" role="alert">{error}</div>}
      {notice && <div className="lw-notice" role="status">{notice}</div>}

      {issued && (
        <section className="lw-issued-box" role="status">
          <strong>Thông tin đăng nhập tạm (chỉ hiển thị 1 lần):</strong>
          <div><b>{issued.name}</b> · <code>{issued.code}</code> · {issued.email}</div>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <span>Mật khẩu tạm:</span>
            <code>{issued.password}</code>
            <button type="button" className="lw-act" onClick={() => void navigator.clipboard?.writeText(issued.password)}>
              <Copy size={13} /> Sao chép
            </button>
            <button type="button" className="lw-act" onClick={() => setIssued(null)}>Đóng</button>
          </div>
          <small>Nhân sự sẽ được yêu cầu đổi mật khẩu ngay ở lần đăng nhập đầu tiên.</small>
        </section>
      )}

      <div className="lw-tabs" role="tablist" aria-label="Chế độ quản lý">
        <button type="button" role="tab" className="lw-tab" aria-selected={tab === 'users'} onClick={() => setTab('users')}>
          <UsersRound size={15} /> Bảng nhân sự &amp; User ({counts.total})
        </button>
        <button type="button" role="tab" className="lw-tab" aria-selected={tab === 'levels'} onClick={() => setTab('levels')}>
          <Layers size={15} /> Cấu hình Level ({levels.length})
        </button>
        <button type="button" role="tab" className="lw-tab" aria-selected={tab === 'audit'} onClick={() => setTab('audit')}>
          <History size={15} /> Nhật ký bảo mật
        </button>
        <button type="button" className="lw-tab-cta" onClick={() => setShowCreate(true)}>
          <UserPlus size={15} /> Tạo tài khoản mới
        </button>
      </div>

      {tab === 'users' && (
        <>
          <div className="lw-toolbar">
            <div className="lw-toolbar-search">
              <Search size={16} color="#64748b" />
              <input
                aria-label="Tìm nhân sự"
                value={keyword}
                onChange={e => setKeyword(e.target.value)}
                placeholder="Tìm theo tên, email, mã NV, SĐT hoặc Level..."
              />
            </div>
            <select aria-label="Lọc vai trò" value={roleFilter} onChange={e => setRoleFilter(e.target.value as typeof roleFilter)}>
              <option value="all">Tất cả vai trò</option>
              <option value="admin">Admin</option>
              <option value="saler">Saler</option>
              <option value="ctv">CTV</option>
            </select>
            <select aria-label="Lọc trạng thái" value={statusFilter} onChange={e => setStatusFilter(e.target.value as typeof statusFilter)}>
              <option value="all">Tất cả trạng thái</option>
              <option value="active">Đang hoạt động ({counts.active})</option>
              <option value="locked">Đã khóa ({counts.total - counts.active})</option>
            </select>
          </div>

          <div className="lw-table-wrap">
            <table className="lw-table">
              <thead>
                <tr>
                  <th>Mã NV</th>
                  <th>Họ tên &amp; Liên hệ</th>
                  <th className="lw-center">Vai trò</th>
                  <th>Quyền hạn cấp thêm</th>
                  <th>Cấp bậc (Level)</th>
                  <th className="lw-num">Dẫn / Chốt</th>
                  <th className="lw-center">Trạng thái</th>
                  <th>Đăng nhập cuối</th>
                  <th>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan={9} style={{ textAlign: 'center', padding: 28, color: '#64748b' }}>Đang tải danh sách nhân sự…</td></tr>
                ) : visibleUsers.length === 0 ? (
                  <tr><td colSpan={9} style={{ textAlign: 'center', padding: 28, color: '#64748b' }}>Không tìm thấy tài khoản phù hợp.</td></tr>
                ) : visibleUsers.map(u => {
                  const isSelf = me?.id === u.id;
                  const perms = u.permissions ?? [];
                  return (
                    <tr key={u.id}>
                      <td><span className="lw-code">{u.code}</span></td>
                      <td className="lw-user-cell">
                        <strong>{u.full_name}{isSelf ? ' (Bạn)' : ''}</strong>
                        <small>{u.email}</small>
                        {u.phone && <small>SĐT: {u.phone}</small>}
                      </td>
                      <td className="lw-center">
                        <span className={`lw-role-badge lw-role-${u.role}`}>
                          {u.role === 'admin' && <ShieldCheck size={12} />}
                          {ROLE_LABEL[u.role] ?? u.role}
                        </span>
                      </td>
                      <td>
                        {u.role === 'admin' ? (
                          <span className="lw-perm-chip" style={{ background: '#fef2f2', borderColor: '#fecaca', color: '#991b1b' }}>Toàn quyền hệ thống</span>
                        ) : perms.length > 0 ? (
                          <div className="lw-perm-list">
                            {perms.map(p => <span key={p} className="lw-perm-chip">{PERM_LABEL[p] ?? p}</span>)}
                          </div>
                        ) : (
                          <span style={{ color: '#94a3b8', fontSize: 12 }}>Theo vai trò mặc định</span>
                        )}
                      </td>
                      <td>
                        {u.level ? (
                          <span><b>{u.level.code}</b> · {u.level.name}</span>
                        ) : (
                          <span style={{ color: '#94a3b8' }}>—</span>
                        )}
                      </td>
                      <td className="lw-num">
                        {u.role === 'ctv' ? (
                          <span><b>{u.visits_total ?? 0}</b> / <b style={{ color: '#166534' }}>{u.visits_closed ?? 0}</b></span>
                        ) : (
                          <span style={{ color: '#94a3b8' }}>—</span>
                        )}
                      </td>
                      <td className="lw-center">
                        <div style={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'center' }}>
                          <span className={`lw-status-badge ${u.is_active ? 'lw-status-on' : 'lw-status-off'}`}>
                            {u.is_active ? 'Hoạt động' : 'Đã khóa'}
                          </span>
                          {u.must_change && <span className="lw-status-badge lw-status-warn">Chờ đổi MK</span>}
                        </div>
                      </td>
                      <td style={{ whiteSpace: 'nowrap', fontSize: 12, color: '#475569' }}>
                        {u.last_sign_in_at ? vnTime(u.last_sign_in_at) : 'Chưa đăng nhập'}
                      </td>
                      <td>
                        <div className="lw-row-actions">
                          <button
                            type="button"
                            className="lw-act"
                            title="Sửa thông tin, vai trò, quyền & Level"
                            onClick={() => setEditing({
                              id: u.id,
                              email: u.email,
                              code: u.code,
                              full_name: u.full_name,
                              phone: u.phone ?? '',
                              role: u.role,
                              level_id: u.level?.id ?? '',
                              is_active: u.is_active,
                              permissions: [...perms],
                              reason: '',
                            })}
                          >
                            <Pencil size={12} /> Sửa
                          </button>
                          <button
                            type="button"
                            className="lw-act"
                            disabled={busy || isSelf || !u.is_active}
                            title={isSelf ? 'Không thể reset mật khẩu tạm cho chính mình' : 'Cấp lại mật khẩu tạm'}
                            onClick={() => void resetTempPassword(u)}
                          >
                            <KeyRound size={12} /> Reset MK
                          </button>
                          <button
                            type="button"
                            className="lw-act"
                            disabled={busy || isSelf}
                            title={isSelf ? 'Không thể tự khóa tài khoản đang đăng nhập' : (u.is_active ? 'Khóa tài khoản' : 'Mở khóa tài khoản')}
                            onClick={() => void toggleLock(u)}
                          >
                            {u.is_active ? <><Lock size={12} /> Khóa</> : <><LockOpen size={12} /> Mở</>}
                          </button>
                          <button
                            type="button"
                            className="lw-act lw-act-danger"
                            disabled={busy || isSelf}
                            title={isSelf ? 'Không thể tự xóa tài khoản đang đăng nhập' : 'Xóa tài khoản'}
                            onClick={() => setDeletingUser(u)}
                          >
                            <Trash2 size={12} /> Xóa
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      {tab === 'levels' && (
        <section>
          <form className="lw-level-form" onSubmit={createLevel}>
            <label>Vai trò
              <select value={levelForm.role} onChange={e => setLevelForm({ ...levelForm, role: e.target.value as 'saler' | 'ctv' })}>
                <option value="saler">Saler</option>
                <option value="ctv">CTV</option>
              </select>
            </label>
            <label>Mã Level
              <input required placeholder="VD: SL-L5" value={levelForm.code} onChange={e => setLevelForm({ ...levelForm, code: e.target.value.toUpperCase() })} />
            </label>
            <label>Tên cấp bậc
              <input required placeholder="VD: Senior Saler" value={levelForm.name} onChange={e => setLevelForm({ ...levelForm, name: e.target.value })} />
            </label>
            <label>Thứ tự
              <input type="number" min="0" value={levelForm.sort_order} onChange={e => setLevelForm({ ...levelForm, sort_order: e.target.value })} />
            </label>
            <button type="submit" className="lw-btn-primary" disabled={busy}>+ Thêm Level</button>
          </form>

          <div className="lw-table-wrap">
            <table className="lw-table" style={{ minWidth: 680 }}>
              <thead>
                <tr>
                  <th className="lw-center">Vai trò</th>
                  <th>Mã Level</th>
                  <th>Tên cấp bậc</th>
                  <th className="lw-num">Thứ tự</th>
                  <th className="lw-num">Nhân sự đang dùng</th>
                  <th className="lw-center">Trạng thái</th>
                  <th>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {levels.length === 0 ? (
                  <tr><td colSpan={7} style={{ textAlign: 'center', padding: 24, color: '#64748b' }}>Chưa có cấp bậc nào.</td></tr>
                ) : levels.map(l => (
                  <tr key={l.id}>
                    <td className="lw-center">
                      <span className={`lw-role-badge lw-role-${l.role}`}>{ROLE_LABEL[l.role] ?? l.role}</span>
                    </td>
                    <td><span className="lw-code">{l.code}</span></td>
                    <td><b>{l.name}</b></td>
                    <td className="lw-num">{l.sortOrder}</td>
                    <td className="lw-num">{l.staff_count ?? 0}</td>
                    <td className="lw-center">
                      <span className={`lw-status-badge ${l.is_active !== false ? 'lw-status-on' : 'lw-status-off'}`}>
                        {l.is_active !== false ? 'Hoạt động' : 'Đang tắt'}
                      </span>
                    </td>
                    <td>
                      <div className="lw-row-actions">
                        <button type="button" className="lw-act" onClick={() => setEditingLevel({
                          id: l.id, role: l.role, code: l.code, name: l.name, sort_order: String(l.sortOrder), is_active: l.is_active !== false,
                        })}>
                          <Pencil size={12} /> Sửa
                        </button>
                        <button type="button" className="lw-act lw-act-danger" disabled={busy} onClick={() => void deleteLevel(l)}>
                          <Trash2 size={12} /> Xóa
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="lw-note" style={{ marginTop: 10 }}>
            * Phần trăm (%) hoa hồng tương ứng cho từng Level được cấu hình tại trang <Link href="/finance" style={{ color: '#1d4ed8', fontWeight: 700 }}>Tài chính → Chính sách hoa hồng</Link>.
          </p>
        </section>
      )}

      {tab === 'audit' && (
        <div className="lw-table-wrap">
          <table className="lw-table" style={{ minWidth: 720 }}>
            <thead>
              <tr>
                <th>Thời gian</th>
                <th>Hành động</th>
                <th>Đối tượng</th>
                <th>Người thực hiện</th>
                <th>Lý do</th>
              </tr>
            </thead>
            <tbody>
              {auditLoading ? (
                <tr><td colSpan={5} style={{ textAlign: 'center', padding: 24, color: '#64748b' }}>Đang tải nhật ký…</td></tr>
              ) : audit.length === 0 ? (
                <tr><td colSpan={5} style={{ textAlign: 'center', padding: 24, color: '#64748b' }}>Chưa có nhật ký bảo mật.</td></tr>
              ) : audit.map(a => (
                <tr key={a.id}>
                  <td style={{ whiteSpace: 'nowrap' }}>{vnTime(a.at)}</td>
                  <td><b>{auditLabel(a.action)}</b></td>
                  <td>{a.target || '—'}</td>
                  <td>{a.actor || '—'}</td>
                  <td>{a.reason || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Modal Tạo tài khoản mới */}
      {showCreate && (
        <div className="lw-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="create-user-title">
          <div className="lw-modal">
            <div className="lw-modal-head">
              <h2 id="create-user-title">Tạo tài khoản mới</h2>
              <button type="button" className="lw-act" onClick={() => setShowCreate(false)} aria-label="Đóng"><X size={16} /></button>
            </div>
            <form onSubmit={submitCreate}>
              <div className="lw-form-grid">
                <label>Vai trò
                  <select
                    value={createForm.role}
                    onChange={e => setCreateForm({ ...createForm, role: e.target.value as CreateState['role'], level_id: '' })}
                  >
                    <option value="saler">Saler (Nhân viên dẫn phòng)</option>
                    <option value="ctv">Cộng tác viên (CTV)</option>
                    <option value="admin">Quản trị viên (Admin)</option>
                  </select>
                </label>
                {createForm.role !== 'admin' ? (
                  <label>Cấp bậc (Level)
                    <select value={createForm.level_id} onChange={e => setCreateForm({ ...createForm, level_id: e.target.value })}>
                      <option value="">Mặc định (Level đầu tiên)</option>
                      {activeLevelsForRole(createForm.role).map(l => (
                        <option key={l.id} value={l.id}>{l.code} · {l.name}</option>
                      ))}
                    </select>
                  </label>
                ) : (
                  <label>Quyền mặc định
                    <input disabled value="Toàn quyền quản trị" />
                  </label>
                )}
                <label>Họ và tên *
                  <input required value={createForm.full_name} onChange={e => setCreateForm({ ...createForm, full_name: e.target.value })} placeholder="Nguyễn Văn A" />
                </label>
                <label>Email đăng nhập *
                  <input required type="email" value={createForm.email} onChange={e => setCreateForm({ ...createForm, email: e.target.value })} placeholder="nhanvien@hati.vn" />
                </label>
                <label>Số điện thoại
                  <input type="tel" value={createForm.phone} onChange={e => setCreateForm({ ...createForm, phone: e.target.value })} placeholder="0901234567" />
                </label>
                <label>Mật khẩu ban đầu (tùy chọn)
                  <input type="text" value={createForm.password} onChange={e => setCreateForm({ ...createForm, password: e.target.value })} placeholder="Để trống = tự sinh MK tạm" />
                </label>
                {createForm.role !== 'admin' && (
                  <div className="full">
                    <div style={{ fontSize: 12.5, fontWeight: 600, color: '#334155', marginBottom: 6 }}>Cấp quyền bổ sung (tùy chọn)</div>
                    <div className="lw-perms-grid">
                      {PERMISSION_OPTIONS.map(p => (
                        <label key={p.code} className="lw-perm-check">
                          <input
                            type="checkbox"
                            checked={createForm.permissions.includes(p.code)}
                            onChange={() => setCreateForm({ ...createForm, permissions: togglePerm(createForm.permissions, p.code) })}
                          />
                          <span>{p.label}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                )}
                <label className="full">Ghi chú / Lý do
                  <input value={createForm.reason} onChange={e => setCreateForm({ ...createForm, reason: e.target.value })} placeholder="VD: Tuyển mới tháng 12" />
                </label>
              </div>
              <div className="lw-modal-foot">
                <button type="button" onClick={() => setShowCreate(false)}>Hủy</button>
                <button type="submit" className="lw-btn-primary" disabled={busy}>Tạo tài khoản</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Chỉnh sửa User / Role / Permissions / Level */}
      {editing && (
        <div className="lw-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="edit-user-title">
          <div className="lw-modal">
            <div className="lw-modal-head">
              <h2 id="edit-user-title">Chỉnh sửa · {editing.code}</h2>
              <button type="button" className="lw-act" onClick={() => setEditing(null)} aria-label="Đóng"><X size={16} /></button>
            </div>
            <form onSubmit={saveEdit}>
              <div className="lw-form-grid">
                <label className="full">Email
                  <input disabled value={editing.email} />
                </label>
                <label>Họ và tên *
                  <input required value={editing.full_name} onChange={e => setEditing({ ...editing, full_name: e.target.value })} />
                </label>
                <label>Số điện thoại
                  <input type="tel" value={editing.phone} onChange={e => setEditing({ ...editing, phone: e.target.value })} />
                </label>
                <label>Vai trò (Role)
                  <select
                    value={editing.role}
                    disabled={me?.id === editing.id}
                    onChange={e => {
                      const nextRole = e.target.value as EditState['role'];
                      setEditing({ ...editing, role: nextRole, level_id: '' });
                    }}
                  >
                    <option value="admin">Admin (Quản trị viên)</option>
                    <option value="saler">Saler</option>
                    <option value="ctv">CTV</option>
                  </select>
                </label>
                {editing.role !== 'admin' ? (
                  <label>Cấp bậc (Level)
                    <select value={editing.level_id} onChange={e => setEditing({ ...editing, level_id: e.target.value })}>
                      <option value="">Mặc định theo vai trò</option>
                      {activeLevelsForRole(editing.role).map(l => (
                        <option key={l.id} value={l.id}>{l.code} · {l.name}</option>
                      ))}
                    </select>
                  </label>
                ) : (
                  <label>Trạng thái
                    <select
                      value={editing.is_active ? '1' : '0'}
                      disabled={me?.id === editing.id}
                      onChange={e => setEditing({ ...editing, is_active: e.target.value === '1' })}
                    >
                      <option value="1">Đang hoạt động</option>
                      <option value="0">Đã khóa</option>
                    </select>
                  </label>
                )}
                {editing.role !== 'admin' && (
                  <>
                    <label className="full">Trạng thái tài khoản
                      <select value={editing.is_active ? '1' : '0'} onChange={e => setEditing({ ...editing, is_active: e.target.value === '1' })}>
                        <option value="1">Đang hoạt động</option>
                        <option value="0">Đã khóa</option>
                      </select>
                    </label>
                    <div className="full">
                      <div style={{ fontSize: 12.5, fontWeight: 600, color: '#334155', marginBottom: 6 }}>Cấp quyền bổ sung</div>
                      <div className="lw-perms-grid">
                        {PERMISSION_OPTIONS.map(p => (
                          <label key={p.code} className="lw-perm-check">
                            <input
                              type="checkbox"
                              checked={editing.permissions.includes(p.code)}
                              onChange={() => setEditing({ ...editing, permissions: togglePerm(editing.permissions, p.code) })}
                            />
                            <span>{p.label}</span>
                          </label>
                        ))}
                      </div>
                    </div>
                  </>
                )}
                <label className="full">Lý do cập nhật (lưu nhật ký)
                  <input value={editing.reason} onChange={e => setEditing({ ...editing, reason: e.target.value })} placeholder="VD: Đạt KPI lên Level 2 / bổ sung quyền duyệt phòng" />
                </label>
              </div>
              <div className="lw-modal-foot">
                <button type="button" onClick={() => setEditing(null)}>Hủy</button>
                <button type="submit" className="lw-btn-primary" disabled={busy}>Lưu thay đổi</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Xác nhận xóa User */}
      {deletingUser && (
        <div className="lw-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="del-user-title">
          <div className="lw-modal" style={{ maxWidth: 460 }}>
            <div className="lw-modal-head">
              <h2 id="del-user-title">Xác nhận xóa tài khoản</h2>
              <button type="button" className="lw-act" onClick={() => setDeletingUser(null)} aria-label="Đóng"><X size={16} /></button>
            </div>
            <p style={{ fontSize: 14, color: '#334155', lineHeight: 1.55 }}>
              Bạn có chắc chắn muốn xóa tài khoản <b>{deletingUser.full_name}</b> (<code>{deletingUser.code}</code> · {deletingUser.email})?
              <br /><br />
              Tài khoản sẽ bị khóa và gỡ khỏi danh sách hoạt động. Dữ liệu lịch dẫn, phòng và đặt cọc cũ vẫn được bảo toàn theo chuẩn 3NF.
            </p>
            <div className="lw-modal-foot">
              <button type="button" onClick={() => setDeletingUser(null)}>Hủy</button>
              <button type="button" className="lw-btn-danger" disabled={busy} onClick={() => void confirmDeleteUser()}>Xác nhận xóa</button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Sửa Level */}
      {editingLevel && (
        <div className="lw-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="edit-lvl-title">
          <div className="lw-modal" style={{ maxWidth: 480 }}>
            <div className="lw-modal-head">
              <h2 id="edit-lvl-title">Chỉnh sửa Level · {editingLevel.code}</h2>
              <button type="button" className="lw-act" onClick={() => setEditingLevel(null)} aria-label="Đóng"><X size={16} /></button>
            </div>
            <form onSubmit={saveLevelEdit}>
              <div className="lw-form-grid">
                <label>Mã Level
                  <input required value={editingLevel.code} onChange={e => setEditingLevel({ ...editingLevel, code: e.target.value.toUpperCase() })} />
                </label>
                <label>Thứ tự hiển thị
                  <input type="number" min="0" value={editingLevel.sort_order} onChange={e => setEditingLevel({ ...editingLevel, sort_order: e.target.value })} />
                </label>
                <label className="full">Tên cấp bậc
                  <input required value={editingLevel.name} onChange={e => setEditingLevel({ ...editingLevel, name: e.target.value })} />
                </label>
                <label className="full">Trạng thái
                  <select value={editingLevel.is_active ? '1' : '0'} onChange={e => setEditingLevel({ ...editingLevel, is_active: e.target.value === '1' })}>
                    <option value="1">Hoạt động</option>
                    <option value="0">Tắt (không cho gán mới)</option>
                  </select>
                </label>
              </div>
              <div className="lw-modal-foot">
                <button type="button" onClick={() => setEditingLevel(null)}>Hủy</button>
                <button type="submit" className="lw-btn-primary" disabled={busy}>Lưu Level</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}

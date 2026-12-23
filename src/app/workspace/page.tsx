'use client';
import { WorkspaceNews } from '@/components/livo-news/News';
import { NotificationBell } from '@/components/livo-notifications/NotificationCenter';
import { StaffBack, StaffNav } from '@/components/livo-staff/StaffNavigation';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { AccountSwitch } from '@/components/AccountSwitch';
import { apiFetch, type AuthActor } from '@/lib/api-client';
import { installedRoutes } from './installed-routes';
import './workspace.css';

type Role = 'admin' | 'saler' | 'ctv';
type Entry = { label: string; note: string; routes: string[]; roles: Role[]; symbol: string };
const everyone: Role[] = ['admin', 'saler', 'ctv'];
const internal: Role[] = ['admin', 'saler'];

const groups: { title: string; entries: Entry[] }[] = [
  {
    title: 'Kho phòng & Tòa nhà',
    entries: [
      { label: 'Danh sách phòng', note: 'Tìm kiếm & xem kho phòng', routes: ['/livo-preview-live'], roles: ['admin'], symbol: '⌂' },
      { label: 'Kho phòng Staff', note: 'Giao diện phòng đang cho thuê', routes: ['/staff/rooms'], roles: internal, symbol: '⌂' },
      { label: 'Đăng phòng mới', note: 'Ảnh, video, mã phòng tự sinh/nhập tay', routes: ['/rooms/new'], roles: internal, symbol: '＋' },
      { label: 'Quản lý kho phòng', note: 'Kiểm duyệt & tình trạng phòng', routes: ['/rooms/premium'], roles: ['admin'], symbol: '▤' },
      { label: 'Tòa nhà & Chủ nhà', note: 'Quản lý tòa nhà 3NF', routes: ['/buildings'], roles: internal, symbol: '▦' },
    ],
  },
  {
    title: 'Dẫn khách, Nhân sự & Lương',
    entries: [
      { label: 'Lịch dẫn & Ticket Telegram', note: 'Nhận dẫn, báo kết quả & chốt cọc', routes: ['/visits'], roles: everyone, symbol: '✓' },
      { label: 'Khai báo đặt cọc', note: 'Saler khai báo chốt cọc trực tiếp', routes: ['/finance/deposit'], roles: internal, symbol: '₫' },
      { label: 'Tài chính & Kết sổ lương', note: 'Doanh thu, duyệt cọc, chính sách & bảng lương', routes: ['/finance'], roles: ['admin'], symbol: '₫' },
      { label: 'Hoa hồng cá nhân', note: 'CTV theo dõi giao dịch đã chốt', routes: ['/partner/finance'], roles: ['ctv'], symbol: '₫' },
      { label: 'Nhân sự & CTV (Level)', note: 'Tài khoản, cấp bậc & lịch sử dẫn', routes: ['/employees/premium'], roles: ['admin'], symbol: '◎' },
    ],
  },
  {
    title: 'Tài khoản & Hệ thống',
    entries: [
      { label: 'Hồ sơ cá nhân', note: 'Ảnh đại diện, SĐT và mật khẩu', routes: ['/profile'], roles: everyone, symbol: '◎' },
      { label: 'Tin tức & Vinh danh', note: 'Bản tin nội bộ HATI Living', routes: ['/news'], roles: everyone, symbol: '☆' },
      { label: 'Thông báo', note: 'Cập nhật ticket và đặt cọc', routes: ['/notifications'], roles: everyone, symbol: '◉' },
      { label: 'Banner trang Staff', note: 'Cập nhật ảnh & nội dung banner', routes: ['/admin/banners'], roles: ['admin'], symbol: '▤' },
      { label: 'Giao diện hệ thống', note: 'Cấu hình chủ đề', routes: ['/admin/appearance'], roles: ['admin'], symbol: '◈' },
    ],
  },
];

const has = (route: string) => installedRoutes.includes(route);

export default function WorkspacePage() {
  const [role, setRole] = useState<Role | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');

  const check = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const me = await apiFetch<AuthActor>('/api/v1/auth/me');
      setRole(me.role);
    } catch {
      setError('Không thể xác minh quyền tài khoản đang hoạt động.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void check(); }, [check]);

  const home = role === 'saler' ? '/staff/workspace' : role === 'ctv' ? '/partner' : '/livo-preview-live';
  const roleName = role === 'saler' ? 'Saler' : role === 'ctv' ? 'Cộng tác viên' : 'Quản trị viên';
  const normalize = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');

  if (!role || loading) {
    return (
      <main className="lv42">
        <section className="lv42-panel">
          <h1>HATI LIVING</h1>
          <p role={error ? 'alert' : 'status'}>{loading ? 'Đang xác minh quyền truy cập…' : error}</p>
          {!loading && <><button onClick={() => void check()}>Thử lại</button> <AccountSwitch /></>}
        </section>
      </main>
    );
  }

  return (
    <main className="lv42">
      <header className="lv42-header">
        <div><span>HATI LIVING</span><h1>Không gian làm việc</h1><p>{roleName} · Trung tâm điều hướng</p></div>
        {role === 'saler' ? <StaffBack /> : (
          <div className="lnews-work-actions">
            <Link className="lv42-back" href={home}>← Trang chủ</Link>
            <div className="lnews-header-bell"><NotificationBell /></div>
          </div>
        )}
      </header>
      <WorkspaceNews />
      <div className="lv42-panel">
        <label htmlFor="lv42-search">Tìm chức năng</label>
        <input id="lv42-search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Ví dụ: lịch dẫn, hoa hồng…" />
      </div>
      {groups.map(g => {
        const entries = g.entries.filter(e => e.roles.includes(role) && normalize(e.label + ' ' + e.note).includes(normalize(search)));
        return entries.length ? (
          <section key={g.title} className="lv42-group">
            <h2>{g.title}</h2>
            <div className="lv42-grid">
              {entries.map(e => {
                const href = e.routes.find(has);
                return href ? (
                  <Link key={e.label} href={href} className="lv42-card">
                    <span className="lv42-icon" aria-hidden="true">{e.symbol}</span>
                    <span className="lv42-copy"><strong>{e.label}</strong><small>{e.note}</small></span>
                    <span className="lv42-state">›</span>
                  </Link>
                ) : null;
              })}
            </div>
          </section>
        ) : null;
      })}
      {role === 'saler' && <StaffNav active="more" />}
    </main>
  );
}

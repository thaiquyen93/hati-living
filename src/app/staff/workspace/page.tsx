'use client';
import HatiDirectImage from 'next/image';
import { ProfileAvatar } from '@/components/livo-profile/Profile';
import { StaffNav } from '@/components/livo-staff/StaffNavigation';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Award, Bell, Building2, CalendarCheck2, LogOut, Search, Users, Wallet, X } from 'lucide-react';
import { apiFetch, clearAuthCache, type AuthActor } from '@/lib/api-client';
import { NotificationBell } from '@/components/livo-notifications/NotificationCenter';
import { TelegramConnectCard } from '@/components/livo-notifications/TelegramConnectCard';
import { useSeason } from '@/components/livo-season/useSeason';
import { LivoSmartLoading, LivoAccessError } from '@/components/livo-v47/SmartExperience';
import StaffWelcome from './StaffWelcome';
import StaffNotifications from './StaffNotifications';
import s from './workspace.module.css';
import premium from './staff-premium.module.css';

const menus = [
  ['Danh sách phòng', '/staff/rooms', Building2],
  ['Dẫn khách · Ticket của tôi', '/staff/visits', CalendarCheck2],
  ['Tất cả công cụ', '/workspace', Users],
  ['CTV của tôi · Lịch dẫn', '/visits', Users],
  ['Báo cọc chốt phòng', '/finance/deposit', Wallet],
  ['Đăng phòng mới', '/rooms/new', Building2],
  ['Thông báo', '/notifications', Bell],
] as const;

export default function StaffWorkspaceHome() {
  const router = useRouter();
  const season = useSeason();
  const [access, setAccess] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [profileName, setProfileName] = useState('');
  const [role, setRole] = useState<string>('');
  const [userId, setUserId] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [headerQuery, setHeaderQuery] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);

  const load = useCallback(async () => {
    setAccess(false);
    setLoading(true);
    setError('');
    try {
      const actor = await apiFetch<AuthActor>('/api/v1/auth/me');
      if (actor.role !== 'saler' && actor.role !== 'admin') {
        throw Error('Trang này dành cho Saler đang hoạt động.');
      }
      setUserId(actor.id);
      setProfileName(actor.fullName);
      setRole(actor.role);
      setAccess(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không tải được không gian làm việc.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (menuOpen && !d.open) d.showModal();
    else if (!menuOpen && d.open) d.close();
  }, [menuOpen]);

  if (!access) {
    return loading
      ? <LivoSmartLoading message="Đang kiểm tra quyền truy cập…" />
      : <LivoAccessError message={error} onRetry={() => void load()} />;
  }

  function handleQuickSearch(e: FormEvent) {
    e.preventDefault();
    const q = headerQuery.trim();
    router.push(q ? `/staff/rooms?q=${encodeURIComponent(q)}` : '/staff/rooms');
  }

  return (
    <main className={`${s.shell} livo-season-staff`} data-livo-season={season}>
      <header className={s.header}>
        <Link href="/staff/workspace" className={s.brandLink}>
          <HatiDirectImage
            unoptimized
            width={1}
            data-hati-auto-width=""
            height={1}
            data-hati-auto-height=""
            loading="eager"
            decoding="auto"
            src="/livo-staff-premium/logo.webp"
            alt="HATI LIVING"
          />
          <span className={s.brandText}>
            <strong>HATI <em>LIVING</em></strong>
            <small>Không gian Saler</small>
          </span>
        </Link>

        <form className={s.headerSearch} onSubmit={handleQuickSearch} role="search" aria-label="Tìm phòng nhanh">
          <Search size={16} aria-hidden="true" />
          <input
            type="search"
            value={headerQuery}
            onChange={e => setHeaderQuery(e.target.value)}
            placeholder="Tìm nhanh phòng, mã phòng, khu vực…"
            aria-label="Tìm nhanh phòng"
          />
          <button type="submit">Tìm phòng</button>
        </form>

        <div className={s.headerActions}>
          <NotificationBell />
          <Link href="/profile" className={s.profileChip} aria-label="HATI PROFILE – Hồ sơ cá nhân" title={profileName || 'HATI PROFILE'}>
            <span className={premium.avatar}>
              <ProfileAvatar
                size={32}
                fallback={
                  profileName.trim()
                    ? Array.from(profileName.trim().split(/\s+/).slice(-1)[0] || '?')[0]?.toLocaleUpperCase('vi-VN')
                    : <Users size={19} />
                }
              />
            </span>
            <span className={s.profileMeta}>
              <strong>{profileName || 'Hồ sơ cá nhân'}</strong>
              <small>{role === 'admin' ? 'Quản trị viên' : 'Saler'}</small>
            </span>
          </Link>
        </div>
      </header>

      <StaffWelcome identity={userId} fullName={profileName} role={role} />
      <TelegramConnectCard variant="compact" />
      <StaffNotifications />

      {notice && <p className={s.notice} role="status">{notice}</p>}

      <StaffNav active="home" onMore={() => setMenuOpen(true)} />

      <dialog ref={dialog} className={s.dialog} onClose={() => setMenuOpen(false)} onCancel={() => setMenuOpen(false)}>
        <div className={s.sheet}>
          <header>
            <h2>Công cụ kinh doanh</h2>
            <button aria-label="Đóng" onClick={() => setMenuOpen(false)}><X size={22} /></button>
          </header>
          <Link href="/visits" className={s.score}>
            <Award size={28} />
            <div>
              <strong>Hồ sơ kinh doanh</strong>
              <small>{profileName || 'Saler'} · Xem lịch dẫn &amp; giao dịch</small>
            </div>
          </Link>
          <div className={s.menu}>
            <Link href="/profile"><Users size={22} />HATI PROFILE · Hồ sơ cá nhân</Link>
            {menus.map(([label, url, Icon]) => (
              <Link key={label} href={url}><Icon size={22} />{label}</Link>
            ))}
            <button
              type="button"
              onClick={async () => {
                try {
                  await apiFetch('/api/v1/auth/logout', { method: 'POST' });
                  clearAuthCache();
                } catch {
                  setNotice('Đăng xuất chưa thành công.');
                  return;
                }
                window.location.assign('/login');
              }}
            >
              <LogOut size={22} />Đăng xuất
            </button>
          </div>
        </div>
      </dialog>
    </main>
  );
}

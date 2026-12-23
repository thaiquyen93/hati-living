'use client';

import HatiCode from "@/components/HatiCode";
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { Camera, UserRound, ArrowLeft, Save, LockKeyhole, ShieldCheck, ChevronRight, LogOut } from 'lucide-react';
import { apiFetch, apiUpload, type AuthActor } from '@/lib/api-client';
import { TelegramConnectCard } from '@/components/livo-notifications/TelegramConnectCard';
import css from './profile.module.css';

const EVENT = 'livo-profile-updated';
const roleNames: Record<string, string> = { admin: 'Quản trị viên', saler: 'Saler', ctv: 'Cộng tác viên' };

function useProfile() {
  const [profile, setProfile] = useState<AuthActor | null>(null);
  const [src, setSrc] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [revision, refresh] = useState(0);

  const load = useCallback(async () => {
    setError(''); setLoading(true);
    try {
      const me = await apiFetch<AuthActor>('/api/v1/auth/me');
      setProfile(me);
      setSrc(me.hasAvatar ? `/api/v1/media/avatar/${me.id}?v=${revision}` : '');
    } catch (e) {
      setProfile(null);
      setSrc('');
      setError(e instanceof Error ? e.message : 'Không tải được hồ sơ.');
    } finally {
      setLoading(false);
    }
  }, [revision]);

  useEffect(() => {
    void load();
    const changed = () => refresh(x => x + 1);
    window.addEventListener(EVENT, changed);
    return () => window.removeEventListener(EVENT, changed);
  }, [load]);

  return { profile, src, error, loading, reload: () => refresh(x => x + 1) };
}

export function ProfileAvatar({ fallback, size = 32 }: { fallback?: ReactNode; size?: number }) {
  const { src, profile } = useProfile();
  return (
    <span className={css.avatar} style={{ width: size, height: size }}>
      {src ? (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img src={src} alt="" />
      ) : profile?.fullName ? (
        Array.from(profile.fullName.trim().split(/\s+/).slice(-1)[0] || '?')[0]?.toLocaleUpperCase('vi-VN')
      ) : (
        fallback ?? <UserRound size={size / 2} />
      )}
    </span>
  );
}

async function crop(file: File, zoom: number, x: number, y: number): Promise<Blob> {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 12 * 1024 * 1024) {
    throw new Error('Chọn ảnh JPG, PNG hoặc WEBP tối đa 12 MB.');
  }
  const image = await createImageBitmap(file);
  try {
    if (image.width * image.height > 40_000_000) throw new Error('Ảnh quá lớn.');
    const side = Math.min(image.width, image.height) / zoom;
    const sx = ((image.width - side) * x) / 100;
    const sy = ((image.height - side) * y) / 100;
    const canvas = document.createElement('canvas');
    canvas.width = 384;
    canvas.height = 384;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Thiết bị không hỗ trợ xử lý ảnh.');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 384, 384);
    ctx.drawImage(image, sx, sy, side, side, 0, 0, 384, 384);
    for (const quality of [0.86, 0.72, 0.55, 0.4]) {
      const blob = await new Promise<Blob | null>(r => canvas.toBlob(r, 'image/jpeg', quality));
      if (blob && blob.size <= 200 * 1024) return blob;
    }
    throw new Error('Không thể nén ảnh.');
  } finally {
    image.close();
  }
}

export default function ProfilePage() {
  const { profile, src, error, loading, reload } = useProfile();
  const [phone, setPhone] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [zoom, setZoom] = useState(1);
  const [x, setX] = useState(50);
  const [y, setY] = useState(50);
  const [preview, setPreview] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [failure, setFailure] = useState('');
  const [oldPassword, setOldPassword] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const lock = useRef(false);

  useEffect(() => { setPhone(profile?.phone ?? ''); }, [profile?.id, profile?.phone]);
  useEffect(() => {
    let live = true;
    let url = '';
    setPreview('');
    if (file) {
      void (async () => {
        try {
          const blob = await crop(file, zoom, x, y);
          if (live) { url = URL.createObjectURL(blob); setPreview(url); setFailure(''); }
        } catch (e) { if (live) setFailure(e instanceof Error ? e.message : 'Không xử lý được ảnh.'); }
      })();
    }
    return () => { live = false; if (url) URL.revokeObjectURL(url); };
  }, [file, zoom, x, y]);

  async function saveAvatar() {
    if (!profile || !file || !preview || lock.current) return;
    lock.current = true; setBusy(true); setFailure(''); setMessage('');
    try {
      const blob = await crop(file, zoom, x, y);
      const fd = new FormData();
      fd.append('file', blob, 'avatar.jpg');
      await apiUpload('/api/v1/media/avatar', fd);
      setFile(null);
      setMessage('Đã lưu ảnh đại diện.');
      window.dispatchEvent(new Event(EVENT));
    } catch (e) { setFailure(e instanceof Error ? e.message : 'Không lưu được ảnh.'); }
    finally { lock.current = false; setBusy(false); }
  }

  async function savePhone() {
    if (!profile || lock.current) return;
    lock.current = true; setBusy(true); setFailure(''); setMessage('');
    try {
      if (phone.trim() && !/^[+0-9() .-]{6,24}$/.test(phone.trim())) throw new Error('Số điện thoại chưa hợp lệ.');
      await apiFetch('/api/v1/profile/phone', { method: 'PATCH', body: JSON.stringify({ phone: phone.trim() }) });
      setMessage('Đã lưu số điện thoại.');
      window.dispatchEvent(new Event(EVENT));
    } catch (e) { setFailure(e instanceof Error ? e.message : 'Không cập nhật được hồ sơ.'); }
    finally { lock.current = false; setBusy(false); }
  }

  async function changePassword() {
    if (!profile || lock.current) return;
    setFailure(''); setMessage('');
    if (!oldPassword || password.length < 10 || password.length > 72 || new TextEncoder().encode(password).length > 72 || password !== confirm || password === oldPassword) {
      setFailure('Nhập mật khẩu hiện tại và mật khẩu mới 10–72 byte, xác nhận khớp và khác mật khẩu cũ.');
      return;
    }
    lock.current = true; setBusy(true);
    try {
      await apiFetch('/api/v1/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword: oldPassword, newPassword: password }),
      });
      setOldPassword(''); setPassword(''); setConfirm('');
      setMessage('Đã đổi mật khẩu.');
    } catch (e) { setFailure(e instanceof Error ? e.message : 'Không đổi được mật khẩu.'); }
    finally { lock.current = false; setBusy(false); }
  }

  async function logout() {
    if (lock.current) return;
    lock.current = true; setBusy(true); setFailure('');
    try {
      await apiFetch('/api/v1/auth/logout', { method: 'POST' });
      window.location.replace('/login');
    } catch { setFailure('Không thể đăng xuất. Vui lòng thử lại.'); }
    finally { lock.current = false; setBusy(false); }
  }

  const homeHref = profile?.role === 'saler' ? '/staff/workspace' : profile?.role === 'ctv' ? '/partner' : '/livo-preview-live';

  return (
    <main className={css.page}>
      <div className={css.topbar}>
        <Link href={homeHref} className={css.back}><ArrowLeft size={18} /> Trang chủ</Link>
        <span className={css.version}>HATI LIVING</span>
      </div>
      <header className={css.heading}><small>HATI PROFILE</small><h1>Hồ sơ cá nhân</h1><p>Không gian tài khoản và bảo mật của bạn.</p></header>
      {loading ? <section className={css.card}><p role="status">Đang tải hồ sơ...</p></section> : error || !profile ? <section className={css.card} role="alert"><p>{error || 'Không có hồ sơ.'}</p><button type="button" onClick={reload}>Thử lại</button></section> : <>
        {(message || failure) && <div className={`${css.feedback} ${failure ? css.error : ''}`} role={failure ? 'alert' : 'status'}>{failure || message}</div>}
        <div className={css.dashboard}>
          <div className={css.leftColumn}>
            <section className={css.hero} aria-label="Hồ sơ và ảnh đại diện">
              <div className={css.heroTop}><span>HATI LIVING</span><span className={css.active}><ShieldCheck size={14} /> Đang hoạt động</span></div>
              <div className={css.largeAvatar}>{preview || src ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={preview || src} alt="Ảnh đại diện" /> : <UserRound size={44} />}</div>
              <h2>{profile.fullName}</h2><p className={css.role}>{roleNames[profile.role] ?? profile.role}</p>
              <label className={css.choose}><Camera size={18} /> Đổi ảnh đại diện<input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={e => { setFile(e.target.files?.[0] ?? null); setZoom(1); setX(50); setY(50); e.target.value = ''; }} /></label>
              {file && <div className={css.crop}>
                <label>Thu phóng<input type="range" min="1" max="2.5" step="0.05" value={zoom} onChange={e => setZoom(Number(e.target.value))} disabled={busy} /></label>
                <label>Căn ngang<input type="range" min="0" max="100" value={x} onChange={e => setX(Number(e.target.value))} disabled={busy} /></label>
                <label>Căn dọc<input type="range" min="0" max="100" value={y} onChange={e => setY(Number(e.target.value))} disabled={busy} /></label>
                <div className={css.actions}><button type="button" onClick={() => setFile(null)} disabled={busy}>Hủy</button><button type="button" className={css.primary} onClick={() => void saveAvatar()} disabled={busy || !preview}><Save size={16} /> Lưu ảnh</button></div>
              </div>}
            </section>
            <nav className={css.card + ' ' + css.menu} aria-label="Điều hướng hồ sơ">
              <a href="#profile-account"><UserRound size={20} /><span>Thông tin cá nhân</span><ChevronRight size={17} /></a>
              <a href="#profile-security"><LockKeyhole size={20} /><span>Bảo mật và mật khẩu</span><ChevronRight size={17} /></a>
              <details className={css.logout}><summary><LogOut size={20} /><span>Đăng xuất</span><ChevronRight size={17} /></summary><p>Đăng xuất khỏi thiết bị này?</p><button type="button" disabled={busy} onClick={() => void logout()}>Xác nhận đăng xuất</button></details>
            </nav>
          </div>
          <div className={css.rightColumn}>
            <section id="profile-account" className={css.card}>
              <div className={css.sectionHead}><span className={css.sectionIcon}><UserRound size={22} /></span><div><h2>Thông tin cá nhân</h2><p>Thông tin tài khoản nội bộ</p></div></div>
              <HatiCode />
              <dl className={css.details}>
                <dt>Họ và tên</dt><dd>{profile.fullName}</dd>
                <dt>Email</dt><dd>{profile.email}</dd>
                <dt>Vai trò</dt><dd>{roleNames[profile.role] ?? profile.role}</dd>
                {profile.level && <><dt>Cấp bậc</dt><dd>{profile.level.code} · {profile.level.name}</dd></>}
              </dl>
              <label className={css.field}>Số điện thoại<input type="tel" maxLength={24} value={phone} onChange={e => setPhone(e.target.value)} autoComplete="tel" disabled={busy} /></label>
              <button type="button" className={css.primary} disabled={busy} onClick={() => void savePhone()}><Save size={16} /> Lưu thông tin</button>
            </section>
            <TelegramConnectCard variant="full" />
            <section id="profile-security" className={css.card}>
              <div className={css.sectionHead}><span className={css.sectionIcon}><LockKeyhole size={22} /></span><div><h2>Bảo mật tài khoản</h2><p>Đổi mật khẩu tài khoản đang đăng nhập.</p></div></div>
              <form onSubmit={e => { e.preventDefault(); void changePassword(); }}>
                <fieldset disabled={busy} className={css.passwordFields}>
                  <label className={css.field}>Mật khẩu hiện tại<input required type="password" autoComplete="current-password" value={oldPassword} onChange={e => setOldPassword(e.target.value)} /></label>
                  <label className={css.field}>Mật khẩu mới<input required minLength={10} maxLength={72} type="password" autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} /></label>
                  <label className={css.field}>Xác nhận mật khẩu mới<input required type="password" autoComplete="new-password" value={confirm} onChange={e => setConfirm(e.target.value)} /></label>
                  <button type="submit" className={css.primary}>Đổi mật khẩu</button>
                </fieldset>
              </form>
            </section>
            <div className={css.footer}><ShieldCheck size={18} /><span>Hồ sơ cá nhân được xác thực trực tiếp bởi Spring Boot API.</span></div>
          </div>
        </div>
      </>}
    </main>
  );
}

'use client';
import HatiDirectImage from 'next/image';
import { effectiveRoomPrice } from '../../../components/hati-room/similar-room-ranking';
import { ProfileAvatar } from '@/components/livo-profile/Profile';
import StaffSearch from '../workspace/StaffSearch';
import { StaffNav } from '@/components/livo-staff/StaffNavigation';
import { useEffect, useMemo, useState, useRef, useCallback, type FormEvent } from 'react';
import Link from 'next/link';
import { ReportVisitLink } from '@/components/hati-room/ReportVisitLink';
import {
  Bell, Building2, CalendarPlus, Heart, Share2, Flag, Copy, Download, Grid2X2, List, X, MapPin, Ruler, Award, Users, Wallet, LogOut,
} from 'lucide-react';
import { apiFetch, clearAuthCache, type AuthActor } from '@/lib/api-client';
import { useMediaVisibility, useRoomMediaRefs, useRoomGallery } from '@/lib/use-livo-room-media';
import { HatiGallery } from '@/components/hati-room/HatiGallery';
import { NotificationBell } from '@/components/livo-notifications/NotificationCenter';
import { loadStaffRooms, filterRooms, defaults, kind, money, immediate, type Filters, type Room } from '../workspace/room-data';
import { unitLabel } from '@/lib/hati-property.mjs';
import s from '../workspace/workspace.module.css';
import { useSeason } from '@/components/livo-season/useSeason';
import { LivoSmartLoading, LivoAccessError } from '@/components/livo-v47/SmartExperience';
import premium from '../workspace/staff-premium.module.css';
import { publicRoomText, prepareRoom, downloadRoomImage, type PreparedRoom } from '../workspace/room-share';
import { parseRoomFees } from '@/lib/hati-room-fees';

const menus = [
  ['Trang chủ Staff', '/staff/workspace', Users],
  ['Tất cả công cụ', '/workspace', Users],
  ['CTV của tôi · Lịch dẫn', '/visits', Users],
  ['Báo cọc & Chữ ký khách', '/finance/deposit', Wallet],
  ['Đăng phòng mới', '/rooms/new', Building2],
  ['Thông báo', '/notifications', Bell],
] as const;

const reasons = [
  ['rented', 'Phòng đã thuê'],
  ['wrong_price', 'Sai giá'],
  ['wrong_info', 'Sai thông tin'],
  ['duplicate', 'Phòng trùng'],
  ['update_info', 'Cần cập nhật thông tin'],
];

function staffDetailText(value: string | null | undefined) {
  const original = value ?? '';
  const { fees, remainingDescription: description } = parseRoomFees(original);
  return { original, description, fees };
}

function StaffDetailPresentation({
  room, onShare, onReport, onNotice,
}: {
  room: Room;
  onShare: () => void;
  onReport: () => void;
  onNotice: (message: string) => void;
}) {
  const { original, description, fees } = staffDetailText(room.description);
  const long = description.length > 260;

  async function copyDescription() {
    try {
      await navigator.clipboard.writeText(description);
      onNotice('Đã sao chép mô tả.');
    } catch {
      onNotice('Không thể sao chép tự động. Bạn có thể chọn và sao chép văn bản.');
    }
  }

  return (
    <section className={s.detailPremium}>
      <div className={s.detailTop}>
        <span className={s.detailStatus}>{immediate(room.move_in_time) ? 'Ở ngay' : 'Còn phòng'}</span>
        <h3>{room.room_name}</h3>
        <div className={s.detailPrice}>
          {effectiveRoomPrice(room) > 0 && effectiveRoomPrice(room) < Number(room.price) && (
            <del style={{ display: 'block', color: '#64748b', fontSize: 12, fontWeight: 500 }}>{money(room.price)}</del>
          )}
          <span style={effectiveRoomPrice(room) > 0 && effectiveRoomPrice(room) < Number(room.price) ? { color: '#15803D', fontSize: 'inherit', fontWeight: 'inherit' } : undefined}>
            {money(effectiveRoomPrice(room))}
          </span>
          {effectiveRoomPrice(room) > 0 && effectiveRoomPrice(room) < Number(room.price) && (
            <small style={{ display: 'block', color: '#15803D', fontWeight: 650, fontSize: 11 }}>
              −{((1 - effectiveRoomPrice(room) / Number(room.price)) * 100).toLocaleString('vi-VN', { maximumFractionDigits: 1 })}%
            </small>
          )} <small>/tháng</small>
        </div>
        <div className={s.detailAddress}><MapPin size={17} /><span>{room.address || room.district || 'Chưa cập nhật địa chỉ'}</span></div>
      </div>
      <ReportVisitLink roomId={room.id} />
      <div className={s.detailFacts}>
        <div><Ruler size={19} /><small>Diện tích</small><strong>{room.area == null ? 'Chưa cập nhật' : `${room.area} m²`}</strong></div>
        <div><Building2 size={19} /><small>Thiết kế</small><strong>{kind(room.design)}</strong></div>
        <div><small>Thời gian vào ở</small><strong>{room.move_in_time || 'Chưa cập nhật'}</strong></div>
        <div><small>Mã phòng</small><strong>{room.room_code || 'Chưa cấp mã'}</strong></div>
        {room.building && (
          <div>
            <Building2 size={19} /><small>Tòa nhà</small>
            <strong>
              <Link href={'/buildings/' + room.building.id}>
                {room.building.name}{room.building.code ? ' · ' + unitLabel(room.building.code, room.building.unit) : ''}
              </Link>
            </strong>
          </div>
        )}
      </div>
      <section className={s.detailSection}>
        <div className={s.detailHeading}>
          <h4>Mô tả phòng</h4>
          {description && (
            <button type="button" className={s.detailCopy} onClick={() => void copyDescription()}>
              <Copy size={15} /> Sao chép
            </button>
          )}
        </div>
        {description ? (
          long ? (
            <details className={s.detailExpandable}>
              <summary>Xem thêm mô tả</summary>
              <div className={s.detailShort}>{description.slice(0, 260)}…</div>
              <div className={s.detailFull}>{description}</div>
            </details>
          ) : (
            <div className={s.detailText}>{description}</div>
          )
        ) : (
          <div className={s.detailText}>Chưa có mô tả riêng.</div>
        )}
      </section>
      <section className={s.detailSection}>
        <div className={s.detailHeading}><h4>Chi phí dịch vụ</h4></div>
        {fees.length ? (
          <div className={s.detailFees}>
            {fees.map(f => <div key={f.label + ':' + f.value}><span>{f.label}</span><strong>{f.value}</strong></div>)}
          </div>
        ) : (
          <div className={s.detailText}>Chưa có chi phí được ghi riêng.</div>
        )}
      </section>
      {original && <details className={s.detailOriginal}><summary>Xem nội dung gốc</summary><div className={s.detailText}>{original}</div></details>}
      <div className={s.detailActions}>
        <button type="button" onClick={onReport}><Flag size={17} /> Báo cáo phòng</button>
        <button type="button" onClick={onShare}><Share2 size={17} /> Chia sẻ cho khách</button>
      </div>
    </section>
  );
}

function StaffRoomCover({ room, onOpen }: { room: Room; onOpen: () => void }) {
  const { ref, visible } = useMediaVisibility<HTMLButtonElement>();
  const [url] = useRoomMediaRefs(room.images?.[0] ? [room.images[0]] : [], visible);
  return (
    <button ref={ref} className={s.photoOpen} onClick={onOpen} aria-label={'Chi tiết ' + room.room_name}>
      {url
        ? <HatiDirectImage unoptimized width={1} data-hati-auto-width="" height={1} data-hati-auto-height="" decoding="auto" src={url} alt={room.room_name} loading="lazy" referrerPolicy="no-referrer" />
        : <Building2 size={38} />}
    </button>
  );
}

export default function StaffRoomsPage() {
  const season = useSeason();
  const [roomPage, setRoomPage] = useState(1);
  const roomListTop = useRef<HTMLDivElement>(null);

  const [rooms, setRooms] = useState<Room[]>([]);
  const [filters, F] = useState<Filters>({ ...defaults });
  const [fav, S] = useState<string[]>([]);
  const [key, K] = useState('');
  const [grid, G] = useState(true);
  const [access, A] = useState(false);
  const [loading, L] = useState(true);
  const [error, E] = useState('');
  const [notice, N] = useState('');
  const [sheet, D] = useState<'menu' | 'filter' | 'detail' | 'report' | 'share' | null>(null);
  const [selected, R] = useState<Room | null>(null);
  const [reason, B] = useState('rented');
  const [detail, T] = useState('');
  const [busy, Q] = useState(false);
  const [profileName, setProfileName] = useState('');
  const serial = useRef(0);
  const dialog = useRef<HTMLDialogElement>(null);

  const invalidateStaffRequests = useCallback(() => { serial.current++; }, []);

  const load = useCallback(async () => {
    const id = ++serial.current;
    A(false); L(true); E(''); setRooms([]); setRoomPage(1); S([]); K(''); setProfileName('');
    try {
      const actor = await apiFetch<AuthActor>('/api/v1/auth/me');
      if (actor.role !== 'saler' && actor.role !== 'admin') {
        throw Error('Trang này dành cho Saler đang hoạt động.');
      }
      const storage = 'livo:staff:rooms:' + actor.id;
      let stored: string[] = [];
      try {
        const raw = JSON.parse(localStorage.getItem(storage) || '[]');
        if (Array.isArray(raw)) stored = raw.filter((x: unknown) => typeof x === 'string');
      } catch {}
      const { rooms: result } = await loadStaffRooms();
      if (id !== serial.current) return;
      setRooms(result); S(stored); K(storage); setProfileName(actor.fullName); A(true);
    } catch (e) {
      if (id === serial.current) E(e instanceof Error ? e.message : 'Không tải được kho phòng.');
    } finally {
      if (id === serial.current) L(false);
    }
  }, []);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get('q');
    if (q) F(f => ({ ...f, q }));
  }, []);

  useEffect(() => {
    void load();
    return () => { invalidateStaffRequests(); };
  }, [load, invalidateStaffRequests]);

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (sheet && !d.open) d.showModal();
    else if (!sheet && d.open) d.close();
  }, [sheet]);

  const resetFilters = () => { setRoomPage(1); F({ ...defaults }); };
  const update = (p: Partial<Filters>) => { setRoomPage(1); F(f => ({ ...f, ...p })); };
  const results = useMemo(() => filterRooms(rooms, filters, fav), [rooms, filters, fav]);
  const pageSize = 24;
  const pageCount = Math.max(1, Math.ceil(results.length / pageSize));
  const currentPage = Math.min(roomPage, pageCount);
  const visibleRooms = results.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const changePage = (next: number) => {
    setRoomPage(Math.max(1, Math.min(next, pageCount)));
    roomListTop.current?.scrollIntoView({ block: 'start' });
  };
  const districts = useMemo(() => Array.from(new Set(rooms.map(r => r.district).filter((x): x is string => !!x))).sort(), [rooms]);
  const types = useMemo(() => Array.from(new Set(rooms.map(r => kind(r.design)))).sort(), [rooms]);

  function toggle(r: Room) {
    if (!key) return;
    const next = fav.includes(r.id) ? fav.filter(i => i !== r.id) : [...fav, r.id];
    S(next);
    try { localStorage.setItem(key, JSON.stringify(next)); } catch { N('Chưa lưu được trên thiết bị này.'); }
  }

  function open(r: Room, mode: 'detail' | 'report' | 'share') { R(r); T(''); B('rented'); N(''); D(mode); }

  async function report(e: FormEvent) {
    e.preventDefault();
    if (!selected || busy || !detail.trim() || !access) return;
    Q(true); N('');
    const generation = serial.current;
    try {
      const label = reasons.find(([id]) => id === reason)?.[1] || reason;
      await apiFetch(`/api/v1/rooms/${encodeURIComponent(selected.id)}/delete-request`, {
        method: 'POST',
        body: JSON.stringify({ reason: `[${label}] ${detail.trim()}` }),
      });
      if (generation !== serial.current) return;
      D(null);
      N('Đã gửi báo cáo tới quản lý xác minh.');
    } catch (e) {
      if (generation === serial.current) N(e instanceof Error ? e.message : 'Không gửi được báo cáo. Vui lòng kiểm tra lại.');
    } finally {
      Q(false);
    }
  }

  const [prepared, SP] = useState<PreparedRoom | null>(null);
  const [preparing, PP] = useState(false);
  const [shareFallback, SF] = useState(false);
  const [shareError, SE] = useState('');
  const shareText = selected ? publicRoomText(selected) : '';
  const gallery = useRoomGallery(selected?.images, selected?.video_url, access && (sheet === 'detail' || sheet === 'share'));

  useEffect(() => {
    let active = true;
    SP(null); PP(false); SF(false); SE('');
    if (sheet === 'share' && selected && access) {
      PP(true);
      void prepareRoom(selected, shareText)
        .then(p => { if (active) SP(p); })
        .catch(() => { if (active) SE('Không chuẩn bị được ảnh. Bạn vẫn có thể sao chép văn bản.'); })
        .finally(() => { if (active) PP(false); });
    }
    return () => { active = false; };
  }, [sheet, selected, shareText, access]);

  async function copyTextOnly() {
    try { await navigator.clipboard.writeText(shareText); N('Đã sao chép văn bản công khai.'); }
    catch { SF(true); N('Chọn và sao chép văn bản thủ công.'); }
  }

  async function sendRoomToCustomer() {
    if (!selected || !shareText.trim()) return;
    N('');
    if (typeof navigator.share === 'function') {
      try { await navigator.share({ text: shareText }); return; }
      catch (e) { if ((e as { name?: string }).name === 'AbortError') return; }
    }
    SF(true);
    await copyTextOnly();
  }

  async function copyRoom() {
    if (!selected || preparing) return;
    SF(false); N('');
    try {
      if (prepared?.image && typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
        await navigator.clipboard.write([
          new ClipboardItem({
            'text/plain': new Blob([shareText], { type: 'text/plain' }),
            'text/html': prepared.html,
            'image/png': prepared.image,
          }),
        ]);
        N(`Đã sao chép nội dung và ảnh tổng hợp (${prepared.loaded}/${prepared.total} ảnh).`);
        SF(true);
        return;
      }
      await navigator.clipboard.writeText(shareText);
      N('Đã sao chép văn bản. ' + (prepared?.image ? 'Tải ảnh tổng hợp bên dưới.' : ''));
      SF(true);
    } catch {
      SF(true);
      N('Trình duyệt không hỗ trợ sao chép đồng thời. Hãy dùng cách thay thế bên dưới.');
    }
  }

  if (!access) {
    return loading
      ? <LivoSmartLoading message="Đang tải danh sách phòng…" />
      : <LivoAccessError message={error} onRetry={() => void load()} />;
  }

  return (
    <main className={`${s.shell} livo-season-staff`} data-livo-season={season}>
      <header className={s.header}>
        <Link href="/staff/workspace" className={s.brandLink}>
          <HatiDirectImage unoptimized width={1} data-hati-auto-width="" height={1} data-hati-auto-height="" loading="eager" decoding="auto" src="/livo-staff-premium/logo.webp" alt="HATI LIVING" />
          <span className={s.brandText}>
            <strong>HATI <em>LIVING</em></strong>
            <small>Kho phòng Saler</small>
          </span>
        </Link>
        <div className={s.headerActions}>
          <button aria-label="Phòng đã lưu" aria-pressed={filters.favorites} onClick={() => update({ favorites: !filters.favorites })}>
            <Heart size={21} fill={filters.favorites ? 'currentColor' : 'none'} />
          </button>
          <NotificationBell />
          <Link href="/profile" className={s.profileChip} aria-label="HATI PROFILE – Hồ sơ cá nhân" title={profileName || 'HATI PROFILE'}>
            <span className={premium.avatar}>
              <ProfileAvatar size={32} fallback={profileName.trim() ? Array.from(profileName.trim().split(/\s+/).slice(-1)[0] || '?')[0]?.toLocaleUpperCase('vi-VN') : <Users size={19} />} />
            </span>
            <span className={s.profileMeta}>
              <strong>{profileName || 'Hồ sơ cá nhân'}</strong>
              <small>Saler</small>
            </span>
          </Link>
        </div>
      </header>

      <section className={s.intro}>
        <div>
          <h1>Kho phòng</h1>
          <p>Toàn bộ phòng đang cho thuê trên website</p>
        </div>
        <span className={s.live}>Đang cho thuê</span>
      </section>

      <StaffSearch
        q={filters.q}
        onQuery={q => update({ q })}
        design={filters.kind}
        designs={types}
        onDesign={kind => update({ kind })}
        district={filters.district}
        districts={districts}
        onDistrict={district => update({ district, ward: '' })}
        min={filters.min}
        max={filters.max}
        onPrice={(min, max) => update({ min, max })}
        sort={filters.sort}
        onSort={sort => update({ sort })}
        onAdvanced={() => D('filter')}
        advancedOpen={sheet === 'filter'}
        immediate={filters.immediate}
        onImmediate={() => update({ immediate: !filters.immediate })}
        saved={filters.favorites}
        onSaved={() => update({ favorites: !filters.favorites })}
        onReset={() => resetFilters()}
      />

      {notice && <p className={s.notice} role="status">{notice}</p>}

      <div className={s.tools} ref={roomListTop}>
        <strong>{results.length} phòng phù hợp</strong>
        <div>
          <button aria-label="Lưới" aria-pressed={grid} onClick={() => G(true)}><Grid2X2 size={19} /></button>
          <button aria-label="Một cột" aria-pressed={!grid} onClick={() => G(false)}><List size={19} /></button>
        </div>
      </div>

      <section className={`${s.cards} ${!grid ? s.single : ''}`}>
        {!results.length && <p className={s.empty}>Không có phòng phù hợp. <button onClick={() => resetFilters()}>Xóa bộ lọc</button></p>}
        {visibleRooms.map(r => (
          <article key={r.id} className={s.card}>
            <div className={s.photo}>
              <StaffRoomCover room={r} onOpen={() => open(r, 'detail')} />
              <span className={s.status}>{immediate(r.move_in_time) ? 'Ở ngay' : 'Còn phòng'}</span>
              <button className={s.heart} aria-label="Lưu phòng" aria-pressed={fav.includes(r.id)} onClick={() => toggle(r)}>
                <Heart size={17} fill={fav.includes(r.id) ? 'currentColor' : 'none'} />
              </button>
            </div>
            <button className={s.info} onClick={() => open(r, 'detail')}>
              <strong className={s.price}>
                {effectiveRoomPrice(r) > 0 && effectiveRoomPrice(r) < Number(r.price) && (
                  <del style={{ display: 'block', color: '#64748b', fontSize: 12, fontWeight: 500 }}>{money(r.price)}</del>
                )}
                <span style={effectiveRoomPrice(r) > 0 && effectiveRoomPrice(r) < Number(r.price) ? { color: '#15803D', fontSize: 'inherit', fontWeight: 'inherit' } : undefined}>
                  {money(effectiveRoomPrice(r))}
                </span>
                {effectiveRoomPrice(r) > 0 && effectiveRoomPrice(r) < Number(r.price) && (
                  <small style={{ display: 'block', color: '#15803D', fontWeight: 650, fontSize: 11 }}>
                    −{((1 - effectiveRoomPrice(r) / Number(r.price)) * 100).toLocaleString('vi-VN', { maximumFractionDigits: 1 })}%
                  </small>
                )}
                <small>/tháng</small>
              </strong>
              <b>{r.room_name}</b>
              {r.room_code && <span>{r.room_code}</span>}
              {r.building && <span><Building2 size={13} />{r.building.name}</span>}
              <span><MapPin size={13} />{r.district || r.address || 'Chưa cập nhật'}</span>
              <span><Ruler size={13} />{r.area ?? '—'} m² · {kind(r.design)}</span>
            </button>
            <div className={s.actions}>
              <Link href={`/visits?room=${encodeURIComponent(r.id)}`} aria-label={`Báo dẫn khách phòng ${r.room_name}`} prefetch={false}><CalendarPlus size={15} /> Báo dẫn khách</Link>
              <button onClick={() => open(r, 'share')}><Share2 size={15} /> Chia sẻ</button>
            </div>
          </article>
        ))}
      </section>

      {access && !loading && results.length > pageSize && (
        <nav className={s.pagination} aria-label="Phân trang">
          <button type="button" disabled={currentPage <= 1} onClick={() => changePage(currentPage - 1)}>Trước</button>
          <span aria-live="polite">{currentPage}/{pageCount}</span>
          <button type="button" disabled={currentPage >= pageCount} onClick={() => changePage(currentPage + 1)}>Tiếp</button>
        </nav>
      )}

      <StaffNav active="rooms" onRooms={() => { resetFilters(); D(null); }} onMore={() => D('menu')} />

      <dialog ref={dialog} className={s.dialog} onClose={() => D(null)} onCancel={() => D(null)}>
        <div className={s.sheet}>
          <header>
            <h2>
              {sheet === 'menu' ? 'Công cụ kinh doanh'
                : sheet === 'filter' ? 'Bộ lọc nâng cao'
                : sheet === 'report' ? 'Báo cáo phòng'
                : sheet === 'share' ? 'Chia sẻ cho khách'
                : 'Chi tiết phòng'}
            </h2>
            <button aria-label="Đóng" onClick={() => D(null)}><X size={22} /></button>
          </header>

          {sheet === 'menu' && (
            <>
              <Link href="/visits" className={s.score}>
                <Award size={28} />
                <div><strong>Hồ sơ kinh doanh</strong><small>{profileName || 'Saler'} · Xem lịch dẫn &amp; giao dịch</small></div>
              </Link>
              <div className={s.menu}>
                <Link href="/profile"><Users size={22} />HATI PROFILE · Hồ sơ cá nhân</Link>
                {menus.map(([label, url, Icon]) => <Link key={label} href={url}><Icon size={22} />{label}</Link>)}
                <button onClick={() => { update({ favorites: true }); D(null); }}><Heart size={22} />Phòng đã lưu</button>
                <button onClick={async () => {
                  try { await apiFetch('/api/v1/auth/logout', { method: 'POST' }); clearAuthCache(); }
                  catch { N('Đăng xuất chưa thành công.'); return; }
                  window.location.assign('/login');
                }}>
                  <LogOut size={22} />Đăng xuất
                </button>
              </div>
            </>
          )}

          {sheet === 'filter' && (
            <>
              <label>Giá tối thiểu (triệu)<input type="number" min="0" value={filters.min} onChange={e => update({ min: e.target.value })} /></label>
              <label>Giá tối đa (triệu)<input type="number" min="0" value={filters.max} onChange={e => update({ max: e.target.value })} /></label>
              <label>Diện tích tối thiểu (m²)<input type="number" min="0" value={filters.area} onChange={e => update({ area: e.target.value })} /></label>
              <label>Sắp xếp
                <select value={filters.sort} onChange={e => update({ sort: e.target.value })}>
                  <option value="newest">Mới nhất</option>
                  <option value="price_asc">Giá thấp đến cao</option>
                  <option value="price_desc">Giá cao đến thấp</option>
                  <option value="area_desc">Diện tích lớn nhất</option>
                </select>
              </label>
              <button className={s.primary} onClick={() => D(null)}>Xem {results.length} phòng</button>
              <button onClick={() => resetFilters()}>Đặt lại</button>
            </>
          )}

          {sheet === 'detail' && selected && (
            <>
              <HatiGallery key={selected.id} photos={gallery.photos} video={gallery.video} title={selected.room_name} fit="contain" onReload={gallery.reload} />
              <StaffDetailPresentation room={selected} onShare={() => open(selected, 'share')} onReport={() => open(selected, 'report')} onNotice={N} />
            </>
          )}

          {sheet === 'report' && selected && (
            <form onSubmit={report}>
              <strong>{selected.room_name}</strong>
              <label>Loại báo cáo
                <select value={reason} onChange={e => B(e.target.value)}>
                  {reasons.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                </select>
              </label>
              <label>Nội dung xác minh
                <textarea required maxLength={1000} value={detail} onChange={e => T(e.target.value)} placeholder="Không nhập dữ liệu cá nhân của khách." />
              </label>
              <button className={s.primary} disabled={busy || !detail.trim()}>Gửi báo cáo</button>
              <small>Chỉ cộng điểm khi quản lý xác nhận. Không tự đổi trạng thái phòng.</small>
            </form>
          )}

          {sheet === 'share' && selected && (
            <>
              <div className={s.sharePreview}>
                {gallery.urls[0]
                  ? <HatiDirectImage unoptimized width={1} data-hati-auto-width="" height={1} data-hati-auto-height="" loading="eager" decoding="auto" src={gallery.urls[0]} alt="Ảnh phòng" referrerPolicy="no-referrer" />
                  : <Building2 size={32} />}
                <div>
                  <strong>{selected.room_name}</strong>
                  <small>Mã phòng: {selected.room_code || 'Chưa cấp mã'}</small>
                  <b>{money(effectiveRoomPrice(selected))}/tháng</b>
                  <small>{selected.address || selected.district || 'Chưa cập nhật'}</small>
                </div>
              </div>
              <button className={s.shareOption} disabled={preparing} onClick={() => void copyRoom()}>
                <span className={`${s.shareIcon} ${s.shareOrange}`}><Copy size={23} /></span>
                <span><strong>Copy phòng</strong><small>{preparing ? 'Đang chuẩn bị ảnh…' : 'Sao chép thông tin công khai và hình ảnh.'}</small></span>
              </button>
              <button type="button" className={s.shareOption} disabled={!shareText.trim()} onClick={() => void sendRoomToCustomer()}>
                <span className={s.shareIcon}><Share2 size={23} /></span>
                <span><strong>Gửi khách</strong><small>Chia sẻ nhanh thông tin phòng.</small></span>
              </button>
              {shareError && <small role="status">{shareError}</small>}
              {shareFallback && (
                <div className={s.shareFallback}>
                  <textarea aria-label="Nội dung công khai" readOnly rows={6} value={shareText} />
                  <button onClick={() => void copyTextOnly()}><Copy size={16} /> Sao chép văn bản</button>
                  {prepared?.image && <button onClick={() => downloadRoomImage(prepared.image!)}><Download size={16} /> Tải ảnh tổng hợp</button>}
                </div>
              )}
            </>
          )}

          {notice && <p role="status" className={s.notice}>{notice}</p>}
        </div>
      </dialog>
    </main>
  );
}

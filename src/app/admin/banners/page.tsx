'use client';
import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import Link from 'next/link';
import { ArrowDown, ArrowLeft, ArrowUp, Eye, EyeOff, ImagePlus, Pencil, Plus, Trash2 } from 'lucide-react';
import { apiFetch, apiUpload, ApiError, type AuthActor } from '@/lib/api-client';
import s from './banners.module.css';

type Banner = {
  id: string;
  title: string;
  subtitle: string | null;
  badge: string | null;
  cta_label: string | null;
  cta_href: string | null;
  bg_theme: string;
  sort_order: number;
  is_active: boolean;
  has_image: boolean;
  image_url: string | null;
};

const THEMES = [
  { key: 'navy', label: 'Xanh Navy (Mặc định)' },
  { key: 'orange', label: 'Cam HATI' },
  { key: 'emerald', label: 'Xanh Ngọc' },
  { key: 'sunset', label: 'Hoàng hôn Tím - Cam' },
  { key: 'slate', label: 'Xám Đen Hiện đại' },
];

const CTA_PRESETS = [
  { href: '', label: 'Không gắn link' },
  { href: '/staff/rooms', label: 'Kho phòng (/staff/rooms)' },
  { href: '/visits', label: 'Lịch dẫn khách (/visits)' },
  { href: '/finance/deposit', label: 'Báo cọc & Ký tên (/finance/deposit)' },
  { href: '/rooms/new', label: 'Đăng phòng mới (/rooms/new)' },
  { href: '/buildings', label: 'Tòa nhà (/buildings)' },
  { href: '/news', label: 'Bản tin nội bộ (/news)' },
];

const EMPTY_FORM = {
  title: '',
  badge: 'THÔNG BÁO HATI',
  subtitle: '',
  cta_label: 'Xem ngay',
  cta_href: '/staff/rooms',
  bg_theme: 'navy',
  sort_order: 0,
  is_active: true,
};

export default function AdminBannersPage() {
  const [role, setRole] = useState<string | null>(null);
  const [banners, setBanners] = useState<Banner[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState({ ...EMPTY_FORM });

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const me = await apiFetch<AuthActor>('/api/v1/auth/me');
      setRole(me.role);
      if (me.role !== 'admin') {
        setError('Trang quản lý Banner chỉ dành cho Admin.');
        return;
      }
      const rows = await apiFetch<Banner[]>('/api/v1/banners?all=true');
      setBanners(Array.isArray(rows) ? rows : []);
    } catch (e) {
      setError(e instanceof ApiError && e.status === 403 ? 'Chỉ Admin được quản lý Banner.' : (e instanceof Error ? e.message : 'Không tải được danh sách banner.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function startEdit(b: Banner) {
    setEditingId(b.id);
    setForm({
      title: b.title,
      badge: b.badge ?? '',
      subtitle: b.subtitle ?? '',
      cta_label: b.cta_label ?? '',
      cta_href: b.cta_href ?? '',
      bg_theme: b.bg_theme || 'navy',
      sort_order: b.sort_order ?? 0,
      is_active: b.is_active,
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function resetForm() {
    setEditingId(null);
    setForm({ ...EMPTY_FORM, sort_order: banners.length });
  }

  async function saveBanner(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const payload = {
        ...form,
        sort_order: Number(form.sort_order) || 0,
      };
      if (editingId) {
        await apiFetch(`/api/v1/banners/${encodeURIComponent(editingId)}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        setNotice('Đã cập nhật banner thành công.');
      } else {
        const created = await apiFetch<Banner>('/api/v1/banners', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setEditingId(created.id);
        setNotice('Đã tạo banner mới! Bạn có thể tải thêm ảnh nền ngay bên dưới.');
      }
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không lưu được banner.');
    } finally {
      setBusy(false);
    }
  }

  async function handleImageUpload(bannerId: string, e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const fd = new FormData();
      fd.append('file', file);
      await apiUpload(`/api/v1/media/banners/${encodeURIComponent(bannerId)}`, fd);
      setNotice('Đã cập nhật ảnh nền banner.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không tải được ảnh banner.');
    } finally {
      setBusy(false);
    }
  }

  async function removeImage(bannerId: string) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await apiFetch(`/api/v1/media/banners/${encodeURIComponent(bannerId)}`, { method: 'DELETE' });
      setNotice('Đã gỡ ảnh nền banner.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không gỡ được ảnh.');
    } finally {
      setBusy(false);
    }
  }

  async function toggleActive(b: Banner) {
    setBusy(true);
    setError('');
    try {
      await apiFetch(`/api/v1/banners/${encodeURIComponent(b.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ is_active: !b.is_active }),
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không đổi được trạng thái.');
    } finally {
      setBusy(false);
    }
  }

  async function shiftOrder(b: Banner, delta: number) {
    setBusy(true);
    setError('');
    try {
      await apiFetch(`/api/v1/banners/${encodeURIComponent(b.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ sort_order: Math.max(0, b.sort_order + delta) }),
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không đổi được thứ tự.');
    } finally {
      setBusy(false);
    }
  }

  async function deleteBanner(b: Banner) {
    if (!window.confirm(`Xóa banner "${b.title}"?`)) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await apiFetch(`/api/v1/banners/${encodeURIComponent(b.id)}`, { method: 'DELETE' });
      if (editingId === b.id) resetForm();
      setNotice('Đã xóa banner.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không xóa được banner.');
    } finally {
      setBusy(false);
    }
  }

  const editingBanner = banners.find(b => b.id === editingId) ?? null;
  const themeClass = (t: string) => s[`theme_${t}` as keyof typeof s] || s.theme_navy;

  return (
    <main className={s.shell}>
      <header className={s.head}>
        <Link href="/workspace" className={s.back}><ArrowLeft size={16} /> Không gian làm việc</Link>
        <Link href="/staff/workspace" className={s.back}>Xem trang Staff →</Link>
      </header>

      <section className={s.hero}>
        <div>
          <small>ADMIN · TRANG CHỦ STAFF</small>
          <h1>Quản lý Banner hiển thị</h1>
          <p>Thêm, sửa, upload ảnh và sắp xếp các banner hiển thị ở đầu trang chủ Saler / Staff.</p>
        </div>
        <button type="button" className={s.btnPrimary} onClick={resetForm}>
          <Plus size={16} /> Tạo banner mới
        </button>
      </section>

      {error && <div className={s.error} role="alert">{error}</div>}
      {notice && <div className={s.notice} role="status">{notice}</div>}

      {role === 'admin' && (
        <div className={s.grid}>
          {/* Form tạo/sửa + Live Preview */}
          <section className={s.card}>
            <h2>{editingId ? 'Chỉnh sửa Banner' : 'Thêm Banner mới'}</h2>

            <div className={`${s.previewBanner} ${themeClass(form.bg_theme)}`}>
              {editingBanner?.image_url && (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={editingBanner.image_url} alt={form.title || 'Xem trước banner'} />
                  <div className={s.previewScrim} />
                </>
              )}
              <div className={s.previewCopy}>
                {form.badge && <span className={s.previewBadge}>{form.badge}</span>}
                <h3>{form.title || 'Tiêu đề banner sẽ hiển thị tại đây'}</h3>
                <p>{form.subtitle || 'Mô tả ngắn gọn về chương trình, KPI hoặc thông báo quan trọng.'}</p>
                {form.cta_label && <span className={s.previewCta}>{form.cta_label} →</span>}
              </div>
            </div>

            <form onSubmit={saveBanner} className={s.formGrid}>
              <label className="full">Tiêu đề Banner *
                <input
                  required
                  maxLength={140}
                  value={form.title}
                  onChange={e => setForm({ ...form, title: e.target.value })}
                  placeholder="VD: Đua top chốt cọc Tháng 12 — Thưởng nóng 5 triệu"
                />
              </label>
              <label>Nhãn nhỏ (Badge)
                <input
                  maxLength={50}
                  value={form.badge}
                  onChange={e => setForm({ ...form, badge: e.target.value })}
                  placeholder="VD: CHIẾN DỊCH MỚI"
                />
              </label>
              <label>Màu nền (khi chưa có ảnh)
                <select value={form.bg_theme} onChange={e => setForm({ ...form, bg_theme: e.target.value })}>
                  {THEMES.map(t => <option key={t.key} value={t.key}>{t.label}</option>)}
                </select>
              </label>
              <label className="full">Nội dung mô tả ngắn
                <textarea
                  maxLength={300}
                  value={form.subtitle}
                  onChange={e => setForm({ ...form, subtitle: e.target.value })}
                  placeholder="Thông tin ngắn gọn hiển thị dưới tiêu đề..."
                />
              </label>
              <label>Chữ trên nút bấm (CTA)
                <input
                  maxLength={60}
                  value={form.cta_label}
                  onChange={e => setForm({ ...form, cta_label: e.target.value })}
                  placeholder="VD: Xem kho phòng"
                />
              </label>
              <label>Đường dẫn mẫu
                <select
                  value={CTA_PRESETS.some(p => p.href === form.cta_href) ? form.cta_href : ''}
                  onChange={e => setForm({ ...form, cta_href: e.target.value })}
                >
                  {CTA_PRESETS.map(p => <option key={p.href || 'none'} value={p.href}>{p.label}</option>)}
                </select>
              </label>
              <label className="full">Link tùy chỉnh (bắt đầu bằng / hoặc https://)
                <input
                  value={form.cta_href}
                  onChange={e => setForm({ ...form, cta_href: e.target.value })}
                  placeholder="/staff/rooms"
                />
              </label>
              <label>Thứ tự hiển thị
                <input
                  type="number"
                  min={0}
                  value={form.sort_order}
                  onChange={e => setForm({ ...form, sort_order: Number(e.target.value) || 0 })}
                />
              </label>
              <label className={s.checkRow}>
                <input
                  type="checkbox"
                  checked={form.is_active}
                  onChange={e => setForm({ ...form, is_active: e.target.checked })}
                />
                Hiển thị trên trang Staff
              </label>
              <div className="full" style={{ display: 'flex', gap: 8, marginTop: 4 }}>
                <button type="submit" className={s.btnPrimary} disabled={busy}>
                  {editingId ? 'Lưu cập nhật' : 'Tạo Banner'}
                </button>
                {editingId && (
                  <button type="button" className={s.btn} onClick={resetForm}>Hủy chỉnh sửa</button>
                )}
              </div>
            </form>

            {editingId && (
              <div className={s.uploadRow} style={{ paddingTop: 12, marginTop: 14, borderTop: '1px solid #e2e8f0' }}>
                <label className={s.btn} style={{ cursor: busy ? 'not-allowed' : 'pointer' }}>
                  <ImagePlus size={15} /> {editingBanner?.has_image ? 'Đổi ảnh nền (JPG/PNG/WEBP)' : 'Tải ảnh nền banner'}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    style={{ display: 'none' }}
                    disabled={busy}
                    onChange={e => void handleImageUpload(editingId, e)}
                  />
                </label>
                {editingBanner?.has_image && (
                  <button type="button" className={`${s.btn} ${s.btnDanger}`} disabled={busy} onClick={() => void removeImage(editingId)}>
                    <Trash2 size={14} /> Gỡ ảnh
                  </button>
                )}
                <small style={{ color: '#64748b' }}>Khuyến nghị tỷ lệ ngang ~ 16:5 (tối đa 10 MB).</small>
              </div>
            )}
          </section>

          {/* Danh sách banner hiện có */}
          <section className={s.card}>
            <h2>Danh sách Banner ({banners.length})</h2>
            {loading ? (
              <div className={s.empty}>Đang tải…</div>
            ) : banners.length === 0 ? (
              <div className={s.empty}>Chưa có banner nào. Trang Staff sẽ hiển thị banner chào mặc định cho đến khi bạn thêm mới.</div>
            ) : (
              <div className={s.list}>
                {banners.map(b => (
                  <article key={b.id} className={`${s.item} ${!b.is_active ? s.itemOff : ''}`}>
                    <div className={`${s.itemThumb} ${themeClass(b.bg_theme)}`}>
                      {b.image_url && (
                        <>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={b.image_url} alt={b.title} />
                          <div className={s.previewScrim} />
                        </>
                      )}
                      <div className={s.itemThumbContent}>
                        <strong>{b.title}</strong>
                        {b.subtitle && <small>{b.subtitle}</small>}
                      </div>
                    </div>
                    <div className={s.itemMeta}>
                      <span>Thứ tự: <b>#{b.sort_order}</b> · {b.cta_href || 'Không có link'}</span>
                      <span className={b.is_active ? s.statusOn : s.statusOff}>
                        {b.is_active ? 'Đang hiển thị' : 'Đang ẩn'}
                      </span>
                    </div>
                    <div className={s.itemActions}>
                      <button type="button" className={s.btn} onClick={() => startEdit(b)}>
                        <Pencil size={13} /> Sửa
                      </button>
                      <button type="button" className={s.btn} disabled={busy} onClick={() => void shiftOrder(b, -1)} title="Đưa lên">
                        <ArrowUp size={13} />
                      </button>
                      <button type="button" className={s.btn} disabled={busy} onClick={() => void shiftOrder(b, 1)} title="Đưa xuống">
                        <ArrowDown size={13} />
                      </button>
                      <button type="button" className={s.btn} disabled={busy} onClick={() => void toggleActive(b)}>
                        {b.is_active ? <><EyeOff size={13} /> Ẩn</> : <><Eye size={13} /> Hiện</>}
                      </button>
                      <label className={s.btn} style={{ cursor: 'pointer' }}>
                        <ImagePlus size={13} /> Ảnh
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          style={{ display: 'none' }}
                          disabled={busy}
                          onChange={e => void handleImageUpload(b.id, e)}
                        />
                      </label>
                      <button type="button" className={`${s.btn} ${s.btnDanger}`} disabled={busy} onClick={() => void deleteBanner(b)}>
                        <Trash2 size={13} /> Xóa
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </main>
  );
}

'use client';
import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { X } from 'lucide-react';
import { apiFetch, apiUpload } from '@/lib/api-client';
import { BannerManager } from './BannerManager';
import './news.css';

type Area = 'home' | 'bell' | 'workspace' | 'popup';
type Role = 'admin' | 'saler' | 'ctv';
type Post = {
  id: string; title: string; body: string; kind: 'news' | 'honor'; layout: 'mixed' | 'image' | 'text';
  areas: Area[]; roles: Role[]; images?: string[]; image_count: number; read_count: number | null; is_read: boolean;
  pinned: boolean; priority: boolean; sort_order: number; enabled: boolean; version: number;
};

type BannerItem = {
  id: string; title: string; subtitle: string | null; badge: string | null;
  cta_label: string | null; cta_href: string | null; bg_theme: string; image_url: string | null;
};

type ShowcaseSlide = {
  key: string;
  eyebrow: string;
  title: string;
  body: string;
  href: string;
  cta: string;
  imageUrl?: string | null;
  images: string[];
  theme?: string;
  postId?: string;
};

export function useNews(area: Area | 'all', admin = false) {
  const [items, setItems] = useState<Post[]>([]);
  const [role, setRole] = useState<Role | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetch<{ role: Role; items: Post[] }>(`/api/v1/news?area=${encodeURIComponent(area)}&admin=${admin}`);
      setItems(Array.isArray(data.items) ? data.items : []);
      setRole(data.role ?? null);
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không tải được bản tin.');
    } finally {
      setLoading(false);
    }
  }, [area, admin]);

  useEffect(() => { void refresh(); }, [refresh]);
  return { items, role, error, loading, refresh };
}

export function NewsSlide({ post }: { post: Post }) {
  const cover = post.images?.[0];
  return (
    <div className={`lnews-slide lnews-${post.layout}`}>
      {cover && (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={cover} alt={post.title} className="lnews-slide-bg" />
          <div className="lnews-slide-scrim" />
        </>
      )}
      <div className="lnews-slide-copy">
        <small>{post.kind === 'honor' ? 'HATI HONORS · VINH DANH' : 'HATI NEWS · BẢN TIN'}</small>
        <h3>{post.title}</h3>
        {post.layout !== 'image' && <p>{post.body}</p>}
        <Link href={`/news?id=${post.id}`}>Xem chi tiết →</Link>
      </div>
    </div>
  );
}

export function NewsBanner() {
  const { items, role, loading, error, refresh } = useNews('home');
  const [banners, setBanners] = useState<BannerItem[]>([]);
  const [index, setIndex] = useState(0);
  const [popupSlide, setPopupSlide] = useState<ShowcaseSlide | null>(null);
  const popupRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    let alive = true;
    void apiFetch<BannerItem[]>('/api/v1/banners')
      .then(rows => { if (alive && Array.isArray(rows)) setBanners(rows); })
      .catch(() => {});
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    const d = popupRef.current;
    if (!d) return;
    if (popupSlide && !d.open) d.showModal();
    else if (!popupSlide && d.open) d.close();
  }, [popupSlide]);

  const slides: ShowcaseSlide[] = [
    ...banners.map(b => ({
      key: `banner-${b.id}`,
      eyebrow: b.badge || 'BANNER PROMOTE · HATI LIVING',
      title: b.title,
      body: b.subtitle || '',
      href: b.cta_href || '',
      cta: b.cta_label || 'Xem nội dung',
      imageUrl: b.image_url,
      images: b.image_url ? [b.image_url] : [],
      theme: b.bg_theme,
    })),
    ...items.slice(0, 12).map(p => ({
      key: `news-${p.id}`,
      eyebrow: p.kind === 'honor' ? 'HATI HONORS · VINH DANH' : 'HATI NEWS · BẢN TIN CÔNG TY',
      title: p.title,
      body: p.body || '',
      href: '',
      cta: 'Xem chi tiết',
      imageUrl: p.images?.[0] ?? null,
      images: p.images ?? [],
      postId: p.id,
    })),
  ];

  function openSlidePopup(target: ShowcaseSlide) {
    setPopupSlide(target);
    if (target.postId) {
      void apiFetch(`/api/v1/news/${encodeURIComponent(target.postId)}/ack`, {
        method: 'POST',
        body: JSON.stringify({ popup: false }),
      }).catch(() => {});
    }
  }

  const slide = slides[Math.min(index, Math.max(0, slides.length - 1))];

  if (!slide) {
    return (
      <section className="lnews lnews-empty-banner" aria-label="Bản tin & Banner promote">
        <div className="lnews-empty-copy">
          <small>HATI NEWS · BANNER PROMOTE</small>
          <h3>Chưa có bản tin hoặc banner promote nào</h3>
          <p role={error ? 'alert' : 'status'}>
            {loading ? 'Đang tải bản tin & banner…' : error ? 'Không tải được dữ liệu.' : 'Đăng bản tin kèm ảnh hoặc tải ảnh Banner Promote để hiển thị nổi bật tại đây và trang Staff.'}
          </p>
        </div>
        <div className="lnews-empty-actions">
          <Link href="/news?admin=1" className="lnews-cta-primary">+ Đăng tin / Ảnh</Link>
          <Link href="/news?tab=banners" className="lnews-cta-secondary">Quản lý Banner</Link>
          {error && <button type="button" onClick={() => void refresh()}>Thử lại</button>}
        </div>
      </section>
    );
  }

  return (
    <section className="lnews lnews-banner" aria-label="Bản tin & Banner promote">
      {role === 'admin' && (
        <div className="lnews-banner-quick">
          <Link href="/news?admin=1">+ Đăng tin / Ảnh</Link>
          <Link href="/news?tab=banners">Quản lý Banner</Link>
        </div>
      )}
      <div
        className={`lnews-slide lnews-showcase ${slide.theme ? `lnews-theme-${slide.theme}` : ''}`}
        style={{ cursor: 'pointer' }}
        onClick={() => openSlidePopup(slide)}
      >
        {slide.imageUrl && (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={slide.imageUrl} alt={slide.title} className="lnews-slide-bg" />
            <div className="lnews-slide-scrim" />
          </>
        )}
        <div className="lnews-slide-copy">
          <small>{slide.eyebrow}</small>
          <h3>{slide.title}</h3>
          {slide.body && <p>{slide.body}</p>}
          <button
            type="button"
            className="lnews-cta-primary"
            style={{ border: 0, cursor: 'pointer' }}
            onClick={e => {
              e.stopPropagation();
              openSlidePopup(slide);
            }}
          >
            {slide.cta} →
          </button>
        </div>
      </div>
      {slides.length > 1 && (
        <div className="lnews-nav">
          <button type="button" aria-label="Slide trước" onClick={() => setIndex(i => (i + slides.length - 1) % slides.length)}>‹</button>
          <span>{Math.min(index, slides.length - 1) + 1} / {slides.length}</span>
          <button type="button" aria-label="Slide tiếp" onClick={() => setIndex(i => (i + 1) % slides.length)}>›</button>
        </div>
      )}

      <dialog
        ref={popupRef}
        className="lnews-popup-dialog"
        aria-label={popupSlide?.title || 'Chi tiết thông báo công ty'}
        onClose={() => setPopupSlide(null)}
        onClick={e => {
          if (e.target === popupRef.current) setPopupSlide(null);
        }}
      >
        {popupSlide && (
          <div className="lnews-popup-inner">
            <div className="lnews-popup-head">
              <div>
                <small>{popupSlide.eyebrow}</small>
                <h2>{popupSlide.title}</h2>
              </div>
              <button
                type="button"
                className="lnews-popup-close"
                aria-label="Đóng thông báo"
                onClick={() => setPopupSlide(null)}
              >
                <X size={18} />
              </button>
            </div>
            {popupSlide.images.length > 0 && (
              <div className="lnews-popup-images">
                {popupSlide.images.map((src, idx) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img key={src + idx} src={src} alt={`${popupSlide.title} - ảnh ${idx + 1}`} />
                ))}
              </div>
            )}
            <p className="lnews-popup-body">
              {popupSlide.body || 'Không có mô tả chi tiết bổ sung.'}
            </p>
            <div className="lnews-popup-foot">
              {popupSlide.href && !popupSlide.href.startsWith('/news') && (
                <Link href={popupSlide.href} onClick={() => setPopupSlide(null)}>
                  {popupSlide.cta || 'Mở liên kết'} →
                </Link>
              )}
              <button type="button" onClick={() => setPopupSlide(null)}>Đóng</button>
            </div>
          </div>
        )}
      </dialog>
    </section>
  );
}

export function WorkspaceNews() {
  const { items, role } = useNews('workspace');
  return items.length || role === 'admin' ? (
    <section className="lnews lnews-work">
      <header>
        <h2>Bản tin điều hành</h2>
        {role === 'admin' && <Link href="/news?admin=1">Đăng bản tin</Link>}
      </header>
      {items.slice(0, 6).map(x => (
        <Link className="lnews-entry" key={x.id} href={`/news?id=${x.id}`}>
          {x.kind === 'honor' ? '🏆 ' : ''}{x.title}<span>›</span>
        </Link>
      ))}
    </section>
  ) : null;
}

export function NewsPopupGate() {
  return null;
}

export function ExecutiveRail({ role }: { role: Role | string | null; management?: boolean }) {
  if (role !== 'admin') return null;
  return null;
}

export function NewsPage() {
  const searchParams = useSearchParams();
  const { items, role, error, loading, refresh } = useNews('all', true);
  const [tab, setTab] = useState<'news' | 'banners'>('news');
  const [bannerCount, setBannerCount] = useState<number | null>(null);
  const [selectedId, setSelectedId] = useState('');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [kind, setKind] = useState<'news' | 'honor'>('news');
  const [layout, setLayout] = useState<'mixed' | 'image' | 'text'>('mixed');
  const [images, setImages] = useState<string[]>([]);
  const [pinned, setPinned] = useState(false);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const id = searchParams.get('id') || '';
    const requestedTab = searchParams.get('tab');
    setSelectedId(id);
    if (requestedTab === 'banners') {
      setTab('banners');
    } else if (requestedTab === 'news' || id || searchParams.get('admin') === '1') {
      setTab('news');
    }
  }, [searchParams]);

  useEffect(() => {
    if (!selectedId) return;
    void apiFetch(`/api/v1/news/${encodeURIComponent(selectedId)}/ack`, {
      method: 'POST',
      body: JSON.stringify({ popup: false }),
    }).catch(() => {});
  }, [selectedId]);

  async function handleUploadImage(e: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (!files.length) return;
    setBusy(true); setStatus('');
    try {
      const uploadedUrls: string[] = [];
      for (const file of files) {
        const fd = new FormData();
        fd.append('file', file);
        const res = await apiUpload<{ url: string }>('/api/v1/media/news', fd);
        if (res?.url) uploadedUrls.push(res.url);
      }
      setImages(prev => [...prev, ...uploadedUrls]);
      setStatus(`Đã tải lên ${uploadedUrls.length} ảnh.`);
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'Không tải được ảnh.');
    } finally {
      setBusy(false);
    }
  }

  async function publish(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setStatus('');
    try {
      await apiFetch('/api/v1/news', {
        method: 'POST',
        body: JSON.stringify({
          title, body, kind,
          layout: images.length > 0 ? layout : 'text',
          images,
          pinned,
          areas: ['home', 'bell', 'workspace'],
          roles: ['admin', 'saler', 'ctv'],
          enabled: true,
        }),
      });
      setTitle(''); setBody(''); setImages([]); setPinned(false);
      setStatus('Đã đăng bản tin thành công.');
      await refresh();
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'Lỗi đăng bản tin.');
    } finally {
      setBusy(false);
    }
  }

  async function togglePost(p: Post, patch: Partial<Pick<Post, 'pinned' | 'enabled'>>) {
    setBusy(true); setStatus('');
    try {
      await apiFetch('/api/v1/news', {
        method: 'POST',
        body: JSON.stringify({
          id: p.id, title: p.title, body: p.body, kind: p.kind, layout: p.layout,
          images: p.images ?? [],
          areas: p.areas, roles: p.roles, sort_order: p.sort_order, priority: p.priority,
          pinned: patch.pinned ?? p.pinned,
          enabled: patch.enabled ?? p.enabled,
        }),
      });
      await refresh();
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'Không cập nhật được bản tin.');
    } finally {
      setBusy(false);
    }
  }

  async function removePost(p: Post) {
    if (!window.confirm(`Xóa bản tin "${p.title}"?`)) return;
    setBusy(true); setStatus('');
    try {
      await apiFetch(`/api/v1/news/${encodeURIComponent(p.id)}`, { method: 'DELETE' });
      if (selectedId === p.id) setSelectedId('');
      setStatus('Đã xóa bản tin.');
      await refresh();
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'Không xóa được bản tin.');
    } finally {
      setBusy(false);
    }
  }

  const selected = items.find(x => x.id === selectedId);
  const isAdmin = role === 'admin';
  const showBannerTab = isAdmin && tab === 'banners';

  return (
    <main className="lnews lnews-page">
      <section className="lnews-page-hero">
        <div>
          <small>HATI LIVING · TRUYỀN THÔNG NỘI BỘ</small>
          <h1>{isAdmin ? 'Bản tin & Quản lý Banner' : 'HATI NEWS · Bản tin nội bộ'}</h1>
          <p>
            {isAdmin
              ? 'Đăng bản tin, vinh danh và cấu hình banner hiển thị ở đầu trang Staff / Điều hành trên cùng một trang.'
              : 'Cập nhật tin tức nội bộ, thông báo và bảng vinh danh của HATI Living.'}
          </p>
        </div>
      </section>

      {isAdmin && (
        <div className="lnews-tabs" role="tablist" aria-label="Chức năng bản tin và banner">
          <button
            type="button"
            role="tab"
            aria-selected={!showBannerTab}
            className={!showBannerTab ? 'is-active' : ''}
            onClick={() => setTab('news')}
          >
            Đăng bản tin ({items.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={showBannerTab}
            className={showBannerTab ? 'is-active' : ''}
            onClick={() => setTab('banners')}
          >
            Quản lý Banner{bannerCount !== null ? ` (${bannerCount})` : ''}
          </button>
        </div>
      )}

      {showBannerTab ? (
        <BannerManager onCountChange={setBannerCount} />
      ) : (
        <>
          {loading && <p>Đang tải…</p>}
          {error && <p role="alert">{error}</p>}
          {isAdmin && (
            <section className="lnews-editor">
              <h2>Đăng bản tin / ảnh mới</h2>
              <form onSubmit={publish} style={{ display: 'grid', gap: 10 }}>
                <label>Tiêu đề *<input required value={title} onChange={e => setTitle(e.target.value)} /></label>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  <label>Loại bản tin
                    <select value={kind} onChange={e => setKind(e.target.value as 'news' | 'honor')}>
                      <option value="news">Bản tin nội bộ</option>
                      <option value="honor">Vinh danh</option>
                    </select>
                  </label>
                  <label>Kiểu hiển thị
                    <select value={layout} onChange={e => setLayout(e.target.value as 'mixed' | 'image' | 'text')}>
                      <option value="mixed">Ảnh + nội dung</option>
                      <option value="image">Chỉ ảnh / Banner</option>
                      <option value="text">Chỉ văn bản</option>
                    </select>
                  </label>
                </div>
                <label>Nội dung<textarea required={layout !== 'image'} rows={4} value={body} onChange={e => setBody(e.target.value)} /></label>
                <div>
                  <label>Ảnh đính kèm / Banner bản tin (JPG, PNG, WEBP)
                    <input type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={busy} onChange={e => void handleUploadImage(e)} />
                  </label>
                  {images.length > 0 && (
                    <div className="lnews-photos" style={{ marginTop: 8 }}>
                      {images.map((src, idx) => (
                        <div key={src + idx} style={{ position: 'relative' }}>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={src} alt={`Ảnh ${idx + 1}`} />
                          <button
                            type="button"
                            onClick={() => setImages(prev => prev.filter((_, i) => i !== idx))}
                            style={{ marginTop: 4, padding: '4px 8px', fontSize: 12 }}
                          >
                            Gỡ ảnh
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                <label style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <input type="checkbox" checked={pinned} onChange={e => setPinned(e.target.checked)} style={{ width: 16, height: 16 }} />
                  Ghim lên đầu
                </label>
                <button type="submit" disabled={busy}>{busy ? 'Đang xử lý…' : 'Đăng bản tin'}</button>
              </form>
              {status && <p role="status">{status}</p>}
            </section>
          )}
          {selected && (
            <article className="lnews-detail">
              <small>{selected.kind === 'honor' ? '🏆 VINH DANH' : 'BẢN TIN'}{selected.pinned ? ' · GHIM' : ''}</small>
              <h2>{selected.title}</h2>
              {selected.images && selected.images.length > 0 && (
                <div className="lnews-photos" style={{ margin: '10px 0' }}>
                  {selected.images.map((src, idx) => (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img key={src + idx} src={src} alt={selected.title} />
                  ))}
                </div>
              )}
              <p className="lnews-copy">{selected.body}</p>
            </article>
          )}
          <section>
            {items.map(p => (
              <div key={p.id} style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 8 }}>
                <button type="button" className="lnews-entry" style={{ flex: 1, margin: 0 }} onClick={() => setSelectedId(p.id)}>
                  {p.pinned ? '📌 ' : ''}{p.kind === 'honor' ? '🏆 ' : ''}{p.title}{p.image_count > 0 ? ` 🖼 (${p.image_count})` : ''}{!p.enabled ? ' (Đang ẩn)' : ''}<span>›</span>
                </button>
                {isAdmin && (
                  <>
                    <button type="button" disabled={busy} onClick={() => void togglePost(p, { pinned: !p.pinned })}>{p.pinned ? 'Bỏ ghim' : 'Ghim'}</button>
                    <button type="button" disabled={busy} onClick={() => void togglePost(p, { enabled: !p.enabled })}>{p.enabled ? 'Ẩn' : 'Hiện'}</button>
                    <button type="button" disabled={busy} onClick={() => void removePost(p)} style={{ color: '#b42318' }}>Xóa</button>
                  </>
                )}
              </div>
            ))}
          </section>
        </>
      )}
    </main>
  );
}

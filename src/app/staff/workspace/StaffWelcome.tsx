'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Award, Building2, CalendarDays, ChevronLeft, ChevronRight, Pause, Play, Settings2, Wallet, X,
} from 'lucide-react';
import { apiFetch } from '@/lib/api-client';
import s from './staff-banners.module.css';

type BannerItem = {
  id: string;
  title: string;
  subtitle: string | null;
  badge: string | null;
  cta_label: string | null;
  cta_href: string | null;
  bg_theme: string;
  image_url: string | null;
};

type NewsPostItem = {
  id: string;
  title: string;
  body: string;
  kind: 'news' | 'honor';
  layout: 'mixed' | 'image' | 'text';
  images?: string[];
};

type Slide = {
  id: string;
  badge: string | null;
  title: string;
  subtitle: string | null;
  cta_label: string | null;
  cta_href: string | null;
  bg_theme: string;
  image_url: string | null;
  images: string[];
  postId?: string;
};

type OwnScore = { points: number; reported_rooms: number };

export default function StaffWelcome({
  fullName,
  role,
}: {
  identity?: string;
  fullName: string;
  role?: string;
  score?: OwnScore | null;
}) {
  const [banners, setBanners] = useState<BannerItem[]>([]);
  const [newsPosts, setNewsPosts] = useState<NewsPostItem[]>([]);
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const [reduced, setReduced] = useState(false);
  const [popupSlide, setPopupSlide] = useState<Slide | null>(null);
  const track = useRef<HTMLDivElement>(null);
  const popupRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    let alive = true;
    void Promise.allSettled([
      apiFetch<BannerItem[]>('/api/v1/banners'),
      apiFetch<{ items: NewsPostItem[] }>('/api/v1/news?area=home'),
    ]).then(([bRes, nRes]) => {
      if (!alive) return;
      if (bRes.status === 'fulfilled' && Array.isArray(bRes.value)) {
        setBanners(bRes.value);
      }
      if (nRes.status === 'fulfilled' && Array.isArray(nRes.value?.items)) {
        setNewsPosts(nRes.value.items);
      }
    });
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduced(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    const d = popupRef.current;
    if (!d) return;
    if (popupSlide && !d.open) d.showModal();
    else if (!popupSlide && d.open) d.close();
  }, [popupSlide]);

  const combinedSlides: Slide[] = [
    ...banners.map(b => ({
      id: `banner-${b.id}`,
      badge: b.badge || 'BANNER · HATI LIVING',
      title: b.title,
      subtitle: b.subtitle,
      cta_label: b.cta_label,
      cta_href: b.cta_href,
      bg_theme: b.bg_theme || 'navy',
      image_url: b.image_url,
      images: b.image_url ? [b.image_url] : [],
    })),
    ...newsPosts.slice(0, 12).map(p => ({
      id: `news-${p.id}`,
      badge: p.kind === 'honor' ? 'HATI HONORS · VINH DANH' : 'HATI NEWS · BẢN TIN CÔNG TY',
      title: p.title,
      subtitle: p.layout === 'image' ? '' : p.body,
      cta_label: 'Xem chi tiết',
      cta_href: '',
      bg_theme: p.kind === 'honor' ? 'orange' : 'navy',
      image_url: p.images?.[0] ?? null,
      images: p.images ?? [],
      postId: p.id,
    })),
  ];

  const slides: Slide[] = combinedSlides.length > 0 ? combinedSlides : [
    {
      id: 'default-welcome',
      badge: 'HATI LIVING · WORKSPACE',
      title: fullName ? `Chào ${fullName}, chúc một ngày bùng nổ doanh số!` : 'Chào mừng trở lại HATI Living!',
      subtitle: 'Khám phá kho phòng đang cho thuê, quản lý lịch dẫn khách và theo dõi thông báo nội bộ mới nhất ngay tại đây.',
      cta_label: 'Xem kho phòng',
      cta_href: '/staff/rooms',
      bg_theme: 'navy',
      image_url: null,
      images: [],
    },
  ];

  const slideCount = slides.length;

  const move = (index: number) => {
    const el = track.current;
    if (el) el.scrollTo({ left: index * el.clientWidth, behavior: reduced ? 'auto' : 'smooth' });
    setActive(index);
  };

  function openSlidePopup(target: Slide) {
    setPopupSlide(target);
    if (target.postId) {
      void apiFetch(`/api/v1/news/${encodeURIComponent(target.postId)}/ack`, {
        method: 'POST',
        body: JSON.stringify({ popup: false }),
      }).catch(() => {});
    }
  }

  useEffect(() => {
    if (paused || reduced || slideCount <= 1 || popupSlide) return;
    const id = setInterval(() => {
      const el = track.current;
      if (!document.hidden && el) {
        const i = Math.round(el.scrollLeft / Math.max(el.clientWidth, 1));
        const next = (i + 1) % slideCount;
        el.scrollTo({ left: next * el.clientWidth, behavior: 'smooth' });
        setActive(next);
      }
    }, 6000);
    return () => clearInterval(id);
  }, [paused, reduced, slideCount, popupSlide]);

  const themeClass = (theme: string) => s[`theme_${theme}` as keyof typeof s] || s.theme_navy;

  return (
    <section className={s.heroWrap} aria-label="Banner & lối tắt nhân viên">
      {role === 'admin' && (
        <div className={s.bannerTopBar}>
          <Link href="/news?tab=banners" className={s.manageBtn}>
            <Settings2 size={13} /> Quản lý Banner
          </Link>
        </div>
      )}

      <div className={s.carousel} onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
        <div
          className={s.track}
          ref={track}
          onPointerDown={() => setPaused(true)}
          onScroll={() => {
            const el = track.current;
            if (el) {
              setActive(Math.min(slideCount - 1, Math.max(0, Math.round(el.scrollLeft / Math.max(el.clientWidth, 1)))));
            }
          }}
        >
          {slides.map(b => (
            <article
              key={b.id}
              className={`${s.slide} ${themeClass(b.bg_theme)}`}
              style={{ cursor: 'pointer' }}
              onClick={() => openSlidePopup(b)}
            >
              {b.image_url && (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={b.image_url} alt={b.title} className={s.slideImg} />
                  <div className={s.scrim} />
                </>
              )}
              <div className={s.slideCopy}>
                {b.badge && <span className={s.badge}>{b.badge}</span>}
                <h2>{b.title}</h2>
                {b.subtitle && <p>{b.subtitle}</p>}
                <button
                  type="button"
                  className={s.cta}
                  style={{ border: 0, cursor: 'pointer' }}
                  onClick={e => {
                    e.stopPropagation();
                    openSlidePopup(b);
                  }}
                >
                  {b.cta_label || 'Xem chi tiết'} <ChevronRight size={15} />
                </button>
              </div>
            </article>
          ))}
        </div>

        {slideCount > 1 && (
          <div className={s.controls}>
            <button type="button" aria-label="Banner trước" onClick={() => { setPaused(true); move((active + slideCount - 1) % slideCount); }}>
              <ChevronLeft size={16} />
            </button>
            {slides.map((b, i) => (
              <button
                type="button"
                key={b.id}
                aria-label={`Banner ${i + 1}`}
                aria-current={active === i ? 'true' : undefined}
                className={s.dot}
                onClick={() => { setPaused(true); move(i); }}
              />
            ))}
            <button type="button" aria-label="Banner tiếp" onClick={() => { setPaused(true); move((active + 1) % slideCount); }}>
              <ChevronRight size={16} />
            </button>
            {!reduced && (
              <button type="button" aria-label={paused ? 'Tiếp tục tự chuyển' : 'Tạm dừng tự chuyển'} onClick={() => setPaused(v => !v)}>
                {paused ? <Play size={13} /> : <Pause size={13} />}
              </button>
            )}
          </div>
        )}
      </div>

      <div className={s.shortcuts}>
        {([
          [CalendarDays, 'Lịch dẫn khách', '/visits'],
          [Wallet, 'Báo cọc & Ký tên', '/finance/deposit'],
          [Building2, 'Tòa nhà', '/buildings'],
          [Award, 'Đăng phòng', '/rooms/new'],
        ] as const).map(([Icon, label, href]) => (
          <Link href={href} key={href}>
            <span><Icon size={21} /></span>
            <small>{label}</small>
          </Link>
        ))}
      </div>

      <dialog
        ref={popupRef}
        className={s.popupDialog}
        aria-label={popupSlide?.title || 'Chi tiết thông báo'}
        onClose={() => setPopupSlide(null)}
        onClick={e => {
          if (e.target === popupRef.current) setPopupSlide(null);
        }}
      >
        {popupSlide && (
          <div className={s.popupInner}>
            <div className={s.popupHead}>
              <div>
                {popupSlide.badge && <small>{popupSlide.badge}</small>}
                <h2>{popupSlide.title}</h2>
              </div>
              <button
                type="button"
                className={s.popupClose}
                aria-label="Đóng thông báo"
                onClick={() => setPopupSlide(null)}
              >
                <X size={18} />
              </button>
            </div>
            {popupSlide.images.length > 0 && (
              <div className={s.popupImages}>
                {popupSlide.images.map((src, idx) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img key={src + idx} src={src} alt={`${popupSlide.title} - ảnh ${idx + 1}`} />
                ))}
              </div>
            )}
            <p className={s.popupBody}>
              {popupSlide.postId
                ? (newsPosts.find(p => p.id === popupSlide.postId)?.body || 'Không có mô tả chi tiết bổ sung.')
                : (popupSlide.subtitle || 'Không có mô tả chi tiết bổ sung.')}
            </p>
            <div className={s.popupFoot}>
              {popupSlide.cta_href && !popupSlide.cta_href.startsWith('/news') && (
                popupSlide.cta_href.startsWith('https://') ? (
                  <a href={popupSlide.cta_href} target="_blank" rel="noopener noreferrer" onClick={() => setPopupSlide(null)}>
                    {popupSlide.cta_label || 'Mở liên kết'} →
                  </a>
                ) : (
                  <Link href={popupSlide.cta_href} onClick={() => setPopupSlide(null)}>
                    {popupSlide.cta_label || 'Mở liên kết'} →
                  </Link>
                )
              )}
              <button type="button" onClick={() => setPopupSlide(null)}>Đóng</button>
            </div>
          </div>
        )}
      </dialog>
    </section>
  );
}

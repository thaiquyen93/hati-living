'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Award, Building2, CalendarDays, ChevronLeft, ChevronRight, Pause, Play, Settings2, Wallet,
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
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const [reduced, setReduced] = useState(false);
  const track = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let alive = true;
    void apiFetch<BannerItem[]>('/api/v1/banners')
      .then(rows => {
        if (alive && Array.isArray(rows)) setBanners(rows);
      })
      .catch(() => {});
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduced(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);

  const slides: BannerItem[] = banners.length > 0 ? banners : [
    {
      id: 'default-welcome',
      badge: 'HATI LIVING · WORKSPACE',
      title: fullName ? `Chào ${fullName}, chúc một ngày bùng nổ doanh số!` : 'Chào mừng trở lại HATI Living!',
      subtitle: 'Khám phá kho phòng đang cho thuê, quản lý lịch dẫn khách và theo dõi thông báo nội bộ mới nhất ngay tại đây.',
      cta_label: 'Xem kho phòng',
      cta_href: '/staff/rooms',
      bg_theme: 'navy',
      image_url: null,
    },
  ];

  const slideCount = slides.length;

  const move = (index: number) => {
    const el = track.current;
    if (el) el.scrollTo({ left: index * el.clientWidth, behavior: reduced ? 'auto' : 'smooth' });
    setActive(index);
  };

  useEffect(() => {
    if (paused || reduced || slideCount <= 1) return;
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
  }, [paused, reduced, slideCount]);

  const themeClass = (theme: string) => s[`theme_${theme}` as keyof typeof s] || s.theme_navy;

  return (
    <section className={s.heroWrap} aria-label="Banner & lối tắt nhân viên">
      <div className={s.bannerTopBar}>
        <div className={s.topLinks}>
          <Link href="/visits">CTV của tôi · Lịch dẫn phòng →</Link>
          <Link href="/buildings">Tòa nhà →</Link>
          <Link href="/staff/rooms">Danh sách phòng →</Link>
        </div>
        {role === 'admin' && (
          <Link href="/admin/banners" className={s.manageBtn}>
            <Settings2 size={13} /> Quản lý Banner
          </Link>
        )}
      </div>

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
            <article key={b.id} className={`${s.slide} ${themeClass(b.bg_theme)}`}>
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
                {b.cta_label && b.cta_href && (
                  b.cta_href.startsWith('https://') ? (
                    <a href={b.cta_href} target="_blank" rel="noopener noreferrer" className={s.cta}>
                      {b.cta_label} <ChevronRight size={15} />
                    </a>
                  ) : (
                    <Link href={b.cta_href} className={s.cta}>
                      {b.cta_label} <ChevronRight size={15} />
                    </Link>
                  )
                )}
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
    </section>
  );
}

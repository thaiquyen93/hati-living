'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Bell, CheckCheck, RefreshCw } from 'lucide-react';
import { apiFetch } from '@/lib/api-client';
import { vnTime } from '@/lib/hati-account.mjs';
import s from './staff-banners.module.css';

type NotifItem = {
  id: string;
  title: string;
  body: string | null;
  href: string | null;
  read: boolean;
  created_at: string;
};

type NewsItem = {
  id: string;
  title: string;
  body: string;
  kind: 'news' | 'honor';
  pinned: boolean;
  is_read?: boolean;
};

export default function StaffNotifications() {
  const [tab, setTab] = useState<'all' | 'unread' | 'news'>('all');
  const [items, setItems] = useState<NotifItem[]>([]);
  const [unread, setUnread] = useState(0);
  const [news, setNews] = useState<NewsItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [nRes, pRes] = await Promise.all([
        apiFetch<{ items: NotifItem[]; unread: number }>('/api/v1/notifications'),
        apiFetch<{ items: NewsItem[] }>('/api/v1/news?area=home'),
      ]);
      setItems(Array.isArray(nRes?.items) ? nRes.items : []);
      setUnread(typeof nRes?.unread === 'number' ? nRes.unread : 0);
      setNews(Array.isArray(pRes?.items) ? pRes.items : []);
    } catch {
      // keep silent gracefully
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function markOne(id: string) {
    try {
      await apiFetch(`/api/v1/notifications/${encodeURIComponent(id)}/read`, { method: 'POST' });
      setItems(prev => prev.map(it => (it.id === id ? { ...it, read: true } : it)));
      setUnread(prev => Math.max(0, prev - 1));
    } catch {
      // ignore
    }
  }

  async function markAll() {
    if (busy || unread === 0) return;
    setBusy(true);
    try {
      await apiFetch('/api/v1/notifications/read-all', { method: 'POST' });
      setItems(prev => prev.map(it => ({ ...it, read: true })));
      setUnread(0);
    } finally {
      setBusy(false);
    }
  }

  const visibleNotifs = tab === 'unread' ? items.filter(it => !it.read) : items;

  return (
    <section className={s.notifSection} aria-label="Thông báo & Bản tin nội bộ">
      <div className={s.notifHead}>
        <div className={s.notifTitle}>
          <Bell size={22} color="#f28522" />
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <h2>Thông báo</h2>
              {unread > 0 && <span className={s.unreadPill}>{unread} chưa đọc</span>}
            </div>
            <p>Cập nhật lịch dẫn khách, đặt cọc và bản tin nội bộ HATI Living</p>
          </div>
        </div>
        <div className={s.notifActions}>
          <button type="button" className={s.notifBtn} onClick={() => void load()} disabled={loading}>
            <RefreshCw size={14} /> Làm mới
          </button>
          <button type="button" className={s.notifBtn} onClick={() => void markAll()} disabled={busy || unread === 0}>
            <CheckCheck size={14} /> Đọc tất cả
          </button>
        </div>
      </div>

      <div className={s.notifTabs} role="tablist" aria-label="Bộ lọc thông báo">
        <button type="button" role="tab" className={s.notifTab} aria-selected={tab === 'all'} onClick={() => setTab('all')}>
          Tất cả ({items.length})
        </button>
        <button type="button" role="tab" className={s.notifTab} aria-selected={tab === 'unread'} onClick={() => setTab('unread')}>
          Chưa đọc ({unread})
        </button>
        <button type="button" role="tab" className={s.notifTab} aria-selected={tab === 'news'} onClick={() => setTab('news')}>
          Bản tin nội bộ ({news.length})
        </button>
      </div>

      {loading ? (
        <div className={s.emptyState}>Đang tải thông báo…</div>
      ) : tab === 'news' ? (
        news.length === 0 ? (
          <div className={s.emptyState}>Chưa có bản tin nội bộ nào.</div>
        ) : (
          <div className={s.notifList}>
            {news.map(post => (
              <article key={post.id} className={s.notifCard}>
                <span className={s.notifDot} style={{ background: post.kind === 'honor' ? '#f59e0b' : '#2563eb' }} />
                <div className={s.notifBody}>
                  <strong>
                    <span className={`${s.newsBadge} ${post.kind === 'honor' ? s.honorBadge : ''}`}>
                      {post.kind === 'honor' ? 'VINH DANH' : 'BẢN TIN'}
                    </span>
                    {post.title}
                  </strong>
                  <p>{post.body}</p>
                </div>
                <div className={s.notifMetaCol}>
                  <Link href="/news" className={s.notifLink}>Xem thêm →</Link>
                </div>
              </article>
            ))}
          </div>
        )
      ) : (
        <div className={s.notifList}>
          {tab === 'all' && news.filter(p => p.pinned).map(post => (
            <article key={`pin-${post.id}`} className={`${s.notifCard} ${s.notifCardUnread}`}>
              <span className={s.notifDot} style={{ background: '#f59e0b' }} />
              <div className={s.notifBody}>
                <strong>
                  <span className={`${s.newsBadge} ${post.kind === 'honor' ? s.honorBadge : ''}`}>GHIM</span>
                  {post.title}
                </strong>
                <p>{post.body}</p>
              </div>
              <div className={s.notifMetaCol}>
                <Link href="/news" className={s.notifLink}>Mở bản tin →</Link>
              </div>
            </article>
          ))}

          {visibleNotifs.length === 0 ? (
            <div className={s.emptyState}>
              {tab === 'unread' ? 'Tuyệt vời! Bạn đã đọc hết thông báo.' : 'Hiện chưa có thông báo mới nào.'}
            </div>
          ) : visibleNotifs.map(it => (
            <article key={it.id} className={`${s.notifCard} ${!it.read ? s.notifCardUnread : ''}`}>
              <span className={s.notifDot} />
              <div className={s.notifBody}>
                <strong>{it.title}</strong>
                {it.body && <p>{it.body}</p>}
                <small>{vnTime(it.created_at)}</small>
              </div>
              <div className={s.notifMetaCol}>
                {it.href && (
                  <Link href={it.href} className={s.notifLink} onClick={() => { if (!it.read) void markOne(it.id); }}>
                    Chi tiết →
                  </Link>
                )}
                {!it.read && (
                  <button type="button" className={s.notifBtn} onClick={() => void markOne(it.id)}>
                    Đã đọc
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

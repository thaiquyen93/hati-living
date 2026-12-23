'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Bell, CheckCheck, RefreshCw } from 'lucide-react';
import { apiFetch } from '@/lib/api-client';
import './notifications.css';

type Notif = { id: string; title: string; body: string | null; href: string | null; read: boolean; created_at: string };

export function NotificationBell() {
  const [unread, setUnread] = useState(0);
  useEffect(() => {
    let active = true;
    void apiFetch<{ unread: number }>('/api/v1/notifications')
      .then(r => { if (active) setUnread(r.unread ?? 0); })
      .catch(() => {});
    return () => { active = false; };
  }, []);
  return (
    <div className="lvn">
      <Link href="/notifications" className="lvn-bell" aria-label={`Thông báo, ${unread} chưa đọc`}>
        <Bell size={22} />{unread > 0 && <span>{unread > 99 ? '99+' : unread}</span>}
      </Link>
    </div>
  );
}

export function NotificationCenter() {
  const [items, setItems] = useState<Notif[]>([]);
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const res = await apiFetch<{ items: Notif[]; unread: number }>('/api/v1/notifications');
      setItems(res.items ?? []);
      setUnread(res.unread ?? 0);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không tải được thông báo.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function markAll() {
    await apiFetch('/api/v1/notifications/read-all', { method: 'POST' });
    await load();
  }

  return (
    <main className="lvn lvn-page">
      <header className="lvn-header">
        <div>
          <Link href="/" className="lvn-brand"><span className="hati-wordmark-orange">HATI <span>LIVING</span></span></Link>
          <h1>Trung tâm thông báo</h1>
          <p>Theo dõi ticket báo dẫn, đặt cọc và cập nhật hệ thống.</p>
        </div>
      </header>
      <section className="lvn-panel">
        <div className="lvn-toolbar">
          <span>{unread} chưa đọc / {items.length} mục</span>
          <div>
            <button type="button" className="lvn-plain" onClick={() => void load()} disabled={loading}><RefreshCw size={16} /> Làm mới</button>
            <button type="button" className="lvn-primary" onClick={() => void markAll()} disabled={unread === 0}><CheckCheck size={16} /> Đọc tất cả</button>
          </div>
        </div>
        {error && <p className="lvn-error" role="alert">{error}</p>}
        <div className="lvn-list">
          {items.length === 0 ? <div className="lvn-empty"><Bell size={28} /><strong>Không có thông báo</strong></div> : items.map(n => (
            <article key={n.id} className={`lvn-item ${!n.read ? 'lvn-unread' : ''}`}>
              <div className="lvn-item-body">
                <strong>{n.title}</strong>
                {n.body && <span className="lvn-body-text">{n.body}</span>}
                {n.href && <Link href={n.href}>Mở liên kết →</Link>}
              </div>
            </article>
          ))}
        </div>
      </section>
    </main>
  );
}

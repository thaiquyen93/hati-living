'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Bell, Check, CheckCheck, MapPin, Phone, RefreshCw } from 'lucide-react';
import { ApiError, apiFetch } from '@/lib/api-client';
import type { VisitAcceptedDetails } from '@/components/livo-notifications/NotificationCenter';
import { vnTime } from '@/lib/hati-account.mjs';
import s from './staff-banners.module.css';

type NotifItem = {
  id: string;
  title: string;
  body: string | null;
  href: string | null;
  read: boolean;
  created_at: string;
  visit_id?: string | null;
  visit_status?: string | null;
  visit_code?: string | null;
  visit_claimed_by?: string | null;
  visit_claimed_by_me?: boolean;
  visit_cancelled_reason?: string | null;
  visit_cancelled_by_name?: string | null;
  visit_details?: VisitAcceptedDetails | null;
};

export default function StaffNotifications() {
  const [tab, setTab] = useState<'all' | 'unread'>('all');
  const [items, setItems] = useState<NotifItem[]>([]);
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [claimingId, setClaimingId] = useState<string | null>(null);
  const [claimFeedback, setClaimFeedback] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const nRes = await apiFetch<{ items: NotifItem[]; unread: number }>('/api/v1/notifications');
      setItems(Array.isArray(nRes?.items) ? nRes.items : []);
      setUnread(typeof nRes?.unread === 'number' ? nRes.unread : 0);
    } catch {
      // keep silent gracefully
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const onLive = () => { void load(); };
    const onVisitUpdated = (ev: Event) => {
      const d = (ev as CustomEvent<{ visit_id?: string; status?: string; saler_name?: string }>).detail;
      if (!d?.visit_id) return;
      setItems(prev => prev.map(x => (
        x.visit_id === d.visit_id
          ? { ...x, visit_status: d.status ?? x.visit_status, visit_claimed_by: d.saler_name ?? x.visit_claimed_by }
          : x
      )));
    };
    window.addEventListener('hati:notification', onLive);
    window.addEventListener('hati:visit-updated', onVisitUpdated);
    return () => {
      window.removeEventListener('hati:notification', onLive);
      window.removeEventListener('hati:visit-updated', onVisitUpdated);
    };
  }, [load]);

  async function claimTicket(it: NotifItem) {
    if (!it.visit_id || claimingId) return;
    setClaimingId(it.visit_id);
    setClaimFeedback('');
    try {
      const res = await apiFetch<{ status: string; saler_name?: string; visit_code?: string; visit_details?: VisitAcceptedDetails }>(
        `/api/v1/visits/${encodeURIComponent(it.visit_id)}/claim`,
        { method: 'POST' }
      );
      setItems(prev => prev.map(x => (
        x.visit_id === it.visit_id
          ? {
              ...x,
              visit_status: res.status || 'claimed',
              visit_claimed_by: res.saler_name ?? x.visit_claimed_by,
              visit_claimed_by_me: true,
              visit_details: res.visit_details ?? x.visit_details,
            }
          : x
      )));
      window.dispatchEvent(new CustomEvent('hati:visit-updated', {
        detail: { visit_id: it.visit_id, status: res.status || 'claimed', saler_name: res.saler_name },
      }));
      if (!it.read) void markOne(it.id);
      setClaimFeedback(`Đã nhận dẫn ticket ${res.visit_code ?? it.visit_code ?? ''}! Địa chỉ thực tế đã được mở khóa.`);
    } catch (e) {
      if (e instanceof ApiError && e.code === 'already_claimed') {
        setClaimFeedback(e.message);
        void load();
      } else {
        setClaimFeedback(e instanceof Error ? e.message : 'Không nhận được ticket.');
      }
    } finally {
      setClaimingId(null);
    }
  }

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
    <section className={s.notifSection} aria-label="Thông báo">
      <div className={s.notifHead}>
        <div className={s.notifTitle}>
          <Bell size={22} color="#f28522" />
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <h2>Thông báo</h2>
              {unread > 0 && <span className={s.unreadPill}>{unread} chưa đọc</span>}
            </div>
            <p>Cập nhật lịch dẫn khách và đặt cọc HATI Living</p>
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
      </div>
      {claimFeedback && <p style={{ margin: '6px 0 10px', fontSize: 13, fontWeight: 700, color: '#0f172a' }} role="status">{claimFeedback}</p>}

      {loading ? (
        <div className={s.emptyState}>Đang tải thông báo…</div>
      ) : (
        <div className={s.notifList}>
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
                {it.visit_id && it.visit_status && (
                  <small style={{
                    display: 'inline-block',
                    marginRight: 8,
                    padding: '2px 8px',
                    borderRadius: 999,
                    fontWeight: 700,
                    background: it.visit_status === 'pending_claim' ? '#ffedd5'
                      : it.visit_status === 'cancelled' ? '#fee2e2'
                        : it.visit_claimed_by_me ? '#dcfce7' : '#dbeafe',
                    color: it.visit_status === 'pending_claim' ? '#c2410c'
                      : it.visit_status === 'cancelled' ? '#b91c1c'
                        : it.visit_claimed_by_me ? '#15803d' : '#1d4ed8',
                  }}>
                    {it.visit_status === 'pending_claim'
                      ? 'Còn trống · Chờ Saler nhận dẫn'
                      : it.visit_status === 'cancelled'
                        ? `Đã hủy${it.visit_cancelled_reason ? ' · ' + it.visit_cancelled_reason : ''}`
                        : it.visit_claimed_by_me
                          ? 'Bạn đã nhận dẫn'
                          : (it.visit_claimed_by ? `Đã có người chọn: ${it.visit_claimed_by}` : 'Đã có Saler nhận')}
                  </small>
                )}
                {it.visit_details && (
                  <div style={{
                    marginTop: 7,
                    padding: '8px 10px',
                    borderRadius: 10,
                    background: '#f0fdf4',
                    border: '1px solid #bbf7d0',
                    fontSize: 12.5,
                    color: '#14532d',
                    display: 'grid',
                    gap: 3,
                  }}>
                    {it.visit_details.real_address && (
                      <div>
                        <MapPin size={12} style={{ display: 'inline', verticalAlign: '-2px', marginRight: 4 }} />
                        <strong>Địa chỉ thực tế:</strong> {it.visit_details.real_address}
                        {it.visit_details.building_name ? ` (${it.visit_details.building_name}` + (it.visit_details.floor != null ? ` · Tầng ${it.visit_details.floor}` : '') + (it.visit_details.unit_label ? ` · Phòng ${it.visit_details.unit_label}` : '') + ')' : ''}
                      </div>
                    )}
                    {(it.visit_details.customer_name || it.visit_details.customer_phone) && (
                      <div>
                        <Phone size={12} style={{ display: 'inline', verticalAlign: '-2px', marginRight: 4 }} />
                        <strong>Khách:</strong> {it.visit_details.customer_name || '—'}
                        {it.visit_details.customer_phone && (
                          <> · <a href={'tel:' + it.visit_details.customer_phone} style={{ color: '#1d4ed8', fontWeight: 700 }}>{it.visit_details.customer_phone}</a></>
                        )}
                      </div>
                    )}
                    {it.visit_details.customer_note && <div><strong>Ghi chú:</strong> {it.visit_details.customer_note}</div>}
                    {it.visit_details.private_note && <div><strong>Lưu ý vào trọ:</strong> {it.visit_details.private_note}</div>}
                  </div>
                )}
                <small>{vnTime(it.created_at)}</small>
              </div>
              <div className={s.notifMetaCol}>
                {it.visit_id && it.visit_status === 'pending_claim' && (
                  <button
                    type="button"
                    className={s.notifBtn}
                    style={{ background: '#f28522', borderColor: '#f28522', color: '#fff' }}
                    disabled={claimingId === it.visit_id}
                    onClick={() => void claimTicket(it)}
                  >
                    <Check size={14} /> {claimingId === it.visit_id ? 'Đang nhận…' : 'Nhận dẫn'}
                  </button>
                )}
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

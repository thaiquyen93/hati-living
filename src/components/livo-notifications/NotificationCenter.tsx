'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Bell, Check, CheckCheck, RefreshCw, X } from 'lucide-react';
import { HatiBackLink } from '@/components/hati-navigation/HatiBackLink';
import { ApiError, apiFetch, clearAuthCache, type AuthActor } from '@/lib/api-client';
import './notifications.css';

type Notif = {
  id: string;
  title: string;
  body: string | null;
  href: string | null;
  kind?: string;
  read: boolean;
  created_at: string;
  visit_id?: string | null;
  visit_status?: string | null;
  visit_code?: string | null;
  visit_claimed_by?: string | null;
};

type LiveToast = Notif & { _ts: number };
type VisitUpdatedDetail = { visit_id?: string; status?: string; saler_name?: string };

function emitUnreadSync(unread: number) {
  window.dispatchEvent(new CustomEvent('hati:notif-unread', { detail: { unread } }));
}

function visitStatusText(status?: string | null, claimedBy?: string | null) {
  if (status === 'pending_claim') return { label: 'Chờ Saler nhận dẫn', cls: 'lvn-status-pending' };
  if (status === 'claimed') return { label: claimedBy ? `Đã nhận · ${claimedBy}` : 'Saler đã nhận dẫn', cls: 'lvn-status-claimed' };
  if (status === 'closed') return { label: 'Chốt thành công', cls: 'lvn-status-claimed' };
  if (status === 'visited_no_deal') return { label: 'Đã dẫn · chưa chốt', cls: 'lvn-status-other' };
  if (status === 'cancelled') return { label: 'Đã hủy', cls: 'lvn-status-other' };
  return null;
}

export function NotificationFeedPanel({
  title = 'Thông báo & Ticket báo dẫn',
  subtitle = 'Cập nhật ticket báo dẫn, phòng chờ duyệt, đặt cọc và hệ thống theo thời gian thực.',
  compact = false,
  onNavigate,
}: {
  title?: string;
  subtitle?: string;
  compact?: boolean;
  onNavigate?: () => void;
}) {
  const [items, setItems] = useState<Notif[]>([]);
  const [unread, setUnread] = useState(0);
  const [tab, setTab] = useState<'all' | 'unread'>('all');
  const [actorRole, setActorRole] = useState<string>('');
  const [claimingId, setClaimingId] = useState<string | null>(null);
  const [claimNote, setClaimNote] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    void apiFetch<AuthActor>('/api/v1/auth/me')
      .then(a => { if (active && a) setActorRole(a.role); })
      .catch(() => {});
    return () => { active = false; };
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiFetch<{ items: Notif[]; unread: number }>('/api/v1/notifications');
      const nextUnread = res.unread ?? 0;
      setItems(res.items ?? []);
      setUnread(nextUnread);
      emitUnreadSync(nextUnread);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không tải được thông báo.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const onLive = () => { void load(); };
    const onVisitUpdated = (ev: Event) => {
      const d = (ev as CustomEvent<VisitUpdatedDetail>).detail;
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

  async function claimFromNotif(n: Notif) {
    if (!n.visit_id || claimingId) return;
    setClaimingId(n.visit_id);
    setClaimNote('');
    setError('');
    try {
      const res = await apiFetch<{ ok: boolean; status: string; saler_name?: string; visit_code?: string }>(
        `/api/v1/visits/${encodeURIComponent(n.visit_id)}/claim`,
        { method: 'POST' }
      );
      setItems(prev => prev.map(x => (
        x.visit_id === n.visit_id
          ? { ...x, visit_status: res.status || 'claimed', visit_claimed_by: res.saler_name ?? x.visit_claimed_by }
          : x
      )));
      window.dispatchEvent(new CustomEvent('hati:visit-updated', {
        detail: { visit_id: n.visit_id, status: res.status || 'claimed', saler_name: res.saler_name },
      }));
      void markOne(n);
      setClaimNote(`Đã nhận dẫn ticket ${res.visit_code ?? n.visit_code ?? ''}!`);
    } catch (e) {
      if (e instanceof ApiError && e.code === 'already_claimed') {
        setError(e.message);
        void load();
      } else {
        setError(e instanceof Error ? e.message : 'Không nhận được ticket.');
      }
    } finally {
      setClaimingId(null);
    }
  }

  async function markOne(n: Notif) {
    if (n.read) return;
    try {
      await apiFetch(`/api/v1/notifications/${encodeURIComponent(n.id)}/read`, { method: 'POST' });
      setItems(prev => prev.map(x => (x.id === n.id ? { ...x, read: true } : x)));
      setUnread(u => {
        const next = Math.max(0, u - 1);
        emitUnreadSync(next);
        return next;
      });
    } catch { /* ignore */ }
  }

  async function markAll() {
    try {
      await apiFetch('/api/v1/notifications/read-all', { method: 'POST' });
      setItems(prev => prev.map(x => ({ ...x, read: true })));
      setUnread(0);
      emitUnreadSync(0);
    } catch { /* ignore */ }
  }

  const visible = useMemo(
    () => (tab === 'unread' ? items.filter(x => !x.read) : items),
    [items, tab],
  );

  return (
    <div className={compact ? 'lvn' : 'lvn lvn-inline-section'}>
      {!compact && (
        <div className="lvn-inline-head">
          <div>
            <h2>
              <Bell size={20} color="#f28522" aria-hidden="true" />
              <span>{title}</span>
              {unread > 0 && <span className="lvn-unread-badge">{unread} chưa đọc</span>}
            </h2>
            <p>{subtitle}</p>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="lvn-plain" onClick={() => void load()} disabled={loading}>
              <RefreshCw size={15} /> Làm mới
            </button>
            <button type="button" className="lvn-primary" onClick={() => void markAll()} disabled={unread === 0}>
              <CheckCheck size={15} /> Đọc tất cả
            </button>
          </div>
        </div>
      )}

      {compact && (
        <div className="lvn-toolbar" style={{ marginTop: 0 }}>
          <span>{unread} chưa đọc / {items.length} mục</span>
          <div>
            <button type="button" className="lvn-plain" onClick={() => void load()} disabled={loading}><RefreshCw size={15} /> Làm mới</button>
            <button type="button" className="lvn-primary" onClick={() => void markAll()} disabled={unread === 0}><CheckCheck size={15} /> Đọc tất cả</button>
          </div>
        </div>
      )}

      <div className="lvn-tabs" role="tablist" aria-label="Lọc thông báo">
        <button type="button" role="tab" className="lvn-tab" aria-selected={tab === 'all'} onClick={() => setTab('all')}>
          Tất cả ({items.length})
        </button>
        <button type="button" role="tab" className="lvn-tab" aria-selected={tab === 'unread'} onClick={() => setTab('unread')}>
          Chưa đọc ({unread})
        </button>
      </div>

      {claimNote && <p className="lvn-tg-hint" style={{ color: '#15803d', marginBottom: 8 }} role="status">{claimNote}</p>}
      {error && <p className="lvn-error" role="alert">{error}</p>}

      <div className="lvn-list">
        {loading && items.length === 0 ? (
          <div className="lvn-loading">Đang tải thông báo &amp; ticket…</div>
        ) : visible.length === 0 ? (
          <div className="lvn-empty">
            <Bell size={28} />
            <strong>{tab === 'unread' ? 'Không còn thông báo chưa đọc' : 'Chưa có thông báo hay ticket nào'}</strong>
          </div>
        ) : visible.map(n => {
          const badge = visitStatusText(n.visit_status, n.visit_claimed_by);
          const canClaim = Boolean(
            n.visit_id
            && n.visit_status === 'pending_claim'
            && (actorRole === 'saler' || actorRole === 'admin')
          );
          return (
            <article key={n.id} className={`lvn-item ${!n.read ? 'lvn-unread' : ''}`}>
              <div className="lvn-item-body" style={{ padding: 13 }}>
                <div className="lvn-item-title">
                  <strong>{n.title}</strong>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                    {badge && <span className={`lvn-status-pill ${badge.cls}`}>{badge.label}</span>}
                    {!n.read && <span className="lvn-dot" />}
                  </div>
                </div>
                {n.body && <p>{n.body}</p>}
                <div className="lvn-actions">
                  {canClaim && (
                    <button
                      type="button"
                      className="lvn-claim-btn"
                      disabled={claimingId === n.visit_id}
                      onClick={() => void claimFromNotif(n)}
                    >
                      <Check size={14} /> {claimingId === n.visit_id ? 'Đang nhận…' : 'Nhận dẫn khách'}
                    </button>
                  )}
                  {n.href && (
                    <Link
                      href={n.href}
                      onClick={() => {
                        void markOne(n);
                        onNavigate?.();
                      }}
                    >
                      Mở liên kết →
                    </Link>
                  )}
                  {!n.read && <button type="button" onClick={() => void markOne(n)}>Đánh dấu đã đọc</button>}
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}

export function NotificationBell() {
  const [unread, setUnread] = useState(0);
  const [toasts, setToasts] = useState<LiveToast[]>([]);
  const [actorRole, setActorRole] = useState<string>('');
  const [isAdmin, setIsAdmin] = useState(false);
  const [toastClaiming, setToastClaiming] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const seenIds = useRef<Set<string>>(new Set());

  const syncUnread = useCallback(async () => {
    try {
      const r = await apiFetch<{ unread: number }>('/api/v1/notifications');
      setUnread(r.unread ?? 0);
    } catch {
      // ignore background poll failures
    }
  }, []);

  useEffect(() => {
    let active = true;
    void apiFetch<AuthActor>('/api/v1/auth/me')
      .then(actor => {
        if (!active || !actor) return;
        setActorRole(actor.role);
        if (actor.role === 'admin') setIsAdmin(true);
      })
      .catch(() => {});
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const d = dialogRef.current;
    if (!d) return;
    if (modalOpen && !d.open) d.showModal();
    else if (!modalOpen && d.open) d.close();
  }, [modalOpen]);

  useEffect(() => {
    const onUnreadSync = (ev: Event) => {
      const count = (ev as CustomEvent<{ unread?: number }>).detail?.unread;
      if (typeof count === 'number') setUnread(count);
    };
    window.addEventListener('hati:notif-unread', onUnreadSync);
    return () => window.removeEventListener('hati:notif-unread', onUnreadSync);
  }, []);

  useEffect(() => {
    let active = true;
    void syncUnread();

    let es: EventSource | null = null;
    let fallbackTimer: ReturnType<typeof setInterval> | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let closed = false;

    const pushToast = (item: Notif & { unread?: number }) => {
      if (!active) return;
      if (typeof item.unread === 'number') setUnread(item.unread);
      else setUnread(n => n + 1);

      if (item.id && !seenIds.current.has(item.id)) {
        seenIds.current.add(item.id);
        setToasts(prev => [{ ...item, _ts: Date.now() }, ...prev].slice(0, 4));
        window.setTimeout(() => {
          setToasts(prev => prev.filter(t => t.id !== item.id));
        }, 10000);
        window.dispatchEvent(new CustomEvent('hati:notification', { detail: item }));
      }
    };

    const startFallbackPoll = () => {
      if (fallbackTimer) return;
      fallbackTimer = setInterval(() => {
        if (!document.hidden && active) void syncUnread();
      }, 15000);
    };

    const connectSse = () => {
      if (closed || typeof EventSource === 'undefined') {
        startFallbackPoll();
        return;
      }
      es = new EventSource('/api/v1/notifications/stream', { withCredentials: true });
      es.addEventListener('connected', ev => {
        try {
          const data = JSON.parse((ev as MessageEvent).data) as { unread?: number };
          if (active && typeof data.unread === 'number') setUnread(data.unread);
        } catch { /* ignore */ }
        if (fallbackTimer) {
          clearInterval(fallbackTimer);
          fallbackTimer = null;
        }
      });
      es.addEventListener('notification', ev => {
        try {
          const payload = JSON.parse((ev as MessageEvent).data) as Notif & { unread?: number };
          pushToast(payload);
        } catch { /* ignore */ }
      });
      es.addEventListener('visit_updated', ev => {
        try {
          const payload = JSON.parse((ev as MessageEvent).data) as VisitUpdatedDetail;
          if (payload?.visit_id) {
            setToasts(prev => prev.map(t => (
              t.visit_id === payload.visit_id
                ? { ...t, visit_status: payload.status ?? t.visit_status, visit_claimed_by: payload.saler_name ?? t.visit_claimed_by }
                : t
            )));
            window.dispatchEvent(new CustomEvent('hati:visit-updated', { detail: payload }));
          }
        } catch { /* ignore */ }
      });
      es.addEventListener('telegram_linked', ev => {
        try {
          const payload = JSON.parse((ev as MessageEvent).data) as Record<string, unknown>;
          clearAuthCache();
          window.dispatchEvent(new CustomEvent('hati:telegram-linked', { detail: payload }));
        } catch { /* ignore */ }
      });
      es.onerror = () => {
        es?.close();
        es = null;
        startFallbackPoll();
        if (!closed && !reconnectTimer) {
          reconnectTimer = setTimeout(() => {
            reconnectTimer = null;
            connectSse();
          }, 4000);
        }
      };
    };

    connectSse();

    const onVis = () => {
      if (!document.hidden && active) {
        void syncUnread();
        if (!es) connectSse();
      }
    };
    document.addEventListener('visibilitychange', onVis);

    return () => {
      active = false;
      closed = true;
      es?.close();
      if (fallbackTimer) clearInterval(fallbackTimer);
      if (reconnectTimer) clearTimeout(reconnectTimer);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [syncUnread]);

  async function markToastRead(id: string) {
    setToasts(prev => prev.filter(t => t.id !== id));
    setUnread(n => Math.max(0, n - 1));
    try {
      await apiFetch(`/api/v1/notifications/${encodeURIComponent(id)}/read`, { method: 'POST' });
    } catch { /* ignore */ }
  }

  async function claimFromToast(t: LiveToast) {
    if (!t.visit_id || toastClaiming) return;
    setToastClaiming(t.visit_id);
    try {
      const res = await apiFetch<{ status: string; saler_name?: string }>(
        `/api/v1/visits/${encodeURIComponent(t.visit_id)}/claim`,
        { method: 'POST' }
      );
      setToasts(prev => prev.map(x => (
        x.visit_id === t.visit_id
          ? { ...x, visit_status: res.status || 'claimed', visit_claimed_by: res.saler_name ?? x.visit_claimed_by }
          : x
      )));
      window.dispatchEvent(new CustomEvent('hati:visit-updated', {
        detail: { visit_id: t.visit_id, status: res.status || 'claimed', saler_name: res.saler_name },
      }));
      void markToastRead(t.id);
    } catch (e) {
      if (e instanceof ApiError && e.code === 'already_claimed') {
        setToasts(prev => prev.map(x => (
          x.visit_id === t.visit_id
            ? { ...x, visit_status: 'claimed', body: e.message }
            : x
        )));
      }
    } finally {
      setToastClaiming(null);
    }
  }

  function handleAdminBellClick() {
    const homeSection = document.getElementById('admin-notifications-section');
    if (homeSection) {
      homeSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    setModalOpen(true);
  }

  return (
    <div className="lvn">
      {isAdmin ? (
        <button
          type="button"
          className="lvn-bell"
          aria-label={`Thông báo, ${unread} chưa đọc`}
          onClick={handleAdminBellClick}
        >
          <Bell size={22} />{unread > 0 && <span>{unread > 99 ? '99+' : unread}</span>}
        </button>
      ) : (
        <Link href="/notifications" className="lvn-bell" aria-label={`Thông báo, ${unread} chưa đọc`}>
          <Bell size={22} />{unread > 0 && <span>{unread > 99 ? '99+' : unread}</span>}
        </Link>
      )}

      {isAdmin && (
        <dialog
          ref={dialogRef}
          className="lvn-popup"
          aria-label="Thông báo & Ticket báo dẫn"
          onClose={() => setModalOpen(false)}
        >
          {modalOpen && (
            <div className="lvn-popup-body">
              <div className="lvn-popup-top">
                <h2>Thông báo &amp; Ticket báo dẫn</h2>
                <button
                  type="button"
                  className="lvn-popup-close"
                  aria-label="Đóng thông báo"
                  onClick={() => setModalOpen(false)}
                >
                  <X size={19} />
                </button>
              </div>
              <NotificationFeedPanel compact onNavigate={() => setModalOpen(false)} />
            </div>
          )}
        </dialog>
      )}

      {toasts.length > 0 && (
        <aside className="lvn-toast-stack" aria-live="polite" aria-label="Thông báo mới">
          {toasts.map(t => (
            <div key={t.id} className="lvn-toast" role="status">
              <div className="lvn-toast-head">
                <span className="lvn-toast-dot" aria-hidden="true" />
                <strong>{t.title}</strong>
                <button
                  type="button"
                  aria-label="Đóng thông báo"
                  onClick={() => setToasts(prev => prev.filter(x => x.id !== t.id))}
                >
                  <X size={15} />
                </button>
              </div>
              {t.body && <p>{t.body}</p>}
              <div className="lvn-toast-actions">
                {t.visit_id && t.visit_status === 'pending_claim' && (actorRole === 'saler' || actorRole === 'admin') && (
                  <button
                    type="button"
                    className="lvn-toast-claim"
                    disabled={toastClaiming === t.visit_id}
                    onClick={() => void claimFromToast(t)}
                  >
                    <Check size={13} /> {toastClaiming === t.visit_id ? 'Đang nhận…' : 'Nhận dẫn khách'}
                  </button>
                )}
                {t.visit_id && t.visit_status === 'claimed' && (
                  <span style={{ fontSize: 12, color: '#86efac', fontWeight: 700 }}>
                    ✓ {t.visit_claimed_by ? `Đã nhận · ${t.visit_claimed_by}` : 'Đã nhận dẫn'}
                  </span>
                )}
                {t.href && (
                  <Link href={t.href} className="lvn-toast-link" onClick={() => void markToastRead(t.id)}>
                    Xem &amp; xử lý ngay →
                  </Link>
                )}
              </div>
            </div>
          ))}
        </aside>
      )}
    </div>
  );
}

export function NotificationCenter() {
  return (
    <main className="lvn lvn-page">
      <HatiBackLink href="/" className="lvn-back-link">
        <ArrowLeft size={17} aria-hidden="true" />
        <span>Quay lại</span>
      </HatiBackLink>
      <header className="lvn-header">
        <div>
          <Link href="/" className="lvn-brand"><span className="hati-wordmark-orange">HATI <span>LIVING</span></span></Link>
          <h1>Trung tâm thông báo</h1>
          <p>Theo dõi phòng mới chờ duyệt, ticket báo dẫn, đặt cọc và cập nhật hệ thống theo thời gian thực.</p>
        </div>
        <NotificationBell />
      </header>
      <NotificationFeedPanel />
    </main>
  );
}

'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Bell, Check, CheckCheck, MapPin, Phone, RefreshCw, RotateCcw, Trash2, X } from 'lucide-react';
import { HatiBackLink } from '@/components/hati-navigation/HatiBackLink';
import { ApiError, apiFetch, type AuthActor } from '@/lib/api-client';
import './notifications.css';

export type VisitAcceptedDetails = {
  real_address?: string;
  public_address?: string;
  building_code?: string;
  building_name?: string;
  floor?: number;
  unit_label?: string;
  room_code?: string;
  room_name?: string;
  price?: number;
  customer_name?: string;
  customer_phone?: string;
  customer_note?: string;
  public_note?: string;
  private_note?: string;
  scheduled_at?: string;
};

type Notif = {
  id: string;
  title: string;
  body: string | null;
  href: string | null;
  kind?: string;
  read: boolean;
  created_at: string;
  visit_id?: string | null;
  visit_code?: string | null;
  visit_status?: string | null;
  visit_claimed_by?: string | null;
  visit_claimed_by_me?: boolean;
  visit_public_address?: string | null;
  visit_cancelled_reason?: string | null;
  visit_cancelled_by_name?: string | null;
  visit_details?: VisitAcceptedDetails | null;
};

type LiveToast = Notif & { _ts: number };

function emitUnreadSync(unread: number) {
  window.dispatchEvent(new CustomEvent('hati:notif-unread', { detail: { unread } }));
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
  const [role, setRole] = useState<string | null>(null);
  const [tab, setTab] = useState<'all' | 'unread'>('all');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [me, res] = await Promise.all([
        apiFetch<AuthActor>('/api/v1/auth/me').catch(() => null),
        apiFetch<{ items: Notif[]; unread: number }>('/api/v1/notifications'),
      ]);
      if (me?.role) setRole(me.role);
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
    window.addEventListener('hati:notification', onLive);
    window.addEventListener('hati:visit-updated', onLive);
    return () => {
      window.removeEventListener('hati:notification', onLive);
      window.removeEventListener('hati:visit-updated', onLive);
    };
  }, [load]);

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

  async function claimTicket(n: Notif) {
    if (!n.visit_id || busyId) return;
    setBusyId(n.visit_id);
    setFeedback('');
    setError('');
    try {
      const res = await apiFetch<{
        status: string;
        saler_name?: string;
        visit_code?: string;
        visit_details?: VisitAcceptedDetails;
      }>(`/api/v1/visits/${encodeURIComponent(n.visit_id)}/claim`, { method: 'POST' });

      setItems(prev => prev.map(x => (
        x.visit_id === n.visit_id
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
        detail: { visit_id: n.visit_id, status: res.status || 'claimed', saler_name: res.saler_name },
      }));
      if (!n.read) void markOne(n);
      setFeedback(`Đã nhận dẫn ticket ${res.visit_code ?? n.visit_code ?? ''}! Địa chỉ thực tế đã được mở khóa.`);
    } catch (e) {
      if (e instanceof ApiError && e.code === 'already_claimed') {
        setError(e.message);
        void load();
      } else {
        setError(e instanceof Error ? e.message : 'Không nhận được ticket.');
      }
    } finally {
      setBusyId(null);
    }
  }

  async function renewTicket(n: Notif) {
    if (!n.visit_id || busyId) return;
    setBusyId(n.visit_id);
    setFeedback('');
    setError('');
    try {
      const res = await apiFetch<{ visit_code?: string }>(
        `/api/v1/visits/${encodeURIComponent(n.visit_id)}/renew`,
        { method: 'POST' }
      );
      setFeedback(`Đã renew lịch ${res.visit_code ?? n.visit_code ?? ''} và phát lại thông báo chờ Saler nhận.`);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không renew được lịch dẫn.');
    } finally {
      setBusyId(null);
    }
  }

  async function deleteTicket(n: Notif) {
    if (!n.visit_id || busyId) return;
    if (!window.confirm(`Xóa vĩnh viễn lịch dẫn ${n.visit_code || ''} đã hủy?`)) return;
    setBusyId(n.visit_id);
    setFeedback('');
    setError('');
    try {
      await apiFetch(`/api/v1/visits/${encodeURIComponent(n.visit_id)}`, { method: 'DELETE' });
      setFeedback(`Đã xóa lịch dẫn ${n.visit_code ?? ''}.`);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không xóa được lịch dẫn.');
    } finally {
      setBusyId(null);
    }
  }

  const visible = useMemo(
    () => (tab === 'unread' ? items.filter(x => !x.read) : items),
    [items, tab],
  );
  const canClaim = role === 'saler' || role === 'admin';
  const isAdmin = role === 'admin';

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

      {feedback && <p style={{ margin: '0 0 10px', fontSize: 13, fontWeight: 700, color: '#15803d' }} role="status">{feedback}</p>}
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
          const st = n.visit_status;
          const isPending = Boolean(n.visit_id && st === 'pending_claim');
          const isCancelled = Boolean(n.visit_id && st === 'cancelled');

          return (
            <article key={n.id} className={`lvn-item ${!n.read ? 'lvn-unread' : ''}`}>
              <div className="lvn-item-body" style={{ padding: 13 }}>
                <div className="lvn-item-title">
                  <strong>{n.title}</strong>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    {n.visit_id && st && (
                      <span className={`lvn-visit-pill ${
                        st === 'pending_claim' ? 'lvn-visit-open'
                          : st === 'cancelled' ? 'lvn-visit-cancel'
                            : (n.visit_claimed_by_me || st === 'closed') ? 'lvn-visit-mine'
                              : 'lvn-visit-taken'
                      }`}>
                        {st === 'pending_claim' ? 'Còn trống · Chờ nhận'
                          : st === 'cancelled' ? 'Đã hủy'
                            : st === 'closed' ? 'Chốt thành công'
                              : n.visit_claimed_by_me ? 'Bạn đã nhận dẫn'
                                : (n.visit_claimed_by ? `Đã có người chọn: ${n.visit_claimed_by}` : 'Đã có Saler nhận')}
                      </span>
                    )}
                    {!n.read && <span className="lvn-dot" />}
                  </div>
                </div>

                {n.body && <p>{n.body}</p>}

                {n.visit_details && (
                  <div className="lvn-visit-details">
                    {n.visit_details.real_address && (
                      <div>
                        <MapPin size={13} style={{ display: 'inline', verticalAlign: '-2px', marginRight: 4 }} />
                        <strong>Địa chỉ thực tế:</strong> {n.visit_details.real_address}
                        {n.visit_details.building_name ? ` (${n.visit_details.building_name}` + (n.visit_details.floor != null ? ` · Tầng ${n.visit_details.floor}` : '') + (n.visit_details.unit_label ? ` · Phòng ${n.visit_details.unit_label}` : '') + ')' : ''}
                      </div>
                    )}
                    {(n.visit_details.customer_name || n.visit_details.customer_phone) && (
                      <div>
                        <Phone size={13} style={{ display: 'inline', verticalAlign: '-2px', marginRight: 4 }} />
                        <strong>Khách:</strong> {n.visit_details.customer_name || '—'}
                        {n.visit_details.customer_phone && (
                          <> · <a href={'tel:' + n.visit_details.customer_phone}>{n.visit_details.customer_phone}</a></>
                        )}
                      </div>
                    )}
                    {n.visit_details.scheduled_at && (
                      <div><strong>Giờ hẹn:</strong> {n.visit_details.scheduled_at}</div>
                    )}
                    {n.visit_details.customer_note && (
                      <div><strong>Ghi chú khách:</strong> {n.visit_details.customer_note}</div>
                    )}
                    {n.visit_details.private_note && (
                      <div><strong>Lưu ý vào trọ:</strong> {n.visit_details.private_note}</div>
                    )}
                  </div>
                )}

                {isCancelled && (
                  <div className="lvn-visit-cancel-box">
                    <strong>Đã hủy</strong>
                    {n.visit_cancelled_by_name ? ` bởi ${n.visit_cancelled_by_name}` : ''}
                    {n.visit_cancelled_reason ? ` · Lý do: ${n.visit_cancelled_reason}` : ''}
                  </div>
                )}

                <div className="lvn-actions">
                  {isPending && canClaim && (
                    <button
                      type="button"
                      className="lvn-claim-btn"
                      disabled={busyId === n.visit_id}
                      onClick={() => void claimTicket(n)}
                    >
                      <Check size={14} /> {busyId === n.visit_id ? 'Đang nhận…' : 'Nhận dẫn'}
                    </button>
                  )}

                  {isCancelled && isAdmin && n.visit_id && (
                    <>
                      <button
                        type="button"
                        className="lvn-renew-btn"
                        disabled={busyId === n.visit_id}
                        onClick={() => void renewTicket(n)}
                      >
                        <RotateCcw size={13} /> Renew lên thông báo
                      </button>
                      <button
                        type="button"
                        className="lvn-del-btn"
                        disabled={busyId === n.visit_id}
                        onClick={() => void deleteTicket(n)}
                      >
                        <Trash2 size={13} /> Xóa
                      </button>
                    </>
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
  const [isAdmin, setIsAdmin] = useState(false);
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
        if (active && actor?.role === 'admin') setIsAdmin(true);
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
              {t.href && (
                <Link href={t.href} className="lvn-toast-link" onClick={() => void markToastRead(t.id)}>
                  Xem &amp; xử lý ngay →
                </Link>
              )}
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

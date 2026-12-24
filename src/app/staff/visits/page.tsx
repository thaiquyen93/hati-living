'use client';

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import Link from 'next/link';
import {
  Ban,
  CalendarClock,
  CheckCircle2,
  ClipboardX,
  ExternalLink,
  MapPin,
  Phone,
  RefreshCw,
  Wallet,
} from 'lucide-react';
import { apiFetch, type AuthActor } from '@/lib/api-client';
import { StaffBack, StaffNav } from '@/components/livo-staff/StaffNavigation';
import { LivoSmartLoading, LivoAccessError } from '@/components/livo-v47/SmartExperience';
import s from './staff-visits.module.css';

type VisitRow = {
  id: string;
  visit_code?: string;
  starts: string;
  room_id?: string;
  room: string;
  room_price?: number | null;
  public_address?: string | null;
  real_address?: string | null;
  status?: string;
  visit_source?: string;
  ctv_name?: string | null;
  saler_id?: string | null;
  saler_name?: string | null;
  owner?: string;
  mine: boolean;
  cancelled?: boolean;
  cancelled_reason?: string | null;
  outcome_note?: string | null;
  customer?: string | null;
  phone?: string | null;
  note?: string | null;
  deposit_id?: string | null;
  deposit_status?: string | null;
};

type VisitApiResponse = {
  role: string;
  visits: VisitRow[];
};

type TabKey = 'active' | 'deposited' | 'no_deal' | 'cancelled' | 'all';
type ActionMode = { id: string; type: 'deposit' | 'no_deal' | 'cancel' } | null;

const vnd = (n?: number | null) =>
  n != null && Number.isFinite(Number(n)) ? `${Math.round(Number(n)).toLocaleString('vi-VN')} ₫` : 'Chưa cập nhật';

const vnTime = (iso: string) =>
  new Date(iso).toLocaleString('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    dateStyle: 'short',
    timeStyle: 'short',
  });

const depositStatusLabel: Record<string, string> = {
  submitted: 'Chờ Admin duyệt cọc',
  approved: 'Admin đã duyệt cọc',
  rejected: 'Phiếu cọc bị từ chối',
  cancelled: 'Phiếu cọc đã hủy',
};

export default function StaffVisitsPage() {
  const [actor, setActor] = useState<AuthActor | null>(null);
  const [visits, setVisits] = useState<VisitRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<TabKey>('active');
  const [mode, setMode] = useState<ActionMode>(null);

  const [depositAmount, setDepositAmount] = useState('');
  const [reason, setReason] = useState('');

  const load = useCallback(async (silent = false) => {
    if (!silent) {
      setLoading(true);
      setError('');
    }
    try {
      const [me, list] = await Promise.all([
        apiFetch<AuthActor>('/api/v1/auth/me'),
        apiFetch<VisitApiResponse>('/api/v1/visits'),
      ]);
      if (!me || (me.role !== 'saler' && me.role !== 'admin')) {
        throw new Error('Trang Dẫn khách chỉ dành cho Saler và Admin.');
      }
      setActor(me);
      setVisits(Array.isArray(list?.visits) ? list.visits : []);
    } catch (err) {
      if (!silent) setError(err instanceof Error ? err.message : 'Không tải được danh sách ticket dẫn khách.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const onLive = () => { void load(true); };
    window.addEventListener('hati:notification', onLive);
    window.addEventListener('hati:visit-updated', onLive);
    return () => {
      window.removeEventListener('hati:notification', onLive);
      window.removeEventListener('hati:visit-updated', onLive);
    };
  }, [load]);

  const myTickets = useMemo(() => {
    if (!actor) return [];
    return visits.filter(v => {
      if (v.saler_id && v.saler_id === actor.id) return true;
      return v.mine && v.status !== 'pending_claim';
    });
  }, [visits, actor]);

  const counts = useMemo(() => {
    const c = { active: 0, deposited: 0, no_deal: 0, cancelled: 0, all: myTickets.length };
    for (const v of myTickets) {
      const st = v.status ?? 'claimed';
      if (st === 'closed' || (st === 'claimed' && v.deposit_id)) c.deposited += 1;
      else if (st === 'claimed') c.active += 1;
      else if (st === 'visited_no_deal') c.no_deal += 1;
      else if (st === 'cancelled') c.cancelled += 1;
    }
    return c;
  }, [myTickets]);

  const visible = useMemo(() => {
    return myTickets.filter(v => {
      const st = v.status ?? 'claimed';
      if (tab === 'active') return st === 'claimed' && !v.deposit_id;
      if (tab === 'deposited') return st === 'closed' || (st === 'claimed' && Boolean(v.deposit_id));
      if (tab === 'no_deal') return st === 'visited_no_deal';
      if (tab === 'cancelled') return st === 'cancelled';
      return true;
    });
  }, [myTickets, tab]);

  function openMode(next: ActionMode) {
    setMode(next);
    setDepositAmount('');
    setReason('');
    setError('');
    setNotice('');
  }

  async function submitDeposit(e: FormEvent, v: VisitRow) {
    e.preventDefault();
    const amt = Number(depositAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      setError('Vui lòng nhập số tiền cọc đã nhận lớn hơn 0.');
      return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await apiFetch<{ id: string; code: string }>('/api/v1/finance/deposits', {
        method: 'POST',
        body: JSON.stringify({
          visit_id: v.id,
          deposit_amount: Math.round(amt),
        }),
      });
      setMode(null);
      setNotice(`Đã khai báo chốt cọc ${res.code} (${vnd(amt)}) cho ticket ${v.visit_code || ''}! Chờ Admin duyệt.`);
      await load(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể gửi báo cọc.');
    } finally {
      setBusy(false);
    }
  }

  async function submitOutcome(e: FormEvent, v: VisitRow, outcome: 'visited_no_deal' | 'cancelled') {
    e.preventDefault();
    const clean = reason.trim();
    if (!clean) {
      setError(outcome === 'cancelled' ? 'Vui lòng nhập lý do hủy lịch dẫn.' : 'Vui lòng nhập lý do khách chưa chốt.');
      return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await apiFetch(`/api/v1/visits/${encodeURIComponent(v.id)}/outcome`, {
        method: 'PATCH',
        body: JSON.stringify({ outcome, note: clean }),
      });
      setMode(null);
      setNotice(
        outcome === 'cancelled'
          ? `Đã hủy ticket ${v.visit_code || ''} và gửi lý do cho Admin quản lý.`
          : `Đã cập nhật ticket ${v.visit_code || ''} sang "Chưa chốt" kèm lý do cho Admin.`
      );
      await load(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không cập nhật được trạng thái ticket.');
    } finally {
      setBusy(false);
    }
  }

  if (loading && !actor) return <LivoSmartLoading message="Đang tải danh sách ticket đã nhận…" />;
  if (error && !actor) return <LivoAccessError message={error} onRetry={() => void load()} />;

  return (
    <main className={s.page}>
      <div className={s.topbar}>
        <StaffBack href="/staff/workspace" />
        <Link href="/visits" className={s.btnSecondary} style={{ minHeight: 38, padding: '0 12px' }}>
          <ExternalLink size={14} /> Xem lịch dẫn chung
        </Link>
      </div>

      <header className={s.head}>
        <div>
          <small>SALER · DẪN KHÁCH</small>
          <h1>Ticket đã nhận của tôi</h1>
          <p>Xử lý nhanh các lịch dẫn bạn đã nhận: Chốt cọc, báo Chưa chốt hoặc Hủy lịch (kèm lý do gửi Admin).</p>
        </div>
        <div className={s.headActions}>
          <button type="button" className={s.headBtn} disabled={busy} onClick={() => void load(true)}>
            <RefreshCw size={14} /> Làm mới
          </button>
        </div>
      </header>

      <div className={s.tabs} role="tablist" aria-label="Lọc ticket của tôi">
        {([
          ['active', `Cần xử lý (${counts.active})`],
          ['deposited', `Đã báo cọc / Chốt (${counts.deposited})`],
          ['no_deal', `Chưa chốt (${counts.no_deal})`],
          ['cancelled', `Đã hủy (${counts.cancelled})`],
          ['all', `Tất cả (${counts.all})`],
        ] as [TabKey, string][]).map(([k, label]) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={tab === k}
            className={`${s.tab} ${tab === k ? s.tabActive : ''}`}
            onClick={() => setTab(k)}
          >
            {label}
          </button>
        ))}
      </div>

      {notice && <p className={s.notice} role="status">{notice}</p>}
      {error && <p className={s.error} role="alert">{error}</p>}

      {visible.length === 0 ? (
        <section className={s.empty}>
          <CalendarClock size={30} color="#64748b" />
          <p style={{ margin: 0 }}>
            {tab === 'active'
              ? 'Hiện bạn chưa có ticket nào cần xử lý ở mục này.'
              : 'Không có ticket nào trong mục đã chọn.'}
          </p>
          <Link href="/visits" className={s.btnDeposit}>
            Xem bảng Lịch dẫn để nhận ticket →
          </Link>
        </section>
      ) : (
        <section className={s.list} aria-label="Danh sách ticket dẫn khách của tôi">
          {visible.map(v => {
            const st = v.status ?? 'claimed';
            const canAct = st === 'claimed' && !v.deposit_id;
            const badgeClass =
              st === 'closed'
                ? s.st_closed
                : v.deposit_id
                  ? s.st_deposit
                  : st === 'visited_no_deal'
                    ? s.st_no_deal
                    : st === 'cancelled'
                      ? s.st_cancelled
                      : s.st_claimed;
            const badgeText =
              st === 'closed'
                ? 'Đã chốt thành công'
                : v.deposit_id
                  ? (depositStatusLabel[v.deposit_status ?? 'submitted'] ?? 'Đã báo cọc')
                  : st === 'visited_no_deal'
                    ? 'Chưa chốt'
                    : st === 'cancelled'
                      ? 'Đã hủy'
                      : 'Đang nhận dẫn';

            return (
              <article key={v.id} className={s.card}>
                <div className={s.cardHead}>
                  <div className={s.codeRow}>
                    <span className={s.codePill}>{v.visit_code || v.id.slice(0, 8)}</span>
                    <span className={s.sourceTag}>
                      {v.visit_source === 'ctv_referral' ? `Nguồn CTV: ${v.ctv_name || 'CTV'}` : 'Saler trực tiếp'}
                    </span>
                  </div>
                  <span className={`${s.badge} ${badgeClass}`}>{badgeText}</span>
                </div>

                <div className={s.infoGrid}>
                  <div className={s.infoBox}>
                    <span>Phòng &amp; Giá phòng</span>
                    <strong>{v.room}</strong>
                    <strong style={{ color: '#c44a00' }}>{vnd(v.room_price)} / tháng</strong>
                  </div>

                  <div className={s.infoBox}>
                    <span>Khách hàng &amp; Giờ xem</span>
                    <strong>{v.customer || '—'}</strong>
                    {v.phone && (
                      <a href={'tel:' + v.phone} className={s.phoneLink}>
                        <Phone size={13} /> {v.phone}
                      </a>
                    )}
                    <small style={{ color: '#475569' }}>Giờ hẹn: {vnTime(v.starts)} (VN)</small>
                  </div>
                </div>

                <div className={s.infoBox}>
                  <span>Địa chỉ thực tế</span>
                  <strong>
                    <MapPin size={13} style={{ display: 'inline', verticalAlign: '-2px', marginRight: 4, color: '#15803d' }} />
                    {v.real_address || v.public_address || 'Chưa cập nhật địa chỉ'}
                  </strong>
                  {v.note && <small style={{ color: '#475569', marginTop: 2 }}>Ghi chú ticket: {v.note}</small>}
                </div>

                {st === 'visited_no_deal' && v.outcome_note && (
                  <div className={s.reasonBox}>
                    <strong>Lý do chưa chốt:</strong> {v.outcome_note}
                  </div>
                )}

                {st === 'cancelled' && v.cancelled_reason && (
                  <div className={s.reasonBox} style={{ background: '#fef2f2', borderColor: '#fecaca', color: '#991b1b' }}>
                    <strong>Lý do hủy:</strong> {v.cancelled_reason}
                  </div>
                )}

                <div className={s.actions}>
                  {canAct && (
                    <>
                      <button
                        type="button"
                        className={s.btnDeposit}
                        disabled={busy}
                        onClick={() => openMode({ id: v.id, type: 'deposit' })}
                      >
                        <Wallet size={15} /> Chốt cọc
                      </button>
                      <button
                        type="button"
                        className={s.btnNoDeal}
                        disabled={busy}
                        onClick={() => openMode({ id: v.id, type: 'no_deal' })}
                      >
                        <ClipboardX size={15} /> Chưa chốt
                      </button>
                      <button
                        type="button"
                        className={s.btnCancel}
                        disabled={busy}
                        onClick={() => openMode({ id: v.id, type: 'cancel' })}
                      >
                        <Ban size={15} /> Hủy
                      </button>
                    </>
                  )}

                  {v.deposit_id && (
                    <Link href={`/finance/deposit?id=${encodeURIComponent(v.deposit_id)}`} className={s.btnSecondary}>
                      <CheckCircle2 size={15} /> Xem phiếu cọc →
                    </Link>
                  )}
                </div>

                {mode?.id === v.id && mode.type === 'deposit' && (
                  <form className={s.inlinePanel} onSubmit={e => void submitDeposit(e, v)}>
                    <h3>Khai báo chốt cọc · {v.visit_code || ''}</h3>
                    <div className={s.prefillSummary}>
                      <div>
                        <span>Phòng (tự điền từ ticket)</span>
                        <strong>{v.room}</strong>
                      </div>
                      <div>
                        <span>Giá phòng (tự điền từ ticket)</span>
                        <strong>{vnd(v.room_price)} / tháng</strong>
                      </div>
                      <div>
                        <span>Khách hàng (tự điền từ ticket)</span>
                        <strong>{v.customer || '—'}</strong>
                      </div>
                      <div>
                        <span>Số điện thoại</span>
                        <strong>{v.phone || '—'}</strong>
                      </div>
                    </div>

                    <label className={s.field}>
                      Số tiền cọc đã nhận (VND) *
                      <input
                        type="number"
                        min={1}
                        required
                        autoFocus
                        value={depositAmount}
                        onChange={e => setDepositAmount(e.target.value)}
                        placeholder="Ví dụ: 5000000"
                      />
                      {depositAmount && Number(depositAmount) > 0 && (
                        <small style={{ color: '#065f46', fontWeight: 700 }}>
                          Hiển thị: {vnd(Number(depositAmount))}
                        </small>
                      )}
                    </label>

                    <div className={s.actions}>
                      <button type="submit" className={s.btnDeposit} disabled={busy}>
                        {busy ? 'Đang gửi…' : 'Xác nhận chốt cọc'}
                      </button>
                      <button type="button" className={s.btnNoDeal} disabled={busy} onClick={() => setMode(null)}>
                        Đóng
                      </button>
                    </div>
                  </form>
                )}

                {mode?.id === v.id && mode.type === 'no_deal' && (
                  <form className={s.inlinePanel} onSubmit={e => void submitOutcome(e, v, 'visited_no_deal')}>
                    <h3>Báo chưa chốt · {v.visit_code || ''}</h3>
                    <label className={s.field}>
                      Lý do khách chưa chốt (bắt buộc cho Admin quản lý) *
                      <textarea
                        rows={3}
                        required
                        autoFocus
                        maxLength={1000}
                        value={reason}
                        onChange={e => setReason(e.target.value)}
                        placeholder="VD: Khách chê phòng nhỏ / đang tham khảo thêm căn khác..."
                      />
                    </label>
                    <div className={s.actions}>
                      <button type="submit" className={s.btnDeposit} disabled={busy || !reason.trim()}>
                        {busy ? 'Đang lưu…' : 'Xác nhận Chưa chốt'}
                      </button>
                      <button type="button" className={s.btnNoDeal} disabled={busy} onClick={() => setMode(null)}>
                        Đóng
                      </button>
                    </div>
                  </form>
                )}

                {mode?.id === v.id && mode.type === 'cancel' && (
                  <form className={s.inlinePanel} onSubmit={e => void submitOutcome(e, v, 'cancelled')}>
                    <h3>Hủy lịch dẫn · {v.visit_code || ''}</h3>
                    <label className={s.field}>
                      Lý do hủy lịch (bắt buộc cho Admin quản lý) *
                      <textarea
                        rows={3}
                        required
                        autoFocus
                        maxLength={500}
                        value={reason}
                        onChange={e => setReason(e.target.value)}
                        placeholder="VD: Khách báo bận đột xuất / đổi khu vực khác..."
                      />
                    </label>
                    <div className={s.actions}>
                      <button type="submit" className={s.btnCancel} disabled={busy || !reason.trim()}>
                        {busy ? 'Đang hủy…' : 'Xác nhận hủy lịch'}
                      </button>
                      <button type="button" className={s.btnNoDeal} disabled={busy} onClick={() => setMode(null)}>
                        Đóng
                      </button>
                    </div>
                  </form>
                )}
              </article>
            );
          })}
        </section>
      )}

      <StaffNav active="visits" />
    </main>
  );
}

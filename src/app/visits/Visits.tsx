'use client';
import { useState, useRef, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { apiFetch, ApiError } from '@/lib/api-client';
import s from './visits.module.css';
import { checkVisit, visitCode } from '@/lib/hati-visit-form.mjs';

type Person = { id: string; name: string; code: string; role: string; active: boolean };
type Visit = {
  id: string; visit_code?: string; rev: number; starts: string; room_id?: string; room: string;
  status?: string; visit_source?: string; ctv_id?: string | null; ctv_name?: string | null; ctv_code?: string | null;
  saler_id?: string | null; saler_name?: string | null; saler_code?: string | null;
  owner: string; sponsor: string | null; mine: boolean; cancelled: boolean; delivery: string;
  customer: string | null; phone: string | null; note: string | null; outcome_note?: string | null;
  deposit_id?: string | null; deposit_status?: string | null;
};
type List = {
  role: string; name: string; code: string; people: Person[]; visits: Visit[];
  total?: number;
  stats?: { pending_claim?: number; claimed?: number; closed?: number; no_deal?: number } | null;
};

const vn = (date: string) => new Date(Date.parse(date) + 25200000).toISOString().slice(0, 16);
const deliveryLabel: Record<string, string> = { sent: 'Đã gửi Telegram', pending: 'Chờ gửi', sending: 'Đang gửi', uncertain: 'Chưa xác định', failed: 'Gửi lỗi' };
const visitStatusLabel: Record<string, string> = {
  pending_claim: 'Chờ Saler nhận dẫn',
  claimed: 'Saler đã nhận dẫn',
  visited_no_deal: 'Đã dẫn · chưa chốt',
  closed: 'Chốt thành công',
  cancelled: 'Đã hủy',
};

export default function Visits({ initial, room, ticket, label }: { initial: List; room?: string; ticket?: string; label: string }) {
  const [data, set] = useState(initial);
  const [adding, add] = useState(!!room);
  const [busy, lock] = useState(false);
  const [info, tell] = useState('');
  const [outcomeId, setOutcomeId] = useState<string | null>(null);
  const [outcomeNote, setOutcomeNote] = useState('');
  const [filter, setFilter] = useState<string>('all');
  const saving = useRef(false);
  const message = useRef<HTMLParagraphElement>(null);

  const admin = data.role === 'admin';
  const saler = data.role === 'saler';
  const ctv = data.role === 'ctv';
  const sellers = data.people.filter(p => p.role === 'saler' && p.active);
  const ctvs = data.people.filter(p => p.role === 'ctv');

  const refresh = useCallback(async () => {
    if (saving.current) return;
    try {
      const fresh = await apiFetch<List>('/api/v1/visits');
      if (fresh && !saving.current) set(fresh);
    } catch { /* ignore background polling failure */ }
  }, []);

  async function save(op: 'create' | 'claim' | 'outcome' | 'cancel' | 'reassign', payload: Record<string, unknown>) {
    if (saving.current) return;
    saving.current = true;
    lock(true); tell('');
    try {
      if (op === 'create') {
        await apiFetch('/api/v1/visits', {
          method: 'POST',
          body: JSON.stringify({
            room_id: payload.room,
            customer_name: payload.customer,
            customer_phone: payload.phone,
            scheduled_at: payload.starts,
            note: payload.note,
          }),
        });
      } else if (op === 'claim') {
        await apiFetch(`/api/v1/visits/${encodeURIComponent(String(payload.id))}/claim`, { method: 'POST' });
      } else if (op === 'outcome' || op === 'cancel') {
        await apiFetch(`/api/v1/visits/${encodeURIComponent(String(payload.id))}/outcome`, {
          method: 'PATCH',
          body: JSON.stringify({ outcome: op === 'cancel' ? 'cancelled' : 'visited_no_deal', note: payload.note }),
        });
      } else if (op === 'reassign') {
        await apiFetch(`/api/v1/visits/${encodeURIComponent(String(payload.id))}/reassign`, {
          method: 'POST',
          body: JSON.stringify({ saler_id: payload.saler_id }),
        });
      }

      add(false); setOutcomeId(null); setOutcomeNote('');
      tell(
        op === 'claim' ? 'Đã xác nhận nhận dẫn ticket! Bạn có thể liên hệ khách và cập nhật kết quả sau khi dẫn.'
          : op === 'outcome' ? 'Đã ghi nhận kết quả: Đã dẫn nhưng khách chưa chốt.'
            : op === 'reassign' ? 'Đã điều phối Saler phụ trách.'
              : op === 'cancel' ? 'Đã hủy lịch dẫn.'
                : 'Đã tạo lịch báo dẫn! Thông báo ticket sẽ được gửi lên nhóm Telegram để Saler xác nhận.'
      );
      if (op === 'create' && room) window.history.replaceState(null, '', '/visits');
      await refresh();
    } catch (err) {
      if (err instanceof ApiError && err.code === 'already_claimed') {
        tell('Ticket này vừa được Saler khác nhận dẫn trước đó. Đã tải lại danh sách mới nhất.');
        await refresh();
      } else {
        tell(err instanceof Error ? err.message : 'Không lưu được thay đổi.');
      }
    } finally {
      saving.current = false; lock(false); message.current?.scrollIntoView({ block: 'center' });
    }
  }

  useEffect(() => {
    if (!ticket) return;
    const el = document.getElementById('ticket-' + ticket);
    if (el) { el.scrollIntoView({ block: 'center' }); el.focus(); }
  }, [ticket]);

  const pendingTickets = data.visits.filter(v => v.status === 'pending_claim');
  const listRows = data.visits.filter(v => filter === 'all' || (v.status ?? (v.cancelled ? 'cancelled' : 'claimed')) === filter);

  return (
    <main className={s.page}>
      <Link href={room && (ctv || saler) ? (ctv ? '/partner/rooms/' : '/rooms/') + room : admin ? '/employees/premium' : ctv ? '/partner' : '/staff/workspace'}>
        {room ? '← Quay lại phòng' : '← Quay lại'}
      </Link>
      <h1>{admin ? 'Quản lý Lịch dẫn & CTV' : saler ? 'Ticket báo dẫn & Lịch dẫn phòng' : 'Lịch báo dẫn của tôi'}</h1>
      <p>{data.name} · {data.code}</p>
      <p role="status" ref={message}>{info}</p>

      {data.stats && (
        <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(130px,1fr))', gap: 8, margin: '12px 0' }}>
          <div style={{ padding: 10, border: '1px solid #e2e8f0', borderRadius: 10 }}><b>{data.stats.pending_claim ?? 0}</b><br /><small>Chờ Saler nhận</small></div>
          <div style={{ padding: 10, border: '1px solid #e2e8f0', borderRadius: 10 }}><b>{data.stats.claimed ?? 0}</b><br /><small>Đang nhận dẫn</small></div>
          <div style={{ padding: 10, border: '1px solid #e2e8f0', borderRadius: 10 }}><b>{data.stats.closed ?? 0}</b><br /><small>Chốt thành công</small></div>
          <div style={{ padding: 10, border: '1px solid #e2e8f0', borderRadius: 10 }}><b>{data.stats.no_deal ?? 0}</b><br /><small>Đã dẫn · chưa chốt</small></div>
        </section>
      )}

      {adding && (
        <form onSubmit={e => {
          e.preventDefault(); const f = new FormData(e.currentTarget);
          const problem = checkVisit(String(f.get('starts')), String(f.get('customer')), String(f.get('phone')));
          if (problem) { tell(problem); message.current?.scrollIntoView({ block: 'center' }); return; }
          void save('create', { room, starts: f.get('starts') + ':00+07:00', customer: f.get('customer'), phone: f.get('phone'), note: f.get('note') });
        }}>
          <h2>Báo dẫn khách · {label}</h2>
          <p>{ctv ? 'Sau khi lưu, hệ thống tự động gửi ticket lên nhóm Telegram để Saler xác nhận dẫn khách.' : 'Thông tin lịch dẫn phòng được ghi nhận trên hệ thống.'}</p>
          <label>Thời gian (giờ Việt Nam)<input name="starts" type="datetime-local" required /></label>
          <label>Tên khách hàng *<input name="customer" autoComplete="off" maxLength={120} required /></label>
          <label>Số điện thoại khách *<input name="phone" type="tel" inputMode="tel" autoComplete="off" placeholder="0912345678 hoặc +44 7911 123456" maxLength={24} required /></label>
          <label>Ghi chú<textarea name="note" maxLength={500} /></label>
          <button disabled={busy}>Lưu lịch</button> <button type="button" disabled={busy} onClick={() => add(false)}>Đóng</button>
        </form>
      )}

      {(saler || admin) && pendingTickets.length > 0 && (
        <section style={{ margin: '16px 0', padding: 14, border: '2px solid #f28522', borderRadius: 12 }}>
          <h2>Ticket chờ Saler xác nhận dẫn ({pendingTickets.length})</h2>
          {pendingTickets.map(v => (
            <article key={v.id} id={'ticket-' + v.id} tabIndex={-1} style={ticket === v.id ? { outline: '2px solid #142033', padding: 8, borderRadius: 8 } : { padding: 8 }}>
              <strong>{v.visit_code || visitCode(v.id)} · {v.room} · {vn(v.starts).replace('T', ' ')} (VN)</strong>
              <p>CTV: <b>{v.ctv_name || v.owner}</b> · Khách: <b>{v.customer}</b> · SĐT: {v.phone ? <a href={'tel:' + v.phone}>{v.phone}</a> : '—'}</p>
              {v.note && <p>Ghi chú: {v.note}</p>}
              {saler && <button type="button" disabled={busy} onClick={() => void save('claim', { id: v.id })}>Xác nhận nhận dẫn</button>}
            </article>
          ))}
        </section>
      )}

      {admin && (
        <section>
          <h2>Cộng tác viên ({ctvs.length}) &amp; Saler ({sellers.length})</h2>
          <details><summary>Danh sách tài khoản CTV &amp; Saler</summary>
            {data.people.map(p => <p key={p.id}>{p.name} · {p.code} · {p.role}{!p.active ? ' (Đã khóa)' : ''}</p>)}
          </details>
        </section>
      )}

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', margin: '12px 0' }}>
        {[['all', 'Tất cả'], ['pending_claim', 'Chờ nhận'], ['claimed', 'Đang dẫn'], ['visited_no_deal', 'Đã dẫn · chưa chốt'], ['closed', 'Chốt thành công'], ['cancelled', 'Đã hủy']].map(([k, lbl]) => (
          <button key={k} type="button" onClick={() => setFilter(k)} style={{ fontWeight: filter === k ? 700 : 400 }}>{lbl}</button>
        ))}
      </div>

      <h2>Danh sách lịch dẫn ({listRows.length})</h2>
      {!listRows.length && <p>Chưa có lịch dẫn phòng phù hợp.</p>}
      {listRows.map(v => {
        const st = v.status ?? (v.cancelled ? 'cancelled' : 'claimed');
        return (
          <article key={v.id} id={'ticket-' + v.id} tabIndex={-1} style={ticket === v.id ? { outline: '2px solid #f28522', padding: 8 } : undefined}>
            <strong>{v.visit_code || visitCode(v.id)} · {visitStatusLabel[st] ?? st} · {v.room} · {vn(v.starts).replace('T', ' ')} (VN)</strong>
            <p>Nguồn: {v.visit_source === 'ctv_referral' ? 'CTV (' + (v.ctv_name || v.owner) + ')' : 'Saler trực tiếp'} · Saler dẫn: <b>{v.saler_name ? `${v.saler_name} (${v.saler_code})` : 'Chờ Saler nhận'}</b></p>
            {(v.customer || v.phone) && <p>Khách: <b>{v.customer}</b> · SĐT: {v.phone ? <a href={'tel:' + v.phone}>{v.phone}</a> : '—'}{v.note ? <><br />Ghi chú: {v.note}</> : null}</p>}
            {v.outcome_note && <p>Kết quả dẫn: {v.outcome_note}</p>}
            <p>Telegram · {deliveryLabel[v.delivery] ?? v.delivery}</p>

            {(saler || admin) && st === 'claimed' && (
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 6 }}>
                <Link href={`/finance/deposit?visit=${v.id}`}>Chốt phòng &amp; Khai báo cọc →</Link>
                <button type="button" disabled={busy} onClick={() => { setOutcomeId(v.id); setOutcomeNote(''); }}>Báo đã dẫn (chưa chốt)</button>
              </div>
            )}

            {outcomeId === v.id && (
              <div style={{ marginTop: 8 }}>
                <textarea placeholder="Ghi chú lý do khách chưa chốt..." value={outcomeNote} onChange={e => setOutcomeNote(e.target.value)} maxLength={1000} />
                <button type="button" disabled={busy} onClick={() => void save('outcome', { id: v.id, note: outcomeNote })}>Lưu kết quả</button>{' '}
                <button type="button" onClick={() => setOutcomeId(null)}>Đóng</button>
              </div>
            )}

            {admin && !['closed', 'cancelled'].includes(st) && (
              <form onSubmit={e => { e.preventDefault(); const sid = String(new FormData(e.currentTarget).get('saler_id') || ''); if (sid) void save('reassign', { id: v.id, saler_id: sid }); }} style={{ marginTop: 6 }}>
                <select name="saler_id" defaultValue={v.saler_id ?? ''} required>
                  <option value="" disabled>Điều phối Saler...</option>
                  {sellers.map(x => <option key={x.id} value={x.id}>{x.name} · {x.code}</option>)}
                </select>{' '}
                <button disabled={busy}>Giao Saler</button>
              </form>
            )}

            {v.mine && !['closed', 'cancelled'].includes(st) && (
              <div style={{ marginTop: 6 }}>
                <button disabled={busy || adding} onClick={() => { if (confirm('Hủy lịch dẫn phòng này?')) void save('cancel', { id: v.id }); }}>Hủy lịch</button>
              </div>
            )}
          </article>
        );
      })}
    </main>
  );
}

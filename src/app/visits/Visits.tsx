'use client';
import { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import { Bot, Check, Phone, RefreshCw, RotateCcw, Search, Trash2, X } from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api-client';
import { TelegramConnectCard } from '@/components/livo-notifications/TelegramConnectCard';
import s from './visits.module.css';
import { checkVisit, visitCode } from '@/lib/hati-visit-form.mjs';

type Person = { id: string; name: string; code: string; role: string; active: boolean };
type Visit = {
  id: string; visit_code?: string; rev: number; starts: string; room_id?: string; room: string;
  public_address?: string; real_address?: string;
  status?: string; visit_source?: string; ctv_id?: string | null; ctv_name?: string | null; ctv_code?: string | null;
  saler_id?: string | null; saler_name?: string | null; saler_code?: string | null;
  owner: string; sponsor: string | null; mine: boolean; cancelled: boolean;
  cancelled_reason?: string | null; cancelled_by?: string | null; cancelled_by_name?: string | null;
  delivery: string;
  customer: string | null; phone: string | null; note: string | null; outcome_note?: string | null;
  deposit_id?: string | null; deposit_status?: string | null;
};
type List = {
  role: string; name: string; code: string; people: Person[]; visits: Visit[];
  total?: number;
  stats?: { pending_claim?: number; claimed?: number; closed?: number; no_deal?: number; cancelled?: number } | null;
};

const formatVnDate = (date: string) => {
  const iso = new Date(Date.parse(date) + 25200000).toISOString();
  const [y, m, d] = iso.slice(0, 10).split('-');
  return { date: `${d}/${m}/${y}`, time: iso.slice(11, 16) };
};

const deliveryLabel: Record<string, string> = {
  sent: 'TG: Đã gửi',
  pending: 'TG: Chờ gửi',
  sending: 'TG: Đang gửi',
  uncertain: 'TG: Chưa rõ',
  failed: 'TG: Gửi lỗi',
};

const visitStatusLabel: Record<string, string> = {
  pending_claim: 'Còn trống · Chờ nhận',
  claimed: 'Đang nhận dẫn',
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
  const [cancelId, setCancelId] = useState<string | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [filter, setFilter] = useState<string>('all');
  const [query, setQuery] = useState('');
  const saving = useRef(false);
  const message = useRef<HTMLParagraphElement>(null);

  const admin = data.role === 'admin';
  const saler = data.role === 'saler';
  const ctv = data.role === 'ctv';
  const sellers = data.people.filter(p => p.role === 'saler' && p.active);

  const refresh = useCallback(async () => {
    if (saving.current) return;
    try {
      const fresh = await apiFetch<List>('/api/v1/visits');
      if (fresh && !saving.current) set(fresh);
    } catch { /* ignore background polling failure */ }
  }, []);

  useEffect(() => {
    const onLive = () => { void refresh(); };
    window.addEventListener('hati:notification', onLive);
    window.addEventListener('hati:visit-updated', onLive);
    return () => {
      window.removeEventListener('hati:notification', onLive);
      window.removeEventListener('hati:visit-updated', onLive);
    };
  }, [refresh]);

  async function save(op: 'create' | 'claim' | 'outcome' | 'cancel' | 'reassign' | 'renew' | 'delete', payload: Record<string, unknown>) {
    if (saving.current) return;
    if (op === 'cancel' && !String(payload.note || '').trim()) {
      tell('Vui lòng nhập lý do hủy lịch dẫn.');
      message.current?.scrollIntoView({ block: 'center' });
      return;
    }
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
            claim_self: payload.claim_self,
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
      } else if (op === 'renew') {
        await apiFetch(`/api/v1/visits/${encodeURIComponent(String(payload.id))}/renew`, { method: 'POST' });
      } else if (op === 'delete') {
        await apiFetch(`/api/v1/visits/${encodeURIComponent(String(payload.id))}`, { method: 'DELETE' });
      }

      add(false); setOutcomeId(null); setOutcomeNote(''); setCancelId(null); setCancelReason('');
      tell(
        op === 'claim' ? 'Đã xác nhận nhận dẫn ticket! Bạn có thể xem địa chỉ thực tế và liên hệ khách.'
          : op === 'outcome' ? 'Đã ghi nhận kết quả: Đã dẫn nhưng khách chưa chốt.'
            : op === 'reassign' ? 'Đã điều phối Saler phụ trách.'
              : op === 'cancel' ? 'Đã hủy lịch dẫn kèm lý do.'
                : op === 'renew' ? 'Đã renew lịch dẫn và phát lại thông báo chờ Saler nhận.'
                  : op === 'delete' ? 'Đã xóa lịch dẫn khỏi hệ thống.'
                    : 'Đã tạo lịch báo dẫn! Thông báo sẽ gửi lên web & nhóm Telegram với địa chỉ public.'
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

  const counts = useMemo(() => {
    const map: Record<string, number> = {
      all: data.visits.length,
      pending_claim: 0,
      claimed: 0,
      visited_no_deal: 0,
      closed: 0,
      cancelled: 0,
    };
    for (const v of data.visits) {
      const st = v.status ?? (v.cancelled ? 'cancelled' : 'claimed');
      map[st] = (map[st] ?? 0) + 1;
    }
    return map;
  }, [data.visits]);

  const listRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return data.visits.filter(v => {
      const st = v.status ?? (v.cancelled ? 'cancelled' : 'claimed');
      if (filter !== 'all' && st !== filter) return false;
      if (!q) return true;
      const hay = [
        v.visit_code || visitCode(v.id),
        v.room,
        v.public_address,
        v.real_address,
        v.customer,
        v.phone,
        v.ctv_name,
        v.ctv_code,
        v.saler_name,
        v.saler_code,
        v.cancelled_reason,
      ].filter(Boolean).join(' ').toLowerCase();
      return hay.includes(q);
    });
  }, [data.visits, filter, query]);

  return (
    <main className={s.page}>
      <header className={s.head}>
        <div>
          <small>HATI LIVING · LỊCH DẪN KHÁCH</small>
          <h1>{admin ? 'Quản lý Ticket & Lịch dẫn phòng' : saler ? 'Ticket báo dẫn & Lịch dẫn' : 'Lịch báo dẫn của tôi'}</h1>
          <p>{data.name} · {data.code}</p>
        </div>
        <div className={s.headActions}>
          {admin && (
            <Link href="/admin/telegram" className={s.btnOutline}>
              <Bot size={15} /> Cấu hình Bot Telegram
            </Link>
          )}
          <button type="button" className={s.btnOutline} disabled={busy} onClick={() => void refresh()}>
            <RefreshCw size={14} /> Làm mới
          </button>
        </div>
      </header>

      {(saler || admin) && <TelegramConnectCard variant="compact" />}

      {info && <p className={s.notice} role="status" ref={message}>{info}</p>}
      {!info && <p ref={message} style={{ margin: 0 }} />}

      <section className={s.stats} aria-label="Thống kê lịch dẫn">
        {[
          ['pending_claim', 'Còn trống · Chờ nhận', data.stats?.pending_claim ?? counts.pending_claim],
          ['claimed', 'Đang nhận dẫn', data.stats?.claimed ?? counts.claimed],
          ['closed', 'Chốt thành công', data.stats?.closed ?? counts.closed],
          ['cancelled', 'Lịch bị hủy', data.stats?.cancelled ?? counts.cancelled],
        ].map(([k, lbl, val]) => (
          <button
            key={String(k)}
            type="button"
            className={`${s.statCard} ${filter === k ? s.statActive : ''}`}
            onClick={() => setFilter(f => (f === k ? 'all' : String(k)))}
          >
            <small>{lbl}</small>
            <strong>{val}</strong>
          </button>
        ))}
      </section>

      {adding && (
        <form
          className={s.formCard}
          onSubmit={e => {
            e.preventDefault(); const f = new FormData(e.currentTarget);
            const problem = checkVisit(String(f.get('starts')), String(f.get('customer')), String(f.get('phone')));
            if (problem) { tell(problem); message.current?.scrollIntoView({ block: 'center' }); return; }
            void save('create', {
              room,
              starts: f.get('starts') + ':00+07:00',
              customer: f.get('customer'),
              phone: f.get('phone'),
              note: f.get('note'),
              claim_self: saler ? f.get('claim_self') === 'on' : false,
            });
          }}
        >
          <div>
            <h2>Báo dẫn khách · {label}</h2>
            <p>
              {saler
                ? 'Chọn tự nhận dẫn luôn hoặc bỏ chọn để gửi đơn lên thông báo ở trạng thái Còn trống cho đội ngũ Saler nhận.'
                : 'Sau khi lưu, đơn báo dẫn sẽ ở trạng thái Còn trống · Chờ Saler nhận và phát thông báo với địa chỉ public.'}
            </p>
          </div>
          <div className={s.formGrid}>
            <label>Thời gian hẹn (giờ Việt Nam) *<input name="starts" type="datetime-local" required /></label>
            <label>Tên khách hàng *<input name="customer" autoComplete="off" maxLength={120} required /></label>
            <label>Số điện thoại khách *<input name="phone" type="tel" inputMode="tel" autoComplete="off" placeholder="0912345678 hoặc +44 7911 123456" maxLength={24} required /></label>
            <label className={s.formFull}>Ghi chú thêm<textarea name="note" rows={2} maxLength={500} /></label>
            {saler && (
              <label className={s.formFull} style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                <input type="checkbox" name="claim_self" defaultChecked style={{ width: 17, height: 17 }} />
                Tôi trực tiếp nhận dẫn lịch này luôn (bỏ chọn nếu muốn đăng trống lên thông báo chung)
              </label>
            )}
          </div>
          <div className={s.formActions}>
            <button type="submit" className={s.btnPrimary} disabled={busy}>Lưu lịch dẫn</button>
            <button type="button" className={s.btnOutline} disabled={busy} onClick={() => add(false)}>Đóng</button>
          </div>
        </form>
      )}

      <section className={s.toolbar} aria-label="Tìm kiếm và lọc ticket">
        <div className={s.searchWrap}>
          <Search size={16} aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Tìm mã ticket, tên/mã phòng, địa chỉ, tên hoặc SĐT khách, CTV, Saler, lý do hủy…"
            aria-label="Tìm kiếm ticket lịch dẫn"
          />
          {query && (
            <button type="button" aria-label="Xóa tìm kiếm" onClick={() => setQuery('')} style={{ background: 'none', border: 0, cursor: 'pointer', padding: 4 }}>
              <X size={15} />
            </button>
          )}
        </div>
        <div className={s.tabs} role="tablist" aria-label="Trạng thái lịch dẫn">
          {[
            ['all', 'Tất cả'],
            ['pending_claim', 'Còn trống'],
            ['claimed', 'Đang dẫn'],
            ['visited_no_deal', 'Chưa chốt'],
            ['closed', 'Chốt thành công'],
            ['cancelled', 'Đã hủy'],
          ].map(([k, lbl]) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={filter === k}
              className={`${s.tab} ${filter === k ? s.tabActive : ''}`}
              onClick={() => setFilter(k)}
            >
              {lbl} ({counts[k] ?? 0})
            </button>
          ))}
        </div>
      </section>

      <section className={s.tableCard} aria-label="Bảng danh sách ticket lịch dẫn phòng">
        {!listRows.length ? (
          <div className={s.empty}>Chưa có ticket lịch dẫn nào phù hợp bộ lọc hiện tại.</div>
        ) : (
          <div className={s.tableWrap}>
            <table className={s.table}>
              <thead>
                <tr>
                  <th>Ticket &amp; Nguồn</th>
                  <th>Phòng &amp; Địa chỉ</th>
                  <th>Thời gian hẹn</th>
                  <th>Khách hàng</th>
                  <th>Người đảm nhiệm</th>
                  <th>Trạng thái</th>
                  <th>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {listRows.map(v => {
                  const st = v.status ?? (v.cancelled ? 'cancelled' : 'claimed');
                  const dt = formatVnDate(v.starts);
                  const badgeClass = s[`st_${st}` as keyof typeof s] || s.st_claimed;
                  const rowClasses = [
                    st === 'pending_claim' ? s.rowPending : '',
                    ticket === v.id ? s.rowHighlight : '',
                  ].filter(Boolean).join(' ');

                  return (
                    <tr key={v.id} id={'ticket-' + v.id} tabIndex={-1} className={rowClasses || undefined}>
                      <td>
                        <span className={s.codePill}>{v.visit_code || visitCode(v.id)}</span>
                        <span className={s.subLine}>
                          {v.visit_source === 'ctv_referral' ? `CTV: ${v.ctv_name || v.owner}` : 'Saler trực tiếp'}
                        </span>
                        <span className={s.subLine}>{deliveryLabel[v.delivery] ?? v.delivery}</span>
                      </td>

                      <td>
                        <span className={s.roomTitle}>{v.room}</span>
                        {v.real_address ? (
                          <span className={s.subLine} style={{ color: '#15803d', fontWeight: 600 }}>
                            Thực tế: {v.real_address}
                          </span>
                        ) : v.public_address ? (
                          <span className={s.subLine}>Public: {v.public_address}</span>
                        ) : null}
                      </td>

                      <td style={{ whiteSpace: 'nowrap' }}>
                        <strong>{dt.date}</strong>
                        <span className={s.subLine}>{dt.time} (VN)</span>
                      </td>

                      <td>
                        <strong>{v.customer || '—'}</strong>
                        {v.phone && (
                          <div>
                            {v.phone.includes('*') ? (
                              <span className={s.subLine}>{v.phone} (Nhận đơn để xem)</span>
                            ) : (
                              <a href={'tel:' + v.phone} className={s.phoneLink}>
                                <Phone size={12} /> {v.phone}
                              </a>
                            )}
                          </div>
                        )}
                        {v.note && <span className={s.subLine}>Ghi chú: {v.note}</span>}
                      </td>

                      <td>
                        {v.saler_name ? (
                          <>
                            <strong>{v.saler_name}</strong>
                            {v.saler_code && <span className={s.subLine}>{v.saler_code}</span>}
                          </>
                        ) : (
                          <span className={`${s.badge} ${s.st_pending_claim}`}>Còn trống</span>
                        )}

                        {admin && !['closed', 'cancelled'].includes(st) && (
                          <form
                            className={s.reassignRow}
                            onSubmit={e => {
                              e.preventDefault();
                              const sid = String(new FormData(e.currentTarget).get('saler_id') || '');
                              if (sid) void save('reassign', { id: v.id, saler_id: sid });
                            }}
                          >
                            <select name="saler_id" defaultValue={v.saler_id ?? ''} required aria-label="Điều phối Saler">
                              <option value="" disabled>Giao Saler…</option>
                              {sellers.map(x => <option key={x.id} value={x.id}>{x.name} ({x.code})</option>)}
                            </select>
                            <button type="submit" className={s.btnSmall} disabled={busy}>Giao</button>
                          </form>
                        )}
                      </td>

                      <td>
                        <span className={`${s.badge} ${badgeClass}`}>{visitStatusLabel[st] ?? st}</span>
                        {v.outcome_note && <span className={s.subLine}>{v.outcome_note}</span>}
                        {st === 'cancelled' && (
                          <span className={s.subLine} style={{ color: '#991b1b' }}>
                            {v.cancelled_by_name ? `Hủy bởi ${v.cancelled_by_name} · ` : ''}
                            {v.cancelled_reason ? `Lý do: ${v.cancelled_reason}` : 'Không có lý do'}
                          </span>
                        )}
                      </td>

                      <td>
                        <div className={s.actionCol}>
                          {(saler || admin) && st === 'pending_claim' && (
                            <button type="button" className={s.btnPrimary} disabled={busy} onClick={() => void save('claim', { id: v.id })}>
                              <Check size={14} /> Nhận dẫn
                            </button>
                          )}

                          {(saler || admin) && st === 'claimed' && (
                            <>
                              <Link href={`/finance/deposit?visit=${v.id}`} className={s.btnNavy}>
                                Chốt &amp; Báo cọc →
                              </Link>
                              <button
                                type="button"
                                className={s.btnOutline}
                                disabled={busy}
                                onClick={() => { setOutcomeId(v.id); setOutcomeNote(''); setCancelId(null); }}
                              >
                                Chưa chốt
                              </button>
                            </>
                          )}

                          {st === 'closed' && v.deposit_id && (
                            <Link href={`/finance/deposit?id=${encodeURIComponent(v.deposit_id)}`} className={s.btnOutline}>
                              Xem phiếu cọc →
                            </Link>
                          )}

                          {(admin || v.mine) && !['closed', 'cancelled'].includes(st) && (
                            <button
                              type="button"
                              className={s.btnDanger}
                              disabled={busy || adding}
                              onClick={() => { setCancelId(v.id); setCancelReason(''); setOutcomeId(null); }}
                            >
                              Hủy lịch
                            </button>
                          )}

                          {admin && st === 'cancelled' && (
                            <>
                              <button
                                type="button"
                                className={s.btnPrimary}
                                disabled={busy}
                                onClick={() => void save('renew', { id: v.id })}
                              >
                                <RotateCcw size={13} /> Renew thông báo
                              </button>
                              <button
                                type="button"
                                className={s.btnDanger}
                                disabled={busy}
                                onClick={() => { if (confirm(`Xóa vĩnh viễn lịch dẫn ${v.visit_code || ''}?`)) void save('delete', { id: v.id }); }}
                              >
                                <Trash2 size={13} /> Xóa
                              </button>
                            </>
                          )}

                          {outcomeId === v.id && (
                            <div className={s.outcomeBox}>
                              <textarea
                                rows={2}
                                required
                                placeholder="Nhập lý do khách chưa chốt (bắt buộc cho Admin quản lý)…"
                                value={outcomeNote}
                                onChange={e => setOutcomeNote(e.target.value)}
                                maxLength={1000}
                              />
                              <div style={{ display: 'flex', gap: 6 }}>
                                <button type="button" className={s.btnPrimary} disabled={busy || !outcomeNote.trim()} onClick={() => void save('outcome', { id: v.id, note: outcomeNote.trim() })}>
                                  Lưu lý do
                                </button>
                                <button type="button" className={s.btnOutline} onClick={() => setOutcomeId(null)}>
                                  Đóng
                                </button>
                              </div>
                            </div>
                          )}

                          {cancelId === v.id && (
                            <div className={s.outcomeBox}>
                              <textarea
                                rows={2}
                                required
                                placeholder="Nhập lý do hủy lịch dẫn (bắt buộc)…"
                                value={cancelReason}
                                onChange={e => setCancelReason(e.target.value)}
                                maxLength={500}
                              />
                              <div style={{ display: 'flex', gap: 6 }}>
                                <button
                                  type="button"
                                  className={s.btnDanger}
                                  disabled={busy || !cancelReason.trim()}
                                  onClick={() => void save('cancel', { id: v.id, note: cancelReason.trim() })}
                                >
                                  Xác nhận hủy
                                </button>
                                <button type="button" className={s.btnOutline} onClick={() => setCancelId(null)}>
                                  Đóng
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}

'use client';
import { useCallback, useEffect, useState } from 'react';
import { financeError, monthLabel, todayVN, vnd } from '@/lib/hati-finance.mjs';
import { Badge, Notice, useFinance } from './parts';
import type { FinanceOptions } from './page';
import s from './finance.module.css';

type PeriodRow = { id: string; month: string; status: string; locked_at: string | null };
type Line = {
  user_id: string; user_code: string; name: string; role: string;
  level_code: string; level_name: string;
  successful_visits: number; closed_deals: number; revenue: number;
  pct: number; commission: number; adjust: number; payable: number; paid: number;
};
type PeriodDetail = { id: string; month: string; status: 'open' | 'reconciling' | 'locked'; locked_at: string | null; lines: Line[] };

export default function Payroll({ month, opts, onChange }: { month: string; opts: FinanceOptions; onChange: () => Promise<void> | void }) {
  const { call } = useFinance();
  const [list, setList] = useState<PeriodRow[] | null>(null);
  const [sel, setSel] = useState<string | null>(null);
  const [detail, setDetail] = useState<PeriodDetail | null>(null);
  const [adj, setAdj] = useState({ user_id: '', kind: 'bonus', amount: '', reason: '' });
  const [pay, setPay] = useState<{ line: Line; amount: string; paid_on: string; reference_code: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const loadList = useCallback(async () => {
    try { setList(await call<PeriodRow[]>('period_list')); } catch (e) { setError(financeError(e)); }
  }, [call]);
  const loadDetail = useCallback(async (id: string) => {
    try { setDetail(await call<PeriodDetail>('period_detail', { id })); } catch (e) { setError(financeError(e)); }
  }, [call]);

  useEffect(() => { void loadList(); }, [loadList]);
  useEffect(() => { if (sel) void loadDetail(sel); else setDetail(null); }, [sel, loadDetail]);
  useEffect(() => { if (list && !sel) { const cur = list.find(x => x.month.startsWith(month)); if (cur) setSel(cur.id); } }, [list, month, sel]);

  async function openMonth() {
    setBusy(true); setError(''); setSuccess('');
    try {
      const r = await call<{ id: string; existing: boolean }>('period_open', { month: `${month}-01` });
      setSuccess(r.existing ? 'Kỳ lương tháng này đã tồn tại.' : `Đã mở kỳ lương ${monthLabel(`${month}-01`)}.`);
      await loadList(); setSel(r.id);
    } catch (e) { setError(financeError(e)); }
    setBusy(false);
  }

  async function lockPeriod() {
    if (!detail || !window.confirm('Khóa kỳ lương? Số liệu sẽ được chụp bất biến vào payroll_snapshots.')) return;
    setBusy(true); setError(''); setSuccess('');
    try {
      await call('period_lock', { id: detail.id });
      setSuccess('Đã khóa kỳ lương và lưu snapshot kết sổ.');
      await Promise.all([loadList(), loadDetail(detail.id), onChange()]);
    } catch (e) { setError(financeError(e)); }
    setBusy(false);
  }

  async function addAdjust() {
    if (!detail || !adj.user_id || !adj.amount || !adj.reason.trim()) return;
    setBusy(true); setError(''); setSuccess('');
    try {
      await call('adjust_add', { period_id: detail.id, user_id: adj.user_id, kind: adj.kind, amount: Number(adj.amount), reason: adj.reason.trim() });
      setAdj({ user_id: '', kind: 'bonus', amount: '', reason: '' });
      setSuccess('Đã ghi nhận thưởng/khấu trừ.');
      await loadDetail(detail.id);
    } catch (e) { setError(financeError(e)); }
    setBusy(false);
  }

  async function recordPay() {
    if (!detail || !pay || !pay.amount) return;
    setBusy(true); setError(''); setSuccess('');
    try {
      await call('payroll_pay', { period_id: detail.id, user_id: pay.line.user_id, amount: Number(pay.amount), paid_on: pay.paid_on, method: 'bank', reference_code: pay.reference_code });
      setPay(null);
      setSuccess('Đã ghi nhận thanh toán lương.');
      await loadDetail(detail.id);
    } catch (e) { setError(financeError(e)); }
    setBusy(false);
  }

  const allPeople = [...opts.staff.filter(x => x.role === 'saler'), ...opts.ctv];
  const hasMonth = list?.some(x => x.month.startsWith(month));

  return <>
    <p className={s.banner}>Khi kỳ lương đang mở, số liệu được tính động từ các lượt dẫn thành công, giao dịch đã duyệt và cấp bậc hiện hành. Khi bấm <b>Khóa kỳ</b>, hệ thống chụp snapshot bất biến.</p>
    <Notice error={error} success={success} />

    <section className={s.card}>
      <h2>Danh sách kỳ lương</h2>
      {list && !hasMonth && <button type="button" className={s.primary} disabled={busy} onClick={() => void openMonth()}>Mở kỳ {monthLabel(`${month}-01`)}</button>}
      <div className={s.row} style={{ marginTop: 10 }}>
        {(list ?? []).map(r => (
          <button key={r.id} type="button" className={sel === r.id ? s.primary : s.btn} onClick={() => setSel(r.id)}>
            {monthLabel(r.month)} ({r.status === 'locked' ? 'Đã khóa' : 'Đang mở'})
          </button>
        ))}
      </div>
    </section>

    {detail && <section className={s.card}>
      <div className={s.row} style={{ justifyContent: 'space-between' }}>
        <h2>Bảng lương {monthLabel(detail.month)}</h2>
        <Badge status={detail.status} label={detail.status === 'locked' ? 'Đã khóa sổ' : 'Đang mở (tính động)'} />
      </div>
      <div className={s.tableWrap}><table className={s.table}>
        <thead><tr><th>Nhân sự</th><th>Vai trò &amp; Level</th><th className={s.num}>Dẫn TC</th><th className={s.num}>Chốt</th><th className={s.num}>Doanh thu thuần</th><th className={s.num}>% Áp dụng</th><th className={s.num}>Hoa hồng</th><th className={s.num}>Điều chỉnh</th><th className={s.num}>Phải trả</th><th className={s.num}>Đã chi</th><th></th></tr></thead>
        <tbody>{detail.lines.map(l => (
          <tr key={l.user_id}>
            <td><b>{l.name}</b><br /><small className={s.muted}>{l.user_code}</small></td>
            <td>{l.role.toUpperCase()} · {l.level_name}</td>
            <td className={s.num}>{l.successful_visits}</td>
            <td className={s.num}>{l.closed_deals}</td>
            <td className={s.num}>{vnd(l.revenue)}</td>
            <td className={s.num}>{l.pct}%</td>
            <td className={s.num}>{vnd(l.commission)}</td>
            <td className={s.num}>{vnd(l.adjust)}</td>
            <td className={s.num}><b>{vnd(l.payable)}</b></td>
            <td className={s.num}>{vnd(l.paid)}</td>
            <td><button type="button" className={s.btn} onClick={() => setPay({ line: l, amount: String(Math.max(0, l.payable - l.paid)), paid_on: todayVN(), reference_code: '' })}>Chi trả</button></td>
          </tr>
        ))}</tbody>
      </table></div>

      {detail.status !== 'locked' && <div className={s.row} style={{ marginTop: 12 }}>
        <button type="button" className={s.btn} disabled={busy} onClick={() => void loadDetail(detail.id)}>Tính lại</button>
        <button type="button" className={s.primary} disabled={busy} onClick={() => void lockPeriod()}>Kết sổ &amp; Khóa kỳ</button>
      </div>}

      {detail.status !== 'locked' && <div className={s.card} style={{ marginTop: 14 }}>
        <h3>Thưởng / Khấu trừ thủ công</h3>
        <div className={s.grid2}>
          <label className={s.field}>Nhân sự<select value={adj.user_id} onChange={e => setAdj({ ...adj, user_id: e.target.value })}><option value="">Chọn</option>{allPeople.map(p => <option key={p.id} value={p.id}>{p.name} ({p.code})</option>)}</select></label>
          <label className={s.field}>Loại<select value={adj.kind} onChange={e => setAdj({ ...adj, kind: e.target.value })}><option value="bonus">Thưởng (+)</option><option value="deduction">Khấu trừ (-)</option></select></label>
          <label className={s.field}>Số tiền (VND)<input inputMode="numeric" value={adj.amount} onChange={e => setAdj({ ...adj, amount: e.target.value })} /></label>
          <label className={s.field}>Lý do<input value={adj.reason} onChange={e => setAdj({ ...adj, reason: e.target.value })} /></label>
        </div>
        <button type="button" className={s.btn} style={{ marginTop: 8 }} disabled={busy} onClick={() => void addAdjust()}>Lưu điều chỉnh</button>
      </div>}

      {pay && <div className={s.card} style={{ marginTop: 14 }}>
        <h3>Ghi nhận chi trả cho {pay.line.name}</h3>
        <div className={s.grid2}>
          <label className={s.field}>Số tiền<input inputMode="numeric" value={pay.amount} onChange={e => setPay({ ...pay, amount: e.target.value })} /></label>
          <label className={s.field}>Ngày chi<input type="date" value={pay.paid_on} onChange={e => setPay({ ...pay, paid_on: e.target.value })} /></label>
          <label className={s.field}>Mã chứng từ<input value={pay.reference_code} onChange={e => setPay({ ...pay, reference_code: e.target.value })} /></label>
        </div>
        <div className={s.row} style={{ marginTop: 8 }}>
          <button type="button" className={s.primary} disabled={busy} onClick={() => void recordPay()}>Xác nhận đã chi</button>
          <button type="button" className={s.btn} onClick={() => setPay(null)}>Đóng</button>
        </div>
      </div>}
    </section>}
  </>;
}

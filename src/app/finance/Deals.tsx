'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { DEAL_STATUS, dayLabel, financeError, vnd } from '@/lib/hati-finance.mjs';
import { Badge, Notice, useFinance } from './parts';
import s from './finance.module.css';

type Row = {
  id: string; code: string; status: string; deal_date: string | null; room_label: string;
  customer_name: string; customer_phone: string; rent: number; deposit: number; gross: number; net: number;
  payroll_eligible: boolean; admin_commission_override: number | null;
  saler: string | null; ctv: string | null; created_by: string | null;
};

export default function Deals({ month, onChange }: { month: string; onChange: () => Promise<void> | void }) {
  const { call } = useFinance();
  const [all, setAll] = useState(false);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const fetchRows = useCallback(async () => {
    setError('');
    try {
      const r = await call<{ rows: Row[] }>('list', { month: all ? null : `${month}-01` });
      setRows(r.rows);
    } catch (e) { setError(financeError(e)); }
  }, [call, all, month]);
  useEffect(() => { void fetchRows(); }, [fetchRows]);

  async function act(op: string, payload: Record<string, unknown>, msg: string) {
    setBusy(String(payload.id ?? op)); setError(''); setSuccess('');
    try {
      await call(op, payload);
      setSuccess(msg);
      await Promise.all([fetchRows(), onChange()]);
    } catch (e) { setError(financeError(e)); }
    setBusy('');
  }

  return <>
    <div className={s.toolbar}>
      <label className={s.check} style={{ flexDirection: 'row' }}>
        <input type="checkbox" checked={all} onChange={e => setAll(e.target.checked)} /> Xem mọi tháng
      </label>
      <button type="button" className={s.btn} onClick={() => void fetchRows()}>Làm mới</button>
    </div>
    <Notice error={error} success={success} />
    {rows === null ? <p className={s.muted}>Đang tải…</p> : rows.length === 0 ? <p className={s.empty}>Chưa có giao dịch đặt cọc.</p> :
      <div className={s.list}>{rows.map(r => (
        <div key={r.id} className={s.card} style={{ marginBottom: 10 }}>
          <div className={s.row} style={{ justifyContent: 'space-between' }}>
            <span><b>{r.code}</b> · {r.room_label}</span>
            <Badge status={r.status} label={DEAL_STATUS[r.status as keyof typeof DEAL_STATUS] ?? r.status} />
          </div>
          <p className={s.muted}>
            {dayLabel(r.deal_date)} · Khách: <b>{r.customer_name}</b> ({r.customer_phone}) ·
            Saler: <b>{r.saler ?? '—'}</b>{r.ctv ? ` · CTV: ${r.ctv}` : ''}
          </p>
          <p>
            Giá thuê: <b>{vnd(r.rent)}</b> · Cọc: <b>{vnd(r.deposit)}</b> · HH chủ nhà: <b>{vnd(r.gross)}</b> · Thuần: <b>{vnd(r.net)}</b>
          </p>
          <div className={s.row}>
            {r.status === 'submitted' && <>
              <button type="button" className={s.primary} disabled={!!busy}
                onClick={() => void act('approve', { id: r.id }, `Đã duyệt giao dịch ${r.code}.`)}>Duyệt cọc</button>
              <button type="button" className={s.danger} disabled={!!busy}
                onClick={() => void act('reject', { id: r.id, reason: 'Từ chối duyệt cọc' }, `Đã từ chối ${r.code}.`)}>Từ chối</button>
            </>}
            <label className={s.check} style={{ flexDirection: 'row' }}>
              <input type="checkbox" checked={r.payroll_eligible} disabled={!!busy}
                onChange={e => void act('configure_deal', { id: r.id, payroll_eligible: e.target.checked }, 'Đã cập nhật cấu hình tính lương cho deal.')} />
              Tính vào lương tháng
            </label>
            <Link className={s.btn} href={`/finance/deposit?id=${r.id}`}>Chi tiết</Link>
          </div>
        </div>
      ))}</div>}
  </>;
}

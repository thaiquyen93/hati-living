'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { DEAL_STATUS, dayLabel, financeError, vnd } from '@/lib/hati-finance.mjs';
import { Badge, Notice, Tiles, useFinance } from '@/app/finance/parts';
import s from '@/app/finance/finance.module.css';

type CtvDeal = { id: string; code: string; status: string; deal_date: string | null; room_label: string; customer_name: string; saler: string | null; net: number };
type CtvData = {
  deals: CtvDeal[];
  visits_summary: { total: number; closed: number; no_deal: number };
};

export default function PartnerFinancePage() {
  const { call } = useFinance();
  const [data, setData] = useState<CtvData | null>(null);
  const [error, setError] = useState('');
  const [denied, setDenied] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try { setData(await call<CtvData>('ctv')); }
    catch (e) { if ((e as { message?: string })?.message === 'forbidden') setDenied(true); else setError(financeError(e)); }
    setLoading(false);
  }, [call]);
  useEffect(() => { void load(); }, [load]);

  return <main className={s.shell}>
    <header className={s.header}>
      <div><p className={s.eyebrow}>HATI PARTNER</p><h1>Hoa hồng &amp; Kết quả dẫn khách CTV</h1></div>
      <button type="button" className={s.btn} onClick={() => void load()} disabled={loading}>{loading ? 'Đang tải…' : 'Làm mới'}</button>
    </header>
    <Notice error={error} />
    {denied && <section className={s.card}><h2>Không có quyền</h2><p>Trang này dành cho tài khoản cộng tác viên đang hoạt động.</p><Link className={s.btn} href="/">Về trang chủ</Link></section>}
    {loading && !data && !denied && <p className={s.muted} role="status">Đang tải…</p>}
    {data && <>
      <Tiles items={[
        { label: 'Tổng lượt báo dẫn', value: data.visits_summary.total },
        { label: 'Dẫn thành công (chốt)', value: data.visits_summary.closed },
        { label: 'Đã dẫn · chưa chốt', value: data.visits_summary.no_deal },
      ]} />
      <p className={s.muted}>Hoa hồng thực nhận của CTV được tính cuối tháng dựa trên cấp bậc (Level) của bạn và số phòng chốt thành công theo chính sách hiện hành.</p>

      <section className={s.card}>
        <h2>Giao dịch từ khách bạn giới thiệu</h2>
        {data.deals.length === 0 ? <p className={s.empty}>Chưa có giao dịch nào ghi nhận bạn là CTV.</p> :
          <div className={s.list}>{data.deals.map(d => (
            <div key={d.id} className={s.item}>
              <span><b>{d.code}</b> · {d.room_label}</span>
              <span><Badge status={d.status} label={DEAL_STATUS[d.status as keyof typeof DEAL_STATUS] ?? d.status} /></span>
              <span className={s.num}>{vnd(d.net)}</span>
              <span className={s.meta}><span>{dayLabel(d.deal_date)}</span><span>Khách: {d.customer_name}</span><span>Saler dẫn: {d.saler ?? '—'}</span></span>
            </div>
          ))}</div>}
      </section>
    </>}
  </main>;
}

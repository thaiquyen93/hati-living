'use client';
// HATI FINANCE — Trung tâm tài chính (3NF): Tổng quan doanh thu & số phòng, Giao dịch đặt cọc, Kỳ lương, Chính sách & Level.
import { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { financeError, monthOf } from '@/lib/hati-finance.mjs';
import { Notice, useFinance } from './parts';
import Overview from './Overview';
import Deals from './Deals';
import Payroll from './Payroll';
import PolicyTab from './PolicyTab';
import s from './finance.module.css';

export type FinanceLevel = { id: string; role: 'saler' | 'ctv'; code: string; name: string; sort_order: number };
export type FinanceOptions = {
  me: { id: string; role: 'admin' | 'saler' | 'ctv'; name: string; code: string };
  staff: { id: string; name: string; code: string; role: string }[];
  ctv: { id: string; name: string; code: string }[];
  levels: FinanceLevel[];
};
export type FinanceOverview = {
  month: string;
  rooms: { available: number; pending_approval: number; rented: number };
  actors: { ctv_active: number; saler_active: number };
  counts: { submitted: number; approved: number; cancelled: number };
  approved: { gross: number; support: number; net: number; deposit: number };
};

const TABS = [
  { key: 'overview', label: 'Tổng quan' },
  { key: 'deals', label: 'Đặt cọc & Giao dịch' },
  { key: 'payroll', label: 'Kết sổ & Tính lương' },
  { key: 'policy', label: 'Chính sách hoa hồng & Level' },
] as const;

function Center() {
  const params = useSearchParams();
  const router = useRouter();
  const path = usePathname();
  const { call } = useFinance();
  const [opts, setOpts] = useState<FinanceOptions | null>(null);
  const [denied, setDenied] = useState<'saler' | 'ctv' | 'other' | null>(null);
  const [month, setMonth] = useState(() => monthOf().slice(0, 7));
  const [overview, setOverview] = useState<FinanceOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    (async () => {
      try {
        const o = await call<FinanceOptions>('options');
        setOpts(o);
        if (o.me.role === 'saler') { setDenied('saler'); setLoading(false); }
        else if (o.me.role === 'ctv') { setDenied('ctv'); setLoading(false); }
      } catch (e) {
        if ((e as { message?: string })?.message === 'forbidden') setDenied('other'); else setError(financeError(e));
        setLoading(false);
      }
    })();
  }, [call]);

  const isAdmin = opts?.me.role === 'admin';
  const reload = useCallback(async () => {
    if (!isAdmin) return;
    setLoading(true); setError('');
    try { setOverview(await call<FinanceOverview>('overview', { month: `${month}-01` })); }
    catch (e) { setError(financeError(e)); }
    setLoading(false);
  }, [call, isAdmin, month]);
  useEffect(() => { void reload(); }, [reload]);

  const current = TABS.find(t => t.key === params.get('tab')) ?? TABS[0];
  const go = (key: string) => router.replace(`${path}?tab=${key}`, { scroll: false });

  if (denied) return <main className={s.shell}>
    <header className={s.header}><div><p className={s.eyebrow}>HATI FINANCE</p><h1>Trung tâm tài chính</h1></div></header>
    {denied === 'saler'
      ? <section className={s.card}><h2>Khu vực Saler</h2><p>Saler có thể khai báo đặt cọc cho khách đã chốt hoặc xem lịch dẫn của mình.</p>
          <div className={s.row}><Link className={s.primary} href="/finance/deposit">+ Khai báo đặt cọc</Link><Link className={s.btn} href="/visits">Lịch dẫn phòng</Link></div></section>
      : denied === 'ctv'
      ? <section className={s.card}><h2>Tài chính CTV</h2><p>Cộng tác viên xem lịch sử dẫn khách và hoa hồng của mình tại mục Tài chính CTV.</p>
          <div className={s.row}><Link className={s.primary} href="/partner/finance">Mở Tài chính CTV</Link><Link className={s.btn} href="/partner">Kho phòng</Link></div></section>
      : <section className={s.card}><h2>Không có quyền</h2><Link className={s.btn} href="/">Về trang chủ</Link></section>}
  </main>;

  return <main className={s.shell}>
    <header className={s.header}>
      <div><p className={s.eyebrow}>HATI FINANCE</p><h1>Trung tâm tài chính &amp; Kết sổ</h1></div>
      {isAdmin && <Link className={s.accent} href="/finance/deposit">+ Khai báo cọc</Link>}
    </header>
    <Notice error={error} />
    {!opts && loading && <p className={s.muted} role="status">Đang tải…</p>}
    {isAdmin && <>
      <div className={s.toolbar}>
        <label>Tháng<input type="month" value={month} max={monthOf().slice(0, 7)} onChange={e => e.target.value && setMonth(e.target.value)} /></label>
        <button type="button" className={s.btn} onClick={() => void reload()} disabled={loading}>{loading ? 'Đang tải…' : 'Làm mới'}</button>
      </div>
      <nav className={s.tabs} role="tablist" aria-label="Mục tài chính">
        {TABS.map(t => <button key={t.key} type="button" role="tab" aria-selected={current.key === t.key} onClick={() => go(t.key)}>{t.label}</button>)}
      </nav>
      {current.key === 'overview' && (overview ? <Overview data={overview} /> : !error && <p className={s.muted}>Đang tải…</p>)}
      {current.key === 'deals' && <Deals month={month} onChange={reload} />}
      {current.key === 'payroll' && <Payroll month={month} opts={opts!} onChange={reload} />}
      {current.key === 'policy' && <PolicyTab opts={opts!} onChange={reload} />}
    </>}
  </main>;
}

export default function FinancePage() {
  return <Suspense fallback={<main className={s.shell}><p className={s.muted}>Đang tải…</p></main>}><Center /></Suspense>;
}

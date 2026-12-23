'use client';
import { useCallback, useEffect, useState } from 'react';
import { dayLabel, financeError, vnd } from '@/lib/hati-finance.mjs';
import { Badge, Notice, useFinance } from './parts';
import type { FinanceOptions } from './page';
import s from './finance.module.css';

type Rule = {
  id: string; level_id: string; level_code: string; level_name: string; role: string;
  min_closed_deals: number; max_closed_deals: number | null; commission_pct: number; per_deal_bonus: number;
};
type PolicyVersion = {
  id: string; version_no: number; name: string; effective_from: string; effective_to: string | null;
  status: 'draft' | 'active' | 'retired'; note: string | null; rules: Rule[];
};

export default function PolicyTab({ opts, onChange }: { opts: FinanceOptions; onChange: () => Promise<void> | void }) {
  const { call } = useFinance();
  const [versions, setVersions] = useState<PolicyVersion[]>([]);
  const [name, setName] = useState('');
  const [effectiveFrom, setEffectiveFrom] = useState(new Date().toISOString().slice(0, 10));
  const [rules, setRules] = useState<{ level_id: string; min_closed_deals: string; max_closed_deals: string; commission_pct: string; per_deal_bonus: string }[]>(
    () => opts.levels.map(l => ({ level_id: l.id, min_closed_deals: '0', max_closed_deals: '', commission_pct: l.role === 'saler' ? '45' : '25', per_deal_bonus: '0' }))
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const load = useCallback(async () => {
    try { setVersions(await call<PolicyVersion[]>('policy_list')); } catch (e) { setError(financeError(e)); }
  }, [call]);
  useEffect(() => { void load(); }, [load]);

  async function createVersion() {
    if (!name.trim()) return;
    setBusy(true); setError(''); setSuccess('');
    try {
      await call('policy_create_version', { name: name.trim(), effective_from: effectiveFrom, rules });
      setName('');
      setSuccess('Đã tạo phiên bản chính sách mới (Nháp). Hãy kiểm tra rồi kích hoạt.');
      await load();
    } catch (e) { setError(financeError(e)); }
    setBusy(false);
  }

  async function activate(id: string) {
    setBusy(true); setError(''); setSuccess('');
    try {
      await call('policy_activate', { id });
      setSuccess('Đã kích hoạt phiên bản chính sách mới. Phiên bản cũ được lưu trữ lịch sử bất biến.');
      await Promise.all([load(), onChange()]);
    } catch (e) { setError(financeError(e)); }
    setBusy(false);
  }

  return <>
    <Notice error={error} success={success} />
    <section className={s.card}>
      <h2>Lịch sử phiên bản chính sách hoa hồng (bất biến)</h2>
      <p className={s.muted}>Thay đổi tỷ lệ hoa hồng luôn tạo phiên bản mới, không ghi đè lịch sử cũ.</p>
      {versions.map(v => (
        <article key={v.id} className={s.card} style={{ marginBottom: 12 }}>
          <div className={s.row} style={{ justifyContent: 'space-between' }}>
            <span><b>v{v.version_no} · {v.name}</b> ({dayLabel(v.effective_from)}{v.effective_to ? ` → ${dayLabel(v.effective_to)}` : ' → hiện tại'})</span>
            <Badge status={v.status} label={v.status === 'active' ? 'Đang áp dụng' : v.status === 'draft' ? 'Nháp' : 'Đã lưu trữ'} />
          </div>
          <div className={s.tableWrap}><table className={s.table}>
            <thead><tr><th>Level</th><th>Số phòng chốt</th><th className={s.num}>% Hoa hồng</th><th className={s.num}>Thưởng/deal</th></tr></thead>
            <tbody>{v.rules.map(r => (
              <tr key={r.id}>
                <td>{r.role.toUpperCase()} · {r.level_name}</td>
                <td>{r.min_closed_deals} – {r.max_closed_deals ?? '∞'}</td>
                <td className={s.num}>{r.commission_pct}%</td>
                <td className={s.num}>{vnd(r.per_deal_bonus)}</td>
              </tr>
            ))}</tbody>
          </table></div>
          {v.status === 'draft' && <button type="button" className={s.primary} disabled={busy} onClick={() => void activate(v.id)}>Kích hoạt phiên bản này</button>}
        </article>
      ))}
    </section>

    <section className={s.card}>
      <h2>Tạo phiên bản chính sách mới</h2>
      <div className={s.grid2}>
        <label className={s.field}>Tên phiên bản<input value={name} onChange={e => setName(e.target.value)} placeholder="VD: Chính sách Quý 1/2027" /></label>
        <label className={s.field}>Hiệu lực từ ngày<input type="date" value={effectiveFrom} onChange={e => setEffectiveFrom(e.target.value)} /></label>
      </div>
      <div className={s.tableWrap} style={{ marginTop: 10 }}><table className={s.table}>
        <thead><tr><th>Level</th><th>Từ (phòng)</th><th>Đến (trống = ∞)</th><th>% Hoa hồng</th><th>Thưởng/deal (VND)</th></tr></thead>
        <tbody>{rules.map((r, i) => {
          const lvl = opts.levels.find(l => l.id === r.level_id);
          return <tr key={r.level_id + i}>
            <td>{lvl?.role.toUpperCase()} · {lvl?.name}</td>
            <td><input style={{ width: 70 }} type="number" min={0} value={r.min_closed_deals} onChange={e => setRules(rs => rs.map((x, k) => k === i ? { ...x, min_closed_deals: e.target.value } : x))} /></td>
            <td><input style={{ width: 70 }} type="number" min={0} value={r.max_closed_deals} onChange={e => setRules(rs => rs.map((x, k) => k === i ? { ...x, max_closed_deals: e.target.value } : x))} /></td>
            <td><input style={{ width: 80 }} type="number" min={0} max={100} step="0.01" value={r.commission_pct} onChange={e => setRules(rs => rs.map((x, k) => k === i ? { ...x, commission_pct: e.target.value } : x))} /></td>
            <td><input style={{ width: 110 }} type="number" min={0} value={r.per_deal_bonus} onChange={e => setRules(rs => rs.map((x, k) => k === i ? { ...x, per_deal_bonus: e.target.value } : x))} /></td>
          </tr>;
        })}</tbody>
      </table></div>
      <button type="button" className={s.primary} style={{ marginTop: 10 }} disabled={busy || !name.trim()} onClick={() => void createVersion()}>Lưu bản nháp chính sách</button>
    </section>
  </>;
}

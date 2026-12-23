'use client';
import { useCallback, type ReactNode } from 'react';
import { apiFetch } from '@/lib/api-client';
import { DEAL_STATUS, PERIOD_STATUS } from '@/lib/hati-finance.mjs';
import s from './finance.module.css';

async function dispatchFinanceOp<T>(op: string, data: Record<string, unknown> = {}): Promise<T> {
  switch (op) {
    case 'options':
      return apiFetch<T>('/api/v1/finance/options');
    case 'overview': {
      const m = data.month ? `?month=${encodeURIComponent(String(data.month))}` : '';
      return apiFetch<T>(`/api/v1/finance/overview${m}`);
    }
    case 'list': {
      const m = data.month ? `?month=${encodeURIComponent(String(data.month))}` : '';
      return apiFetch<T>(`/api/v1/finance/deposits${m}`);
    }
    case 'detail':
      return apiFetch<T>(`/api/v1/finance/deposits/${encodeURIComponent(String(data.id))}`);
    case 'save':
      return apiFetch<T>('/api/v1/finance/deposits', { method: 'POST', body: JSON.stringify(data) });
    case 'approve':
    case 'reject':
    case 'cancel':
    case 'configure_deal':
      return apiFetch<T>(`/api/v1/finance/deposits/${encodeURIComponent(String(data.id))}/decide`, {
        method: 'POST',
        body: JSON.stringify({ ...data, action: op }),
      });
    case 'policy_list':
      return apiFetch<T>('/api/v1/finance/policies');
    case 'policy_create_version':
      return apiFetch<T>('/api/v1/finance/policies', { method: 'POST', body: JSON.stringify(data) });
    case 'policy_activate':
      return apiFetch<T>(`/api/v1/finance/policies/${encodeURIComponent(String(data.id))}/activate`, { method: 'POST' });
    case 'period_list':
      return apiFetch<T>('/api/v1/finance/payroll/periods');
    case 'period_open':
      return apiFetch<T>('/api/v1/finance/payroll/periods', { method: 'POST', body: JSON.stringify(data) });
    case 'period_detail':
      return apiFetch<T>(`/api/v1/finance/payroll/periods/${encodeURIComponent(String(data.id))}`);
    case 'period_lock':
      return apiFetch<T>(`/api/v1/finance/payroll/periods/${encodeURIComponent(String(data.id))}/lock`, { method: 'POST' });
    case 'adjust_add':
      return apiFetch<T>(`/api/v1/finance/payroll/periods/${encodeURIComponent(String(data.period_id))}/adjustments`, {
        method: 'POST',
        body: JSON.stringify(data),
      });
    case 'payroll_pay':
      return apiFetch<T>(`/api/v1/finance/payroll/periods/${encodeURIComponent(String(data.period_id))}/payments`, {
        method: 'POST',
        body: JSON.stringify(data),
      });
    case 'ctv': {
      const [depRes, visRes] = await Promise.all([
        apiFetch<{ rows: unknown[] }>('/api/v1/finance/deposits'),
        apiFetch<{ stats?: { closed?: number; no_deal?: number }; total?: number }>('/api/v1/visits'),
      ]);
      return {
        deals: depRes?.rows ?? [],
        visits_summary: {
          total: visRes?.total ?? 0,
          closed: visRes?.stats?.closed ?? 0,
          no_deal: visRes?.stats?.no_deal ?? 0,
        },
      } as T;
    }
    default:
      throw new Error(`Unsupported finance op: ${op}`);
  }
}

export function useFinance() {
  const call = useCallback(async <T,>(op: string, data: Record<string, unknown> = {}): Promise<T> => {
    return dispatchFinanceOp<T>(op, data);
  }, []);
  return { call };
}

export function Badge({ status, label }: { status: string; label?: string }) {
  const text = label ?? (DEAL_STATUS as Record<string, string>)[status] ?? (PERIOD_STATUS as Record<string, string>)[status]
    ?? (status === 'computed' ? 'Đã xác định' : status === 'pending' ? 'Chưa xác định' : status);
  return <span className={`${s.badge} ${s['b_' + status] ?? ''}`}>{text}</span>;
}

export function Notice({ error, success }: { error?: string; success?: string }) {
  return <>{error ? <p role="alert" className={s.error}>{error}</p> : null}{success ? <p role="status" className={s.success}>{success}</p> : null}</>;
}

export function Tiles({ items }: { items: { label: string; value: ReactNode; note?: string }[] }) {
  return <div className={s.tiles}>{items.map(t => <div className={s.tile} key={t.label}><small>{t.label}</small><strong>{t.value}</strong>{t.note ? <em>{t.note}</em> : null}</div>)}</div>;
}

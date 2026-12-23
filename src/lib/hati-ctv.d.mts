export function ctvError(error: unknown): string;
export const CTV_STATUS: Readonly<Record<'active' | 'new' | 'locked', { label: string; tone: 'ok' | 'wait' | 'off' }>>;
export const PROPOSAL_STATUS: Readonly<Record<'pending' | 'approved' | 'rejected' | 'withdrawn', string>>;
export const DELIVERY: Readonly<Record<string, string>>;
export function visitState(v: { cancelled: boolean; starts: string }, nowMs: number): { key: 'cancelled' | 'upcoming' | 'done'; label: string };
export function ctvSummary(partners: { status: string; month: number }[] | null | undefined): { total: number; active: number; month: number };
export function matchCtv(p: { name: string; code: string | null }, query: string): boolean;
export function proposalPayload(form: { full_name?: string; email?: string; phone?: string; note?: string }):
  { data: { full_name: string; email: string; phone?: string; note?: string }; error?: undefined } | { error: string; data?: undefined };

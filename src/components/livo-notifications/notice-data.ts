export type Notice = { event_key: string; category: string; title: string; body: string; event_at: string; priority: 'high' | 'normal'; route: string; read_at: string | null };

// Snapshot-local only; no data persistence or additional reads.
export function uniqueNotices(items: readonly Notice[]) {
  return Array.from(new Map(items.map(n=>[n.event_key,n])).values());
}
export function normalizeSearch(value: string) {
  return value.toLocaleLowerCase('vi-VN').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d').trim();
}
export function sortNotices(items: readonly Notice[], priorityFirst: boolean) {
  const result = [...items];
  return priorityFirst ? result.sort((a,b)=>Number(b.priority==='high'&&!b.read_at)-Number(a.priority==='high'&&!a.read_at)||Number(!b.read_at)-Number(!a.read_at)||(Date.parse(b.event_at)||0)-(Date.parse(a.event_at)||0)) : result;
}
export function filterNotices(items: readonly Notice[], category: string, filter: string, search: string, priorityFirst: boolean) {
  const needle = normalizeSearch(search);
  return sortNotices(items.filter(n=>(category==='all'||n.category===category)&&(filter==='all'||(filter==='priority'?n.priority==='high':filter==='unread'?!n.read_at:!!n.read_at))&&(!needle||normalizeSearch(`${n.title} ${n.body}`).includes(needle))),priorityFirst);
}
export function canAutoRefresh(online: boolean, signedOut: boolean, writing: boolean, activeRequest: number | null) {
  return online && !signedOut && !writing && activeRequest === null;
}

import config from './livo-season-config.json';
export const modes = ['auto','none','christmas','newyear','tet'] as const;
export type Mode = typeof modes[number];
export type Season = Exclude<Mode,'auto'>;
export type ThemeConfig = {mode:Mode;start:string;end:string;strength?:"soft"|"normal"};
export function validConfig(value:unknown): value is ThemeConfig {
 if (!value || typeof value !== 'object') return false;
 const c = value as ThemeConfig;
 const date = (s:unknown):s is string => typeof s === 'string' && (s === '' || (/^\d{4}-\d{2}-\d{2}$/.test(s) && Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0,10) === s));
 return (c.strength===undefined || c.strength==="soft" || c.strength==="normal") && modes.includes(c.mode) && date(c.start) && date(c.end) && (!c.start || !c.end || c.start <= c.end);
}
export const savedTheme:ThemeConfig = validConfig(config) ? config : {mode:'none',start:'',end:''};
export function localDay(now = new Date()):string {
 const parts = new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Ho_Chi_Minh',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now);
 const get = (key:string) => parts.find(p=>p.type===key)?.value ?? '';
 return `${get('year')}-${get('month')}-${get('day')}`;
}
export function resolveSeason(c:ThemeConfig = savedTheme, day = localDay()):Season {
 if (!validConfig(c) || (c.start && day<c.start) || (c.end && day>c.end)) return 'none';
 if(c.mode !== 'auto') return c.mode;
 const md = day.slice(5);
 if(md >= '12-01' && md <= '12-26') return 'christmas';
 if(md >= '12-27' || md <= '01-05') return 'newyear';
 return 'none';
}

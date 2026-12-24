"use client";
// HATI_GLOBAL_BACK_V1
import Link from "next/link";
import type { ComponentProps, MouseEvent } from "react";

type Entry = {key:string; index:number; url:string|null};
type Nav = {currentEntry:Entry|null; entries():Entry[]; traverseTo(key:string):{committed:Promise<unknown>;finished:Promise<unknown>}};
export function previousHatiEntry(entries:Entry[], index:number, current:string):Entry|null {
  if (!Number.isInteger(index)||index<1) return null;
  const here=new URL(current);
  for(let i=index-1;i>=0;i--){
    const entry=entries[i];
    if(!entry?.key||!entry.url||entry.index!==i)return null;
    let url:URL;try{url=new URL(entry.url);}catch{return null;}
    if(url.origin!==here.origin||!['http:','https:'].includes(url.protocol))return null;
    const p=url.pathname.replace(/\/+$/,'')||'/';
    if(p.startsWith('//')||/^\/(?:api|auth|login|logout|sign-in|sign-out|signup|reset-password|_next)(?:\/|$)/i.test(p))return null;
    if(url.pathname===here.pathname&&url.search===here.search)continue;
    // A non-preview sales URL automatically redirects managers back to premium.
    const herePath = here.pathname.replace(/\/+$/, '') || '/';
    const management = herePath.match(/^\/rooms\/([^/]+)\/manage\/premium$/);
    if (management && (p === '/rooms/' + management[1] && !url.search || new RegExp(`^/rooms/${management[1]}/manage/(?:edit|private|verify)$`).test(p))) continue;
    // Stepping back from room inventory (/rooms/premium) must never bounce into a child room management screen.
    if (herePath === '/rooms/premium' && (/^\/rooms\/[^/]+(?:\/manage(?:\/.*)?)?$/.test(p) && !['/rooms/new', '/rooms/premium', '/rooms/deletion'].includes(p))) continue;
    return entry;
  }
  return null;
}
export function hatiBackClick(event:MouseEvent<HTMLAnchorElement>){
  if(event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
  const navigation=(window as unknown as {navigation?:Nav}).navigation;
  if(!navigation?.currentEntry)return;
  try{
    const entry=previousHatiEntry(navigation.entries(),navigation.currentEntry.index,window.location.href);
    if(!entry)return;
    const start=window.location.href;
    const fallback=event.currentTarget.href;
    const transition=navigation.traverseTo(entry.key);
    event.preventDefault();
    void transition.committed.catch(()=>undefined);
    void transition.finished.catch(()=>{if(window.location.href===start){const url=new URL(fallback);if(url.origin===window.location.origin)window.location.assign(url.href);}});
  }catch{/* Keep the existing Link fallback. */}
}
export function HatiBackLink({className,children,...props}:ComponentProps<typeof Link>){
  return <Link {...props} className={['hati-back-standard',className].filter(Boolean).join(' ')} onClick={event=>{props.onClick?.(event);if(!event.defaultPrevented)hatiBackClick(event);}}>{children}</Link>;
}

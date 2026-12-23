'use client';
import {useEffect} from 'react';
import {usePathname} from 'next/navigation';
import {resolveSeason,savedTheme} from '@/lib/livo-season';

// No network request or auth dependency. One configuration for all internal roles.
export default function SystemTheme(){
 const pathname=usePathname();
 useEffect(()=>{
  const refresh=()=>{const root=document.documentElement;root.dataset.livoSystemSeason=pathname==='/guest'||pathname?.startsWith('/guest/')?'none':resolveSeason();root.dataset.livoSystemStrength=savedTheme.strength??'soft';};
  refresh();const timer=window.setInterval(refresh,60000);window.addEventListener('focus',refresh);document.addEventListener('visibilitychange',refresh);
  return()=>{window.clearInterval(timer);window.removeEventListener('focus',refresh);document.removeEventListener('visibilitychange',refresh);};
 },[pathname]);
 return null;
}

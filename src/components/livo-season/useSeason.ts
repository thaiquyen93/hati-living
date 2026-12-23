'use client';
import { useEffect, useState } from 'react';
import { resolveSeason, type Season } from '@/lib/livo-season';
// No request, no dependency on auth; deterministic server/first client render.
export function useSeason():Season {
 const [season,setSeason] = useState<Season>(()=>resolveSeason());
 useEffect(()=>{const refresh=()=>setSeason(resolveSeason());refresh();const id=window.setInterval(refresh,60000);window.addEventListener('focus',refresh);return()=>{window.clearInterval(id);window.removeEventListener('focus',refresh);};},[]);
 return season;
}

'use client';
// HATI_GLOBAL_BACK_V1
import { HatiBackLink } from "@/components/hati-navigation/HatiBackLink";
import Link from 'next/link';
import { ArrowLeft, Building2, CalendarCheck2, House, Plus, Menu } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { apiFetch, type AuthActor } from '@/lib/api-client';
import s from './StaffNavigation.module.css';

// LIVO_STAFF_NAV_V6_SHARED — 4 tabs: Home · Phòng · Đăng phòng · Khác
export function StaffBack({ href = '/staff/rooms', label = 'Kho phòng', disabled = false }: { href?: string; label?: string; disabled?: boolean }) {
  const content = <><ArrowLeft size={18} aria-hidden="true" /><span>{label}</span></>;
  return disabled
    ? <span className={s.back} aria-disabled="true">{content}</span>
    : <HatiBackLink className={s.back} href={href}><ArrowLeft size={18} aria-hidden="true" /><span>Quay lại</span></HatiBackLink>;
}

type NavProps = {
  active?: 'home' | 'rooms' | 'post' | 'visits' | 'more';
  onHome?: () => void;
  onRooms?: () => void;
  onMore?: () => void;
  disabled?: boolean;
};

export function StaffNav({ active, onHome, onRooms, onMore, disabled = false }: NavProps) {
  const home = <><House size={22} aria-hidden="true" /><span>Home</span></>;
  const rooms = <><Building2 size={22} aria-hidden="true" /><span>Phòng</span></>;
  const post = <><span className={s.plus}><Plus size={24} aria-hidden="true" /></span><span>Đăng phòng</span></>;
  const visits = <><CalendarCheck2 size={22} aria-hidden="true" /><span>Dẫn khách</span></>;
  const more = <><Menu size={22} aria-hidden="true" /><span>Khác</span></>;

  return (
    <>
      <div className={s.space} aria-hidden="true" />
      <nav className={s.nav} aria-label="Điều hướng nhân viên">
        <div className={s.inner}>
          {onHome || disabled
            ? <button type="button" className={s.item} aria-current={active === 'home' ? 'page' : undefined} disabled={disabled} onClick={onHome}>{home}</button>
            : <Link className={s.item} aria-current={active === 'home' ? 'page' : undefined} href="/staff/workspace">{home}</Link>}
          {onRooms || disabled
            ? <button type="button" className={s.item} aria-current={active === 'rooms' ? 'page' : undefined} disabled={disabled} onClick={onRooms}>{rooms}</button>
            : <Link className={s.item} aria-current={active === 'rooms' ? 'page' : undefined} href="/staff/rooms">{rooms}</Link>}
          {disabled
            ? <button type="button" disabled className={s.item}>{post}</button>
            : <Link className={s.item} aria-current={active === 'post' ? 'page' : undefined} href="/rooms/new">{post}</Link>}
          {disabled
            ? <button type="button" disabled className={s.item}>{visits}</button>
            : <Link className={s.item} aria-current={active === 'visits' ? 'page' : undefined} href="/staff/visits">{visits}</Link>}
          {onMore || disabled
            ? <button type="button" className={s.item} aria-current={active === 'more' ? 'page' : undefined} disabled={disabled} onClick={onMore}>{more}</button>
            : <Link className={s.item} aria-current={active === 'more' ? 'page' : undefined} href="/workspace">{more}</Link>}
        </div>
      </nav>
    </>
  );
}

// This route is shared by Staff and management. Unknown roles keep the original UI.
export function StaffPostNavigation({ fallback, children, disabled = false }: { fallback: ReactNode; children: ReactNode; disabled?: boolean }) {
  const [staff, setStaff] = useState(false);
  useEffect(() => {
    let alive = true;
    void apiFetch<AuthActor>('/api/v1/auth/me')
      .then(me => { if (alive) setStaff(me.role === 'saler'); })
      .catch(() => { if (alive) setStaff(false); });
    return () => { alive = false; };
  }, []);
  return <>{staff ? <StaffBack disabled={disabled} /> : fallback}{children}{staff && <StaffNav active="post" disabled={disabled} />}</>;
}

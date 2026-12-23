"use client";
import { HatiHeaderLogo } from "@/components/LivoLogo";
import { NewsBanner, ExecutiveRail } from "@/components/livo-news/News";
import { NotificationBell, NotificationFeedPanel } from "@/components/livo-notifications/NotificationCenter";
import { TelegramConnectCard } from "@/components/livo-notifications/TelegramConnectCard";
import Link from "next/link";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { apiFetch, type AuthActor } from "@/lib/api-client";
import {
  Menu, DoorOpen, Wallet, House, Building2,
  Plus, Ellipsis, X, ShieldCheck,
} from "lucide-react";
import type { StaffRole } from "./live-data";
import "./preview.css";
import { PremiumMenu } from "./premium-menu";
import "./premium-menu.css";
import "./navigation-premium.css";

const NAV = [
  { label: "Trang chủ", icon: House }, { label: "Phòng", icon: DoorOpen },
  { label: "Đăng phòng", icon: Plus }, { label: "Kho phòng", icon: Building2 },
  { label: "Khác", icon: Ellipsis },
] as const;

export default function LivoLivePreviewPage() {
  const router = useRouter();
  const [role, setRole] = useState<StaffRole | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    let active = true;
    void apiFetch<AuthActor>("/api/v1/auth/me")
      .then(actor => {
        if (active && actor) setRole(actor.role as StaffRole);
      })
      .catch(() => {});
    return () => { active = false; };
  }, []);

  const canManage = role === "admin" || role === "manager";
  const navItems = role ? (canManage ? NAV : NAV.filter(n => ["Trang chủ", "Đăng phòng", "Khác"].includes(n.label))) : NAV.filter(n => n.label === "Trang chủ");

  useEffect(() => {
    const d = dialogRef.current;
    if (!d) return;
    if (menuOpen && !d.open) d.showModal();
    else if (!menuOpen && d.open) d.close();
  }, [menuOpen]);

  async function logoutPremium() {
    await apiFetch("/api/v1/auth/logout", { method: "POST" });
    setRole(null);
    window.location.replace("/login");
  }

  const openNavigation = (label: string) => {
    if (label === "Trang chủ") { setMenuOpen(false); router.push("/"); }
    else if (label === "Đăng phòng" && role) { setMenuOpen(false); router.push("/rooms/new"); }
    else if (label === "Phòng" && canManage) { setMenuOpen(false); router.push("/notifications"); }
    else if (label === "Kho phòng" && canManage) { setMenuOpen(false); router.push("/rooms/premium"); }
    else if (label === "Khác") setMenuOpen(true);
  };

  return <main className="livo-premium-preview livo-live-v2 lvp:min-h-screen lvp:bg-[#f5f7fb] lvp:text-[#142033] lvp:pb-[calc(98px+env(safe-area-inset-bottom))]">
    {canManage && <ExecutiveRail role={role} />}
    <header className="premium-header lvp:bg-[linear-gradient(180deg,#142033_0%,#102c51_100%)] lvp:px-3 lvp:pt-3.5 lvp:pb-3.5 lvp:sm:px-6">
      <div className="lvp:mx-auto lvp:max-w-[1200px]">
        <div className="premium-brand-row lvp:grid lvp:grid-cols-[44px_minmax(0,1fr)_44px] lvp:items-center lvp:text-white" style={{ marginBottom: 0 }}>
          <button type="button" aria-label="Menu" onClick={() => setMenuOpen(true)} className="lvp:grid lvp:size-11 lvp:place-items-center lvp:rounded-xl lvp:hover:bg-white/10"><Menu size={24} /></button>
          <HatiHeaderLogo />
          {canManage ? <div className="lnews-header-bell"><NotificationBell /></div> : <span aria-hidden="true" />}
        </div>
      </div>
    </header>

    <div className="lvp:mx-auto lvp:max-w-[1200px] lvp:px-3 lvp:sm:px-6">
      {canManage && <section className="lnews-executive-overview" aria-label="Executive Workspace">
        <div className="lnews-executive-heading">
          <div>
            <small>HATI LIVING · PREMIUM</small>
            <h1>Trung tâm điều hành</h1>
            <p>{role === "admin" ? "Quản trị viên" : "Quản lý"} · Executive Workspace</p>
          </div>
          <Link href="/workspace">Tất cả công cụ →</Link>
        </div>
        <div className="lnews-executive-grid">
          <Link href="/rooms/premium"><Building2 size={16} /><span><strong>Kho phòng</strong><small>Quản lý &amp; duyệt</small></span></Link>
          <Link href="/notifications"><DoorOpen size={16} /><span><strong>Danh sách phòng</strong><small>Xem &amp; lọc phòng</small></span></Link>
          <Link href="/visits"><DoorOpen size={16} /><span><strong>Lịch dẫn &amp; CTV</strong><small>Quản lý dẫn khách</small></span></Link>
          <Link href="/finance"><Wallet size={16} /><span><strong>Tài chính</strong><small>Doanh thu &amp; lương</small></span></Link>
          <Link href="/employees/premium"><Building2 size={16} /><span><strong>Nhân sự &amp; User</strong><small>Phân quyền &amp; Level</small></span></Link>
          <Link href="/news"><ShieldCheck size={16} /><span><strong>Bản tin &amp; Banner</strong><small>Đăng tin &amp; banner</small></span></Link>
        </div>
        <NewsBanner />
      </section>}

      <section id="admin-notifications-section" aria-label="Thông báo & Ticket báo dẫn" style={{ marginTop: 14 }}>
        {canManage && <TelegramConnectCard variant="compact" />}
        <NotificationFeedPanel
          title="Thông báo & Ticket báo dẫn"
          subtitle="Theo dõi ticket báo dẫn khách, phòng mới chờ duyệt và đặt cọc theo thời gian thực."
        />
      </section>
    </div>

    <nav aria-label="Điều hướng thử nghiệm" className="premium-bottom-nav lvp:fixed lvp:bottom-0 lvp:inset-x-0 lvp:z-30 lvp:mx-auto lvp:max-w-[780px] lvp:grid lvp:items-end lvp:rounded-t-[22px] lvp:bg-white/95 lvp:px-1 lvp:pt-2 lvp:pb-[calc(10px+env(safe-area-inset-bottom))] lvp:shadow-[0_-3px_22px_rgba(11,34,73,.09)] lvp:backdrop-blur-md" style={{ gridTemplateColumns: `repeat(${navItems.length}, minmax(0,1fr))` }}>
      {navItems.map(({ label, icon: Icon }, i) => <button key={label} type="button" aria-current={i === 0 ? "page" : undefined} onClick={() => openNavigation(label)} className={`lvp:flex lvp:min-w-0 lvp:min-h-[55px] lvp:flex-col lvp:items-center lvp:justify-end lvp:gap-1 lvp:text-[10px] lvp:sm:text-xs lvp:font-semibold ${i === 0 ? "lvp:text-[#d94b00]" : "lvp:text-[#142033]"}`}>
        {label === "Đăng phòng" ? <span className="premium-add-button lvp:-mt-5 lvp:grid lvp:size-12 lvp:place-items-center lvp:rounded-full lvp:bg-[#ff7900] lvp:text-white lvp:shadow-[0_4px_14px_rgba(255,121,0,.35)]"><Icon size={28} /></span> : <Icon size={23} strokeWidth={i === 0 ? 2.4 : 1.8} />}
        <span className="lvp:whitespace-nowrap">{label}</span>
      </button>)}
    </nav>

    <dialog data-premium-menu={menuOpen ? "true" : undefined} ref={dialogRef} aria-labelledby="livo-preview-dialog-title" onClose={() => setMenuOpen(false)} className="lvp:fixed lvp:inset-0 lvp:m-auto lvp:w-[calc(100%-24px)] lvp:max-w-[420px] lvp:max-h-[85dvh] lvp:overflow-auto lvp:rounded-[22px] lvp:bg-white lvp:p-5 lvp:shadow-xl lvp:text-[#142033]">
      {menuOpen && <>
        <div className="lvp:flex lvp:items-center lvp:justify-between lvp:gap-2 lvp:mb-4">
          <h2 id="livo-preview-dialog-title" className="lvp:text-lg lvp:font-bold">Menu &amp; tài khoản</h2>
          <button type="button" aria-label="Đóng" onClick={() => setMenuOpen(false)} className="lvp:grid lvp:size-11 lvp:place-items-center lvp:rounded-full lvp:bg-slate-100"><X size={20} /></button>
        </div>
        <PremiumMenu
          role={role}
          favoriteCount={0}
          onNavigate={href => { setMenuOpen(false); router.push(href); }}
          onNotifications={() => {
            setMenuOpen(false);
            document.getElementById("admin-notifications-section")?.scrollIntoView({ behavior: "smooth", block: "start" });
          }}
          onLogout={logoutPremium}
        />
      </>}
    </dialog>
  </main>;
}

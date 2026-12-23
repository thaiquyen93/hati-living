"use client";

import { useState, useRef, type ReactNode } from "react";
import { House, Heart, PlusCircle, Building2, UsersRound, ArrowLeftRight, ContactRound, ChartNoAxesCombined, Bell, ChevronRight, UserRound, ShieldCheck, LogOut, ArrowLeft, Bot } from "lucide-react";
import { ProfileAvatar } from "@/components/livo-profile/Profile"; // LIVO_PROFILE_V1
import type { StaffRole } from "./live-data";

const installedRoutes = new Set<string>(["/rooms/new", "/rooms", "/notifications"]);
installedRoutes.add("/notifications");
installedRoutes.add("/customers/premium/analytics");
installedRoutes.add("/finance");
installedRoutes.add("/customers/premium");
installedRoutes.add("/rooms/premium");
installedRoutes.add("/workspace");
installedRoutes.add("/employees/premium");
export const hasNotificationsRoute = installedRoutes.has("/notifications");

const workRoutes = [
  // LIVO V4.2 NAVIGATION MENU
  { href: "/workspace", label: "Trung tâm điều hành", note: "Tất cả công cụ Premium Live", icon: ContactRound },
  { href: "/rooms/premium", label: "Kho phòng", note: "Quản lý nguồn phòng", icon: Building2 },
  { href: "/customers/premium", label: "Khách thuê", note: "Quản lý khách hàng", icon: UsersRound },
  { href: "/finance", label: "Tài chính", note: "Báo cọc, hoa hồng, thu chi", icon: ArrowLeftRight },
  { href: "/employees/premium", label: "Quản lý nhân viên", note: "LIVO Workforce", icon: ContactRound },
  { href: "/customers/premium/analytics", label: "Báo cáo", note: "Theo dõi hoạt động", icon: ChartNoAxesCombined },
];

function MenuRow({ icon, label, note, onClick, count }: { icon: ReactNode; label: string; note?: string; onClick: () => void; count?: number }) {
  return <button type="button" className="pm-row" onClick={onClick}>
    <span className="pm-icon">{icon}</span>
    <span className="pm-label"><strong>{label}</strong>{note && <small>{note}</small>}</span>
    {count !== undefined && <span className="pm-count">{count}</span>}
    <ChevronRight size={17} className="pm-chevron"/>
  </button>;
}

type Props = {
  role: StaffRole | null;
  favoriteCount: number;
  onFavorites?: () => void;
  onNavigate: (href: string) => void;
  onNotifications: () => void;
  onLogout: () => Promise<void>;
};

export function PremiumMenu({role, favoriteCount, onFavorites, onNavigate, onNotifications, onLogout}: Props) {
  const canManage = role === "admin" || role === "manager";
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const pending = useRef(false);
  const roleName = role === "admin" ? "Quản trị viên" : role === "manager" ? "Quản lý" : (role === "saler" || role === "staff") ? "Saler" : "Chưa xác định vai trò";
  async function logout() {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError("");
    try { await onLogout(); }
    catch { setError("Không thể đăng xuất. Vui lòng thử lại."); }
    finally { pending.current = false; setBusy(false); }
  }
  return <div className="pm-body pm-v711-compact">
    <section className="pm-account" aria-label="Tài khoản">
      <div className="pm-account-main"><span className="pm-avatar"><ProfileAvatar size={42} fallback={<UserRound size={25}/>}/></span><div><strong>Tài khoản nội bộ</strong><p>{roleName}</p></div><ShieldCheck size={22} className="pm-shield"/></div>
      <small>HATI LIVING · Không gian làm việc</small>
    </section>
    {role && <>
      <section className="pm-section pm-quick" aria-label="Truy cập nhanh">
        <h3>TRUY CẬP NHANH</h3>
        <div className="pm-quick-grid">
          <button type="button" onClick={() => onNavigate("/notifications")}><House size={21} aria-hidden="true"/><strong>Danh sách phòng</strong></button>
          {installedRoutes.has("/rooms/new") && <button type="button" onClick={()=>onNavigate("/rooms/new")}><PlusCircle size={21} aria-hidden="true"/><strong>Đăng phòng</strong></button>}
        </div>
      </section>
      <details className="pm-section pm-fold">
        <summary><span><Building2 size={19} aria-hidden="true"/> Bất động sản</span><ChevronRight size={17} aria-hidden="true"/></summary>
        <div className="pm-list">
          {canManage && <MenuRow icon={<Building2 size={20}/>} label="Kho phòng" note="Quản lý nguồn phòng" onClick={()=>onNavigate("/rooms/premium")}/>}
          <MenuRow icon={<Heart size={20}/>} label="Phòng yêu thích" note="Trong phiên hiện tại" count={favoriteCount} onClick={() => (onFavorites ? onFavorites() : onNavigate("/notifications"))}/>
        </div>
      </details>
      {canManage && <>
        <details className="pm-section pm-fold">
          <summary><span><UsersRound size={19} aria-hidden="true"/> Kinh doanh & CRM</span><ChevronRight size={17} aria-hidden="true"/></summary>
          <div className="pm-list">
            {workRoutes.filter(item=>installedRoutes.has(item.href) && ["/customers/premium","/finance"].includes(item.href)).map(({href,label,note,icon:Icon})=><MenuRow key={href} icon={<Icon size={20}/>} label={label} note={note} onClick={()=>onNavigate(href)}/>)}
          </div>
        </details>
        <details className="pm-section pm-fold">
          <summary><span><ContactRound size={19} aria-hidden="true"/> Điều hành & quản trị</span><ChevronRight size={17} aria-hidden="true"/></summary>
          <div className="pm-list">
            <MenuRow icon={<ContactRound size={20}/>} label="Trung tâm điều hành" note="Tất cả công cụ Premium Live" onClick={()=>onNavigate("/workspace")}/>
            {workRoutes.filter(item=>installedRoutes.has(item.href) && ["/employees/premium","/customers/premium/analytics"].includes(item.href)).map(({href,label,note,icon:Icon})=><MenuRow key={href} icon={<Icon size={20}/>} label={label} note={note} onClick={()=>onNavigate(href)}/>)}
            {role === "admin" && <MenuRow icon={<Bot size={20}/>} label="Cấu hình Bot Telegram" note="Nhóm nhận ticket & mẫu tin nhắn" onClick={()=>onNavigate("/admin/telegram")}/>}
            {role === "admin" && <MenuRow icon={<ShieldCheck size={20}/>} label="Giao diện hệ thống" note="Chủ đề và lịch áp dụng" onClick={()=>onNavigate("/admin/appearance")}/>}
            <MenuRow icon={<Building2 size={20}/>} label="Yêu cầu xóa / Thùng rác" note="Theo dõi và khôi phục theo quyền" onClick={()=>onNavigate("/rooms/deletion")}/>
          </div>
        </details>
        <details className="pm-section pm-fold">
          <summary><span><Bell size={19} aria-hidden="true"/> Tin tức & thông báo</span><ChevronRight size={17} aria-hidden="true"/></summary>
          <div className="pm-list">
            <MenuRow icon={<Bell size={20}/>} label="HATI NEWS / HONORS" note="Xem bản tin và vinh danh" onClick={()=>onNavigate("/news")}/>
            {role === "admin" && <MenuRow icon={<Bell size={20}/>} label="Đăng bản tin & Banner" note="Tin nội bộ, vinh danh & banner Staff" onClick={()=>onNavigate("/news?admin=1")}/>}
            <MenuRow icon={<Bell size={20}/>} label="Thông báo" note={hasNotificationsRoute ? "Cập nhật hệ thống" : "Chưa kết nối"} onClick={onNotifications}/>
          </div>
        </details>
      </>}
      <section className="pm-section"><div className="pm-list"><MenuRow icon={<ArrowLeft size={20}/>} label="Trang chủ hiện tại" note="Quay về trang chủ theo vai trò" onClick={()=>onNavigate("/")}/></div></section>
    </>}
    <section className="pm-section"><h3>TÀI KHOẢN</h3><div className="pm-list pm-logout-box">
      {role && <MenuRow icon={<UserRound size={20}/>} label="Hồ sơ cá nhân" note="Ảnh đại diện và thông tin" onClick={()=>onNavigate("/profile")}/>}
      {!confirmLogout ? <button type="button" className="pm-logout" onClick={() => setConfirmLogout(true)}><LogOut size={20}/>Đăng xuất</button> : <div className="pm-confirm"><strong>Đăng xuất khỏi thiết bị này?</strong><p>Những phòng yêu thích trong phiên này sẽ không được lưu.</p><div><button type="button" disabled={busy} onClick={() => {setConfirmLogout(false);setError("");}}>Hủy</button><button type="button" disabled={busy} onClick={logout}>{busy ? "Đang đăng xuất…" : "Đăng xuất"}</button></div>{error && <p role="alert" className="pm-error">{error}</p>}</div>}
    </div></section>
  </div>;
}

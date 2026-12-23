import Link from "next/link";
import { CalendarDays, House, PlusCircle, UserRound, Wallet } from "lucide-react";
import { LivoLogo } from "@/components/LivoLogo";
import { NotificationBell } from "@/components/livo-notifications/NotificationCenter";
import s from "./ctv.module.css";

export function PartnerTopbar({ children }: { children?: React.ReactNode }) {
  return <header className={s.topbar}>
    <div className={`${s.container} ${s.topbarInner}`}>
      <Link href="/partner" className={s.brand} aria-label="HATI PARTNER — Kho phòng">
        <span className={s.brandMark}><LivoLogo showText={false} /></span>
        <span className={s.brandText}>HATI <span>PARTNER</span></span>
      </Link>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        {children}
        <NotificationBell />
      </div>
    </div>
  </header>;
}

const items = [
  { key: "rooms", href: "/partner", label: "Kho phòng", Icon: House },
  { key: "post", href: "/rooms/new", label: "Đăng phòng", Icon: PlusCircle },
  { key: "visits", href: "/visits", label: "Lịch dẫn", Icon: CalendarDays },
  { key: "finance", href: "/partner/finance", label: "Tài chính", Icon: Wallet },
  { key: "account", href: "/partner#tai-khoan", label: "Tài khoản", Icon: UserRound },
] as const;

export function PartnerBottomNav({ active }: { active: (typeof items)[number]["key"] }) {
  return <nav className={s.bottomNav} aria-label="Điều hướng cộng tác viên">
    <div className={s.bottomNavInner}>
      {items.map(({ key, href, label, Icon }) =>
        <Link key={key} href={href} prefetch={false} aria-current={key === active ? "page" : undefined}>
          <Icon size={22} aria-hidden="true" />{label}
        </Link>)}
    </div>
  </nav>;
}

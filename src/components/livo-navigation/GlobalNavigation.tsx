"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowLeft,
  Building2,
  CalendarDays,
  DoorOpen,
  House,
  LayoutGrid,
  PlusCircle,
  Users,
  Wallet,
} from "lucide-react";
import { apiFetch, type AuthActor } from "@/lib/api-client";
import { HatiBackLink } from "@/components/hati-navigation/HatiBackLink";
import styles from "./navigation.module.css";

const hidden = new Set([
  "/",
  "/login",
  "/account/password",
  "/livo-preview-live",
  "/staff/workspace",
  "/partner"
]);

function parentRoute(path: string): string {
  const parts = path.split("/").filter(Boolean);

  if (path.startsWith("/partner/"))
    return "/partner";

  if (path.startsWith("/buildings/"))
    return "/buildings";

  if (path.startsWith("/finance/"))
    return "/finance";

  if (path === "/buildings")
    return "/";

  if (path === "/workspace")
    return "/";

  if (path.startsWith("/customers/premium/"))
    return "/customers/premium";

  if (parts[0] === "rooms") {
    if (parts.length === 4 && parts[2] === "manage" &&
        parts[3] === "premium")
      return "/rooms/premium";

    if (parts.length >= 4 && parts[2] === "manage")
      return `/rooms/${parts[1]}/manage`;

    if (parts.length === 3 && parts[2] === "manage")
      return `/rooms/${parts[1]}`;

    if (parts[1] === "premium")
      return "/livo-preview-live";

    if (parts[1] === "deletion")
      return "/rooms/premium";

    if (parts.length === 2 &&
        !["new","premium","deletion"].includes(parts[1]))
      return "/";
  }

  return "/workspace";
}

type NavTab = {
  href: string;
  label: string;
  icon: typeof House;
  match: (p: string) => boolean;
};

function centerTabsForRole(role: string | null, isPartnerPath: boolean): NavTab[] {
  if (role === "ctv" || isPartnerPath) {
    return [
      { href: "/partner", label: "Kho phòng", icon: Building2, match: p => p === "/partner" || p.startsWith("/partner/rooms/") },
      { href: "/rooms/new", label: "Đăng phòng", icon: PlusCircle, match: p => p === "/rooms/new" },
      { href: "/visits", label: "Lịch dẫn", icon: CalendarDays, match: p => p.startsWith("/visits") },
      { href: "/partner/finance", label: "Tài chính", icon: Wallet, match: p => p.startsWith("/partner/finance") },
    ];
  }
  if (role === "saler") {
    return [
      { href: "/staff/rooms", label: "Phòng", icon: DoorOpen, match: p => p.startsWith("/staff/rooms") },
      { href: "/rooms/new", label: "Đăng phòng", icon: PlusCircle, match: p => p === "/rooms/new" },
      { href: "/staff/visits", label: "Dẫn khách", icon: CalendarDays, match: p => p.startsWith("/staff/visits") },
      { href: "/visits", label: "Lịch dẫn", icon: CalendarDays, match: p => p.startsWith("/visits") },
      { href: "/finance/deposit", label: "Báo cọc", icon: Wallet, match: p => p.startsWith("/finance/deposit") },
      { href: "/buildings", label: "Tòa nhà", icon: Building2, match: p => p.startsWith("/buildings") },
    ];
  }
  if (role === "admin") {
    return [
      { href: "/notifications", label: "Phòng", icon: DoorOpen, match: p => p === "/notifications" },
      { href: "/rooms/new", label: "Đăng phòng", icon: PlusCircle, match: p => p === "/rooms/new" },
      { href: "/rooms/premium", label: "Kho phòng", icon: Building2, match: p => p.startsWith("/rooms/premium") || p.startsWith("/rooms/deletion") },
      { href: "/visits", label: "Lịch dẫn", icon: CalendarDays, match: p => p.startsWith("/visits") },
      { href: "/finance", label: "Tài chính", icon: Wallet, match: p => p.startsWith("/finance") },
      { href: "/employees/premium", label: "Nhân sự", icon: Users, match: p => p.startsWith("/employees") },
    ];
  }
  return [];
}

export default function GlobalNavigation() {
  const path = usePathname();
  const [role, setRole] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void apiFetch<AuthActor>("/api/v1/auth/me")
      .then(actor => { if (active && actor?.role) setRole(actor.role); })
      .catch(() => {});
    return () => { active = false; };
  }, [path]);

  if (!path || hidden.has(path)) return null;

  const ownNavigation = new Set([
    "/profile",
    "/notifications",
    "/staff/rooms",
    "/staff/visits",
    "/staff/contributions",
    "/customers/premium/finance",
    "/customers/premium/workforce"
  ]);

  if (
    ownNavigation.has(path) ||
    // HATI PARTNER room detail has its own top bar with "Kho phòng" back link.
    /^\/partner\/rooms\/[^/]+$/.test(path) ||
    /^\/rooms\/[^/]+$/.test(path) &&
      !["/rooms/new","/rooms/premium","/rooms/deletion"].includes(path)
  ) return null;

  // Preserve existing form navigation and confirmation.
  if (
    path === "/rooms/new" ||
    path === "/staff/center" ||
    /^\/rooms\/[^/]+\/manage\/(edit|private|verify)$/.test(path)
  ) return null;

  const partner = path.startsWith("/partner/");
  const home = partner ? "/partner" : "/";
  const workspace = partner ? "/partner" : "/workspace";
  const parent = parentRoute(path);
  const centerTabs = centerTabsForRole(role, partner);

  return (
    <nav className={styles.bar} aria-label="Điều hướng chung">
      <div className={styles.inner}>
        {/* Quay lại theo lịch sử trong HATI; không có lịch sử thì về trang cha. */}
        <HatiBackLink href={parent} prefetch={false}
          className={`${styles.back} ${styles.leftSlot}`}>
          <ArrowLeft size={19} aria-hidden="true"/>
          <span>Quay lại</span>
        </HatiBackLink>

        {centerTabs.length > 0 && (
          <div className={styles.centerNav} aria-label="Điều hướng nhanh">
            {centerTabs.map(({ href, label, icon: Icon, match }) => {
              const active = match(path);
              return (
                <Link
                  key={href}
                  href={href}
                  prefetch={false}
                  aria-current={active ? "page" : undefined}
                  className={`${styles.navPill} ${active ? styles.navPillActive : ""}`}
                >
                  <Icon size={16} aria-hidden="true" />
                  <span>{label}</span>
                </Link>
              );
            })}
          </div>
        )}

        <div className={styles.actions}>
          {(parent !== home || path === workspace) && (
            <Link href={home} prefetch={false}
              className={styles.button}>
              <House size={19} aria-hidden="true"/>
              <span>Trang chủ</span>
            </Link>
          )}

          {path !== workspace && parent !== workspace && (
            <Link href={workspace} prefetch={false}
              className={styles.button}>
              <LayoutGrid size={19} aria-hidden="true"/>
              <span>Menu</span>
            </Link>
          )}
        </div>
      </div>
    </nav>
  );
}

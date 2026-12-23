"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowLeft,
  House,
  LayoutGrid
} from "lucide-react";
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

    if (parts.length === 2 &&
        !["new","premium","deletion"].includes(parts[1]))
      return "/";
  }

  return "/workspace";
}

export default function GlobalNavigation() {
  const path = usePathname();

  if (!path || hidden.has(path)) return null;

  const ownNavigation = new Set([
    "/profile",
    "/news",
    "/staff/contributions",
    "/customers/premium/finance",
    "/customers/premium/workforce",
    "/visits"
  ]);

  if (
    ownNavigation.has(path) ||
    /^\/rooms\/[^/]+\/manage\/premium$/.test(path) ||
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

  return (
    <nav className={styles.bar} aria-label="Điều hướng chung">
      <div className={styles.inner}>
        {/* Quay lại theo lịch sử trong HATI; không có lịch sử thì về trang cha. */}
        <HatiBackLink href={parent} prefetch={false}
          className={styles.back}>
          <ArrowLeft size={19} aria-hidden="true"/>
          <span>Quay lại</span>
        </HatiBackLink>

        <div className={styles.actions}>
          {parent !== home && (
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

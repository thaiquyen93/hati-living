"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import Link from "next/link";
import {
  ChartColumn,
  FilePenLine,
  LayoutDashboard,
  Search,
  Users,
  X,
} from "lucide-react";
import {
  featureGroups,
  findFeatures,
  sections,
  type ExecutiveRole,
} from "./navigation";
import s from "./navigation.module.css";

const icons = [LayoutDashboard, Users, ChartColumn, FilePenLine];

export function FeatureRail({
  role,
  path,
  dashboard,
}: {
  role: ExecutiveRole;
  path: string;
  dashboard: boolean;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const [query, setQuery] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const groups = featureGroups(role, dashboard);
  const results = findFeatures(groups, query);

  function openSearch() {
    dialog.current?.showModal();
    input.current?.focus();
  }

  useEffect(() => {
    function shortcut(event: globalThis.KeyboardEvent) {
      if (
        event.defaultPrevented ||
        event.isComposing ||
        event.altKey ||
        event.shiftKey ||
        !(event.ctrlKey || event.metaKey) ||
        event.key.toLowerCase() !== "k"
      )
        return;
      if (
        document.querySelector("dialog[open]") ||
        (!dashboard && !window.matchMedia("(min-width:1024px)").matches)
      )
        return;
      event.preventDefault();
      openSearch();
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, [dashboard]);

  function handleKeys(event: KeyboardEvent<HTMLDialogElement>) {
    if (event.nativeEvent.isComposing) return;
    const links = Array.from(event.currentTarget.querySelectorAll("a"));
    if (event.key === "Enter" && event.target === input.current) {
      event.preventDefault();
      links[0]?.click();
    }
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    const current = links.findIndex((link) => link === event.target);
    const next = current + (event.key === "ArrowDown" ? 1 : -1);
    (links[next] ?? input.current)?.focus();
  }

  return (
    <>
      <aside
        className="lnews lnews-rail livo-v70-rail"
        data-collapsed={collapsed}
      >
        <div>
          <strong><span className="hati-wordmark-orange"><span className="hati-wordmark-orange">
            HATI <span>LIVING</span></span></span>
          </strong>
          <button
            type="button"
            aria-label={
              collapsed ? "Mở thanh điều hướng" : "Thu gọn thanh điều hướng"
            }
            aria-expanded={!collapsed}
            onClick={() => setCollapsed((v) => !v)}
          >
            {collapsed ? "›" : "‹"}
          </button>
        </div>
        <small className="v70-brand-caption">ENTERPRISE WORKSPACE</small>
        <button
          type="button"
          className={s.trigger}
          aria-label="Tìm chức năng"
          title="Tìm chức năng"
          aria-keyshortcuts="Control+k Meta+k"
          aria-haspopup="dialog"
          onClick={openSearch}
        >
          <Search size={18} aria-hidden />
          {!collapsed && (
            <>
              Tìm chức năng <kbd>Ctrl K</kbd>
            </>
          )}
        </button>
        <nav aria-label="Điều hướng HATI">
          {groups.map((group) => (
            <section className="v70-nav-group" key={group.title}>
              <h2>{group.title.toUpperCase()}</h2>
              {group.links
                .filter((link) => !link.searchOnly)
                .map(({ href, symbol, label }) => {
                  const children = (
                    <>
                      <span aria-hidden>{symbol}</span>
                      <b>{label}</b>
                    </>
                  );
                  return href.startsWith("#") ? (
                    <a key={href} href={href} title={label} aria-label={label}>
                      {children}
                    </a>
                  ) : (
                    <Link
                      key={href}
                      href={href}
                      prefetch={false}
                      title={label}
                      aria-label={label}
                      aria-current={path === href ? "page" : undefined}
                    >
                      {children}
                    </Link>
                  );
                })}
            </section>
          ))}
        </nav>
      </aside>
      {dashboard && (
        <nav className={s.dock} aria-label="Điều hướng nhanh">
          {sections.map(({ href, label }, i) => {
            const Icon = icons[i];
            return (
              <a href={href} key={href}>
                <Icon size={20} aria-hidden />
                {label}
              </a>
            );
          })}
          <button
            type="button"
            aria-label="Tìm chức năng"
            aria-haspopup="dialog"
            onClick={openSearch}
          >
            <Search size={20} aria-hidden />
            Tìm
          </button>
        </nav>
      )}
      <dialog
        className={s.dialog}
        ref={dialog}
        aria-label="Tìm chức năng"
        onClose={() => setQuery("")}
        onKeyDown={handleKeys}
        onClick={(e) => {
          if (e.target === e.currentTarget) dialog.current?.close();
        }}
      >
        <div className={s.bar}>
          <Search size={20} aria-hidden />
          <input
            ref={input}
            aria-label="Tên chức năng"
            placeholder="Tìm chức năng…"
            type="search"
            autoComplete="off"
            value={query}
            maxLength={100}
            onChange={(e) => setQuery(e.target.value)}
          />
          <button
            type="button"
            aria-label="Đóng tìm kiếm"
            onClick={() => dialog.current?.close()}
          >
            <X size={18} aria-hidden />
          </button>
        </div>
        <div className={s.results} key={query}>
          <p role="status">
            {results.length
              ? results.length + " chức năng"
              : "Không tìm thấy chức năng. Thử từ khóa khác."}
          </p>
          {results.map(({ href, label, category }) => {
            const content = (
              <>
                <span>{label}</span>
                <small>{category}</small>
              </>
            );
            const onClick = () => dialog.current?.close();
            return href.startsWith("#") ? (
              <a key={href} href={href} onClick={onClick}>
                {content}
              </a>
            ) : (
              <Link key={href} href={href} prefetch={false} onClick={onClick}>
                {content}
              </Link>
            );
          })}
        </div>
      </dialog>
    </>
  );
}

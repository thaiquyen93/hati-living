"use client";
import { useEffect, useRef, useState } from "react";
import { Check, Copy, Share2 } from "lucide-react";
import s from "./ctv.module.css";

// Share a room's public text (partnerShareText): the system share sheet where available (Zalo, Messenger…), else copy.
// No link and no internal data is ever included.
export function PartnerShareButton({ text, title, variant = "icon" }: { text: string; title: string; variant?: "icon" | "full" }) {
  const [state, setState] = useState<"idle" | "copied" | "shared" | "manual">("idle");
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  function settle(next: typeof state) {
    setState(next);
    window.clearTimeout(timer.current);
    if (next !== "manual") timer.current = window.setTimeout(() => setState("idle"), 2500);
  }
  async function copy() {
    try { await navigator.clipboard.writeText(text); settle("copied"); } catch { settle("manual"); }
  }
  async function share() {
    if (typeof navigator.share === "function") {
      try { await navigator.share({ title, text }); settle("shared"); return; }
      catch (e) { if (e instanceof Error && e.name === "AbortError") return; }
    }
    await copy();
  }
  const done = state === "copied" || state === "shared";
  const label = state === "copied" ? "Đã sao chép" : state === "shared" ? "Đã chia sẻ" : "Chia sẻ";
  return <>
    {variant === "icon"
      ? <button type="button" className={s.btnIcon} data-done={done} onClick={() => void share()} aria-label={`Chia sẻ thông tin phòng ${title}`} title="Chia sẻ thông tin phòng">
          {done ? <Check size={19} aria-hidden="true" /> : <Share2 size={19} aria-hidden="true" />}
        </button>
      : <span style={{ display: "contents" }}>
          <button type="button" className={s.btnSecondary} data-done={done} onClick={() => void share()}>
            {done ? <Check size={18} aria-hidden="true" /> : <Share2 size={18} aria-hidden="true" />}{label}
          </button>
          <button type="button" className={s.btnSecondary} onClick={() => void copy()}><Copy size={18} aria-hidden="true" />Sao chép</button>
        </span>}
    <span className={s.srOnly} role="status">{state === "copied" ? "Đã sao chép thông tin phòng" : state === "shared" ? "Đã mở chia sẻ" : ""}</span>
    {state === "manual" && <textarea aria-label="Thông tin phòng để sao chép" readOnly rows={7} value={text}
      onFocus={e => e.currentTarget.select()} style={{ gridColumn: "1 / -1", width: "100%", marginTop: 6, padding: 10, borderRadius: 10, border: "1px solid #cbd5e1", font: "inherit", fontSize: 13 }} />}
  </>;
}

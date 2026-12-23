"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { PARTNER_REFRESH_MS } from "@/lib/hati-partner.mjs";

// Signed photo links expire after 10 minutes. Re-render the page from the server before that while it is visible: links
// are renewed, and a room that stopped being listed disappears (its photos can no longer be signed anyway).
export function PartnerAutoRefresh() {
  const router = useRouter();
  useEffect(() => {
    let last = Date.now();
    const tick = () => {
      if (document.visibilityState !== "visible" || Date.now() - last < PARTNER_REFRESH_MS) return;
      last = Date.now();
      router.refresh();
    };
    const timer = window.setInterval(tick, 30_000);
    document.addEventListener("visibilitychange", tick);
    return () => { window.clearInterval(timer); document.removeEventListener("visibilitychange", tick); };
  }, [router]);
  return null;
}

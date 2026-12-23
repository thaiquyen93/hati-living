"use client";
import { useRef, useState } from "react";
import { apiFetch } from "@/lib/api-client";

export function AccountSwitch() {
  const running = useRef(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function switchAccount() {
    if (running.current) return;
    running.current = true; setBusy(true); setMessage("");
    try {
      await apiFetch("/api/v1/auth/logout", { method: "POST" });
      window.location.replace("/login");
    } catch {
      setMessage("Không thể kết thúc phiên đăng nhập. Vui lòng thử lại.");
    } finally {
      running.current = false; setBusy(false);
    }
  }
  return <>
    <button type="button" disabled={busy} onClick={() => void switchAccount()} style={{ margin: 8, textDecoration: "underline" }}>
      {busy ? "Đang đăng xuất…" : "Đổi tài khoản"}
    </button>
    {message && <p role="alert">{message}</p>}
  </>;
}

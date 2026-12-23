"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { apiFetch, type AuthActor } from "@/lib/api-client";
import { AccountSwitch } from "@/components/AccountSwitch";

export default function HomeClient({ partnerEnabled }: { partnerEnabled: boolean }) {
  const router = useRouter();
  const [state, setState] = useState<"loading" | "denied" | "error">("loading");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    async function openHome() {
      setState("loading");
      try {
        const me = await apiFetch<AuthActor>("/api/v1/auth/me");
        if (!active) return;
        if (me.role === "admin") {
          router.replace("/livo-preview-live");
        } else if (me.role === "saler") {
          router.replace("/staff/workspace");
        } else if (me.role === "ctv") {
          if (partnerEnabled) router.replace("/partner");
          else setState("denied");
        } else {
          setState("denied");
        }
      } catch {
        if (active) setState("error");
      }
    }
    void openHome();
    return () => { active = false; };
  }, [router, retry, partnerEnabled]);

  return (
    <main style={{ minHeight: "60vh", display: "grid", placeItems: "center", padding: 24, color: "#142033" }}>
      <section style={{ width: "100%", maxWidth: 420, padding: 24, textAlign: "center" }}>
        <h1 style={{ fontSize: 24, fontWeight: 800 }}>
          <span className="hati-wordmark-orange">HATI <span style={{ color: "#F28522" }}>LIVING</span></span>
        </h1>
        {state === "loading" ? <p role="status">Đang mở không gian làm việc…</p> : (
          <>
            <p role="alert">{state === "denied" ? "Tài khoản chưa có quyền vào hệ thống nội bộ." : "Không thể xác minh quyền truy cập. Vui lòng thử lại."}</p>
            <button type="button" onClick={() => setRetry(n => n + 1)} style={{ margin: 8, background: "#142033", color: "white", padding: "10px 16px", borderRadius: 10 }}>Thử lại</button>
            {state === "denied" && partnerEnabled && (
              <p><a href="/partner" style={{ display: "inline-block", padding: 12, textDecoration: "underline" }}>Mở kho phòng cộng tác viên</a></p>
            )}
            <AccountSwitch />
          </>
        )}
      </section>
    </main>
  );
}

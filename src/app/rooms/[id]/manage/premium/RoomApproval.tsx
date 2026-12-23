"use client";
import { useRef, useState } from "react";
import { apiFetch } from "@/lib/api-client";

export function RoomApproval({ roomId, onReviewed }: { roomId: string; onReviewed: () => void }) {
  const lock = useRef(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function decide(decision: "approved" | "rejected") {
    if (lock.current) return;
    if (decision === "rejected" && !note.trim()) {
      setError("Vui lòng nhập lý do từ chối.");
      return;
    }
    if (!window.confirm(decision === "approved" ? "Xác nhận phê duyệt phòng đang xem?" : "Xác nhận từ chối phòng đang xem?")) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      await apiFetch(`/api/v1/rooms/${encodeURIComponent(roomId)}/review`, {
        method: "POST",
        body: JSON.stringify({ decision, reason: decision === "rejected" ? note.trim() : null }),
      });
      onReviewed();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không thể duyệt phòng. Hãy tải lại.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  return (
    <section
      id="livo-room-approval"
      aria-label="Phê duyệt phòng"
      style={{ padding: 16, border: "1px solid #e2e8f0", borderRadius: 14, background: "#fff", margin: "14px 0", scrollMarginTop: 80 }}
    >
      <h2 style={{ fontSize: 17, margin: "0 0 8px" }}>Phê duyệt phòng</h2>
      <p style={{ fontSize: 13, margin: "0 0 10px" }}>Kiểm tra thông tin và hình ảnh của hồ sơ này trước khi duyệt.</p>
      <label style={{ display: "grid", gap: 6, fontSize: 13 }}>
        Lý do từ chối (nếu từ chối)
        <textarea
          rows={2}
          maxLength={1000}
          value={note}
          disabled={busy}
          onChange={e => setNote(e.target.value)}
          style={{ width: "100%", boxSizing: "border-box", padding: 9, border: "1px solid #cbd5e1", borderRadius: 8, font: "inherit" }}
        />
      </label>
      {error && <p role="alert" style={{ color: "#9a3412", fontSize: 13 }}>{error}</p>}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 10 }}>
        <button type="button" className="rm-primary" disabled={busy} onClick={() => void decide("approved")}>Phê duyệt</button>
        <button type="button" className="rm-secondary" disabled={busy} onClick={() => void decide("rejected")}>Từ chối</button>
      </div>
    </section>
  );
}

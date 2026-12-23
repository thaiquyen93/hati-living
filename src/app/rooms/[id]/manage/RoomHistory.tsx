"use client";

import { useEffect, useState } from "react";
import { History, RefreshCw } from "lucide-react";
import { apiFetch, type AuthActor } from "@/lib/api-client";
import "./history.css";

type TimelineItem = {
  id: string;
  title: string;
  at: string;
  detail: string;
};

const fmt = new Intl.DateTimeFormat("vi-VN", {
  timeZone: "Asia/Ho_Chi_Minh",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

export function RoomHistory({ roomId }: { roomId: string }) {
  const [items, setItems] = useState<TimelineItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    async function load() {
      try {
        const actor = await apiFetch<AuthActor>("/api/v1/auth/me");
        if (!actor || actor.role !== "admin") throw new Error("Bạn không có quyền xem lịch sử.");
        const room = await apiFetch<{
          created_at?: string | null;
          approved_at?: string | null;
          last_verified_at?: string | null;
          updated_at?: string | null;
          approval_status?: string | null;
          status?: string | null;
        }>(`/api/v1/rooms/${encodeURIComponent(roomId)}`);
        if (!active) return;

        const next: TimelineItem[] = [];
        if (room.last_verified_at) {
          next.push({ id: "verified", title: "Xác minh nguồn phòng", at: room.last_verified_at, detail: `Trạng thái hiện tại: ${room.status ?? "available"}` });
        }
        if (room.updated_at) {
          next.push({ id: "updated", title: "Cập nhật gần nhất", at: room.updated_at, detail: `Duyệt: ${room.approval_status ?? "pending"}` });
        }
        if (room.created_at) {
          next.push({ id: "created", title: "Tạo nguồn phòng", at: room.created_at, detail: "Khởi tạo hồ sơ phòng trên hệ thống" });
        }
        setItems(next);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : "Không thể tải lịch sử nguồn phòng.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, [roomId, retry]);

  return (
    <section className="rh-wrap">
      <div className="rh-top">
        <h2><History size={18} /> Mốc thay đổi nguồn phòng</h2>
        <button type="button" className="rm-secondary" onClick={() => setRetry(n => n + 1)}>
          <RefreshCw size={14} /> Làm mới
        </button>
      </div>
      {loading && <p>Đang tải lịch sử…</p>}
      {error && <p role="alert">{error}</p>}
      {!loading && !error && !items.length && <p>Chưa có mốc thời gian được ghi nhận.</p>}
      {!loading && !error && items.length > 0 && (
        <ul className="rh-list">
          {items.map(item => (
            <li key={item.id} className="rh-item">
              <div className="rh-item-head">
                <strong>{item.title}</strong>
                <span>{fmt.format(new Date(item.at))}</span>
              </div>
              <p className="rh-desc">{item.detail}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

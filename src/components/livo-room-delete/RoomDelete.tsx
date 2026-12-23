"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { apiFetch, type AuthActor } from "@/lib/api-client";
import { Clock3, Trash2, History, ClipboardCheck, ShieldCheck } from "lucide-react";
import "./room-delete.css";

type RequestItem = {
  id: string;
  room_id: string;
  room_code: string | null;
  room_name: string | null;
  reason: string | null;
  status: string;
  requested_at: string;
  requested_by: string | null;
};

type TrashItem = {
  id: string;
  room_code: string | null;
  room_name: string | null;
  deleted_at: string;
};

type Feed = { requests: RequestItem[]; trash: TrashItem[] };

const labels: Record<string, string> = {
  pending: "Chờ Admin duyệt",
  approved: "Đã duyệt xóa",
  rejected: "Đã từ chối",
};

const date = (s: string | null) => (s ? new Date(s).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" }) : "—");

export function RoomDeleteButton({ roomId, verifiedRole }: { roomId: string; verifiedRole?: "admin" | "manager" | "saler" | null }) {
  const router = useRouter();
  const [fetchedRole, setRole] = useState("");
  const role = verifiedRole === undefined ? fetchedRole : verifiedRole;
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (verifiedRole !== undefined) return;
    let live = true;
    void apiFetch<AuthActor>("/api/v1/auth/me")
      .then(a => { if (live) setRole(a.role); })
      .catch(() => {});
    return () => { live = false; };
  }, [verifiedRole]);

  if (role !== "admin" && role !== "saler" && role !== "manager") return null;

  async function send() {
    if (busy || !reason.trim()) return;
    setBusy(true);
    setErr("");
    try {
      await apiFetch(`/api/v1/rooms/${encodeURIComponent(roomId)}/delete-request`, {
        method: "POST",
        body: JSON.stringify({ reason: reason.trim() }),
      });
      setDone(true);
      setOpen(false);
      if (role === "admin") router.replace("/rooms/deletion");
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Không thể hoàn tất thao tác.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="lrd lrd-action">
      <button className="lrd-danger" type="button" disabled={done || busy} onClick={() => setOpen(v => !v)}>
        {done ? "Đã gửi yêu cầu" : role === "admin" ? "Xóa phòng" : "Yêu cầu xóa phòng"}
      </button>
      {done && <Link href="/rooms/deletion">Theo dõi yêu cầu</Link>}
      {open && (
        <form onSubmit={e => { e.preventDefault(); void send(); }}>
          <p>{role === "admin" ? "Phòng sẽ được ẩn và chuyển vào thùng rác (không tự động xóa)." : "Phòng vẫn hoạt động cho đến khi Admin phê duyệt."}</p>
          <label>Lý do xóa<textarea value={reason} required minLength={3} maxLength={500} onChange={e => setReason(e.target.value)} /></label>
          {err && <p role="alert">{err}</p>}
          <div className="lrd-buttons">
            <button className="lrd-danger" type="submit" disabled={busy || reason.trim().length < 3}>{busy ? "Đang xử lý…" : "Xác nhận"}</button>
            <button type="button" disabled={busy} onClick={() => setOpen(false)}>Hủy</button>
          </div>
        </form>
      )}
    </section>
  );
}

export function RoomDeletionPage() {
  const [role, setRole] = useState<string>("");
  const [feed, setFeed] = useState<Feed | null>(null);
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [tab, setTab] = useState("pending");
  const [rejection, setRejection] = useState<Record<string, string>>({});

  useEffect(() => {
    let live = true;
    const refresh = async () => {
      try {
        const [actor, data] = await Promise.all([
          apiFetch<AuthActor>("/api/v1/auth/me"),
          apiFetch<Feed>("/api/v1/rooms/deletions"),
        ]);
        if (live) {
          setRole(actor.role);
          setFeed(data);
          setErr("");
        }
      } catch (e) {
        if (live) {
          setErr(e instanceof Error ? e.message : "Không tải được danh sách xóa phòng.");
          setFeed(null);
        }
      } finally {
        if (live) setLoading(false);
      }
    };
    void refresh();
    const id = window.setInterval(() => { void refresh(); }, 60000);
    return () => { live = false; window.clearInterval(id); };
  }, []);

  async function decide(id: string, action: string) {
    if (busy) return;
    setBusy(id);
    setErr("");
    try {
      await apiFetch(`/api/v1/rooms/deletions/${encodeURIComponent(id)}/decide`, {
        method: "POST",
        body: JSON.stringify({ action, reason: action === "reject" ? rejection[id]?.trim() : null }),
      });
      const data = await apiFetch<Feed>("/api/v1/rooms/deletions");
      setFeed(data);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Không thể xử lý yêu cầu.");
    } finally {
      setBusy("");
    }
  }

  const pendingReqs = (feed?.requests ?? []).filter(r => r.status === "pending");
  const historyReqs = (feed?.requests ?? []).filter(r => r.status !== "pending");
  const trashItems = feed?.trash ?? [];

  return (
    <main className="lrd lrd-page hati-trash-page">
      <div className="hati-trash-shell">
        <header className="hati-trash-heading">
          <div>
            <span className="hati-trash-eyebrow">HATI LIVING / QUẢN LÝ NGUỒN PHÒNG</span>
            <h1>Yêu cầu xóa &amp; thùng rác</h1>
            <p>Quản lý yêu cầu xóa, khôi phục phòng và lịch sử xử lý.</p>
          </div>
          <div className="hati-trash-heading-icon"><Trash2 size={27} aria-hidden="true" /></div>
        </header>

        {loading && <p role="status">Đang tải…</p>}
        {err && <p role="alert">{err}</p>}

        {feed && (
          <>
            <nav className="hati-trash-tabs" aria-label="Bộ lọc yêu cầu">
              {[
                { v: "pending", label: "Chờ duyệt", count: pendingReqs.length, Icon: Clock3 },
                { v: "archived", label: "Thùng rác", count: trashItems.length, Icon: Trash2 },
                { v: "history", label: "Lịch sử", count: historyReqs.length, Icon: History },
              ].map(({ v, label, count, Icon }) => (
                <button key={v} className={`hati-trash-tab ${v}`} type="button" aria-pressed={tab === v} onClick={() => setTab(v)}>
                  <Icon size={22} aria-hidden="true" />
                  <strong>{count}</strong>
                  <span>{label}</span>
                </button>
              ))}
            </nav>

            {tab === "pending" && (
              pendingReqs.length === 0 ? (
                <section className="hati-trash-empty" role="status">
                  <div className="hati-trash-empty-icon"><ClipboardCheck size={32} /></div>
                  <h2>Không có yêu cầu chờ duyệt</h2>
                  <p>Không có dữ liệu trong mục này.</p>
                </section>
              ) : (
                pendingReqs.map(x => (
                  <article key={x.id} className="lrd-card">
                    <h2>{x.room_name ?? "Phòng"} {x.room_code ? `(${x.room_code})` : ""}</h2>
                    <p><strong>{labels[x.status] ?? x.status}</strong> · {date(x.requested_at)}{x.requested_by ? ` · Bởi ${x.requested_by}` : ""}</p>
                    {x.reason && <p>Lý do: {x.reason}</p>}
                    {role === "admin" && (
                      <>
                        <Link href={`/rooms/${encodeURIComponent(x.room_id)}/manage/premium`}>Kiểm tra phòng</Link>
                        <div className="lrd-buttons">
                          <button className="lrd-danger" disabled={!!busy} onClick={() => { if (window.confirm("Duyệt xóa và chuyển phòng vào thùng rác?")) void decide(x.id, "approve"); }}>
                            Duyệt xóa
                          </button>
                        </div>
                        <label>Lý do từ chối<textarea maxLength={500} value={rejection[x.id] ?? ""} onChange={e => setRejection(old => ({ ...old, [x.id]: e.target.value }))} /></label>
                        <button disabled={!!busy || !rejection[x.id]?.trim()} onClick={() => void decide(x.id, "reject")}>Từ chối</button>
                      </>
                    )}
                  </article>
                ))
              )
            )}

            {tab === "archived" && (
              trashItems.length === 0 ? (
                <section className="hati-trash-empty" role="status">
                  <div className="hati-trash-empty-icon"><Trash2 size={32} /></div>
                  <h2>Thùng rác đang trống</h2>
                  <p>Không có dữ liệu trong mục này.</p>
                </section>
              ) : (
                trashItems.map(t => (
                  <article key={t.id} className="lrd-card">
                    <h2>{t.room_name ?? "Phòng đã xóa"} {t.room_code ? `(${t.room_code})` : ""}</h2>
                    <p><strong>Trong thùng rác</strong> · {date(t.deleted_at)}</p>
                    {role === "admin" && (
                      <button disabled={!!busy} onClick={() => void decide(t.id, "restore")}>Khôi phục</button>
                    )}
                  </article>
                ))
              )
            )}

            {tab === "history" && (
              historyReqs.length === 0 ? (
                <section className="hati-trash-empty" role="status">
                  <div className="hati-trash-empty-icon"><History size={32} /></div>
                  <h2>Chưa có lịch sử xử lý</h2>
                  <p>Không có dữ liệu trong mục này.</p>
                </section>
              ) : (
                historyReqs.map(x => (
                  <article key={x.id} className="lrd-card">
                    <h2>{x.room_name ?? "Phòng"} {x.room_code ? `(${x.room_code})` : ""}</h2>
                    <p><strong>{labels[x.status] ?? x.status}</strong> · {date(x.requested_at)}</p>
                    {x.reason && <p>Lý do: {x.reason}</p>}
                  </article>
                ))
              )
            )}
          </>
        )}

        <footer className="hati-trash-note">
          <ShieldCheck size={17} aria-hidden="true" />
          <span>Phòng trong thùng rác được lưu giữ không giới hạn. Admin có thể khôi phục bất kỳ lúc nào.</span>
        </footer>
      </div>
    </main>
  );
}

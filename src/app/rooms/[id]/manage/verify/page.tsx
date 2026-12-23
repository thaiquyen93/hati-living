"use client";

import { useEffect, useState, type FormEvent } from "react";

import { useParams, useRouter } from "next/navigation";
import Link from "next/link";

import {
  ArrowLeft,
  ShieldCheck,
  Clock,
  KeyRound,
  Wrench,
  CheckCircle2,
  LockKeyhole,
  LoaderCircle,
} from "lucide-react";

import { apiFetch, type AuthActor } from "@/lib/api-client";

import "../manage.css";
import "../edit/edit.css";

const statuses = [
  {
    value: "available",
    label: "Phòng vẫn còn trống",
    icon: CheckCircle2,
  },
  {
    value: "reserved",
    label: "Phòng đã giữ chỗ",
    icon: Clock,
  },
  {
    value: "rented",
    label: "Phòng đã cho thuê",
    icon: KeyRound,
  },
  {
    value: "maintenance",
    label: "Phòng đang bảo trì",
    icon: Wrench,
  },
];

function formatDate(value: string | null) {
  if (!value) return "Chưa từng xác minh";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Chưa cập nhật";
  }

  return new Intl.DateTimeFormat("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(date);
}

export default function VerifyRoomPage() {
  const { id: roomId } = useParams<{ id: string }>();
  const router = useRouter();

  const [roomName, setRoomName] = useState("");
  const [roomCode, setRoomCode] = useState<string | null>(null);
  const [address, setAddress] = useState("");

  const [status, setStatus] = useState("");
  const [originalStatus, setOriginalStatus] = useState("");
  const [lastVerified, setLastVerified] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [allowed, setAllowed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    async function load() {
      setLoading(true);
      setAllowed(false);
      setError("");
      setStatus("");

      try {
        const actor = await apiFetch<AuthActor>("/api/v1/auth/me");
        if (!actor || actor.role !== "admin") throw new Error("Chỉ Admin được xác minh nguồn phòng.");
        const data = await apiFetch<{
          room_code?: string | null;
          room_name: string;
          city?: string | null;
          district?: string | null;
          ward?: string | null;
          street?: string | null;
          building_name?: string | null;
          status: string;
          approval_status: string;
          last_verified_at?: string | null;
        }>(`/api/v1/rooms/${encodeURIComponent(roomId)}`);
        if (!active) return;

        if (data.approval_status !== "approved") {
          throw new Error("Chỉ được xác minh phòng đã phê duyệt.");
        }

        setRoomName(data.room_name);
        setRoomCode(data.room_code ?? null);
        setAddress([data.street, data.ward, data.district, data.city].filter(Boolean).join(", ") || data.building_name || "");
        setOriginalStatus(data.status);
        setLastVerified(data.last_verified_at ?? null);
        setAllowed(true);
      } catch (err) {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Không thể tải thông tin phòng.");
      } finally {
        if (active) setLoading(false);
      }
    }

    void load();
    return () => { active = false; };
  }, [roomId]);

  function cancel() {
    if (saving) return;
    if (status && !window.confirm("Hủy nội dung xác minh?")) return;
    router.push(`/rooms/${encodeURIComponent(roomId)}/manage/premium`);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!allowed || saving) return;
    setError("");

    if (!statuses.some(item => item.value === status)) {
      setError("Vui lòng chọn tình trạng thực tế của phòng.");
      return;
    }

    const selected = statuses.find(item => item.value === status);
    if (status !== originalStatus && !window.confirm(`Xác nhận cập nhật trạng thái: ${selected?.label}?`)) {
      return;
    }

    setSaving(true);
    try {
      await apiFetch(`/api/v1/rooms/${encodeURIComponent(roomId)}/verify`, {
        method: "POST",
        body: JSON.stringify({ status }),
      });
      router.replace(`/rooms/${encodeURIComponent(roomId)}/manage/premium`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không thể xác minh phòng.");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <main className="rm-page">
        <div className="rm-state">
          <LoaderCircle size={30}/>
          Đang tải thông tin xác minh...
        </div>
      </main>
    );
  }

  if (!allowed) {
    return (
      <main className="rm-page">
        <div className="rm-state">
          <LockKeyhole size={36}/>

          <h2>Không thể xác minh</h2>
          <p>{error}</p>

          <Link href={`/rooms/${encodeURIComponent(roomId)}/manage/premium`}>
            Quay lại
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="rm-page">
      <div className="rm-container">

        <header className="rm-topbar">
          <button
            type="button"
            className="rm-secondary"
            onClick={cancel}
            disabled={saving}
          >
            <ArrowLeft size={18}/>
            Quay lại
          </button>
        </header>

        <section className="re-heading">
          <span>HATI LIVING / XÁC MINH</span>

          <h1>Xác minh nguồn phòng</h1>

          <p>{roomName}</p>
          <p>Mã phòng: {roomCode || "Chưa cấp mã"}</p>
          <p style={{ marginTop: 8 }}>{address}</p>

          <div style={{
            marginTop: 20,
            paddingTop: 16,
            borderTop: "1px solid #334155",
          }}>
            <small style={{color:"#CBD5E1"}}>
              Xác minh gần nhất
            </small>

            <p style={{
              marginTop: 7,
              fontWeight: 700,
              color: "#FFFFFF",
            }}>
              {formatDate(lastVerified)}
            </p>
          </div>
        </section>

        <form onSubmit={submit}>
          <fieldset
            disabled={saving}
            className="re-fieldset"
          >
            <section className="rm-card">
              <h2>
                <ShieldCheck size={20}/>
                Tình trạng thực tế
              </h2>

              <p className="rm-note">
                Chỉ xác nhận sau khi đã kiểm tra thực tế
                hoặc liên hệ với chủ nhà.
              </p>

              <div style={{
                display: "grid",
                gap: 10,
                marginTop: 18,
              }}>
                {statuses.map(item => {
                  const Icon = item.icon;

                  return (
                    <label
                      key={item.value}
                      className={
                        `re-status ${item.value} ${
                          status === item.value
                            ? "selected"
                            : ""
                        }`
                      }
                    >
                      <Icon size={20}/>

                      <span style={{flex:1}}>
                        {item.label}
                      </span>

                      <input
                        type="radio"
                        name="verified-status"
                        value={item.value}
                        checked={status === item.value}
                        onChange={() =>
                          setStatus(item.value)
                        }
                      />
                    </label>
                  );
                })}
              </div>
            </section>


          </fieldset>

          {error && (
            <div className="re-error" role="alert">
              {error}
            </div>
          )}

          <footer className="re-actions">

            <button
              type="button"
              className="rm-secondary"
              disabled={saving}
              onClick={cancel}
            >
              Hủy
            </button>

            <button
              type="submit"
              className="rm-primary"
              disabled={
                saving || !status
              }
            >
              {saving
                ? <LoaderCircle size={18}/>
                : <ShieldCheck size={18}/>}

              {saving
                ? "Đang xác minh..."
                : "Xác nhận tình trạng phòng"}
            </button>

          </footer>
        </form>
      </div>
    </main>
  );
}

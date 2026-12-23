"use client";

import { useEffect, useState, type FormEvent } from "react";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";

import {
  ArrowLeft,
  Building2,
  Save,
  History,
  ShieldAlert,
  LoaderCircle,
} from "lucide-react";

import { apiFetch, type AuthActor } from "@/lib/api-client";

import "../manage.css";
import "./edit.css";

const statuses = [
  { value: "available", label: "Đang trống" },
  { value: "reserved", label: "Đã giữ chỗ" },
  { value: "rented", label: "Đã cho thuê" },
  { value: "maintenance", label: "Bảo trì" },
];

const designs = [
  { value: "studio", label: "Studio" },
  { value: "duplex", label: "Duplex" },
  { value: "1pn", label: "1 phòng ngủ" },
  { value: "2pn", label: "2 phòng ngủ" },
  { value: "3pn", label: "3 phòng ngủ" },
  { value: "gac", label: "Có gác" },
  { value: "one_bedroom", label: "1 phòng ngủ" },
  { value: "mezzanine", label: "Gác lửng" },
  {
    value: "serviced_apartment",
    label: "Căn hộ dịch vụ",
  },
  { value: "normal_room", label: "Phòng trọ thường" },
  { value: "penthouse", label: "Penthouse" },
  { value: "officetel", label: "Officetel" },
];

const currency = new Intl.NumberFormat("vi-VN", {
  style: "currency",
  currency: "VND",
  maximumFractionDigits: 0,
});

type EditForm = {
  room_name: string;
  price: string;
  area: string;
  design: string;
  description: string;
  move_in_time: string;
  status: string;
  expected_available_at: string;
};

const initialForm: EditForm = {
  room_name: "",
  price: "",
  area: "",
  design: "",
  description: "",
  move_in_time: "",
  status: "available",
  expected_available_at: "",
};

function toVietnamDate(value: string | null) {
  if (!value) return "";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "";

  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  const get = (type: string) =>
    parts.find(item => item.type === type)?.value ?? "";

  return `${get("year")}-${get("month")}-${get("day")}`;
}

const nullable = (value: string) =>
  value.trim() || null;

export default function EditRoomPage() {
  const params = useParams<{ id: string }>();
  const roomId = params.id;

  const router = useRouter();

  const [form, setForm] = useState<EditForm>(initialForm);
  const [original, setOriginal] = useState<EditForm>(initialForm);

  const [reason, setReason] = useState("");
  const [roomCode, setRoomCode] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [allowed, setAllowed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const changed = (Object.keys(form) as (keyof EditForm)[]).some(key => form[key] !== original[key]);

  function update<K extends keyof EditForm>(key: K, value: EditForm[K]) {
    setForm(current => ({ ...current, [key]: value }));
  }

  useEffect(() => {
    let active = true;

    async function loadRoom() {
      setLoading(true);
      setAllowed(false);
      setError("");
      setReason("");

      try {
        const actor = await apiFetch<AuthActor>("/api/v1/auth/me");
        if (!actor || actor.role !== "admin") {
          throw new Error("Chỉ Admin được chỉnh sửa thông tin phòng.");
        }
        const data = await apiFetch<{
          room_code?: string | null;
          room_name?: string | null;
          price: number;
          area?: number | null;
          design?: string | null;
          description?: string | null;
          move_in_time?: string | null;
          status?: string | null;
          expected_available_at?: string | null;
        }>(`/api/v1/rooms/${encodeURIComponent(roomId)}`);
        if (!active) return;

        const values: EditForm = {
          room_name: data.room_name ?? "",
          price: String(Number(data.price) / 1000000),
          area: data.area == null ? "" : String(data.area),
          design: data.design ?? "",
          description: data.description ?? "",
          move_in_time: data.move_in_time ?? "",
          status: data.status ?? "available",
          expected_available_at: toVietnamDate(data.expected_available_at ?? null),
        };

        setForm(values);
        setRoomCode(data.room_code ?? null);
        setOriginal(values);
        setAllowed(true);
      } catch (err) {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Không thể tải thông tin phòng.");
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadRoom();
    return () => { active = false; };
  }, [roomId]);

  useEffect(() => {
    if (!changed || saving) return;

    function beforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = "";
    }

    window.addEventListener(
      "beforeunload",
      beforeUnload
    );

    return () => {
      window.removeEventListener(
        "beforeunload",
        beforeUnload
      );
    };
  }, [changed, saving]);

  function cancel() {
    if (saving) return;

    if (
      changed &&
      !window.confirm("Hủy các thay đổi chưa lưu?")
    ) {
      return;
    }

    router.replace(`/rooms/${encodeURIComponent(roomId)}/manage/premium`);
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();

    if (!allowed || saving || !changed) return;

    setError("");

    if (!form.room_name.trim()) {
      setError("Tên phòng không được bỏ trống.");
      return;
    }

    if (!reason.trim()) {
      setError("Vui lòng nhập lý do cập nhật.");
      return;
    }

    const price = Math.round(
      Number(form.price) * 1000000
    );

    const area = form.area.trim()
      ? Number(form.area)
      : null;

    if (
      !Number.isFinite(price) ||
      price <= 0 ||
      price > 9999999999.99
    ) {
      setError("Giá thuê không hợp lệ.");
      return;
    }

    if (
      area !== null &&
      (
        !Number.isFinite(area) ||
        area <= 0 ||
        area > 999999.99
      )
    ) {
      setError("Diện tích không hợp lệ.");
      return;
    }

    if (!statuses.some(s => s.value === form.status)) {
      setError("Trạng thái phòng không hợp lệ.");
      return;
    }

    const values: Record<keyof EditForm, unknown> = {
      room_name: form.room_name.trim(),
      price,
      area,
      design: nullable(form.design),
      description: nullable(form.description),
      move_in_time: nullable(form.move_in_time),
      status: form.status,
      expected_available_at:
        form.status !== "available" && form.expected_available_at
          ? form.expected_available_at
          : null,
    };

    const changes: Record<string, unknown> = {};
    for (const key of Object.keys(form) as (keyof EditForm)[]) {
      if (form[key] !== original[key]) {
        changes[key] = values[key];
      }
    }
    if (form.status === "available" && form.status !== original.status) {
      changes.expected_available_at = null;
    }

    setSaving(true);
    try {
      await apiFetch(`/api/v1/rooms/${encodeURIComponent(roomId)}`, {
        method: "PATCH",
        body: JSON.stringify(changes),
      });
      setOriginal({ ...form });
      router.replace(`/rooms/${encodeURIComponent(roomId)}/manage/premium`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không thể lưu thay đổi.");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <main className="rm-page">
        <div className="rm-state">
          <LoaderCircle size={30}/>
          Đang tải thông tin phòng...
        </div>
      </main>
    );
  }

  if (!allowed) {
    return (
      <main className="rm-page">
        <div className="rm-state">
          <ShieldAlert size={35}/>

          <h2>Không thể truy cập</h2>
          <p>{error}</p>

          <Link href="/">
            <ArrowLeft size={16}/> Trang chủ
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
            <ArrowLeft size={18}/> Quay lại
          </button>

          <small>HATI LIVING</small>
        </header>

        <section className="re-heading">
          <span>QUẢN LÝ NGUỒN PHÒNG</span>
          <h1>Chỉnh sửa phòng</h1>
          <p>{original.room_name}</p>
          <p>Mã phòng: {roomCode || "Chưa cấp mã"}</p>
        </section>

        <form onSubmit={handleSubmit}>

          <fieldset
            disabled={saving}
            className="re-fieldset"
          >

            <section className="rm-card">
              <h2>
                <Building2 size={20}/>
                Thông tin cơ bản
              </h2>

              <div className="re-grid">

                <label className="re-field re-wide">
                  <span>Tên phòng *</span>
                  <input
                    required
                    value={form.room_name}
                    onChange={e =>
                      update("room_name", e.target.value)
                    }
                  />
                </label>

                <label className="re-field">
                  <span>Giá thuê (triệu/tháng) *</span>
                  <input
                    required
                    type="number"
                    min="0.000001"
                    max="9999.999999"
                    step="any"
                    value={form.price}
                    onChange={e =>
                      update("price", e.target.value)
                    }
                  />

                  <small className="re-price">
                    {currency.format(
                      Number(form.price || 0) * 1000000
                    )} / tháng
                  </small>
                </label>

                <label className="re-field">
                  <span>Diện tích (m²)</span>
                  <input
                    type="number"
                    min="0.01"
                    max="999999.99"
                    step="0.01"
                    value={form.area}
                    onChange={e =>
                      update("area", e.target.value)
                    }
                  />
                </label>

                <label className="re-field">
                  <span>Thiết kế</span>

                  <select
                    value={form.design}
                    onChange={e =>
                      update("design", e.target.value)
                    }
                  >
                    <option value="">
                      Chưa cập nhật
                    </option>

                    {form.design &&
                      !designs.some(
                        d => d.value === form.design
                      ) && (
                        <option value={form.design}>
                          {form.design}
                        </option>
                      )}

                    {designs.map(item => (
                      <option
                        key={item.value}
                        value={item.value}
                      >
                        {item.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="re-field">
                  <span>Thời gian vào ở</span>
                  <input
                    placeholder="Ví dụ: Ở ngay"
                    value={form.move_in_time}
                    onChange={e =>
                      update(
                        "move_in_time",
                        e.target.value
                      )
                    }
                  />
                </label>

                <label className="re-field re-wide">
                  <span>Mô tả và quy định</span>
                  <textarea
                    rows={5}
                    value={form.description}
                    onChange={e =>
                      update(
                        "description",
                        e.target.value
                      )
                    }
                  />
                </label>
              </div>
            </section>

            <section className="rm-card">
              <h2>Trạng thái nguồn phòng</h2>

              <div className="re-status-grid">
                {statuses.map(item => (
                  <label
                    key={item.value}
                    className={
                      `re-status ${item.value} ${
                        form.status === item.value
                          ? "selected"
                          : ""
                      }`
                    }
                  >
                    <input
                      type="radio"
                      name="room-status"
                      value={item.value}
                      checked={
                        form.status === item.value
                      }
                      onChange={() =>
                        update("status", item.value)
                      }
                    />

                    {item.label}
                  </label>
                ))}
              </div>

              {form.status !== "available" && (
                <label className="re-field re-date">
                  <span>Ngày dự kiến trống lại</span>

                  <input
                    type="date"
                    value={form.expected_available_at}
                    onChange={e =>
                      update(
                        "expected_available_at",
                        e.target.value
                      )
                    }
                  />
                </label>
              )}

              <p className="rm-note">
                Phòng không còn trống sẽ không xuất hiện
                trong danh sách phòng trống trên Home.
              </p>
            </section>

            <section className="rm-card">
              <h2>
                <History size={20}/>
                Lý do cập nhật
              </h2>

              <label className="re-field">
                <span>Lý do thay đổi *</span>
                <textarea
                  required
                  rows={3}
                  maxLength={1000}
                  value={reason}
                  placeholder="Ví dụ: Chủ nhà thông báo giảm giá thuê..."
                  onChange={e =>
                    setReason(e.target.value)
                  }
                />
              </label>

              <p className="rm-note">
                Hệ thống ghi nhận người chỉnh sửa,
                ngày giờ và dữ liệu trước/sau.
              </p>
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
              onClick={cancel}
              disabled={saving}
            >
              Hủy
            </button>

            <button
              type="submit"
              className="rm-primary"
              disabled={
                saving ||
                !changed ||
                !reason.trim()
              }
            >
              {saving
                ? <LoaderCircle size={18}/>
                : <Save size={18}/>}

              {saving
                ? "Đang lưu..."
                : "Lưu thay đổi"}
            </button>

          </footer>

        </form>

      </div>
    </main>
  );
}

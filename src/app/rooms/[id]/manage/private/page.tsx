"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";

import {
  ArrowLeft,
  ContactRound,
  Wallet,
  Save,
  History,
  LockKeyhole,
} from "lucide-react";

import { apiFetch, type AuthActor } from "@/lib/api-client";

import "../manage.css";
import "../edit/edit.css";

const initialForm = {
  owner_name: "",
  owner_phone: "",
  owner_zalo: "",
  real_address: "",
  owner_note: "",
  commission_type: "",
  commission_value: "",
  commission_policy: "",
  commission_payment_terms: "",
  deposit_amount: "",
  minimum_lease_months: "",
  internal_note: "",
};

type PrivateForm = typeof initialForm;
type FieldKey = keyof PrivateForm;

const currency = new Intl.NumberFormat("vi-VN", {
  style: "currency",
  currency: "VND",
  maximumFractionDigits: 0,
});

const commissionTypes = [
  { value: "", label: "Chưa cập nhật" },
  { value: "percentage", label: "Phần trăm giá thuê" },
  { value: "fixed", label: "Số tiền cố định" },
  { value: "months", label: "Theo số tháng tiền thuê" },
  { value: "negotiable", label: "Thỏa thuận sau" },
];

export default function PrivateEditPage() {
  const { id: roomId } = useParams<{ id: string }>();
  const router = useRouter();

  const [form, setForm] = useState<PrivateForm>({ ...initialForm });
  const [original, setOriginal] = useState<PrivateForm>({ ...initialForm });

  const [roomName, setRoomName] = useState("");
  const [roomCode, setRoomCode] = useState<string | null>(null);
  const [rent, setRent] = useState(0);
  const [reason, setReason] = useState("");

  const [loading, setLoading] = useState(true);
  const [allowed, setAllowed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const changed = (Object.keys(form) as FieldKey[]).some(key => form[key] !== original[key]);

  function update(key: FieldKey, value: string) {
    setForm(old => ({ ...old, [key]: value }));
  }

  useEffect(() => {
    let active = true;

    async function load() {
      setLoading(true);
      setAllowed(false);
      setError("");
      setReason("");

      try {
        const actor = await apiFetch<AuthActor>("/api/v1/auth/me");
        if (!actor || actor.role !== "admin") throw new Error("Chỉ Admin được sửa thông tin nội bộ.");
        const room = await apiFetch<{
          room_code?: string | null;
          room_name: string;
          price: number;
          real_address?: string | null;
          private_details?: Record<string, unknown> | null;
        }>(`/api/v1/rooms/${encodeURIComponent(roomId)}`);
        if (!active) return;

        setRoomName(room.room_name);
        setRoomCode(room.room_code ?? null);
        setRent(Number(room.price));

        const values = { ...initialForm };
        const priv = room.private_details ?? {};
        values.real_address = room.real_address ? String(room.real_address) : "";
        for (const key of Object.keys(values) as FieldKey[]) {
          if (key === "real_address") continue;
          const v = priv[key];
          values[key] = v == null ? "" : String(v);
        }
        if (priv.commission_type === "fixed" && priv.commission_value != null) {
          values.commission_value = String(Number(priv.commission_value) / 1000000);
        }
        setForm(values);
        setOriginal(values);
        setAllowed(true);
      } catch (err) {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Không thể tải thông tin nội bộ.");
      } finally {
        if (active) setLoading(false);
      }
    }

    void load();
    return () => { active = false; };
  }, [roomId]);

  useEffect(() => {
    if (!changed || saving) return;
    function beforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = "";
    }
    window.addEventListener("beforeunload", beforeUnload);
    return () => { window.removeEventListener("beforeunload", beforeUnload); };
  }, [changed, saving]);

  function cancel() {
    if (saving) return;
    if (changed && !window.confirm("Hủy các thay đổi chưa lưu?")) return;
    router.push(`/rooms/${encodeURIComponent(roomId)}/manage/premium`);
  }

  const hasValue = [
    "percentage",
    "fixed",
    "months",
  ].includes(form.commission_type);

  const amount = Number(form.commission_value);

  const validAmount =
    hasValue &&
    form.commission_value.trim() !== "" &&
    Number.isFinite(amount) &&
    amount >= 0 &&
    (
      form.commission_type !== "percentage" ||
      amount <= 100
    );

  const estimated = !validAmount
    ? null
    : form.commission_type === "percentage"
      ? rent * amount / 100
      : form.commission_type === "fixed"
        ? amount * 1000000
        : rent * amount;

  async function save(event: FormEvent) {
    event.preventDefault();

    if (!allowed || saving || !changed) return;

    setError("");

    if (!form.real_address.trim()) {
      setError("Vui lòng nhập địa chỉ thực tế.");
      return;
    }

    if (!form.owner_phone.trim()) {
      setError("Vui lòng nhập số điện thoại chủ nhà.");
      return;
    }

    if (!reason.trim()) {
      setError("Vui lòng nhập lý do cập nhật.");
      return;
    }

    if (!commissionTypes.some(
      item => item.value === form.commission_type
    )) {
      setError("Hình thức hoa hồng không hợp lệ.");
      return;
    }

    if (hasValue && !validAmount) {
      setError(
        "Hoa hồng không hợp lệ. Phần trăm phải từ 0 đến 100."
      );
      return;
    }

    const commissionValue = !hasValue
      ? null
      : form.commission_type === "fixed"
        ? Math.round(amount * 1000000)
        : amount;

    const rawDeposit = form.deposit_amount.trim()
      ? Number(form.deposit_amount)
      : null;

    const deposit = rawDeposit == null
      ? null
      : Math.round(rawDeposit * 1000000);

    const lease = form.minimum_lease_months.trim()
      ? Number(form.minimum_lease_months)
      : null;

    if (
      commissionValue !== null &&
      (
        !Number.isFinite(commissionValue) ||
        commissionValue > 999999999999.99
      )
    ) {
      setError("Giá trị hoa hồng vượt giới hạn.");
      return;
    }

    if (
      rawDeposit !== null &&
      (
        !Number.isFinite(rawDeposit) ||
        rawDeposit < 0 ||
        deposit === null ||
        deposit > 999999999999.99
      )
    ) {
      setError("Tiền đặt cọc không hợp lệ.");
      return;
    }

    if (
      lease !== null &&
      (
        !Number.isInteger(lease) ||
        lease <= 0 ||
        lease > 2147483647
      )
    ) {
      setError("Thời hạn hợp đồng không hợp lệ.");
      return;
    }

    const changes: Record<string, unknown> = {};

    for (const key of Object.keys(form) as FieldKey[]) {
      if (form[key] !== original[key]) {
        changes[key] = form[key].trim() || null;
      }
    }

    if (
      form.commission_type !== original.commission_type ||
      form.commission_value !== original.commission_value
    ) {
      changes.commission_type =
        form.commission_type || null;

      changes.commission_value = commissionValue;
    }

    if (form.deposit_amount !== original.deposit_amount) {
      changes.deposit_amount = deposit;
    }

    if (
      form.minimum_lease_months !==
      original.minimum_lease_months
    ) {
      changes.minimum_lease_months = lease;
    }

    setSaving(true);
    try {
      await apiFetch(`/api/v1/rooms/${encodeURIComponent(roomId)}/private`, {
        method: "PATCH",
        body: JSON.stringify(changes),
      });
      setOriginal({ ...form });
      router.replace(`/rooms/${encodeURIComponent(roomId)}/manage/premium`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không thể lưu thông tin.");
    } finally {
      setSaving(false);
    }
  }

  function field(
    key: FieldKey,
    label: string,
    options: {
      multiline?: boolean;
      required?: boolean;
      wide?: boolean;
      type?: string;
    } = {}
  ) {
    return (
      <label className={`re-field ${options.wide ? "re-wide" : ""}`}>
        <span>
          {label}{options.required ? " *" : ""}
        </span>

        {options.multiline ? (
          <textarea
            rows={3}
            required={options.required}
            value={form[key]}
            onChange={e => update(key, e.target.value)}
          />
        ) : (
          <input
            type={options.type || "text"}
            required={options.required}
            value={form[key]}
            min={options.type === "number" ? "0" : undefined}
            step={options.type === "number" ? "any" : undefined}
            onChange={e => update(key, e.target.value)}
          />
        )}
      </label>
    );
  }

  if (loading) {
    return (
      <main className="rm-page">
        <div className="rm-state">
          Đang tải thông tin nội bộ...
        </div>
      </main>
    );
  }

  if (!allowed) {
    return (
      <main className="rm-page">
        <div className="rm-state">
          <LockKeyhole size={36}/>

          <h2>Không thể truy cập</h2>
          <p>{error}</p>

          <Link href="/">Về trang chủ</Link>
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
            disabled={saving}
            onClick={cancel}
          >
            <ArrowLeft size={18}/>
            Quay lại
          </button>
        </header>

        <section className="re-heading">
          <span>HATI LIVING / QUẢN LÝ</span>
          <h1>Chỉnh sửa thông tin nội bộ</h1>
          <p>{roomName}</p>
          <p>Mã phòng: {roomCode || "Chưa cấp mã"}</p>
        </section>

        <form onSubmit={save}>

          <fieldset
            disabled={saving}
            className="re-fieldset"
          >

            <section className="rm-card">
              <h2>
                <ContactRound size={20}/>
                Thông tin chủ nhà
              </h2>

              <div className="re-grid">

                {field("owner_name", "Tên chủ nhà", {
                  wide: true,
                })}

                {field("owner_phone", "Số điện thoại", {
                  type: "tel",
                  required: true,
                })}

                {field("owner_zalo", "Zalo", {
                  type: "tel",
                })}

                {field("real_address", "Địa chỉ thực tế", {
                  required: true,
                  multiline: true,
                  wide: true,
                })}

                {field("owner_note", "Ghi chú chủ nhà", {
                  multiline: true,
                  wide: true,
                })}

              </div>
            </section>

            <section className="rm-card">
              <h2>
                <Wallet size={20}/>
                Hoa hồng chủ nhà trả
              </h2>

              <div className="rm-commission">
                <span>Giá thuê hiện tại</span>
                <strong>{currency.format(rent)}</strong>
                <small>Giá thuê một tháng</small>
              </div>

              <label className="re-field">
                <span>Hình thức hoa hồng</span>

                <select
                  value={form.commission_type}
                  onChange={e =>
                    setForm(old => ({
                      ...old,
                      commission_type: e.target.value,
                      commission_value: "",
                    }))
                  }
                >
                  {commissionTypes.map(item => (
                    <option
                      key={item.value}
                      value={item.value}
                    >
                      {item.label}
                    </option>
                  ))}
                </select>
              </label>

              {hasValue && (
                <div style={{ marginTop: 16 }}>

                  {form.commission_type === "percentage" && (
                    <div style={{
                      display: "grid",
                      gridTemplateColumns: "repeat(4,minmax(0,1fr))",
                      gap: 7,
                      marginBottom: 14,
                    }}>
                      {[25, 50, 75, 100].map(value => (
                        <button
                          key={value}
                          type="button"
                          className={
                            amount === value
                              ? "rm-primary"
                              : "rm-secondary"
                          }
                          onClick={() =>
                            update("commission_value", String(value))
                          }
                        >
                          {value}%
                        </button>
                      ))}
                    </div>
                  )}

                  {field(
                    "commission_value",
                    form.commission_type === "percentage"
                      ? "Tỷ lệ hoa hồng (%)"
                      : form.commission_type === "fixed"
                        ? "Hoa hồng (triệu đồng)"
                        : "Số tháng tiền thuê",
                    {
                      type: "number",
                      required: true,
                    }
                  )}
                </div>
              )}

              <div
                className="rm-commission"
                style={{ marginTop: 18 }}
              >
                <span>Hoa hồng dự kiến nhận</span>

                <strong>
                  {estimated == null
                    ? "Chưa xác định"
                    : currency.format(estimated)}
                </strong>

                <small>
                  Khoản tiền chủ nhà trả cho HATI LIVING.
                </small>
              </div>

              <div className="re-grid">

                {field(
                  "minimum_lease_months",
                  "Hợp đồng tối thiểu (tháng)",
                  { type: "number" }
                )}

                {field(
                  "deposit_amount",
                  "Tiền đặt cọc (triệu đồng)",
                  { type: "number" }
                )}

                {field(
                  "commission_payment_terms",
                  "Thời điểm nhận hoa hồng",
                  { wide: true }
                )}

                {field(
                  "commission_policy",
                  "Chính sách bổ sung",
                  { multiline: true, wide: true }
                )}

                {field(
                  "internal_note",
                  "Ghi chú nội bộ",
                  { multiline: true, wide: true }
                )}

              </div>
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
                  placeholder="Nhập lý do cập nhật..."
                  onChange={e => setReason(e.target.value)}
                />
              </label>

              <p className="rm-private-note">
                <LockKeyhole size={15}/>
                Thay đổi được ghi vào lịch sử nội bộ.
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
              disabled={saving}
              onClick={cancel}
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
              <Save size={18}/>

              {saving
                ? "Đang lưu..."
                : "Lưu thông tin nội bộ"}
            </button>

          </footer>
        </form>
      </div>
    </main>
  );
}

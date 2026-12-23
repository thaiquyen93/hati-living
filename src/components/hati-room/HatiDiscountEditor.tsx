"use client";
import { useRef, useState, type FormEvent } from "react";
import { apiFetch, type AuthActor } from "@/lib/api-client";

type Props = { room: { id: string; price: number | string; discount_price?: number | string | null }; onSaved: () => void };
const money = (v: number) => v.toLocaleString("vi-VN", { maximumFractionDigits: 2 }) + " đ";
const DISCOUNT_UNIT = 100000;

function initialUnits(base: number, old: number | null) {
  return old === null ? "" : String((Math.round(base * 100) - Math.round(old * 100)) / (DISCOUNT_UNIT * 100));
}

function parseDiscountUnits(raw: string, base: number, old: number | null) {
  const text = raw.trim();
  if (old !== null && old > 0 && old < base && text === initialUnits(base, old)) return old;
  if (!/^\d{1,5}$/.test(text)) return null;
  const cents = Math.round(base * 100), discount = Number(text) * DISCOUNT_UNIT * 100;
  return Number.isSafeInteger(cents) && discount > 0 && discount < cents ? (cents - discount) / 100 : null;
}

export function HatiDiscountEditor({ room, onSaved }: Props) {
  const base = Number(room.price), old = room.discount_price == null ? null : Number(room.discount_price);
  const [enabled, setEnabled] = useState(old !== null);
  const [value, setValue] = useState(initialUnits(base, old));
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const lock = useRef(false);

  const sale = enabled ? parseDiscountUnits(value, base, old) : null;
  const valid = Number.isFinite(base) && base > 0 && (!enabled || sale !== null);
  const unchanged = valid && sale === old;

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (lock.current || !valid || unchanged) return;
    lock.current = true;
    setBusy(true);
    setNotice("");
    try {
      const actor = await apiFetch<AuthActor>("/api/v1/auth/me");
      if (!actor || actor.role !== "admin") throw Error("Không có quyền quản lý giá.");
      await apiFetch(`/api/v1/rooms/${encodeURIComponent(room.id)}`, {
        method: "PATCH",
        body: JSON.stringify({ discount_price: sale }),
      });
      setNotice("Đã lưu giá giảm. Đang tải lại phòng.");
      onSaved();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Không thể cập nhật giá giảm.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  return (
    <section id="hati-discount" className="hati-discount-compact hati-discount-units" aria-label="Quản lý giảm giá">
      <form onSubmit={save}>
        <label className="hati-discount-toggle">
          <span>Giảm giá</span>
          <span className="hati-discount-state">{enabled ? "Đang bật" : "Đang tắt"}</span>
          <input type="checkbox" role="switch" checked={enabled} disabled={busy} onChange={e => setEnabled(e.target.checked)} />
        </label>
        {enabled && <label className="hati-unit-label" htmlFor="hati-discount-units">Số tiền giảm · × 100.000 đ</label>}
        {(enabled || !unchanged) && (
          <div className="hati-discount-controls">
            {enabled && (
              <>
                <button
                  type="button"
                  className="hati-unit-step"
                  aria-label="Giảm mức ưu đãi 100.000 đồng"
                  disabled={busy || !Number.isFinite(Number(value)) || Number(value) <= 0}
                  onClick={() => setValue(v => String(Math.max(0, Math.ceil(Number(v) || 0) - 1)))}
                >
                  −
                </button>
                <input
                  id="hati-discount-units"
                  aria-label="Số tiền giảm, đơn vị 100.000 đồng"
                  inputMode="numeric"
                  value={value}
                  onChange={e => setValue(e.target.value)}
                  disabled={busy}
                  placeholder="VD: 20"
                  maxLength={16}
                  required
                />
                <button
                  type="button"
                  className="hati-unit-step"
                  aria-label="Tăng mức ưu đãi 100.000 đồng"
                  disabled={busy || !Number.isFinite(Number(value)) || (Math.floor(Number(value) || 0) + 1) * DISCOUNT_UNIT >= base}
                  onClick={() => setValue(String(Math.floor(Number(value) || 0) + 1))}
                >
                  +
                </button>
              </>
            )}
            <button type="submit" className="rm-primary" disabled={busy || !valid || unchanged}>
              {busy ? "Đang lưu…" : enabled ? "Lưu" : "Xác nhận tắt"}
            </button>
          </div>
        )}
        {enabled && sale !== null ? (
          <p className="hati-discount-saving">
            Giảm {money(base - sale)} · Còn <strong>{money(sale)}</strong>/tháng · −{((1 - sale / base) * 100).toLocaleString("vi-VN", { maximumFractionDigits: 1 })}%
          </p>
        ) : enabled && value.trim() !== "" ? (
          <p role="status" className="hati-discount-feedback">Nhập số nguyên dương; số tiền giảm phải nhỏ hơn giá gốc.</p>
        ) : null}
        {notice && <p role="status" className="hati-discount-feedback">{notice}</p>}
      </form>
    </section>
  );
}

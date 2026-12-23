"use client";

import { useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LayoutGrid, List, Search, SlidersHorizontal, X } from "lucide-react";
import {
  PARTNER_SORTS, PARTNER_SORT_LABELS, activePartnerFilters, partnerQuery,
  type PartnerFilters, type PartnerSort,
} from "@/lib/hati-partner.mjs";
import s from "./ctv.module.css";

// Search and filters of the CTV room store. The URL is the state (shareable, back button works); the server page reads
// it with parsePartnerFilters and asks livo_partner_v4_catalog, which only ever returns vacant, approved rooms.
type Props = {
  filters: PartnerFilters; districts: string[]; designs: string[]; total: number | null; pages: number;
  before?: React.ReactNode; children: React.ReactNode;
};

const validNumber = (v: string) => v === "" || (/^\d+(\.\d+)?$/.test(v.trim()) && Number(v) <= 1000000);

export function PartnerCatalog({ filters: f, districts, designs, total, pages, before, children }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [q, setQ] = useState(f.q);
  const [draft, setDraft] = useState(f);
  const sheet = useRef<HTMLDialogElement>(null);
  const go = (patch: Partial<PartnerFilters>) => startTransition(() => router.push(partnerQuery(f, patch), { scroll: false }));
  const count = activePartnerFilters(f);
  const numbersOk = validNumber(draft.min) && validNumber(draft.max) && validNumber(draft.area);
  const rangeOk = !(draft.min && draft.max && Number(draft.min) > Number(draft.max));
  const setD = (patch: Partial<PartnerFilters>) => setDraft(old => ({ ...old, ...patch }));
  function openSheet() { setDraft(f); sheet.current?.showModal(); }
  function applySheet() {
    if (!numbersOk || !rangeOk) return;
    sheet.current?.close();
    go({ design: draft.design, min: draft.min.trim(), max: draft.max.trim(), area: draft.area.trim(), sort: draft.sort,
      immediate: draft.immediate, discountOnly: draft.discountOnly });
  }
  const resetSheet = () => setDraft({ ...f, design: "", min: "", max: "", area: "", sort: "newest", immediate: false, discountOnly: false });
  const designOptions = [...new Set([...designs, ...(f.design ? [f.design] : [])])].filter(Boolean);
  const districtOptions = [...new Set([...districts, ...(f.district ? [f.district] : [])])].filter(Boolean);

  return <>
    <section className={s.searchCard} aria-label="Tìm phòng">
      <form role="search" className={s.searchRow} onSubmit={e => { e.preventDefault(); go({ q: q.trim().slice(0, 80) }); }}>
        <label className={s.searchBox}>
          <Search size={19} aria-hidden="true" />
          <span className={s.srOnly}>Tìm theo mã phòng, tên, khu vực</span>
          <input type="search" enterKeyHint="search" maxLength={80} value={q} placeholder="Tìm mã phòng, tên…"
            onChange={e => setQ(e.target.value)} />
          {q && <button type="button" aria-label="Xóa từ khóa" onClick={() => { setQ(""); if (f.q) go({ q: "" }); }}><X size={17} /></button>}
        </label>
        <button type="button" className={s.filterButton} data-active={count > 0} onClick={openSheet} aria-haspopup="dialog">
          <SlidersHorizontal size={18} aria-hidden="true" /><span>Bộ lọc</span>
          {count > 0 && <span className={s.badge} aria-label={`${count} bộ lọc đang bật`}>{count}</span>}
        </button>
      </form>
      <div className={s.chips} role="group" aria-label="Lọc nhanh">
        <button type="button" className={`${s.chip} ${s.chipToggle}`} aria-pressed={f.immediate} onClick={() => go({ immediate: !f.immediate })}>Vào ở ngay</button>
        <button type="button" className={`${s.chip} ${s.chipToggle}`} aria-pressed={f.discountOnly} onClick={() => go({ discountOnly: !f.discountOnly })}>Đang giảm giá</button>
        <button type="button" className={s.chip} aria-current={!f.district} onClick={() => go({ district: "" })}>Tất cả khu vực</button>
        {districtOptions.map(d =>
          <button type="button" key={d} className={s.chip} aria-current={f.district === d} onClick={() => go({ district: f.district === d ? "" : d })}>{d}</button>)}
      </div>
    </section>

    {before}

    <div className={s.resultsBar}>
      <h2 aria-live="polite">
        {total === null ? "Kho phòng" : `${total.toLocaleString("vi-VN")} phòng phù hợp`}
        <small>{pending ? "Đang cập nhật…" : total ? `Trang ${f.page}/${pages} · phòng trống, đã duyệt` : "Chỉ hiện phòng trống, đã duyệt"}</small>
      </h2>
      <div className={s.resultsTools}>
        <label>
          <span className={s.srOnly}>Sắp xếp</span>
          <select className={s.sortSelect} value={f.sort} onChange={e => go({ sort: e.target.value as PartnerSort })}>
            {PARTNER_SORTS.map(k => <option key={k} value={k}>{PARTNER_SORT_LABELS[k]}</option>)}
          </select>
        </label>
        <div className={s.viewSwitch} role="group" aria-label="Cách hiển thị">
          <Link href={partnerQuery(f, { view: "grid", page: f.page })} scroll={false} aria-current={f.view === "grid"} aria-label="Dạng lưới"><LayoutGrid size={18} /></Link>
          <Link href={partnerQuery(f, { view: "list", page: f.page })} scroll={false} aria-current={f.view === "list"} aria-label="Dạng danh sách"><List size={18} /></Link>
        </div>
      </div>
    </div>

    <div className={pending ? s.pending : undefined} aria-busy={pending}>{children}</div>

    <dialog ref={sheet} className={s.sheet} aria-labelledby="partner-filter-title">
      <div className={s.sheetHead}>
        <h2 id="partner-filter-title">Bộ lọc phòng</h2>
        <button type="button" aria-label="Đóng bộ lọc" onClick={() => sheet.current?.close()}><X size={20} /></button>
      </div>
      <div className={s.sheetBody}>
        <fieldset className={s.sheetGroup}>
          <legend>Thiết kế</legend>
          <div className={s.sheetChips}>
            {["", ...designOptions].map(d => <label key={d || "all"}>
              <input type="radio" name="partner-design" checked={draft.design === d} onChange={() => setD({ design: d })} />
              <span>{d || "Tất cả"}</span>
            </label>)}
          </div>
        </fieldset>
        <fieldset className={s.sheetGroup}>
          <legend>Giá thuê thực trả (triệu đồng/tháng)</legend>
          <div className={s.twoCol}>
            <label className={s.field}>Từ<input inputMode="decimal" placeholder="VD: 4" value={draft.min} onChange={e => setD({ min: e.target.value.replace(",", ".") })} /></label>
            <label className={s.field}>Đến<input inputMode="decimal" placeholder="VD: 8" value={draft.max} onChange={e => setD({ max: e.target.value.replace(",", ".") })} /></label>
          </div>
        </fieldset>
        <label className={s.field}>Diện tích tối thiểu (m²)
          <input inputMode="decimal" placeholder="VD: 25" value={draft.area} onChange={e => setD({ area: e.target.value.replace(",", ".") })} />
        </label>
        <label className={s.field}>Sắp xếp
          <select value={draft.sort} onChange={e => setD({ sort: e.target.value as PartnerSort })}>
            {PARTNER_SORTS.map(k => <option key={k} value={k}>{PARTNER_SORT_LABELS[k]}</option>)}
          </select>
        </label>
        <label className={s.toggle}>Vào ở ngay<input type="checkbox" checked={draft.immediate} onChange={e => setD({ immediate: e.target.checked })} /></label>
        <label className={s.toggle}>Đang giảm giá<input type="checkbox" checked={draft.discountOnly} onChange={e => setD({ discountOnly: e.target.checked })} /></label>
        {(!numbersOk || !rangeOk) && <p className={s.sheetError} role="alert">{!numbersOk ? "Giá và diện tích chỉ nhập số (tối đa 1.000.000)." : "Giá “Từ” phải nhỏ hơn hoặc bằng giá “Đến”."}</p>}
      </div>
      <div className={s.sheetFoot}>
        <button type="button" className={s.btnSecondary} onClick={resetSheet}>Đặt lại</button>
        <button type="button" className={s.btnPrimary} disabled={!numbersOk || !rangeOk} onClick={applySheet}>Xem kết quả</button>
      </div>
    </dialog>
  </>;
}

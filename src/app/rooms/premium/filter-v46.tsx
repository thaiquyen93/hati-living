"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { ChevronDown, Check, Search, X, RotateCcw } from "lucide-react";
import * as locationData from "@/lib/location-data";
import {
  norm, designLabel, countInventory, validPrices, validInventoryRange,
  inventoryStreetMatches, createInventorySearchIndex,
  type Room, type InventoryFilters, type InventorySearchIndex,
} from "./inventory-data";
import { indexRooms, noReviewFilters, reviewPredicate, type ReviewFilters } from "./inventory-review";
export type { InventoryFilters } from "./inventory-data";
export { filterInventory, validPrices } from "./inventory-data";

export const emptyFilters: InventoryFilters = {
  approval: "all", status: "all", district: "all", ward: "all", design: "all", sort: "newest", min: "", max: "",
};
const approvalOptions = [["all", "Tất cả"], ["pending", "Chờ duyệt"], ["approved", "Đã duyệt"], ["rejected", "Từ chối"]] as const;
const statusOptions = [["all", "Tất cả"], ["available", "Còn trống"], ["reserved", "Giữ chỗ"], ["rented", "Đã thuê"], ["maintenance", "Bảo trì"]] as const;
export const sortOptions = [["newest", "Mới nhất"], ["price_asc", "Giá tăng dần"], ["price_desc", "Giá giảm dần"], ["area_desc", "Diện tích lớn"]] as const;
type Option = readonly [string, string];
type WardMap = Record<string, readonly string[]>;

function isWardMap(v: unknown): v is WardMap {
  if (!v || typeof v !== "object" || Array.isArray(v)) return false;
  const m = v as Record<string, unknown>;
  return Object.values(m).length > 0 && Object.values(m).every(x => Array.isArray(x) && x.every(y => typeof y === "string")) &&
    Object.keys(m).some(x => norm(x) === "go vap" || norm(x) === "binh thanh");
}
const catalog: WardMap = (Object.values(locationData) as unknown[]).find(isWardMap) ?? {};
const unique = (xs: string[]) => [...new Map(xs.filter(x => x.trim()).map(x => [norm(x), x])).values()].sort((a, b) => a.localeCompare(b, "vi"));
const same = (a: string | null, b: string) => a !== null && norm(a) === norm(b);

export function activeCount(f: InventoryFilters) {
  return [f.district, f.ward, f.design, f.approval, f.status].filter(v => v !== "all").length + (f.min || f.max ? 1 : 0) + (f.sort !== "newest" ? 1 : 0);
}

function locationOptions(values: string[], current: string): Option[] {
  return [["all", "Tất cả"], ...unique([...values, ...(current !== "all" ? [current] : [])]).map((v): Option => [v, v])];
}

export function InventorySelect({
  label, value, options, onChange, searchable = false, disabled = false,
}: {
  label: string; value: string; options: readonly Option[]; onChange: (v: string) => void; searchable?: boolean; disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const id = useId();
  const wrap = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    function outside(e: PointerEvent) {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);

  const shown = options.filter(([v, l]) => v === "all" || norm(l).includes(norm(search)));

  return (
    <div
      className="iv46-select"
      ref={wrap}
      onKeyDown={e => {
        if (e.key === "Escape" && open) {
          e.preventDefault();
          e.stopPropagation();
          setOpen(false);
          button.current?.focus();
        }
      }}
    >
      <span className="iv46-label" id={`${id}-label`}>{label}</span>
      <button
        ref={button}
        type="button"
        className="iv46-select-trigger"
        aria-labelledby={`${id}-label ${id}-value`}
        aria-expanded={open && !disabled}
        aria-controls={open && !disabled ? `${id}-options` : undefined}
        disabled={disabled}
        onClick={() => { setSearch(""); setOpen(!open); }}
      >
        <span id={`${id}-value`}>{options.find(([v]) => v === value)?.[1] ?? value}</span>
        <ChevronDown size={17} />
      </button>
      {open && !disabled && (
        <div id={`${id}-options`} className="iv46-options">
          {searchable && (
            <label className="iv46-find">
              <Search size={16} />
              <input
                autoFocus
                aria-label={`Tìm ${label.toLowerCase()}`}
                placeholder="Nhập tên để tìm…"
                value={search}
                onChange={e => setSearch(e.target.value)}
              />
            </label>
          )}
          <div className="iv46-option-list">
            {shown.map(([v, l]) => (
              <button
                type="button"
                key={v}
                aria-pressed={v === value}
                onClick={() => { onChange(v); setOpen(false); button.current?.focus(); }}
              >
                <span>{l}</span>
                {v === value && <Check size={16} />}
              </button>
            ))}
            {!shown.some(([v]) => v !== "all") && search && <p>Không tìm thấy lựa chọn phù hợp.</p>}
          </div>
        </div>
      )}
    </div>
  );
}

function ChoiceChips({ label, options, value, onChange }: { label: string; options: readonly Option[]; value: string; onChange: (v: string) => void }) {
  return (
    <fieldset className="iv46-group">
      <legend>{label}</legend>
      <div className="iv46-chips">
        {options.map(([v, l]) => (
          <button key={v} type="button" aria-pressed={v === value} onClick={() => onChange(v)}>{l}</button>
        ))}
      </div>
    </fieldset>
  );
}

export type AppliedFilterPayload = {
  filters: InventoryFilters;
  street: string;
  minArea: string;
  maxArea: string;
  review: ReviewFilters;
};

export function InventoryFilterDrawer({
  rooms, searchIndex, reviewIndex, keyword, initial, initialStreet, initialMinArea, initialMaxArea, initialReview, onApply, onClose,
}: {
  rooms: Room[];
  searchIndex?: InventorySearchIndex;
  reviewIndex: ReturnType<typeof indexRooms>;
  keyword: string;
  initial: InventoryFilters;
  initialStreet: string;
  initialMinArea: string;
  initialMaxArea: string;
  initialReview: ReviewFilters;
  onApply: (payload: AppliedFilterPayload) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState(initial);
  const [draftStreet, setDraftStreet] = useState(initialStreet);
  const [draftMinArea, setDraftMinArea] = useState(initialMinArea);
  const [draftMaxArea, setDraftMaxArea] = useState(initialMaxArea);
  const [draftReview, setDraftReview] = useState(initialReview);

  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const id = useId();

  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    const old = document.body.style.overflow;
    el.showModal();
    document.body.style.overflow = "hidden";
    heading.current?.focus();
    return () => {
      if (el.open) el.close();
      document.body.style.overflow = old;
    };
  }, []);

  const districtValues = useMemo(
    () => unique([...Object.keys(catalog), ...rooms.map(r => r.district ?? "")]),
    [rooms]
  );
  const wardValues = useMemo(
    () => draft.district === "all" ? [] : unique([
      ...Object.entries(catalog).filter(([d]) => same(d, draft.district)).flatMap(([, w]) => [...w]),
      ...rooms.filter(r => same(r.district, draft.district)).map(r => r.ward ?? ""),
    ]),
    [rooms, draft.district]
  );
  const designValues = useMemo(
    () => unique(["Studio", "Có gác", "1PN", "2PN", ...rooms.map(r => designLabel(r.design))]),
    [rooms]
  );

  const districts = useMemo(() => locationOptions(districtValues, draft.district), [districtValues, draft.district]);
  const wards = useMemo(() => locationOptions(wardValues, draft.ward), [wardValues, draft.ward]);
  const designs = useMemo(() => locationOptions(designValues, draft.design), [designValues, draft.design]);

  const index = useMemo(() => searchIndex ?? createInventorySearchIndex(rooms), [rooms, searchIndex]);
  const priceValid = validPrices(draft);
  const areaValid = validInventoryRange(draftMinArea, draftMaxArea);

  const draftCandidates = useMemo(() => {
    if (!areaValid) return [];
    const needle = norm(draftStreet);
    const matches = reviewPredicate(reviewIndex, draftReview);
    return rooms.filter(r => matches(r)
      && inventoryStreetMatches(r, needle, index)
      && (!draftMinArea || (r.area != null && r.area >= Number(draftMinArea)))
      && (!draftMaxArea || (r.area != null && r.area <= Number(draftMaxArea))));
  }, [rooms, reviewIndex, draftReview, draftStreet, draftMinArea, draftMaxArea, areaValid, index]);

  const count = useMemo(() => countInventory(draftCandidates, keyword, draft, index), [draftCandidates, keyword, draft, index]);
  const update = (key: keyof InventoryFilters, value: string) =>
    setDraft(old => ({ ...old, [key]: value, ...(key === "district" ? { ward: "all" } : {}) }));

  function resetAll() {
    setDraft({ ...emptyFilters });
    setDraftStreet("");
    setDraftMinArea("");
    setDraftMaxArea("");
    setDraftReview({ ...noReviewFilters });
  }

  return (
    <dialog
      ref={dialog}
      className="iv46-dialog"
      aria-labelledby={`${id}-title`}
      onCancel={e => { e.preventDefault(); onClose(); }}
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="iv46-panel">
        <header className="iv46-head">
          <div>
            <p>KHO PHÒNG PREMIUM</p>
            <h2 ref={heading} tabIndex={-1} id={`${id}-title`}>Bộ lọc nâng cao</h2>
            <small>Lọc theo khu vực, tên đường, giá, diện tích và rà soát kho phòng. Bấm Xem phòng để áp dụng.</small>
          </div>
          <button type="button" className="iv46-close" aria-label="Đóng bộ lọc, không áp dụng" onClick={onClose}>
            <X size={22} />
          </button>
        </header>

        <div className="iv46-body">
          <div className="iv46-location">
            <InventorySelect label="Khu vực" value={draft.district} options={districts} searchable onChange={v => update("district", v)} />
            <InventorySelect key={draft.district} label="Phường / xã" value={draft.ward} options={wards} searchable disabled={draft.district === "all"} onChange={v => update("ward", v)} />
          </div>
          <p className="iv46-hint">Danh mục khu vực lấy từ dữ liệu hiện có của dự án. Chọn khu vực trước khi chọn phường.</p>

          <fieldset className="iv46-group">
            <legend>Tên đường &amp; Diện tích (m²)</legend>
            <input
              className="iv46-input"
              aria-label="Tên đường"
              value={draftStreet}
              placeholder="Nhập tên đường..."
              onChange={e => setDraftStreet(e.target.value)}
            />
            <div className="iv46-price">
              <label>Diện tích từ (m²)<input type="number" min="0" value={draftMinArea} placeholder="Không giới hạn" onChange={e => setDraftMinArea(e.target.value)} /></label>
              <label>Đến (m²)<input type="number" min="0" value={draftMaxArea} placeholder="Không giới hạn" onChange={e => setDraftMaxArea(e.target.value)} /></label>
            </div>
            {!areaValid && <p role="alert" className="iv46-error">Diện tích phải không âm và mức tối thiểu không vượt mức tối đa.</p>}
          </fieldset>

          <fieldset className="iv46-group">
            <legend>Khoảng giá (triệu đồng/tháng)</legend>
            <div className="iv46-price">
              <label>Từ<input inputMode="decimal" type="number" min="0" step="any" value={draft.min} placeholder="Không giới hạn" onChange={e => update("min", e.target.value)} /></label>
              <label>Đến<input inputMode="decimal" type="number" min="0" step="any" value={draft.max} placeholder="Không giới hạn" onChange={e => update("max", e.target.value)} /></label>
            </div>
            <div className="iv46-chips">
              {[["Tất cả", "", ""], ["≤ 5 triệu", "", "5"], ["5–8 triệu", "5", "8"], ["8–12 triệu", "8", "12"], ["≥ 12 triệu", "12", ""]].map(([label, min, max]) => (
                <button key={label} type="button" aria-pressed={draft.min === min && draft.max === max} onClick={() => setDraft(old => ({ ...old, min, max }))}>
                  {label}
                </button>
              ))}
            </div>
            {!priceValid && <p role="alert" className="iv46-error">Giá phải không âm và giá từ không lớn hơn giá đến.</p>}
          </fieldset>

          <ChoiceChips label="Thiết kế" options={designs} value={draft.design} onChange={v => update("design", v)} />
          <ChoiceChips label="Trạng thái thuê" options={statusOptions} value={draft.status} onChange={v => update("status", v)} />
          <ChoiceChips label="Duyệt bài" options={approvalOptions} value={draft.approval} onChange={v => update("approval", v)} />

          <fieldset className="iv46-group">
            <legend>Rà soát kho phòng</legend>
            <div className="iv46-chips">
              <button
                type="button"
                aria-pressed={draftReview.unverified}
                onClick={() => setDraftReview({ ...draftReview, unverified: !draftReview.unverified, before: "" })}
              >
                Chưa xác minh ({rooms.length - reviewIndex.verified.size})
              </button>
              <button
                type="button"
                aria-pressed={draftReview.duplicate}
                onClick={() => setDraftReview({ ...draftReview, duplicate: !draftReview.duplicate })}
              >
                Nghi trùng ({reviewIndex.duplicate.size})
              </button>
            </div>
            <div className="iv46-date-row">
              <label>
                Xác minh trước ngày
                <input
                  type="date"
                  value={draftReview.before}
                  onChange={e => setDraftReview({ ...draftReview, before: e.target.value, unverified: false })}
                />
              </label>
              {draftReview.before && (
                <button type="button" className="iv46-reset" style={{ padding: "8px 12px", minHeight: 40 }} onClick={() => setDraftReview({ ...draftReview, before: "" })}>
                  Bỏ mốc
                </button>
              )}
            </div>
          </fieldset>

          <InventorySelect label="Sắp xếp" options={sortOptions} value={draft.sort} onChange={v => update("sort", v)} />
        </div>

        <footer className="iv46-footer">
          <button type="button" className="iv46-reset" onClick={resetAll}>
            <RotateCcw size={17} />Đặt lại
          </button>
          <button
            type="button"
            className="iv46-apply"
            disabled={!priceValid || !areaValid}
            onClick={() => onApply({ filters: draft, street: draftStreet, minArea: draftMinArea, maxArea: draftMaxArea, review: draftReview })}
          >
            Xem {count} phòng
          </button>
        </footer>
      </div>
    </dialog>
  );
}

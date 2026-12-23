"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { apiFetch, apiUpload, type AuthActor } from "@/lib/api-client";
import { optimizeRoomPhoto } from "@/lib/livo-eco-media";
import { defaultRoomName } from "@/lib/livo-room-identity";
import { NETWORK_MESSAGE, propertyError, unitLabel } from "@/lib/hati-property.mjs";
import { MAX_ROOM_IMAGES } from "@/lib/hati-room-media.mjs";
import { planFloor, batchClashes, unitClashes, DESIGN_LABEL } from "./building-step.mjs";

type Existing = { floor: number | null; unit: string | null; code?: string | null };
type Building = { id: string; name: string; code?: string; city: string; district: string; ward: string; street: string; has_owner: boolean; public_note: string | null };
type Photo = { id: string; file: File };
type RowState = "idle" | "dup" | "sending" | "done" | "error";
type Row = {
  key: string; floor: string; unit: string; price: string; area: string; design: string; photos: Photo[];
  createdId: string | null; state: RowState; note: string; code: string | null; force: boolean;
};
type Common = { price: string; area: string; design: string; move_in_time: string; description: string; owner_phone: string; commission_type: string; commission_value: string };

const MAX_ROWS = 30, MAX_PHOTOS = MAX_ROOM_IMAGES, MAX_SIZE = 50 * 1024 * 1024;
const uid = () => (crypto.randomUUID?.() ?? Math.random().toString(36).slice(2) + Date.now().toString(36)).replace(/-/g, "");
const intOrNull = (v: string) => { const t = v.trim(); if (t === "") return null; const n = Number(t); return Number.isInteger(n) && n >= -5 && n <= 200 ? n : NaN; };
const DESIGNS = Object.entries(DESIGN_LABEL);

function Thumb({ file }: { file: File }) {
  const [url, setUrl] = useState("");
  useEffect(() => { const u = URL.createObjectURL(file); setUrl(u); return () => URL.revokeObjectURL(u); }, [file]);
  // eslint-disable-next-line @next/next/no-img-element -- local preview of a file the user picked (blob: URL)
  return url ? <img src={url} alt="" className="bp-thumb" /> : null;
}

export default function BulkPost({ building, rooms, onClose, onPosted }: {
  building: Building; rooms: Existing[]; onClose: () => void; onPosted: () => void;
}) {
  const [common, setCommon] = useState<Common>({ price: "", area: "", design: "", move_in_time: "", description: building.public_note ?? "", owner_phone: "", commission_type: "", commission_value: "" });
  const [rows, setRows] = useState<Row[]>([]);
  const [addFloor, setAddFloor] = useState(""), [addCount, setAddCount] = useState("5");
  const [busy, setBusy] = useState(false), [note, setNote] = useState(""), [progress, setProgress] = useState("");
  const lock = useRef(false);

  const newRow = (floor: string, unit: string, c: Common): Row => ({
    key: uid(), floor, unit, price: c.price, area: c.area, design: c.design, photos: [],
    createdId: null, state: "idle", note: "", code: null, force: false,
  });
  const asExisting = (list: Row[]): Existing[] => [...rooms, ...list.map(r => ({ floor: Number.isNaN(intOrNull(r.floor)) ? null : intOrNull(r.floor), unit: r.unit.trim() || null }))];
  function addRows(floorText: string, count: number) {
    const fl = intOrNull(floorText);
    if (Number.isNaN(fl)) { setNote("Tầng phải là số nguyên từ -5 đến 200."); return; }
    const room = Math.max(0, Math.min(count, MAX_ROWS - rows.length));
    if (!room) { setNote(`Tối đa ${MAX_ROWS} phòng mỗi lần đăng.`); return; }
    setNote("");
    setRows(list => [...list, ...planFloor(asExisting(list), fl, room).map(u => newRow(fl === null ? "" : String(fl), u, common))]);
  }
  const patch = (key: string, p: Partial<Row>) => setRows(list => list.map(r => {
    if (r.key !== key || r.state === "done") return r;
    return Object.keys(p).every(k => k === "force") ? { ...r, ...p } : { ...r, ...p, state: "idle", note: "", force: false };
  }));
  const applyAll = (field: "price" | "area" | "design") => setRows(list => list.map(r => r.state === "done" ? r : { ...r, [field]: common[field], state: "idle", note: "" }));
  const inBatch = useMemo(() => batchClashes(rows.map(r => ({ floor: Number.isNaN(intOrNull(r.floor)) ? null : intOrNull(r.floor), unit: r.unit.trim() || null }))), [rows]);
  const pending = rows.filter(r => r.state !== "done");
  const done = rows.filter(r => r.state === "done");

  function validate(list: Row[]) {
    for (const r of list) {
      const fl = intOrNull(r.floor);
      if (Number.isNaN(fl)) return `Tầng của phòng ${r.unit || "(chưa có số)"} phải là số nguyên từ -5 đến 200.`;
      if (!r.unit.trim()) return "Mỗi phòng cần có số phòng.";
      if (!(Number(r.price) > 0)) return `Phòng ${r.unit}: nhập giá thuê (triệu đồng/tháng).`;
      if (!r.design) return `Phòng ${r.unit}: chọn thiết kế.`;
      if (r.area.trim() && !(Number(r.area) > 0)) return `Phòng ${r.unit}: diện tích không hợp lệ.`;
      if (r.photos.some(p => p.file.size > MAX_SIZE)) return `Phòng ${r.unit}: có ảnh lớn hơn 50 MB.`;
    }
    if (!building.has_owner && !common.owner_phone.trim()) return "Tòa nhà chưa có số chủ nhà: nhập số điện thoại chủ nhà ở phần thông tin chung.";
    if (common.commission_type && common.commission_type !== "negotiable" && !common.commission_value.trim()) return "Nhập giá trị hoa hồng hoặc chọn \"Thỏa thuận\".";
    return "";
  }

  function checkLocal(list: Row[]): Row[] {
    const keys = new Set(list.map(r => r.key));
    const batchIdx = batchClashes(rows.map(r => ({ floor: Number.isNaN(intOrNull(r.floor)) ? null : intOrNull(r.floor), unit: r.unit.trim() || null })));
    const blocked: Row[] = [], changed = new Map<string, Row>();
    rows.forEach((r, i) => {
      if (!keys.has(r.key)) return;
      const fl = intOrNull(r.floor);
      const existing = unitClashes(rooms, Number.isNaN(fl) ? null : fl, r.unit);
      const reasons = [
        existing.length ? `đã có trong tòa nhà (${existing.map(x => x.code ?? "chưa có mã").join(", ")})` : "",
        batchIdx.has(i) ? "trùng với phòng khác trong danh sách" : "",
      ].filter(Boolean);
      const next: Row = reasons.length ? { ...r, state: "dup", note: "Số phòng " + reasons.join(", ") + "." } : { ...r, state: "idle", note: "" };
      if (reasons.length && !r.force) blocked.push(next);
      changed.set(r.key, next);
    });
    setRows(all => all.map(r => changed.get(r.key) ?? r));
    return blocked;
  }

  async function sendAll() {
    if (lock.current) return;
    const list = rows.filter(r => r.state !== "done");
    if (!list.length) { setNote("Thêm ít nhất một phòng."); return; }
    const invalid = validate(list);
    if (invalid) { setNote(invalid); return; }
    lock.current = true; setBusy(true); setNote("");
    try {
      setProgress("Đang kiểm tra số phòng trùng…");
      const blocked = checkLocal(list);
      if (blocked.length) { setNote(`${blocked.length} phòng có số trùng. Sửa số phòng, hoặc đánh dấu "Vẫn đăng" nếu đây là phòng khác.`); return; }
      const actor = await apiFetch<AuthActor>("/api/v1/auth/me").catch(() => null);
      if (!actor) { setNote("Phiên đăng nhập hết hạn. Vui lòng đăng nhập lại."); return; }
      let ok = 0, failed = 0;
      for (let i = 0; i < list.length; i++) {
        const r = list[i];
        setProgress(`Đang đăng phòng ${i + 1}/${list.length} (${r.unit})…`);
        setRows(all => all.map(x => x.key === r.key ? { ...x, state: "sending", note: "" } : x));
        const result = await sendOne(r);
        setRows(all => all.map(x => x.key === r.key ? { ...x, ...result } : x));
        if (result.state === "done") ok++; else failed++;
      }
      setNote(failed ? `Đã đăng ${ok} phòng, ${failed} phòng chưa đăng được. Sửa các dòng báo lỗi rồi bấm đăng lại.` : `Đã đăng ${ok} phòng.`);
      if (ok) onPosted();
    } finally { lock.current = false; setBusy(false); setProgress(""); }
  }

  async function sendOne(r: Row): Promise<Partial<Row>> {
    try {
      let roomId = r.createdId;
      let roomCode = r.code;
      if (!roomId) {
        const commission = common.commission_type;
        const created = await apiFetch<{ id: string; room_code: string }>("/api/v1/rooms", {
          method: "POST",
          body: JSON.stringify({
            building_id: building.id,
            floor: intOrNull(r.floor),
            unit_label: r.unit.trim(),
            room_name: defaultRoomName(r.design, building.street),
            price: Math.round(Number(r.price) * 1000000),
            area: r.area.trim() ? Number(r.area) : null,
            design: r.design,
            move_in_time: common.move_in_time.trim() || null,
            description: common.description.trim() || null,
            owner_phone: common.owner_phone.trim() || null,
            commission_type: commission || null,
            commission_value: !commission || commission === "negotiable" ? null : commission === "fixed" ? Math.round(Number(common.commission_value) * 1000000) : Number(common.commission_value),
          }),
        });
        roomId = created.id;
        roomCode = created.room_code;
      }

      for (let i = 0; i < r.photos.length; i++) {
        const file = await optimizeRoomPhoto(r.photos[i].file);
        const fd = new FormData();
        fd.append("file", file);
        await apiUpload(`/api/v1/media/rooms/${encodeURIComponent(roomId)}?type=image&cover=${i === 0}`, fd);
      }

      return { createdId: roomId, state: "done", code: roomCode ?? null, note: "" };
    } catch (e) {
      return { state: "error", note: e instanceof Error && e.message ? propertyError(e) : NETWORK_MESSAGE };
    }
  }

  const setC = (k: keyof Common, v: string) => setCommon(c => ({ ...c, [k]: v }));
  return <section className="nr-section bp" aria-label="Đăng nhiều phòng">
    <div className="bs-bar"><h2>Đăng nhiều phòng · {building.code ? building.code + " · " : ""}{building.name}</h2>
      <button type="button" className="nr-secondary" disabled={busy} onClick={() => { if (!pending.some(r => r.state !== "idle" || r.photos.length) || confirm("Đóng danh sách? Các phòng chưa đăng sẽ bị bỏ.")) onClose(); }}>Đóng</button></div>
    <p className="bs-note">Điền thông tin chung một lần, thêm phòng theo tầng rồi sửa giá, diện tích, thiết kế và ảnh từng phòng. Phòng được gửi chờ duyệt như khi đăng từng phòng.</p>

    <h3 className="bp-h">1. Thông tin chung</h3>
    <div className="nr-grid">
      <label className="nr-field">Giá thuê (triệu/tháng)<input inputMode="decimal" type="number" min="0" step="0.1" value={common.price} onChange={e => setC("price", e.target.value)} placeholder="Ví dụ: 4.5" /></label>
      <label className="nr-field">Diện tích (m²)<input inputMode="decimal" type="number" min="0" step="0.5" value={common.area} onChange={e => setC("area", e.target.value)} /></label>
      <label className="nr-field">Thiết kế<select value={common.design} onChange={e => setC("design", e.target.value)}><option value="">Chọn thiết kế</option>{DESIGNS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
      <label className="nr-field">Thời gian vào ở<input value={common.move_in_time} maxLength={100} onChange={e => setC("move_in_time", e.target.value)} placeholder="Ví dụ: Ở ngay" /></label>
      <label className="nr-field nr-wide">Mô tả chung<textarea rows={4} value={common.description} maxLength={5000} onChange={e => setC("description", e.target.value)} /></label>
      {!building.has_owner && <label className="nr-field">Số điện thoại chủ nhà *<input type="tel" maxLength={20} value={common.owner_phone} onChange={e => setC("owner_phone", e.target.value)} /></label>}
      <label className="nr-field">Hoa hồng<select value={common.commission_type} onChange={e => setC("commission_type", e.target.value)}><option value="">Chưa nhập</option><option value="percentage">Theo %</option><option value="fixed">Số tiền cố định (triệu)</option><option value="negotiable">Thỏa thuận</option></select></label>
      {common.commission_type && common.commission_type !== "negotiable" && <label className="nr-field">Giá trị hoa hồng<input type="number" min="0" step="0.1" value={common.commission_value} onChange={e => setC("commission_value", e.target.value)} /></label>}
    </div>
    {rows.length > 0 && <div className="bs-actions bp-copy"><span className="bs-note">Chép xuống mọi phòng chưa đăng:</span>
      <button type="button" className="nr-secondary" disabled={busy || !common.price} onClick={() => applyAll("price")}>Giá</button>
      <button type="button" className="nr-secondary" disabled={busy || !common.area} onClick={() => applyAll("area")}>Diện tích</button>
      <button type="button" className="nr-secondary" disabled={busy || !common.design} onClick={() => applyAll("design")}>Thiết kế</button></div>}

    <h3 className="bp-h">2. Phòng ({rows.length}/{MAX_ROWS})</h3>
    <div className="bs-actions bp-add">
      <label className="nr-field bp-small">Tầng<input type="number" min="-5" max="200" step="1" value={addFloor} onChange={e => setAddFloor(e.target.value)} placeholder="3" /></label>
      <label className="nr-field bp-small">Số phòng<input type="number" min="1" max={MAX_ROWS} step="1" value={addCount} onChange={e => setAddCount(e.target.value)} /></label>
      <button type="button" className="nr-primary" disabled={busy || rows.length >= MAX_ROWS} onClick={() => addRows(addFloor, Number(addCount) || 1)}>＋ Thêm phòng theo tầng</button>
      <button type="button" className="nr-secondary" disabled={busy || rows.length >= MAX_ROWS} onClick={() => addRows(rows.at(-1)?.floor ?? addFloor, 1)}>＋ 1 phòng</button>
    </div>
    {!rows.length && <p className="bs-note">Nhập tầng và số lượng rồi bấm thêm: số phòng được gợi ý tiếp theo các phòng đã có trong tòa nhà.</p>}
    <ol className="bp-rows">{rows.map((r, i) => <li key={r.key} className={"bp-row bp-" + r.state}>
      <div className="bp-head"><strong>{unitLabel(building.code, r.unit) || "Phòng " + (i + 1)}</strong>
        <span className="bp-state">{r.state === "done" ? "✓ Đã đăng" + (r.code ? " · " + r.code : "") : r.state === "sending" ? "Đang gửi…" : r.state === "dup" ? "Số phòng trùng" : r.state === "error" ? "Chưa đăng được" : inBatch.has(i) ? "Trùng trong danh sách" : ""}</span>
        {r.state !== "done" && <button type="button" className="nr-secondary bp-x" disabled={busy} aria-label={"Bỏ phòng " + r.unit} onClick={() => setRows(list => list.filter(x => x.key !== r.key))}>Bỏ</button>}</div>
      <fieldset disabled={busy || r.state === "done"} className="bp-fields">
        <label className="nr-field">Tầng<input type="number" min="-5" max="200" step="1" value={r.floor} onChange={e => patch(r.key, { floor: e.target.value })} /></label>
        <label className="nr-field">Số phòng<input maxLength={30} value={r.unit} onChange={e => patch(r.key, { unit: e.target.value })} /></label>
        <label className="nr-field">Giá (triệu)<input inputMode="decimal" type="number" min="0" step="0.1" value={r.price} onChange={e => patch(r.key, { price: e.target.value })} /></label>
        <label className="nr-field">m²<input inputMode="decimal" type="number" min="0" step="0.5" value={r.area} onChange={e => patch(r.key, { area: e.target.value })} /></label>
        <label className="nr-field">Thiết kế<select value={r.design} onChange={e => patch(r.key, { design: e.target.value })}><option value="">Chọn</option>{DESIGNS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
        <label className="nr-field bp-photos">Ảnh ({r.photos.length}/{MAX_PHOTOS})<input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={e => {
          const files = Array.from(e.target.files ?? []).filter(f => /^image\/(jpeg|png|webp)$/.test(f.type)).slice(0, MAX_PHOTOS - r.photos.length);
          e.target.value = "";
          if (files.length) patch(r.key, { photos: [...r.photos, ...files.map(file => ({ id: uid(), file }))] });
        }} /></label>
        {r.photos.length > 0 && <div className="bp-thumbs">{r.photos.map(p => <button type="button" key={p.id} className="bp-thumbwrap" title="Bỏ ảnh" onClick={() => patch(r.key, { photos: r.photos.filter(x => x.id !== p.id) })}><Thumb file={p.file} /><span aria-hidden>×</span></button>)}</div>}
      </fieldset>
      {r.note && <p className={r.state === "done" ? "bs-note" : "bs-clash"} role={r.state === "done" ? undefined : "alert"}>{r.note}</p>}
      {r.state === "dup" && <label className="bp-force"><input type="checkbox" checked={r.force} disabled={busy} onChange={e => patch(r.key, { force: e.target.checked })} /> Vẫn đăng: đây là phòng khác dù trùng số</label>}
    </li>)}</ol>

    <div className="bp-bar">
      <button type="button" className="nr-primary bp-send" disabled={busy || !pending.length} onClick={() => void sendAll()}>{busy ? progress || "Đang xử lý…" : done.length ? `Đăng lại ${pending.length} phòng chưa xong` : `Kiểm tra trùng & đăng ${pending.length} phòng`}</button>
      {done.length > 0 && <Link className="nr-secondary bp-link" href={"/buildings/" + building.id}>Xem tòa nhà</Link>}
      <p className="bs-note" role="status">{note}</p>
    </div>
  </section>;
}

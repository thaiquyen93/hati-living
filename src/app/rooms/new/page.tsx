"use client";

import HatiDirectImage from "next/image";
import { StaffPostNavigation } from '@/components/livo-staff/StaffNavigation';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { apiFetch, apiUpload, type AuthActor } from "@/lib/api-client";
import { optimizeRoomPhoto } from "@/lib/livo-eco-media";
// LIVO_V474_ECO_MEDIA
import { LocationPicker, INITIAL_LOCATION } from "@/components/LocationPicker";
import { defaultRoomName } from "@/lib/livo-room-identity";
import "./new-room.css";
// LIVO LISTING PREMIUM V2
import { ListingWorkspace } from "./listing-workspace";
import { NETWORK_MESSAGE } from "@/lib/hati-property.mjs";
import type { BuildingRoom } from "@/app/buildings/shared";
import { floorLabel } from "@/app/buildings/floors.mjs";
import BuildingStep, { rememberBuilding } from "./BuildingStep";
import FloorMap from "./FloorMap";
import BulkPost from "./BulkPost";
import { copyFrom, suggestUnit, unitClashes } from "./building-step.mjs";


const MAX_SIZE = 50 * 1024 * 1024;
const initial = {
  room_code: "", room_name: "", ...INITIAL_LOCATION, price: "", area: "", design: "", move_in_time: "", description: "",
  real_address: "", owner_name: "", owner_phone: "", owner_zalo: "", owner_note: "",
  commission_type: "", commission_value: "", commission_policy: "", commission_payment_terms: "",
  deposit_amount: "", minimum_lease_months: "", internal_note: "",
};
type Field = keyof typeof initial;
// SMART PROPERTY: /rooms/new?building=<id> posts the room into that building through public.hati_property('post').
type PostBuilding = { id: string; code?: string; name: string; city: string; district: string; ward: string; street: string; archived: boolean; has_owner: boolean; public_note: string | null };
type Posted = { code: string | null; approval: string | null; existed: boolean };
const BUILDING_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function uniqueId() {
  return typeof crypto.randomUUID === "function" ? crypto.randomUUID() : Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2, "0")).join("");
}
function Preview({ file, video = false }: { file: File; video?: boolean }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    const next = URL.createObjectURL(file);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [file]);
  if (!url) return null;
  return video ? <video src={url} controls /> : <HatiDirectImage unoptimized width={1} data-hati-auto-width="" height={1} data-hati-auto-height="" loading="eager" decoding="auto" src={url} alt={file.name} />;
}
function Section({ n, title, note, children }: { n: string; title: string; note?: string; children: ReactNode }) {
  return <section className="nr-section"><div className="nr-section-title"><span>{n}</span><div><h2>{title}</h2>{note && <p>{note}</p>}</div></div>{children}</section>;
}
export default function NewRoomPage() {
  const router = useRouter();
  const [form, setForm] = useState(initial);
  const roomName = defaultRoomName(form.design, form.street);
  const [images, setImages] = useState<{id: string; file: File}[]>([]);
  const [video, setVideo] = useState<File | null>(null);
  const [error, setError] = useState("");
  const [progress, setProgress] = useState("");
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const busy = useRef(false);
  const [buildingId, setBuildingId] = useState<string | null>(null);
  const [building, setBuilding] = useState<PostBuilding | null>(null);
  const [buildingNote, setBuildingNote] = useState("");
  const [floor, setFloor] = useState("");
  const [unit, setUnit] = useState("");
  const [posted, setPosted] = useState<Posted | null>(null);
  // Building step: chooser until a building or "phòng lẻ" is picked; the building's rooms feed the floor map.
  const [ready, setReady] = useState(false);
  const [solo, setSolo] = useState(false);
  const [rooms, setRooms] = useState<BuildingRoom[]>([]);
  const [manage, setManage] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const [mapNote, setMapNote] = useState("");
  const [reload, setReload] = useState(0);
  const [bulk, setBulk] = useState(false);
  const createdRoom = useRef<{ id: string; code: string | null; approval: string | null } | null>(null);
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("building");
    if (id !== null) setBuildingId(id);
    setReady(true);
  }, []);
  useEffect(() => {
    const id = buildingId;
    if (id === null) return;
    if (!BUILDING_ID.test(id)) { setBuildingNote("Liên kết tòa nhà không hợp lệ."); return; }
    let live = true;
    const fail = (note: string) => { if (live) setBuildingNote(note); };
    apiFetch<{ building?: PostBuilding; rooms?: BuildingRoom[]; manage?: boolean }>(`/api/v1/buildings/${encodeURIComponent(id)}`)
      .then(res => {
        const b = res?.building;
        if (!b) return fail("Không tìm thấy tòa nhà.");
        if (b.archived) return fail("Tòa nhà đã được lưu trữ, không thể đăng phòng mới vào tòa nhà này.");
        if (!live) return;
        setBuilding(b);
        setRooms(Array.isArray(res?.rooms) ? res.rooms : []);
        setManage(res?.manage === true);
        rememberBuilding(b);
        setForm(old => ({ ...old, city: b.city, district: b.district, ward: b.ward, street: b.street, description: old.description.trim() ? old.description : b.public_note ?? "" }));
      })
      .catch(err => fail(err instanceof Error ? err.message : NETWORK_MESSAGE));
    return () => { live = false; };
  }, [buildingId, reload]);
  function resetBuilding() { createdRoom.current = null; setBuilding(null); setBuildingNote(""); setRooms([]); setPicked(null); setMapNote(""); setFloor(""); setUnit(""); }
  function leaveBuilding() { resetBuilding(); setBuildingId(null); setSolo(true); window.history.replaceState(null, "", "/rooms/new"); }
  // Back to the building step: the building's public area and shared note no longer apply.
  function changeBuilding() {
    const note = building?.public_note ?? "";
    resetBuilding(); setBuildingId(null); setSolo(false);
    setForm(old => ({ ...old, ...INITIAL_LOCATION, description: note && old.description === note ? "" : old.description }));
    window.history.replaceState(null, "", "/rooms/new");
  }
  function chooseBuilding(id: string) { resetBuilding(); setSolo(false); setBuildingId(id); window.history.replaceState(null, "", `/rooms/new?building=${encodeURIComponent(id)}`); }
  const focusUnit = () => requestAnimationFrame(() => document.getElementById("nr-unit")?.focus());
  function newOnFloor(f: number | null) {
    const next = suggestUnit(rooms, f);
    setFloor(f === null ? "" : String(f)); setUnit(next); setPicked(null);
    setMapNote(`Phòng mới${f === null ? "" : " ở " + floorLabel(f).toLowerCase()}${next ? `, gợi ý số phòng ${next}` : ""}. Kiểm tra ở bước Thông tin.`);
    focusUnit();
  }
  function copyRoom(r: BuildingRoom) {
    const c = copyFrom(r), next = suggestUnit(rooms, r.floor);
    setForm(old => ({ ...old, price: c.price || old.price, area: c.area || old.area, design: c.design || old.design }));
    setFloor(c.floor); setUnit(next); setPicked(null);
    setMapNote(`Đã sao chép giá, diện tích, thiết kế từ ${r.unit || r.code || "phòng đã chọn"}${next ? `; số phòng mới gợi ý ${next}` : "; nhập số phòng mới"}. Ảnh và mô tả riêng chưa sao chép.`);
    focusUnit();
  }
  const floorValue = floor.trim() === "" ? null : Number(floor);
  const clashes = building ? unitClashes(rooms, Number.isInteger(floorValue) ? floorValue : null, unit) : [];
  const unitHint = building ? suggestUnit(rooms, Number.isInteger(floorValue) ? floorValue : null) : "";
  const change = (key: Field, value: string) => setForm(old => ({...old, [key]: value}));
  function field(key: Field, label: string, options: {required?: boolean; type?: string; placeholder?: string; min?: string; max?: string; step?: string; multiline?: boolean; rows?: number} = {}) {
    return <label className={options.multiline ? "nr-field nr-wide" : "nr-field"}>{label}{options.required && <span className="nr-required"> *</span>}{options.multiline ? <textarea value={form[key]} onChange={e => change(key,e.target.value)} placeholder={options.placeholder} rows={options.rows ?? 4} required={options.required}/> : <input value={form[key]} onChange={e => change(key,e.target.value)} required={options.required} type={options.type || "text"} placeholder={options.placeholder} min={options.min} max={options.max} step={options.step}/>}</label>;
  }
  function addImages(files: FileList | null) {
    if (!files) return;
    const selected = Array.from(files);
    if (images.length + selected.length > 10) {setError("Chỉ được chọn tối đa 10 ảnh."); return;}
    if (selected.some(f => !["image/jpeg","image/png","image/webp"].includes(f.type) || f.size > MAX_SIZE || !f.size)) {setError("Ảnh phải là JPG, PNG hoặc WEBP và tối đa 50 MB mỗi file."); return;}
    setImages(old => [...old, ...selected.map(file => ({id: uniqueId(), file}))]); setError("");
  }
  function addVideo(file: File | null) {
    if (!file) return;
    if (!["video/mp4","video/webm"].includes(file.type) || file.size > MAX_SIZE || !file.size) {setError("Video phải là MP4 hoặc WEBM, tối đa 50 MB."); return;}
    setVideo(file); setError("");
  }
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy.current || success) return;
    setError("");
    if (buildingId !== null && !building) {setError(buildingNote || "Đang tải thông tin tòa nhà, vui lòng chờ."); return;}
    const required = building ? [roomName,form.city,form.district,form.ward,form.street,...(building.has_owner ? [] : [form.owner_phone])] : [roomName,form.city,form.district,form.ward,form.street,form.real_address,form.owner_phone];
    if (!required.every(s => s.trim()) || !(Number(form.price)>0)) {setError("Vui lòng nhập đầy đủ thông tin bắt buộc và giá thuê hợp lệ."); return;}
    const floorNumber = floor.trim() === "" ? null : Number(floor);
    if (building && floorNumber !== null && !(Number.isInteger(floorNumber) && floorNumber >= -5 && floorNumber <= 200)) {setError("Tầng phải là số nguyên từ -5 đến 200."); return;}
    if (form.commission_type && form.commission_type !== "negotiable" && !form.commission_value.trim()) {setError("Vui lòng nhập giá trị hoa hồng."); return;}
    if (building && clashes.length && !window.confirm(`Số phòng "${unit.trim()}" đã có trong tòa nhà (${clashes.map(c => c.code ?? "chưa có mã").join(", ")}). Vẫn đăng thành một phòng mới?`)) return;
    if (form.deposit_amount.trim() !== "") {
    const months = Number(form.deposit_amount);
    const amount = Math.round(months * Math.round(Number(form.price) * 1000000));
    if (!Number.isFinite(months) || months < 0 || !Number.isSafeInteger(amount) || amount < 0 || amount > 999999990000) {
        setError("Số tháng cọc không hợp lệ.");
        return;
    }
}
busy.current = true; setLoading(true);
    let uploaded = 0;
    try {
      setProgress("Kiểm tra tài khoản...");
      const actor = await apiFetch<AuthActor>("/api/v1/auth/me");
      if (!actor || !["admin","saler"].includes(actor.role)) throw new Error("Tài khoản không có quyền đăng phòng.");
      const nullable = (s: string) => s.trim() || null;
      const number = (s: string) => s.trim() === "" ? null : Number(s);
      if (!createdRoom.current) {
        setProgress("Đang lưu thông tin phòng...");
        const res = await apiFetch<{ id: string; room_code: string; approval_status: string }>("/api/v1/rooms", {
          method: "POST",
          body: JSON.stringify({
            room_code: nullable(form.room_code)?.toUpperCase() ?? null,
            room_name: roomName.trim(),
            building_id: building?.id ?? null,
            floor: building ? floorNumber : null,
            unit_label: building ? (unit.trim() || null) : null,
            city: nullable(form.city),
            district: nullable(form.district),
            ward: nullable(form.ward),
            street: nullable(form.street),
            real_address: nullable(form.real_address) ?? (building ? form.street.trim() : null),
            price: Math.round(Number(form.price) * 1000000),
            area: number(form.area),
            design: nullable(form.design),
            move_in_time: nullable(form.move_in_time),
            deposit_months: number(form.deposit_amount),
            description: nullable(form.description),
            owner_name: nullable(form.owner_name),
            owner_phone: nullable(form.owner_phone),
            owner_zalo: nullable(form.owner_zalo) ?? nullable(form.owner_phone),
            commission_type: nullable(form.commission_type),
            commission_value: !form.commission_type || form.commission_type === "negotiable" ? null : form.commission_type === "fixed" ? Math.round(Number(form.commission_value) * 1000000) : number(form.commission_value),
            commission_policy: nullable(form.commission_policy),
            commission_payment_terms: nullable(form.commission_payment_terms),
            minimum_lease_months: number(form.minimum_lease_months),
            internal_note: nullable(form.internal_note),
          }),
        });
        if (!res?.id) throw new Error("Chưa nhận được mã phòng. Vui lòng thử lại.");
        createdRoom.current = { id: res.id, code: res.room_code ?? null, approval: res.approval_status ?? null };
      }

      const targetRoom = createdRoom.current;
      for (let i = 0; i < images.length; i++) {
        setProgress(`Đang tải ảnh ${i + 1}/${images.length}...`);
        const optimized = await optimizeRoomPhoto(images[i].file);
        const fd = new FormData();
        fd.append("file", optimized);
        await apiUpload(`/api/v1/media/rooms/${encodeURIComponent(targetRoom.id)}?type=image&cover=${i === 0}`, fd);
        uploaded++;
      }
      if (video) {
        setProgress("Đang tải video...");
        const fd = new FormData();
        fd.append("file", video);
        await apiUpload(`/api/v1/media/rooms/${encodeURIComponent(targetRoom.id)}?type=video&cover=false`, fd);
        uploaded++;
      }

      createdRoom.current = null;
      if (building) {
        setPosted({ code: targetRoom.code, approval: targetRoom.approval, existed: false });
      }
      setSuccess(true);
    } catch(err: unknown) {
      const detail = err instanceof Error ? err.message : typeof err === "object" && err !== null && "message" in err ? String(err.message) : String(err);
      setError(detail + (uploaded ? " Đã lưu phòng và tải một số tệp; bấm gửi lại để tiếp tục hoặc kiểm tra trong kho phòng." : ""));
    } finally {busy.current=false;setLoading(false);setProgress("");}
  }
  return <main className="nr-page"><div className="nr-container">
    <StaffPostNavigation disabled={loading} fallback={<Link className="nr-back" href="/">← Trang chủ</Link>}>
    <header className="nr-hero"><small>HATI LIVING / NGUỒN PHÒNG</small><h1>Đăng phòng mới</h1><p>Thêm nguồn phòng vào hệ thống để quản lý kiểm tra và phê duyệt.</p></header>
    {buildingId!==null&&!success&&<section className="nr-section" role={building?undefined:"status"}>{building?<><div className="bs-bar"><h2>Đăng phòng trong tòa nhà: {building.code?<span className="bs-code">{building.code}</span>:null}{building.name}</h2><div className="bs-actions"><button type="button" className={bulk?"nr-secondary":"nr-primary bs-bulk"} disabled={loading} aria-pressed={bulk} onClick={()=>setBulk(b=>!b)}>{bulk?"Đăng từng phòng":"Đăng nhiều phòng"}</button><button type="button" className="nr-secondary" disabled={loading} onClick={()=>{setBulk(false);changeBuilding();}}>Đổi tòa nhà</button></div></div><p>Vị trí công khai lấy theo tòa nhà: {[building.street,building.ward,building.district,building.city].filter(Boolean).join(", ")}. {building.has_owner?"Có thể để trống địa chỉ thực tế và số chủ nhà: hệ thống dùng thông tin đã lưu ở tòa nhà.":"Có thể để trống địa chỉ thực tế; tòa nhà chưa có số chủ nhà nên cần nhập ở bước Nội bộ."}</p>{!bulk&&<FloorMap rooms={rooms} manage={manage} picked={picked} disabled={loading} onPick={setPicked} onCopy={copyRoom} onNew={newOnFloor}/>}{mapNote&&<p className="bs-note" role="status">{mapNote}</p>}</>:buildingNote?<><p className="nr-error" role="alert">{buildingNote}</p><button type="button" className="nr-secondary" onClick={leaveBuilding}>Đăng phòng không thuộc tòa nhà</button></>:<p>Đang tải thông tin tòa nhà…</p>}</section>}
    {ready && buildingId === null && !solo && !success && <BuildingStep onPick={chooseBuilding} onSolo={() => setSolo(true)} />}
    {solo && buildingId === null && !success && <section className="nr-section bs-bar"><p><strong>Phòng lẻ, không thuộc tòa nhà.</strong> Nhập vị trí và chủ nhà ở các bước dưới.</p><button type="button" className="nr-secondary" disabled={loading} onClick={() => setSolo(false)}>Chọn tòa nhà</button></section>}
    {!ready || (buildingId === null && !solo && !success) ? null : bulk && building && !success ? <BulkPost building={building} rooms={rooms} onClose={()=>setBulk(false)} onPosted={()=>setReload(n=>n+1)}/> : success && building ? <section className="nr-section nr-success" role="status"><h2>{posted?.existed ? "Phòng này đã được gửi trước đó" : "Đã đăng phòng vào tòa nhà!"}</h2><p>Mã phòng: <strong>{posted?.code ?? "đang cập nhật"}</strong> · Tòa nhà {building.name}{!posted?.existed && floor.trim() ? ` · Tầng ${floor.trim()}` : ""}{!posted?.existed && unit.trim() ? ` · ${unit.trim()}` : ""}</p><p>{posted?.approval === "approved" ? "Phòng đã được duyệt." : "Phòng đang chờ Admin hoặc Manager phê duyệt và chưa xuất hiện trên trang chủ."}</p><button className="nr-primary" onClick={()=>{setImages([]);setVideo(null);setUnit("");setPosted(null);setSuccess(false);setMapNote("");setReload(n=>n+1);}}>Đăng tiếp phòng tương tự</button><button className="nr-secondary" onClick={()=>{setForm({...initial,city:building.city,district:building.district,ward:building.ward,street:building.street,description:building.public_note ?? ""});setImages([]);setVideo(null);setFloor("");setUnit("");setPosted(null);setSuccess(false);setPicked(null);setMapNote("");setReload(n=>n+1);}}>Đăng phòng khác trong tòa nhà</button><button className="nr-secondary" onClick={()=>{router.push(`/buildings/${building.id}`);router.refresh();}}>Về tòa nhà</button></section> : success ? <section className="nr-section nr-success" role="status"><h2>Đã gửi phòng thành công!</h2><p>Phòng đang chờ Admin hoặc Manager phê duyệt và chưa xuất hiện trên trang chủ.</p><button className="nr-primary" onClick={()=>{router.replace("/");router.refresh();}}>Về trang chủ</button><button className="nr-secondary" onClick={()=>{setForm(initial);setImages([]);setVideo(null);setSuccess(false);setSolo(false);}}>Đăng phòng khác</button></section> : <form onSubmit={submit}><fieldset disabled={loading}>
<ListingWorkspace form={{...form, room_name: roomName, ...(building ? {real_address: form.real_address || "Theo tòa nhà", owner_phone: form.owner_phone || (building.has_owner ? "Theo tòa nhà" : "")} : {})}} images={images} video={video} loading={loading} priceScale={1000000} fixedScale={1000000} onDescription={v=>change("description",v)} onPrice={v=>change("price",v)} onDesign={v=>change("design",v)} onCover={id=>setImages(old=>{const chosen=old.find(im=>im.id===id);return chosen?[chosen,...old.filter(im=>im.id!==id)]:old;})} onMove={(id,delta)=>setImages(old=>{const i=old.findIndex(im=>im.id===id),j=i+delta;if(i<0||j<0||j>=old.length)return old;const next=[...old];[next[i],next[j]]=[next[j],next[i]];return next;})}>

    <Section n="01" title="Thông tin cơ bản" note="Thông tin này có thể xuất hiện trên trang khách hàng sau khi duyệt."><div className="nr-grid">
        <div className="nr-wide">
          <LocationPicker
            value={{
              city: form.city,
              district: form.district,
              ward: form.ward,
              street: form.street
            }}
            onChange={location =>
              setForm(old => ({...old, ...location}))
            }
            required
            disabled={loading || buildingId !== null}
          />
        </div>

      {field("room_code","Mã phòng (tùy chọn)",{placeholder:"Để trống để hệ thống tự sinh (VD: HT-000001)"})}
      {field("price","Giá thuê (triệu/tháng)",{required:true,type:"number",min:"0.01",max:"9999.99",step:"0.01"})}{field("area","Diện tích (m²)",{type:"number",min:"0.01",max:"999999.99",step:"0.01"})}
      <label className="nr-field">Thiết kế phòng<select required value={form.design} onChange={e=>change("design",e.target.value)}><option value="">Chọn thiết kế</option>{[["studio","Studio"],["duplex","Duplex"],["1pn","1 phòng ngủ"],["2pn","2 phòng ngủ"],["3pn","3 phòng ngủ"],["gac","Có gác"]].map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
      {field("move_in_time","Thời gian vào ở",{placeholder:"Ví dụ: Ở ngay"})}
{field("deposit_amount","Số tháng cọc",{type:"number",min:"0",max:"999999.99",step:"0.01"})}
{building&&<><label className="nr-field">Tầng<input value={floor} onChange={e=>setFloor(e.target.value)} type="number" min="-5" max="200" step="1" placeholder="Ví dụ: 3"/></label><label className="nr-field">Số phòng / căn trong tòa nhà<input id="nr-unit" value={unit} onChange={e=>setUnit(e.target.value)} maxLength={30} placeholder={unitHint ? `Ví dụ: ${unitHint}` : "Ví dụ: P.302"}/></label>{clashes.length>0&&<p className="nr-wide bs-clash" role="status">Số phòng này đã có trong tòa nhà: {clashes.map(c=>c.code??"chưa có mã").join(", ")}. Kiểm tra lại để không tạo tin trùng; nếu phòng cũ đã trống lại, hãy mở tin cũ thay vì đăng mới.</p>}</>}
    </div></Section>
    <Section n="02" title="Hình ảnh và video" note="Không tải giấy tờ, số điện thoại hoặc thông tin riêng tư lên media công khai."><div className="nr-media-input"><label>Hình ảnh ({images.length}/10)<input type="file" multiple accept="image/jpeg,image/png,image/webp" onChange={e=>{addImages(e.target.files);e.target.value="";}}/></label></div><div className="nr-previews">{images.map(item=><div key={item.id}><Preview file={item.file}/><button type="button" className="nr-remove" onClick={()=>setImages(old=>old.filter(i=>i.id!==item.id))}>Xóa ảnh</button></div>)}</div><div className="nr-media-input"><label>Video (tối đa 50 MB)<input type="file" accept="video/mp4,video/webm" onChange={e=>{addVideo(e.target.files?.[0]??null);e.target.value="";}}/></label></div>{video&&<div className="nr-video"><Preview file={video} video/><button type="button" className="nr-remove" onClick={()=>setVideo(null)}>Xóa video</button></div>}</Section>
    <Section n="03" title="Mô tả, chi phí và chính sách thuê" note="Không bắt buộc. Nhập nhanh hoặc dán nội dung đã xác nhận được phép chia sẻ.">
      {/* HATI_D05_QUICK_DESCRIPTION */}
      {field("description","Nội dung công khai",{multiline:true,rows:7,placeholder:"Điện: ... đ/kWh\nNước: ... đ/người hoặc m³\nXe: ... đ/tháng\nDịch vụ: ... đ/tháng\nNội thất, tiện ích: ...\nQuy định thuê: ..."})}
      <p style={{fontSize:12,lineHeight:1.6,color:"#64748B",margin:"8px 0 0"}}>Có thể dán một lần toàn bộ chi phí và quy định. Chỉ nhập nội dung được phép gửi khách; không dán số điện thoại chủ nhà, địa chỉ thực tế, hoa hồng hoặc ghi chú nội bộ. Tiền cọc vẫn nhập ở ô số tháng cọc hiện có. Kiểm tra nội dung ở bước Xem trước.</p>
    </Section>
    <Section n="04" title="Thông tin chủ nhà" note={!building?"Nội bộ – chỉ quản lý được đọc trực tiếp.":building.has_owner?"Nội bộ – chỉ quản lý được đọc trực tiếp. Để trống sẽ dùng địa chỉ và chủ nhà đã lưu ở tòa nhà.":"Nội bộ – chỉ quản lý được đọc trực tiếp. Để trống địa chỉ sẽ dùng địa chỉ tòa nhà; tòa nhà chưa có số chủ nhà nên cần nhập số điện thoại."}><div className="nr-grid">{field("real_address","Địa chỉ thực tế",{required:!building,placeholder:building?"Để trống sẽ dùng địa chỉ của tòa nhà":undefined})}{field("owner_name","Tên chủ nhà")}{field("owner_phone","Số điện thoại chủ nhà",{required:!building?.has_owner,type:"tel",placeholder:building?.has_owner?"Để trống sẽ dùng số của tòa nhà":undefined})}{field("owner_zalo","Zalo chủ nhà",{placeholder:"Để trống sẽ lấy số điện thoại chủ nhà"})}{field("owner_note","Ghi chú chủ nhà",{multiline:true})}</div></Section>
        <Section n="05" title="Hoa hồng chủ nhà trả" note="Thông tin nội bộ dành cho quản lý.">
      <div className="nr-grid">

        <div className="nr-field nr-wide">
          <span>Hình thức nhận hoa hồng</span>
          <div className="nr-options">
            {[
              ["percentage","Theo phần trăm"],
              ["fixed","Tiền cố định"],
              ["negotiable","Thỏa thuận sau"]
            ].map(([value,label])=>(
              <button
                key={value}
                type="button"
                className={`nr-choice ${form.commission_type===value?"active":""}`}
                onClick={()=>{
                  change("commission_type",value);
                  change("commission_value","");
                }}
              >{label}</button>
            ))}
          </div>
        </div>

        {form.commission_type==="percentage"&&(
          <div className="nr-field nr-wide">
            <span>Chọn nhanh hoa hồng</span>
            <div className="nr-options">
              {["25","50","75","100"].map(value=>(
                <button
                  key={value}
                  type="button"
                  className={`nr-choice ${form.commission_value===value?"active":""}`}
                  onClick={()=>change("commission_value",value)}
                >{value}%</button>
              ))}
            </div>
            {field("commission_value","Hoa hồng (% tiền thuê tháng)",{
              required:true,type:"number",min:"0",max:"100",step:"0.01"
            })}
          </div>
        )}

        {form.commission_type==="fixed"&&
          field("commission_value","Hoa hồng (triệu đồng)",{
            required:true,type:"number",min:"0",max:"999999.99",step:"0.01"
          })
        }

        <div className="nr-commission-preview nr-wide">
          <span>Hoa hồng dự kiến</span>
          <strong>
            {!form.commission_type||form.commission_type==="negotiable"||!form.commission_value.trim()
              ?"Chưa xác định"
              :new Intl.NumberFormat("vi-VN",{
                style:"currency",
                currency:"VND",
                maximumFractionDigits:0
              }).format(Math.round(
                form.commission_type==="percentage"
                  ?Number(form.price||0)*1000000*Number(form.commission_value)/100
                  :Number(form.commission_value)*1000000
              ))
            }
          </strong>
          <small>Khoản tiền chủ nhà dự kiến trả cho HATI LIVING.</small>
        </div>

        <div className="nr-field nr-wide">
          
          {field("minimum_lease_months","Thời hạn hợp đồng tối thiểu (tháng)",{
            type:"number",min:"1",max:"2147483647",step:"1"
          })}
        </div>

        <div className="nr-field nr-wide">
          <span>Thời điểm nhận hoa hồng</span>
          <div className="nr-options">
            {[
              "Khi khách đặt cọc",
              "Khi ký hợp đồng",
              "Khi khách vào ở",
              "Khác"
            ].map(value=>(
              <button
                key={value}
                type="button"
                className={`nr-choice ${form.commission_payment_terms===value?"active":""}`}
                onClick={()=>change("commission_payment_terms",value)}
              >{value}</button>
            ))}
          </div>
          {field("commission_payment_terms","Điều kiện thanh toán cụ thể",{
            placeholder:"Bổ sung nếu có"
          })}
        </div>

        {field("commission_policy","Ghi chú chính sách hoa hồng",{
          multiline:true,
          placeholder:"Ví dụ: Hợp đồng 6 tháng nhận 50%, 12 tháng nhận 100%..."
        })}

        {field("internal_note","Ghi chú nội bộ khác",{
          multiline:true
        })}

      </div>
    </Section>
    {error&&<p className="nr-error" role="alert">{error}</p>}
    <div className="nr-actions"><Link className="nr-secondary" href={building ? `/buildings/${building.id}` : "/"} aria-disabled={loading} onClick={e=>{if(loading)e.preventDefault();}}>Hủy</Link><button type="submit" className="nr-primary" disabled={loading}>{loading?progress||"Đang xử lý...":"Gửi phòng chờ phê duyệt"}</button></div>
    
</ListingWorkspace>
</fieldset></form>}
  </StaffPostNavigation></div></main>;
}






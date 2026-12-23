"use client";

import { effectiveRoomPrice } from "@/components/hati-room/similar-room-ranking";
import { useMemo, useState } from "react";
import { MapPin, Wallet, Maximize2, House, Heart, CalendarDays, ArrowDownUp, Check, RotateCcw, LayoutGrid, BedDouble, Layers, DoorOpen } from "lucide-react";
import * as locationData from "@/lib/location-data";
import type { LiveRoom, RoomKind } from "./live-data";

export type Filters = {
  category: "all" | Exclude<RoomKind, "other">;
  district: string; ward: string; street: string;
  price: "all" | "under5" | "5to8" | "8to12" | "over12";
  sort: "newest" | "price_asc" | "price_desc" | "area_desc";
  favoritesOnly: boolean; immediate: boolean;
  minPrice: string; maxPrice: string; minArea: string; maxArea: string;
};
export const INITIAL: Filters = { category:"all", district:"all", ward:"all", street:"", price:"all", sort:"newest", favoritesOnly:false, immediate:false, minPrice:"", maxPrice:"", minArea:"", maxArea:"" };
const normalize = (s: string) => s.toLocaleLowerCase("vi").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g,"d").trim();
const same = (a:string,b:string) => normalize(a) === normalize(b);
const unique = (values:string[]) => [...new Map(values.filter(v=>v.trim()).map(v=>[normalize(v),v])).values()].sort((a,b)=>a.localeCompare(b,"vi"));
type WardMap = Record<string, readonly string[]>;
function isWardMap(value: unknown): value is WardMap {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const map = value as Record<string,unknown>;
  return Array.isArray(map["Gò Vấp"]) && Array.isArray(map["Bình Thạnh"]) && Object.values(map).every(v=>Array.isArray(v)&&v.every(x=>typeof x==="string"));
}
// Use the project's existing exported catalog, not a duplicate hardcoded list.
const catalog: WardMap = ((Object.values(locationData) as unknown[]).find(isWardMap) as WardMap | undefined) ?? {};
const configuredDistricts = Object.keys(catalog);
export function getDistricts(rooms:LiveRoom[]) { return unique([...configuredDistricts,...rooms.map(r=>r.district)]); }
function getWards(district:string,rooms:LiveRoom[]) {
  if(district==="all") return [];
  return unique([...Object.entries(catalog).filter(([d])=>same(d,district)).flatMap(([,w])=>[...w]),...rooms.filter(r=>same(r.district,district)).map(r=>r.ward)]);
}
export function changeFilter<K extends keyof Filters>(old:Filters,key:K,value:Filters[K]):Filters {
  return {...old,...(key==="district"?{ward:"all",street:""}:{}),...(key==="price"?{minPrice:"",maxPrice:""}:{}),...(key==="minPrice"||key==="maxPrice"?{price:"all" as const}:{}),[key]:value};
}
const inRange=(n:number|null,lo:string,hi:string)=> (!lo&&!hi)||(n!==null&&Number.isFinite(n)&&(!lo||n>=Number(lo))&&(!hi||n<=Number(hi)));
const validRange=(lo:string,hi:string)=>[lo,hi].every(v=>!v||(Number.isFinite(Number(v))&&Number(v)>=0))&&(!lo||!hi||Number(lo)<=Number(hi));
const priceMatches=(v:number,p:Filters["price"])=>p==="all"||(p==="under5"&&v<5000000)||(p==="5to8"&&v>=5000000&&v<8000000)||(p==="8to12"&&v>=8000000&&v<12000000)||(p==="over12"&&v>=12000000);
export function filterRooms(rooms:LiveRoom[],f:Filters,keyword:string,favorites:string[]) {
  const q=normalize(keyword);
  const result=rooms.filter(r=>(!q||normalize([r.title,r.address,r.design,r.district,r.ward,r.street].join(" ")).includes(q))&&
    (f.category==="all"||r.kind===f.category)&&(f.district==="all"||same(r.district,f.district))&&
    (f.ward==="all"||same(r.ward,f.ward))&&(!f.street.trim()||normalize(r.street).includes(normalize(f.street)))&&
    priceMatches(effectiveRoomPrice(r),f.price)&&inRange(effectiveRoomPrice(r)/1000000,f.minPrice,f.maxPrice)&&inRange(r.area,f.minArea,f.maxArea)&&
    (!f.immediate||r.status==="Vào ở ngay")&&(!f.favoritesOnly||favorites.includes(r.id)));
  if(f.sort==="price_asc") result.sort((a,b)=>effectiveRoomPrice(a)-effectiveRoomPrice(b));
  if(f.sort==="price_desc") result.sort((a,b)=>effectiveRoomPrice(b)-effectiveRoomPrice(a));
  if(f.sort==="area_desc") result.sort((a,b)=>(b.area??-1)-(a.area??-1));
  return result;
}
export function activeFilterCount(f:Filters) { return Number(f.category!=="all")+Number(f.district!=="all")+Number(f.ward!=="all")+Number(!!f.street.trim())+Number(f.price!=="all"||!!f.minPrice||!!f.maxPrice)+Number(!!f.minArea||!!f.maxArea)+Number(f.immediate)+Number(f.favoritesOnly)+Number(f.sort!=="newest"); }
const prices = [["all","Tất cả"],["under5","Dưới 5 triệu"],["5to8","5–dưới 8 triệu"],["8to12","8–dưới 12 triệu"],["over12","Từ 12 triệu"]] as const;
const categories = [["all","Tất cả",LayoutGrid],["studio","Studio",BedDouble],["loft","Có gác",Layers],["1pn","1PN",DoorOpen],["2pn","2PN",BedDouble]] as const;
const areas = [["","","Tất cả"],["0","20","Đến 20 m²"],["20","30","20–30 m²"],["30","40","30–40 m²"],["40","60","40–60 m²"],["60","","Từ 60 m²"]] as const;
const sorts = [["newest","Mới nhất"],["price_asc","Giá thấp đến cao"],["price_desc","Giá cao đến thấp"],["area_desc","Diện tích lớn nhất"]] as const;
function Range({label,lo,hi,onLo,onHi}:{label:string;lo:string;hi:string;onLo:(v:string)=>void;onHi:(v:string)=>void}) {
 return <div className="sf-range"><label><span>Từ ({label})</span><input type="number" min="0" step="any" inputMode="decimal" value={lo} onChange={e=>onLo(e.target.value)} placeholder="Không giới hạn"/></label><label><span>Đến ({label})</span><input type="number" min="0" step="any" inputMode="decimal" value={hi} onChange={e=>onHi(e.target.value)} placeholder="Không giới hạn"/></label></div>;
}
export function SmartFilterPro({filters,rooms,keyword,favorites,onApply}:{filters:Filters;rooms:LiveRoom[];keyword:string;favorites:string[];onApply:(f:Filters)=>void}) {
 const [draft,setDraft]=useState<Filters>({...filters});
 const update=<K extends keyof Filters>(key:K,value:Filters[K])=>setDraft(old=>changeFilter(old,key,value));
 const districts=useMemo(()=>getDistricts(rooms),[rooms]);
 const wards=useMemo(()=>getWards(draft.district,rooms),[draft.district,rooms]);
 const valid=validRange(draft.minPrice,draft.maxPrice)&&validRange(draft.minArea,draft.maxArea);
 const count=valid?filterRooms(rooms,draft,keyword,favorites).length:0;
 const priceData=useMemo(()=>{
   const data=rooms.map(r=>effectiveRoomPrice(r)/1000000).filter(v=>Number.isFinite(v)&&v>=0);
   const max=Math.max(1,...data); const step=Math.ceil(max/12*2)/2;
   const bins=Array.from({length:12},()=>0);
   data.forEach(v=>bins[Math.min(11,Math.floor(v/step))]++);
   return {bins,step,max:step*12,peak:Math.max(1,...bins)};
 },[rooms]);
 const selectedPrice=(value:number)=>priceMatches(value*1000000,draft.price)&&inRange(value,draft.minPrice,draft.maxPrice);
 return <div className="sf-shell">
   <div className="sf-body">
     <div className="sf-intro"><span>SMART FILTER PRO</span><p>Chọn tiêu chí phù hợp, xem số phòng theo thời gian thực.</p></div>
     <section className="sf-section"><h3><MapPin size={19}/> Vị trí <small>Khu vực · Phường · Đường</small></h3>
       <label className="sf-label">Khu vực<select value={draft.district} onChange={e=>update("district",e.target.value)}><option value="all">Tất cả khu vực</option>{districts.map(d=><option key={d} value={d}>{d}</option>)}</select></label>
       <span className="sf-label">Phường / xã</span>
       {draft.district==="all"?<p className="sf-note">Chọn khu vực để xem các phường tương ứng.</p>:<div className="sf-wards"><button type="button" className="sf-chip" aria-pressed={draft.ward==="all"} onClick={()=>update("ward","all")}>Tất cả</button>{wards.map(w=><button type="button" key={w} className="sf-chip" aria-pressed={same(draft.ward,w)} onClick={()=>update("ward",w)}>{w}{same(draft.ward,w)&&<Check size={13}/>}</button>)}</div>}
       <label className="sf-label">Tên đường<input value={draft.street} onChange={e=>update("street",e.target.value)} placeholder="Ví dụ: Quang Trung"/></label>
       {!configuredDistricts.length&&<p className="sf-note">Danh mục khu vực chưa được xuất từ file cấu hình; đang dùng khu vực và phường có trong dữ liệu phòng.</p>}
     </section>
     <section className="sf-section"><h3><Wallet size={19}/> Giá thuê <small>Triệu đồng/tháng</small></h3>
       {rooms.length>0&&<><div className="sf-hist" aria-label="Phân bố giá phòng đã tải">{priceData.bins.map((n,i)=><span key={i} title={`${n} phòng`} style={{height:`${Math.max(4,n/priceData.peak*100)}%`,background:selectedPrice((i+.5)*priceData.step)?"#F28522":"#DCE4EF"}}/>)}</div><div className="sf-hist-label"><span>0 triệu</span><span>{priceData.max.toLocaleString("vi-VN")} triệu</span></div><p className="sf-note">Phân bố từ danh sách phòng được phép xem; màu cam biểu thị vùng giá chọn gần đúng.</p></>}
       <div className="sf-chips">{prices.map(([v,l])=><button type="button" className="sf-chip" key={v} aria-pressed={draft.price===v&&!draft.minPrice&&!draft.maxPrice} onClick={()=>update("price",v)}>{l}</button>)}</div>
       <Range label="triệu" lo={draft.minPrice} hi={draft.maxPrice} onLo={v=>update("minPrice",v)} onHi={v=>update("maxPrice",v)}/>
     </section>
     <section className="sf-section"><h3><House size={19}/> Thiết kế phòng</h3><div className="sf-types">{categories.map(([v,l,Icon])=><button type="button" className="sf-chip" key={v} aria-pressed={draft.category===v} onClick={()=>update("category",v)}><Icon size={22}/>{l}</button>)}</div></section>
     <section className="sf-section"><h3><Maximize2 size={19}/> Diện tích</h3><div className="sf-chips">{areas.map(([lo,hi,l])=><button type="button" className="sf-chip" key={l} aria-pressed={draft.minArea===lo&&draft.maxArea===hi} onClick={()=>setDraft(old=>({...old,minArea:lo,maxArea:hi}))}>{l}</button>)}</div><Range label="m²" lo={draft.minArea} hi={draft.maxArea} onLo={v=>update("minArea",v)} onHi={v=>update("maxArea",v)}/></section>
     <section className="sf-section"><h3><CalendarDays size={19}/> Nhu cầu vào ở</h3><label className="sf-switch"><span>Chỉ phòng xác định ở ngay</span><input type="checkbox" checked={draft.immediate} onChange={e=>update("immediate",e.target.checked)}/></label><label className="sf-switch"><span><Heart size={16}/> Phòng yêu thích ({favorites.length})</span><input type="checkbox" checked={draft.favoritesOnly} onChange={e=>update("favoritesOnly",e.target.checked)}/></label></section>
     <section className="sf-section"><h3><ArrowDownUp size={19}/> Sắp xếp</h3><div className="sf-chips">{sorts.map(([v,l])=><button type="button" key={v} className="sf-chip" aria-pressed={draft.sort===v} onClick={()=>update("sort",v)}>{l}</button>)}</div></section>
     {!valid&&<p className="sf-error" role="alert">Giá và diện tích phải không âm, mức tối thiểu không được lớn hơn tối đa.</p>}
   </div>
   <footer className="sf-footer"><button type="button" className="sf-reset" onClick={()=>setDraft({...INITIAL})}><RotateCcw size={16}/> Đặt lại</button><button type="button" className="sf-apply" disabled={!valid} onClick={()=>onApply(draft)}><span aria-live="polite">Xem {count} phòng</span></button></footer>
 </div>;
}

// HATI_HOME_DISCOUNT_SYNC_V1

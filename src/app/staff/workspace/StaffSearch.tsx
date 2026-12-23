'use client';
import {useState,type ReactNode} from 'react';
import {Search,X,ScanLine,SlidersHorizontal,LayoutGrid,BedDouble,Layers,DoorOpen,Building2,MapPin,Wallet,ArrowDownUp,ChevronDown,Heart,KeyRound,Ellipsis} from 'lucide-react';
import {DESIGNS} from './staff-design';
import s from './staff-search.module.css';
type Props={q:string;onQuery:(v:string)=>void;design:string;designs:readonly string[];onDesign:(v:string)=>void;district:string;districts:readonly string[];onDistrict:(v:string)=>void;min:string;max:string;onPrice:(min:string,max:string)=>void;sort:string;onSort:(v:string)=>void;onAdvanced:()=>void;visual?:ReactNode;immediate?:boolean;onImmediate?:()=>void;saved?:boolean;onSaved?:()=>void;onReset?:()=>void;advancedOpen?:boolean};
const prices=[['','Mọi mức giá','',''],['low','Dưới 3 triệu','','3'],['3-5','3–5 triệu','3','5'],['5-8','5–8 triệu','5','8'],['8-10','8–10 triệu','8','10'],['10-15','10–15 triệu','10','15'],['high','Từ 15 triệu','15','']];
function DesignIcon({name}:{name:string}){const I=name==='Tất cả'?LayoutGrid:name==='Studio'||name==='2PN'?BedDouble:name==='Có gác'||name==='Duplex'?Layers:name==='1PN'||name==='3PN'?DoorOpen:name==='Khác'?Ellipsis:Building2;return <I size={15} strokeWidth={1.9} aria-hidden="true"/>;}
export default function StaffSearch(p:Props){
 const [more,setMore]=useState(false);
 const primary=['Studio','Duplex','1PN','2PN'];
 const designs=[...new Set([...DESIGNS,...p.designs,...(p.design?[p.design]:[])])].filter(d=>d&&d!=='Tất cả');
 const price=prices.find(x=>x[2]===p.min&&x[3]===p.max)?.[0]??'custom';
 return <section className={s.root} aria-label="Tìm kiếm và lọc phòng">
  <div className={s.top}><div className={s.inputBox}><Search size={21} strokeWidth={1.8} aria-hidden="true"/><input aria-label="Tìm phòng" placeholder="Tìm phòng, mã phòng, khu vực…" value={p.q} onChange={e=>p.onQuery(e.target.value)}/>{p.q&&<button type="button" className={s.clear} aria-label="Xóa từ khóa" onClick={()=>p.onQuery('')}><X size={17}/></button>}<div className={s.visual}>{p.visual??<button type="button" className={s.scanDisabled} disabled aria-label="Quét ảnh chưa được cài đặt" title="Chưa cài Visual Search"><ScanLine size={22}/></button>}</div></div><button type="button" className={s.advanced} aria-label="Bộ lọc nâng cao" aria-expanded={p.advancedOpen} title="Bộ lọc nâng cao" onClick={p.onAdvanced}><SlidersHorizontal size={22} strokeWidth={1.8}/></button></div>
  <div className={s.categories} role="group" aria-label="Thiết kế phòng">
   {['Tất cả',...primary].map((d,i)=><button type="button" key={d} className={s.category} aria-pressed={p.design===(i===0?'':d)} onClick={()=>{p.onDesign(i===0||p.design===d?'':d);setMore(false);}}><DesignIcon name={d}/><span>{d}</span></button>)}
   <button type="button" className={s.category} aria-expanded={more} aria-pressed={!!p.design&&!primary.includes(p.design)} aria-label="Thiết kế khác" onClick={()=>setMore(v=>!v)}><Ellipsis size={15} strokeWidth={1.9}/><span>Khác</span></button>
  </div>
  {more&&<div className={s.otherPanel} role="group" aria-label="Các thiết kế khác"><div className={s.otherHeader}><strong>Thiết kế khác</strong><button type="button" aria-label="Đóng danh mục" onClick={()=>setMore(false)}><X size={18}/></button></div><div className={s.otherGrid}>{designs.filter(d=>!primary.includes(d)).map(d=><button type="button" key={d} aria-pressed={p.design===d} onClick={()=>{p.onDesign(p.design===d?'':d);setMore(false);}}>{d}</button>)}</div></div>}
  {!more&&p.design&&!primary.includes(p.design)&&<div className={s.selection}>Thiết kế: <strong>{p.design}</strong><button type="button" aria-label="Bỏ lọc thiết kế" onClick={()=>p.onDesign('')}><X size={15}/></button></div>}
  <div className={s.filters}>
   <label className={s.select}><MapPin size={16} aria-hidden="true"/><select aria-label="Khu vực" value={p.district} onChange={e=>p.onDistrict(e.target.value)}><option value="">Khu vực</option>{[...new Set([...p.districts,...(p.district?[p.district]:[])])].filter(Boolean).map(d=><option key={d} value={d}>{d}</option>)}</select><ChevronDown size={14} aria-hidden="true"/></label>
   <label className={s.select}><Wallet size={16} aria-hidden="true"/><select aria-label="Khoảng giá" value={price} onChange={e=>{if(e.target.value==='custom'){p.onAdvanced();return;}const r=prices.find(x=>x[0]===e.target.value);if(r)p.onPrice(r[2],r[3]);}}>{prices.map(([v,l])=><option key={v} value={v}>{v?l:'Khoảng giá'}</option>)}<option value="custom">{price==='custom'?`${p.min||'0'} – ${p.max||'∞'} triệu`:'Tùy chỉnh...'}</option></select><ChevronDown size={14} aria-hidden="true"/></label>
   <label className={s.select}><ArrowDownUp size={16} aria-hidden="true"/><select aria-label="Sắp xếp" value={p.sort} onChange={e=>p.onSort(e.target.value)}><option value="newest">Mới nhất</option><option value="price_asc">Giá tăng dần</option><option value="price_desc">Giá giảm dần</option><option value="area_desc">Diện tích lớn</option></select><ChevronDown size={14} aria-hidden="true"/></label>
  </div>
  {(p.onImmediate||p.onSaved||p.onReset)&&<div className={s.extras}>{p.onImmediate&&<button type="button" aria-pressed={!!p.immediate} onClick={p.onImmediate}><KeyRound size={15}/>Ở ngay</button>}{p.onSaved&&<button type="button" aria-pressed={!!p.saved} onClick={p.onSaved}><Heart size={15}/>Đã lưu</button>}{p.onReset&&<button type="button" className={s.reset} onClick={()=>{p.onReset?.();setMore(false);}}>Đặt lại</button>}</div>}
 </section>;
}

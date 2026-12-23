"use client";
import {effectiveRoomPrice} from "../../../components/hati-room/similar-room-ranking"; // HATI_D09D_EFFECTIVE_PRICE
import { HatiHeaderLogo } from "@/components/LivoLogo";

// LIVO_EXEC_NEWS_V1
import {ExecutiveRail} from '@/components/livo-news/News';
import {NotificationBell} from '@/components/livo-notifications/NotificationCenter';

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { Menu, ArrowLeft, DoorOpen, House, Building2, Plus, Ellipsis, Search, SlidersHorizontal, LayoutGrid, List, Table2, MapPin, Clock, KeyRound, ClipboardCheck, CheckCircle, ChevronRight, X, RefreshCw, Image as ImageIcon, UsersRound, ArrowLeftRight, ContactRound, Check, Ban } from "lucide-react";
import { HatiBackLink } from "@/components/hati-navigation/HatiBackLink";
import { apiFetch } from "@/lib/api-client";
import { unitLabel } from "@/lib/hati-property.mjs";
import {roomImageRefs} from "@/lib/livo-room-media";
import {useMediaVisibility,useRoomMediaRefs} from "@/lib/use-livo-room-media";
import {indexRooms, noReviewFilters, reviewPredicate} from "./inventory-review";
import {loadInventorySnapshot,loadInventoryDetails,norm,money,designLabel,commissionText,freshness,createInventorySearchIndex,inventoryStreetMatches,validInventoryRange,summarizeInventory,type Room,type InventorySnapshot,type InventoryDetails} from "./inventory-data";
import {routes} from "./routes";
import "./premium.css";
import { InventoryFilterDrawer, activeCount, filterInventory, InventorySelect, sortOptions, type InventoryFilters, type AppliedFilterPayload } from "./filter-v46";
import "./filter-v46.css";
// LIVO INVENTORY V4.6 MOBILE
function Logo(){ return <HatiHeaderLogo/>; }
const APPROVAL:Record<string,string>={approved:"Đã duyệt",pending:"Chờ duyệt",rejected:"Từ chối"};
const STATUS:Record<string,string>={available:"Còn trống",reserved:"Giữ chỗ",rented:"Đã thuê",maintenance:"Bảo trì"};
type Mode="list"|"grid"|"table";
const NAV=[{label:"Trang chủ",href:"/",icon:House},{label:"Phòng",href:"/notifications",icon:DoorOpen},{label:"Đăng phòng",href:"/rooms/new",icon:Plus},{label:"Kho phòng",href:"/rooms/premium",icon:Building2},{label:"Lịch dẫn & CTV",href:"/visits",icon:UsersRound},{label:"Tài chính & Lương",href:"/finance",icon:ArrowLeftRight},{label:"Nhân viên",href:"/employees/premium",icon:ContactRound}];
function Pill({value,approval=false}:{value:string|null;approval?:boolean}){return <span className={`iv-pill iv-${value||"unknown"}`}>{(approval?APPROVAL:STATUS)[value||""]||"Chưa cập nhật"}</span>}
function Thumb({r}:{r:Room}){
 const raw=roomImageRefs(r.images)[0];
 const {ref,visible}=useMediaVisibility<HTMLDivElement>();
 const [url]=useRoomMediaRefs(raw?[raw]:[],visible);
 const [failed,setFailed]=useState<string|null>(null);
 return <div ref={ref} className="iv-thumb">{url&&failed!==url?<Image src={url} alt={r.room_name} fill unoptimized sizes="(max-width:767px) 50vw, 25vw" referrerPolicy="no-referrer" onError={()=>setFailed(url)}/>:<span><ImageIcon size={22}/>Chưa có ảnh</span>}</div>;
}
// Discounted rooms show the list price struck through, the price the customer pays, and the discount in percent.
function PriceTag({r}:{r:Room}){
 const pay=effectiveRoomPrice(r),list=Number(r.price),cut=pay>0&&pay<list;
 if(!cut)return <span>{money(pay)}</span>;
 return <><del className="iv-was">{money(list)}</del><span className="iv-now">{money(pay)}</span><small className="iv-cut">−{((1-pay/list)*100).toLocaleString("vi-VN",{maximumFractionDigits:1})}%</small></>;
}
export default function InventoryPremium(){
 const [street,setStreet]=useState("");const [minArea,setMinArea]=useState("");const [maxArea,setMaxArea]=useState("");const [detail,setDetail]=useState<string|null>(null);
 const [data,setData]=useState<InventorySnapshot|null>(null);const [error,setError]=useState("");const [loading,setLoading]=useState(true);const [retry,setRetry]=useState(0);const [mode,setMode]=useState<Mode>("list");const [q,setQ]=useState("");const [approval,setApproval]=useState("all");const [status,setStatus]=useState("all");const [district,setDistrict]=useState("all");const [ward,setWard]=useState("all");const [design,setDesign]=useState("all");const [sort,setSort]=useState("newest");const [min,setMin]=useState("");const [max,setMax]=useState("");const [showFilter,setShowFilter]=useState(false);const [menu,setMenu]=useState(false);const [selected,setSelected]=useState<string[]>([]);const [page,setPage]=useState(1);const pageSize=24;
 const [reviewBusyId,setReviewBusyId]=useState<string|null>(null);
 const [rejectTarget,setRejectTarget]=useState<{id:string;name:string}|null>(null);
 const [rejectReason,setRejectReason]=useState("");
 const [reviewMsg,setReviewMsg]=useState("");
 useEffect(()=>{if(!menu)return;const close=(event:KeyboardEvent)=>{if(event.key==="Escape")setMenu(false)};window.addEventListener("keydown",close);return()=>window.removeEventListener("keydown",close)},[menu]);
 useEffect(()=>{
  const onNotif=(ev:Event)=>{
   const d=(ev as CustomEvent<{kind?:string}>).detail;
   if(d?.kind==="room_pending")setRetry(n=>n+1);
  };
  window.addEventListener("hati:notification",onNotif);
  return()=>window.removeEventListener("hati:notification",onNotif);
 },[]);

 // LIVO_V97_MATCH
 useEffect(()=>{
   const hash=window.location.hash;
   if(!hash.startsWith("#livo-match?"))return;

   const p=new URLSearchParams(hash.slice(12));
   const low=p.get("min")||"";
   const high=p.get("max")||"";

   setApproval("approved");
   setStatus("available");
   setQ((p.get("district")||"").slice(0,200));

   const layout=(p.get("design")||"").trim().slice(0,80);
   if(layout)setDesign(designLabel(layout));

   if(validInventoryRange(low,high,1e6)){
     setMin(low);
     setMax(high);
   }

   setPage(1);

   window.history.replaceState(
     window.history.state,"",
     window.location.pathname+window.location.search
   );
 },[]);
 useEffect(()=>{setMode(window.matchMedia("(min-width: 1024px)").matches?"table":"list");},[]);
 useEffect(()=>{
   let active=true;
   const alive=()=>active;
   setLoading(true);setData(null);setError("");setSelected([]);setDetail(null);
   loadInventorySnapshot(alive)
     .then(d=>{if(alive())setData(d);})
     .catch(e=>{if(alive())setError(e instanceof Error?e.message:"Không thể tải dữ liệu");})
     .finally(()=>{if(alive())setLoading(false);});
   return()=>{active=false;};
 },[retry]);
 const rooms=useMemo(()=>data?.rooms??[],[data]);const buildings=data?.buildings;
 const buildingLink=(r:Room)=>{const b=buildings?.get(r.id);return b?<Link href={"/buildings/"+b.id} title={"Xem tòa nhà "+b.name}>▤ {unitLabel(b.code,b.unit)||b.name}</Link>:null;};
 const filters=useMemo<InventoryFilters>(()=>({approval,status,district,ward,design,sort,min,max}),[approval,status,district,ward,design,sort,min,max]);
 const [review,setReview]=useState(noReviewFilters);
 const reviewIndex=useMemo(()=>indexRooms(rooms),[rooms]);
 const searchIndex=useMemo(()=>createInventorySearchIndex(rooms,buildings),[rooms,buildings]);
 const areaError=!validInventoryRange(minArea,maxArea);
 const candidates=useMemo(()=>{
   if(areaError)return [];
   const needle=norm(street);
   const matches=reviewPredicate(reviewIndex,review);
   return rooms.filter(r=>matches(r)
     &&inventoryStreetMatches(r,needle,searchIndex)
     &&(!minArea||r.area!=null&&r.area>=Number(minArea))
     &&(!maxArea||r.area!=null&&r.area<=Number(maxArea)));
 },[rooms,reviewIndex,review,street,minArea,maxArea,areaError,searchIndex]);
 const filtered=useMemo(()=>filterInventory(candidates,q,filters,searchIndex),[candidates,q,filters,searchIndex]);
 const advancedCount=Number(!!street.trim())+Number(!!(minArea||maxArea))+Number(review.duplicate)+Number(review.unverified||!!review.before);
 const active=activeCount(filters)+advancedCount;
 function indicators(room:Room){
   const duplicate=reviewIndex.duplicate.has(room.id);
   if(!duplicate&&!review.before)return null;
   return <div className="iv-review-marks">
     {duplicate&&<span>Nghi trùng</span>}
     {review.before&&<span>Trước mốc xác minh</span>}
   </div>;
 }
 function applyFilters(p:AppliedFilterPayload){change(()=>{setApproval(p.filters.approval);setStatus(p.filters.status);setDistrict(p.filters.district);setWard(p.filters.ward);setDesign(p.filters.design);setSort(p.filters.sort);setMin(p.filters.min);setMax(p.filters.max);setStreet(p.street);setMinArea(p.minArea);setMaxArea(p.maxArea);setReview(p.review)});setShowFilter(false)}
 const pages=Math.max(1,Math.ceil(filtered.length/pageSize)),current=Math.min(page,pages);
 const roomsById=useMemo(
   ()=>new Map(rooms.map(r=>[r.id,r])),
   [rooms]
 );
 const visibleKey=JSON.stringify(
   filtered.slice((current-1)*pageSize,current*pageSize).map(r=>r.id)
 );
 const visible=useMemo(
   ()=>(JSON.parse(visibleKey) as string[]).map(id=>roomsById.get(id)!),
   [roomsById,visibleKey]
 );
 const includeNames=mode==="table";
 const [lookup,setLookup]=useState<{
   rows:Room[];
   result:InventoryDetails;
   includeNames:boolean
 }|null>(null);
 const details=lookup?.rows===visible&&lookup.includeNames===includeNames?lookup.result:null;
 useEffect(()=>{
   setLookup(null);
   if(!visible.length)return;
   let active=true;
   const timer=window.setTimeout(()=>{
     loadInventoryDetails(visible,()=>active,includeNames,data?.commissionsByRoom).then(result=>{
       if(active)setLookup({rows:visible,result,includeNames});
     }).catch(()=>{
       if(active)setLookup({rows:visible,includeNames,result:{names:{},commissions:{},warnings:["Không thể tải hoa hồng và tên người đăng."]}});
     });
   },150);
   return ()=>{active=false;window.clearTimeout(timer);};
 },[visible,includeNames,data]);
 const filteredIds=useMemo(()=>new Set(filtered.map(r=>r.id)),[filtered]);const selectedIds=useMemo(()=>new Set(selected),[selected]);const selectedVisible=selected.filter(id=>filteredIds.has(id));const allPage=visible.length>0&&visible.every(r=>selectedIds.has(r.id));
 function change(fn:()=>void){fn();setPage(1);setSelected([])} function reset(){change(()=>{setQ("");setReview(noReviewFilters);setStreet("");setMinArea("");setMaxArea("");setApproval("all");setStatus("all");setDistrict("all");setWard("all");setDesign("all");setSort("newest");setMin("");setMax("")})}function quick(a:string,s:string){change(()=>{setApproval(a);setStatus(s)})}
 const totals=useMemo(()=>summarizeInventory(rooms),[rooms]);
 const stats=[{label:"Tổng nguồn phòng",n:totals.total,a:"all",s:"all",icon:Building2},{label:"Chờ duyệt",n:totals.pending,a:"pending",s:"all",icon:ClipboardCheck},{label:"Sẵn sàng cho thuê",n:totals.available,a:"approved",s:"available",icon:KeyRound},{label:"Đã cho thuê",n:totals.rented,a:"all",s:"rented",icon:CheckCircle}];
 const commission=(r:Room)=>!details?"Đang tải…":!details.commissions[r.id]&&details.warnings.some(w=>w.includes("hoa hồng"))?"Không đọc được":commissionText(details.commissions[r.id]);const manage=(r:Room)=>`/rooms/${encodeURIComponent(r.id)}/manage/premium`;
 const navLink=(href:string)=>routes.includes(href); const title=(r:Room)=>r.room_name||"Chưa đặt tên";
 async function decideRoom(roomId:string,decision:"approved"|"rejected",reasonText?:string){
  if(reviewBusyId)return;
  if(decision==="rejected"&&!reasonText?.trim()){setReviewMsg("Vui lòng nhập lý do từ chối.");return;}
  setReviewBusyId(roomId);setReviewMsg("");
  try{
   await apiFetch(`/api/v1/rooms/${encodeURIComponent(roomId)}/review`,{
    method:"POST",
    body:JSON.stringify({decision,reason:decision==="rejected"?reasonText?.trim():null}),
   });
   setRejectTarget(null);setRejectReason("");setDetail(null);
   setReviewMsg(decision==="approved"?"Đã phê duyệt phòng thành công.":"Đã từ chối phòng.");
   setRetry(n=>n+1);
  }catch(e){
   setReviewMsg(e instanceof Error?e.message:"Không thể xử lý duyệt phòng.");
  }finally{setReviewBusyId(null);}
 }
 if(loading||error||!data)return <main className="iv-root iv-gate"><div className="iv-gatebox"><Building2 size={32}/><h1>Kho phòng Premium</h1><p role={error?"alert":"status"}>{loading?"Đang xác minh quyền và tải dữ liệu…":error||"Không có dữ liệu"}</p>{!loading&&<><button className="iv-primary" onClick={()=>setRetry(n=>n+1)}>Thử lại</button><Link href="/">Về trang chủ</Link></>}</div></main>;
 return <main className="iv-root"><ExecutiveRail role={data.role}/><header className="iv-header"><div className="iv-header-left"><button type="button" className="iv-menu-btn" aria-label="Mở menu" onClick={()=>setMenu(v=>!v)}><Menu size={20}/></button><HatiBackLink href="/livo-preview-live" className="iv-nav-pill"><ArrowLeft size={16}/><span>Quay lại</span></HatiBackLink></div><Link href="/" className="iv-logo" aria-label="HATI LIVING"><Logo/></Link><div className="iv-header-right">{navLink("/notifications")?<div className="lnews-header-bell"><NotificationBell/></div>:null}</div></header>
 <aside className={`iv-sidebar ${menu?"iv-open":""}`}><div className="iv-side-title"><strong>Không gian quản lý</strong><button aria-label="Đóng menu" onClick={()=>setMenu(false)}><X/></button></div><small>{data.role==="admin"?"Quản trị viên":"Quản lý"}</small>{NAV.filter(n=>navLink(n.href)).map(({label,href,icon:Icon})=><Link key={href} href={href} aria-current={href==="/rooms/premium"?"page":undefined}><Icon size={19}/>{label}</Link>)}</aside>{menu&&<button className="iv-backdrop" aria-label="Đóng menu" onClick={()=>setMenu(false)}/>}
 <div className="iv-content"><section className="iv-hero"><div className="iv-heading"><div><p>QUẢN LÝ NGUỒN PHÒNG</p><h1>Kho phòng</h1><small>Quản lý và vận hành nguồn phòng Hati Living</small></div><button className="iv-refresh" onClick={()=>setRetry(n=>n+1)} aria-label="Tải lại"><RefreshCw size={19}/></button></div><div className="iv-stats">{stats.map(({label,n,a,s,icon:Icon})=><button key={label} aria-pressed={approval===a&&status===s} onClick={()=>quick(a,s)}><span>{label}<Icon size={19}/></span><strong>{n}</strong></button>)}</div></section>
 <div className="iv-work"><div className="iv-search"><label><Search size={20}/><input aria-label="Tìm phòng" placeholder="Tên phòng, mã ID, khu vực..." value={q} onChange={e=>change(()=>setQ(e.target.value))}/>{q&&<button aria-label="Xóa tìm kiếm" onClick={()=>change(()=>setQ(""))}><X size={17}/></button>}</label><button className="iv-outline" aria-expanded={showFilter} onClick={()=>setShowFilter(v=>!v)}><SlidersHorizontal size={19}/><span>Bộ lọc{active>0?` (${active})`:""}</span></button></div>
 <div className="iv-tabs">{[["all","all","Tất cả"],["pending","all","Chờ duyệt"],["approved","available","Còn trống"],["all","reserved","Giữ chỗ"],["all","rented","Đã thuê"],["all","maintenance","Bảo trì"],["rejected","all","Từ chối"]].map(([a,s,l])=><button key={l} aria-pressed={approval===a&&status===s} onClick={()=>quick(a,s)}>{l}</button>)}</div>
 {active>0&&<div className="iv46-active"><button type="button" onClick={()=>setShowFilter(true)}>{active} bộ lọc đang áp dụng{district!=="all"?` · ${district}`:""}{ward!=="all"?` · ${ward}`:""}{design!=="all"?` · ${design}`:""}</button><button type="button" onClick={reset}>Xóa bộ lọc</button></div>}
 {showFilter&&<InventoryFilterDrawer rooms={rooms} searchIndex={searchIndex} reviewIndex={reviewIndex} keyword={q} initial={filters} initialStreet={street} initialMinArea={minArea} initialMaxArea={maxArea} initialReview={review} onApply={applyFilters} onClose={()=>setShowFilter(false)}/>}
 {details?.warnings.map(w=><p className="iv-warning" role="status" key={w}>{w}</p>)}
 {reviewMsg&&<p className="iv-warning" role="status" style={{background:"#ecfdf5",color:"#065f46"}}>{reviewMsg}</p>}
 <div className="iv-toolbar"><div><h2 aria-live="polite">{filtered.length} phòng</h2><small>Danh sách nguồn phòng · tìm nhiều từ khóa không cần đúng thứ tự</small></div><InventorySelect label="Sắp xếp" value={sort} options={sortOptions} onChange={v=>change(()=>setSort(v))}/></div>
 <div className="iv-trash">{/* LIVO_DELETE_V1 */}<Link className="iv-outline" href="/rooms/deletion">Yêu cầu xóa / Thùng rác</Link></div><div className="iv-modes">{([{m:"list",label:"Danh sách",icon:List},{m:"grid",label:"Lưới",icon:LayoutGrid},{m:"table",label:"Bảng",icon:Table2}] as const).map(({m,label,icon:Icon})=><button key={m} aria-pressed={mode===m} onClick={()=>setMode(m)}><Icon size={19}/>{label}</button>)}</div>
 {!visible.length?<div className="iv-empty"><Search size={28}/><p>Không có phòng phù hợp.</p><button className="iv-outline" onClick={reset}>Xóa bộ lọc</button></div>:mode==="table"?<section className="iv-tablebox"><div className="iv-selection"><span>Đã chọn {selectedVisible.length} phòng</span><button onClick={()=>setSelected([])}>Bỏ chọn</button></div><div className="iv-scroll"><table><thead><tr><th><input aria-label="Chọn tất cả trang này" type="checkbox" checked={allPage} onChange={e=>setSelected(old=>e.target.checked?[...new Set([...old,...visible.map(r=>r.id)])]:old.filter(id=>!visible.some(r=>r.id===id)))}/></th>{["Phòng","Giá thuê","Duyệt bài","Trạng thái thuê","Hoa hồng","Xác minh","Người đăng","Quản lý"].map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{visible.map(r=><tr key={r.id}><td><input aria-label={`Chọn ${title(r)}`} type="checkbox" checked={selectedIds.has(r.id)} onChange={e=>setSelected(old=>e.target.checked?[...new Set([...old,r.id])]:old.filter(id=>id!==r.id))}/></td><td><strong>{title(r)}</strong><small>{r.room_code || `ID ${r.id.slice(0,8)}`}</small><small>{r.address||"Chưa cập nhật địa chỉ"}</small>{buildings?.has(r.id)&&<small>{buildingLink(r)}</small>}<small>{designLabel(r.design)} · {r.area==null?"—":`${r.area} m²`}</small></td><td className="iv-price"><PriceTag r={r}/></td><td><Pill value={r.approval_status} approval/></td><td><Pill value={r.status}/></td><td>{commission(r)}</td><td>{freshness(r.last_verified_at)}{indicators(r)}</td><td>{r.created_by?(details?details.names[r.created_by]||"Chưa rõ tên":"Đang tải…"):"Chưa cập nhật"}</td><td><button className="iv-outline" onClick={()=>setDetail(r.id)}>Xem nhanh</button>{r.approval_status==="pending"&&<><button type="button" className="iv-primary" style={{background:"#15803d",borderColor:"#15803d",margin:"3px"}} disabled={reviewBusyId===r.id} onClick={()=>void decideRoom(r.id,"approved")}><Check size={14}/> Duyệt</button><button type="button" className="iv-outline" style={{color:"#b91c1c",borderColor:"#fecaca",margin:"3px"}} disabled={reviewBusyId===r.id} onClick={()=>{setRejectReason("");setRejectTarget({id:r.id,name:title(r)});}}><Ban size={14}/> Từ chối</button></>}<Link className="iv-outline" href={manage(r)} prefetch={false}>Quản lý <ChevronRight size={15}/></Link></td></tr>)}</tbody></table></div><small className="iv-note">Chọn nhiều phòng chỉ phục vụ lựa chọn trên giao diện, chưa có thao tác ghi hàng loạt.</small></section>:<section className={`iv-rooms iv-${mode}`}>{visible.map(r=><article key={r.id}><Thumb r={r}/><div className="iv-card-body"><small title={r.id}>#{r.room_code || r.id.slice(0,8)}</small><h3>{title(r)}</h3><p className="iv-location"><MapPin size={14}/>{r.address||"Chưa cập nhật địa chỉ"}</p>{buildings?.has(r.id)&&<p className="iv-location">{buildingLink(r)}</p>}<small>{designLabel(r.design)} · {r.area==null?"Chưa rõ diện tích":`${r.area} m²`}</small><div className="iv-pills"><Pill value={r.approval_status} approval/><Pill value={r.status}/></div><strong className="iv-price"><PriceTag r={r}/> <small>/tháng</small></strong><div className="iv-commission"><small>Hoa hồng</small><strong>{commission(r)}</strong></div><p className="iv-fresh"><Clock size={14}/>{freshness(r.last_verified_at)}</p>{indicators(r)}</div><div className="iv-card-actions"><button className="iv-outline" onClick={()=>setDetail(r.id)}>Xem nhanh</button>{r.approval_status==="pending"?<><button type="button" className="iv-primary" style={{background:"#15803d",borderColor:"#15803d"}} disabled={reviewBusyId===r.id} onClick={()=>void decideRoom(r.id,"approved")}><Check size={15}/> Duyệt ngay</button><button type="button" className="iv-outline" style={{color:"#b91c1c",borderColor:"#fecaca"}} disabled={reviewBusyId===r.id} onClick={()=>{setRejectReason("");setRejectTarget({id:r.id,name:title(r)});}}><Ban size={15}/> Từ chối</button><Link className="iv-outline" href={manage(r)} prefetch={false}>Chi tiết quản lý <ChevronRight size={15}/></Link></>:<Link className="iv-primary" href={manage(r)} prefetch={false}>Quản lý<ChevronRight size={16}/></Link>}</div></article>)}</section>}
 {pages>1&&<div className="iv-pagination"><button className="iv-outline" disabled={current===1} onClick={()=>setPage(current-1)}>Trước</button><span>{current} / {pages}</span><button className="iv-outline" disabled={current===pages} onClick={()=>setPage(current+1)}>Sau</button></div>}<p className="iv-note">Kho phòng Premium · dữ liệu đồng bộ từ Spring Boot API.</p></div></div>
 {detail&&rooms.filter(r=>r.id===detail).map(r=><div key={r.id} className="iv-detail-overlay" onClick={()=>setDetail(null)}><aside className="iv-detail" role="dialog" aria-label="Xem nhanh phòng" onClick={e=>e.stopPropagation()}><button className="iv-outline" onClick={()=>setDetail(null)}>Đóng</button><Thumb r={r}/><h2>{title(r)}</h2><p>{r.address}</p><p>{freshness(r.last_verified_at)}</p>{indicators(r)}<strong className="iv-price"><PriceTag r={r}/></strong><p>{designLabel(r.design)} · {r.area??"—"} m²</p><div className="iv-pills"><Pill value={r.approval_status} approval/><Pill value={r.status}/></div>{r.approval_status==="pending"&&<div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8}}><button type="button" className="iv-primary" style={{background:"#15803d",borderColor:"#15803d"}} disabled={reviewBusyId===r.id} onClick={()=>void decideRoom(r.id,"approved")}><Check size={15}/> Duyệt ngay</button><button type="button" className="iv-outline" style={{color:"#b91c1c",borderColor:"#fecaca"}} disabled={reviewBusyId===r.id} onClick={()=>{setRejectReason("");setRejectTarget({id:r.id,name:title(r)});}}><Ban size={15}/> Từ chối</button></div>}<Link className="iv-primary" href={manage(r)}>Quản lý Premium</Link><Link className="iv-outline" href={`/rooms/${encodeURIComponent(r.id)}/manage/edit`}>Chỉnh sửa phòng</Link></aside></div>)}
 {rejectTarget&&<div className="iv-detail-overlay" style={{justifyContent:"center",alignItems:"center",padding:14}} onClick={()=>setRejectTarget(null)}><div style={{background:"#fff",borderRadius:16,padding:20,width:"min(100%,440px)",display:"grid",gap:10}} role="dialog" aria-modal="true" aria-label="Từ chối duyệt phòng" onClick={e=>e.stopPropagation()}><h3 style={{fontSize:17}}>Từ chối phòng: {rejectTarget.name}</h3><label style={{display:"grid",gap:6,fontSize:13,fontWeight:600}}>Lý do từ chối *<textarea rows={3} autoFocus required value={rejectReason} onChange={e=>setRejectReason(e.target.value)} placeholder="VD: Thiếu ảnh phòng / sai giá thuê..." style={{width:"100%",padding:9,border:"1px solid #cbd5e1",borderRadius:9}}/></label><div style={{display:"flex",gap:8,justifyContent:"flex-end"}}><button type="button" className="iv-outline" onClick={()=>setRejectTarget(null)}>Hủy</button><button type="button" className="iv-primary" style={{background:"#b91c1c",borderColor:"#b91c1c"}} disabled={!!reviewBusyId||!rejectReason.trim()} onClick={()=>void decideRoom(rejectTarget.id,"rejected",rejectReason)}>Xác nhận từ chối</button></div></div></div>}
 <nav className="iv-bottom" aria-label="Điều hướng"><Link href="/"><House/>Trang chủ</Link>{navLink("/notifications")?<Link href="/notifications"><DoorOpen/>Phòng</Link>:<button disabled title="Chưa có trang phòng"><DoorOpen/>Phòng</button>}<Link href="/rooms/new" className="iv-add"><span><Plus/></span>Đăng phòng</Link><Link href="/rooms/premium" aria-current="page"><Building2/>Kho phòng</Link><button onClick={()=>setMenu(v=>!v)}><Ellipsis/>Khác</button></nav></main>;
}
/* HATI_D13B6_DISCOUNT_UNITS */

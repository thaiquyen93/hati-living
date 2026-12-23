'use client';
// /rooms/new, first step: where the room goes. A building (search, recent on this device, or a new one for
// admin/manager) or a single room outside any building. Picking a building opens the existing posting form with it.
import {useEffect,useRef,useState} from 'react';
import {matchesQuery,newRequestId} from '@/lib/hati-property.mjs';
import BuildingForm,{emptyDraft,type BuildingDraft} from '@/app/buildings/BuildingForm';
import {property,property2} from '@/app/buildings/rpc';
import {place,type BuildingList,type Place,type Ref} from '@/app/buildings/shared';
import bf from '@/app/buildings/buildings.module.css';
import {pushRecent,RECENT_KEY,type RecentBuilding} from './building-step.mjs';
import './building-step.css';

type Created={state:'created'|'exists'|'duplicate';id?:string;building?:Ref};

/** Buildings used for posting on this device (names and public area only: both are visible to every staff member). */
export function readRecent():RecentBuilding[]{
 try{return pushRecent(JSON.parse(localStorage.getItem(RECENT_KEY)??'[]'))}catch{return []}
}
export function rememberBuilding(b:Place&{id:string;name:string}){
 try{localStorage.setItem(RECENT_KEY,JSON.stringify(pushRecent(readRecent(),{id:b.id,name:b.name,place:place(b)})))}catch{/* storage off: no recent list */}
}

export default function BuildingStep({onPick,onSolo}:{onPick:(id:string)=>void;onSolo:()=>void}){
 const [q,setQ]=useState('');
 const [list,setList]=useState<BuildingList|null>(null);
 const [error,setError]=useState(''),[loading,setLoading]=useState(true);
 const [recent,setRecent]=useState<RecentBuilding[]>([]);
 const [adding,setAdding]=useState(false),[busy,setBusy]=useState(false);
 const [dup,setDup]=useState<Ref|null>(null),[note,setNote]=useState('');
 const request=useRef(''),last=useRef<BuildingDraft|null>(null),lastCode=useRef(''),seq=useRef(0);

 useEffect(()=>{setRecent(readRecent())},[]);
 // Search as the user types; only the latest answer is shown.
 useEffect(()=>{
  const n=++seq.current;
  setLoading(true);
  const t=setTimeout(async()=>{
   const {data,error}=await property<BuildingList>('list',{q:q.trim(),limit:20});
   if(n!==seq.current)return;
   if(data){setList(data);setError('')}else setError(error);
   setLoading(false);
  },q.trim()?250:0);
  return()=>clearTimeout(t);
 },[q]);

 // Same rules as the buildings page: one request id per form until it succeeds, duplicates by real address.
 async function create(draft:BuildingDraft,code:string,force=false){
  if(busy)return;
  setBusy(true);setNote('');setDup(null);
  if(!request.current)request.current=newRequestId();
  last.current=draft;lastCode.current=code;
  const {data,error}=await property2<Created&{code?:string;suggest?:string}>('create',{...draft,code,request_id:request.current,force});
  if(data?.state==='duplicate'&&data.building)setDup(data.building);
  else if((data?.state as string)==='code_taken')setNote(`Mã ${data?.code??code} đã được dùng cho tòa nhà khác.${data?.suggest?' Gợi ý: '+data.suggest+'.':''} Sửa ô "Mã tòa nhà" rồi lưu lại.`);
  else if(data?.id){request.current='';last.current=null;onPick(data.id);return;}
  else setNote(error);
  setBusy(false);
 }

 const manage=!!list?.manage;
 // The database already filters; repeating it here narrows the list while the next answer is on its way.
 const shown=(list?.buildings??[]).filter(b=>!b.archived&&matchesQuery([b.code??'',(b.code??'').replace(/-/g,''),b.name,place(b),b.real_address??''].join(' '),q));
 return <section className="nr-section bs-step" aria-labelledby="bs-title">
  <div className="bs-head">
   <h2 id="bs-title">Đăng phòng vào đâu?</h2>
   <p>Chọn tòa nhà để dùng sẵn vị trí, chủ nhà và danh sách phòng đã có. Không bắt buộc: phòng lẻ đăng như trước.</p>
  </div>

  {recent.length>0&&<div className="bs-block">
   <span className="bs-label">Dùng gần đây trên máy này</span>
   <div className="bs-chips">{recent.map(r=><button type="button" key={r.id} className="bs-chip" onClick={()=>onPick(r.id)}>
    <strong>{r.name}</strong>{r.place&&<small>{r.place}</small>}</button>)}</div>
  </div>}

  <label className="bs-search">Tìm tòa nhà
   <input type="search" value={q} maxLength={100} onChange={e=>setQ(e.target.value)}
    placeholder={manage?'Tên, tên đường, phường, khu vực hoặc địa chỉ thật':'Tên tòa nhà, tên đường, phường, khu vực'}/>
  </label>
  <div className="bs-results" aria-live="polite" aria-busy={loading}>
   {error&&<p className="nr-error" role="alert">{error}</p>}
   {!list&&!error&&<p className="bs-empty">Đang tải danh sách tòa nhà…</p>}
   {list&&!shown.length&&!loading&&<p className="bs-empty">{q.trim()?'Không có tòa nhà phù hợp.':'Chưa có tòa nhà nào.'}</p>}
   {shown.map(b=><button type="button" key={b.id} className="bs-row" onClick={()=>onPick(b.id)}>
    <span className="bs-row-main"><strong>{b.code&&<span className="bs-code">{b.code}</span>}{b.name}</strong><small>{place(b)}</small></span>
    <span className={b.available?'bs-count':'bs-count bs-zero'}>{b.available} phòng trống</span>
   </button>)}
   {list?.more&&<p className="bs-empty">Đang hiện {shown.length}/{list.total} tòa nhà, gõ thêm để thu hẹp.</p>}
  </div>

  <div className="bs-alt">
   <button type="button" className="bs-card" onClick={onSolo}>
    <strong>Phòng lẻ, không thuộc tòa nhà</strong>
    <small>Nhà riêng hoặc phòng đơn lẻ: nhập vị trí và chủ nhà ở các bước sau.</small>
   </button>
   {manage
    ?<button type="button" className="bs-card bs-add" aria-expanded={adding} onClick={()=>{setAdding(x=>!x);setDup(null);setNote('')}}>
      <strong>＋ Thêm tòa nhà mới</strong><small>Tạo tòa nhà rồi đăng phòng vào ngay.</small></button>
    :<div className="bs-card bs-off"><strong>Chưa có tòa nhà cần tìm?</strong>
      <small>Chỉ Admin hoặc Manager tạo được tòa nhà. Có thể đăng như phòng lẻ, quản lý gom vào tòa nhà sau.</small></div>}
  </div>

  {manage&&adding&&<div className={`bs-form ${bf.page}`}>
   <BuildingForm initial={last.current??emptyDraft()} code={lastCode.current} busy={busy} title="Thêm tòa nhà" submit="Lưu tòa nhà và đăng phòng"
    onSubmit={(d,c)=>void create(d,c)} onCancel={()=>{setAdding(false);setDup(null);setNote('');request.current='';last.current=null;lastCode.current=''}}>
    {dup&&<section className={bf.warn} role="alert">
     <p>Đã có tòa nhà cùng địa chỉ thực tế: <strong>{dup.name}</strong>. Nên đăng phòng vào tòa nhà đó.</p>
     <div className={bf.row}>
      <button type="button" disabled={busy} onClick={()=>onPick(dup.id)}>Đăng vào {dup.name}</button>
      <button type="button" className={bf.danger} disabled={busy} onClick={()=>{if(last.current)void create(last.current,lastCode.current,true)}}>Vẫn tạo tòa nhà mới</button>
     </div>
    </section>}
    {note&&<p className="nr-error" role="alert">{note}</p>}
   </BuildingForm>
  </div>}
 </section>;
}

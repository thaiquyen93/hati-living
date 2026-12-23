'use client';
import {useRef,useState} from 'react';
import Link from 'next/link';
import {newRequestId,ROOM_STATUS,APPROVAL} from '@/lib/hati-property.mjs';
import BuildingForm,{emptyDraft,type BuildingDraft} from '../BuildingForm';
import {property} from '../rpc';
import {place,type Ref} from '../shared';
import s from '../buildings.module.css';

type GroupRoom={id:string;code:string|null;name:string|null;status:string|null;approval:string|null};
type Group={key:string;count:number;building:Ref|null;real_address:string;
 location:{city:string;district:string;ward:string;street:string}|null;rooms:GroupRoom[]};
export type SuggestData={total_groups:number;total_rooms:number;groups:Group[]};
type Created={state:string;id?:string;building?:Ref;linked?:number};

// Rooms with the same real address (accents, case and punctuation ignored) that are not in a building yet.
// Nothing is linked until an admin/manager confirms a group here.
export default function Suggestions({initial}:{initial:SuggestData}){
 const [data,set]=useState(initial);
 const [busy,lock]=useState(false),[info,tell]=useState('');
 const [open,setOpen]=useState(''),[skip,setSkip]=useState<Record<string,string[]>>({});
 const [dup,setDup]=useState<Ref|null>(null);
 const requests=useRef<Record<string,string>>({}),last=useRef<BuildingDraft|null>(null);
 const message=useRef<HTMLParagraphElement>(null);
 const chosen=(g:Group)=>g.rooms.filter(r=>!(skip[g.key]??[]).includes(r.id));
 const toggle=(g:Group,id:string)=>setSkip(x=>{const cur=x[g.key]??[];return {...x,[g.key]:cur.includes(id)?cur.filter(i=>i!==id):[...cur,id]}});

 async function finish(note:string){
  const {data:fresh,error}=await property<SuggestData>('suggest');
  if(fresh)set(fresh);
  tell(fresh?note:note+' '+error);
  lock(false);
  message.current?.scrollIntoView({block:'nearest'});
 }

 // Link the chosen rooms of a group to an existing building, one by one (each link is its own transaction).
 async function attach(g:Group,target:Ref){
  if(busy)return;
  const rooms=chosen(g);
  if(!rooms.length||!confirm(`Gắn ${rooms.length} phòng vào tòa nhà "${target.name}"?`))return;
  lock(true);tell('');
  let linked=0,elsewhere=0,failed='';
  for(const r of rooms){
   const {data:res,error}=await property<Created>('link',{building:target.id,room:r.id});
   if(!res){failed=error;break}
   if(res.state==='linked_elsewhere')elsewhere++;else linked++;
  }
  setOpen('');setDup(null);
  await finish(`Đã gắn ${linked}/${rooms.length} phòng vào "${target.name}".`+
   (elsewhere?` ${elsewhere} phòng đã thuộc tòa nhà khác nên được giữ nguyên.`:'')+(failed?' Dừng vì lỗi: '+failed:''));
 }

 async function create(g:Group,draft:BuildingDraft,force=false){
  if(busy)return;
  lock(true);tell('');setDup(null);last.current=draft;
  const request=requests.current[g.key]??=newRequestId();
  const {data:res,error}=await property<Created>('create',{...draft,request_id:request,force,rooms:chosen(g).map(r=>r.id)});
  if(res?.state==='duplicate'&&res.building){setDup(res.building);lock(false);return}
  // Keep the form and the request id: nothing was saved, or the outcome is unknown and a retry returns 'exists'.
  // Reload the groups too, since a room may have been linked elsewhere meanwhile ('conflict').
  if(!res?.id){await finish(error);return}
  delete requests.current[g.key];
  setOpen('');
  await finish(res.state==='exists'?'Tòa nhà đã được tạo trước đó.':`Đã tạo tòa nhà "${draft.name.trim()}" và gắn ${res.linked??0} phòng.`);
 }

 return <main className={s.page}>
  <h1>Gợi ý gom phòng theo địa chỉ</h1>
  <p className={s.muted}>Các phòng chưa thuộc tòa nhà nào nhưng có cùng địa chỉ thực tế (bỏ qua dấu, chữ hoa, dấu câu).
   Hệ thống không tự gắn: kiểm tra từng nhóm, bỏ chọn phòng không đúng, rồi tạo tòa nhà hoặc gắn vào tòa nhà có sẵn.</p>
  <p>{data.total_groups} nhóm · {data.total_rooms} phòng{data.groups.length<data.total_groups?` · hiển thị ${data.groups.length} nhóm đầu`:''}</p>
  <p role="status" ref={message}>{info}</p>
  {!data.groups.length&&<p>Không còn nhóm phòng nào cần gom.</p>}
  {data.groups.map(g=>{const n=chosen(g).length;return <article key={g.key}>
   <h3>{g.real_address}</h3>
   <p className={s.muted}>{g.location?place(g.location):'Chưa đủ thông tin khu vực'} · {g.count} phòng</p>
   {g.building&&<p>Trùng địa chỉ với tòa nhà <Link href={'/buildings/'+g.building.id}>{g.building.name}</Link></p>}
   {g.rooms.map(r=><label key={r.id}>
    <input type="checkbox" disabled={busy} checked={!(skip[g.key]??[]).includes(r.id)} onChange={()=>toggle(g,r.id)}/>
    <Link href={'/rooms/'+r.id}>{r.code??'Chưa có mã'}</Link>{r.name?' · '+r.name:''}
    <span className={s.hint}>{ROOM_STATUS[r.status??'']??r.status} · {APPROVAL[r.approval??'']??r.approval}</span>
   </label>)}
   <div className={s.row}>
    {g.building
     ?<button disabled={busy||!n} onClick={()=>void attach(g,g.building!)}>Gắn {n} phòng vào tòa nhà này</button>
     :open!==g.key&&<button disabled={busy||!n} onClick={()=>{setOpen(g.key);setDup(null);last.current=null;tell('')}}>Tạo tòa nhà từ {n} phòng</button>}
   </div>
   {!g.building&&open===g.key&&<BuildingForm busy={busy} title="Tạo tòa nhà từ nhóm này" submit={`Tạo tòa nhà và gắn ${n} phòng`}
    initial={last.current??{...emptyDraft(),...(g.location??{}),real_address:g.real_address}}
    onSubmit={d=>void create(g,d)} onCancel={()=>{setOpen('');setDup(null)}}>
    {dup&&<section className={s.warn} role="alert">
     <p>Đã có tòa nhà cùng địa chỉ thực tế: <Link href={'/buildings/'+dup.id}>{dup.name}</Link>.</p>
     <div className={s.row}>
      <button type="button" disabled={busy||!n} onClick={()=>void attach(g,dup)}>Gắn {n} phòng vào tòa nhà đó</button>
      <button type="button" className={s.danger} disabled={busy} onClick={()=>{if(last.current)void create(g,last.current,true)}}>Vẫn tạo tòa nhà mới</button>
     </div>
    </section>}
   </BuildingForm>}
  </article>})}
 </main>;
}

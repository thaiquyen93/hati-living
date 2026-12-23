'use client';
import {useRef,useState} from 'react';
import Link from 'next/link';
import {useRouter} from 'next/navigation';
import {newRequestId} from '@/lib/hati-property.mjs';
import BuildingForm,{emptyDraft,type BuildingDraft} from './BuildingForm';
import {property,property2} from './rpc';
import {place,type BuildingList,type Ref} from './shared';
import s from './buildings.module.css';

type Filter={q:string;archived:boolean};
type Created={state:'created'|'exists'|'duplicate'|'code_taken';id?:string;building?:Ref;code?:string;suggest?:string};
const LIMIT=50;

export default function Buildings({initial}:{initial:BuildingList}){
 const router=useRouter();
 const [data,set]=useState(initial);
 const [filter,setFilter]=useState<Filter>({q:'',archived:false}),[shown,setShown]=useState<Filter>({q:'',archived:false});
 const [busy,lock]=useState(false),[info,tell]=useState('');
 const [adding,add]=useState(false),[dup,setDup]=useState<Ref|null>(null);
 const request=useRef(''),last=useRef<BuildingDraft|null>(null),lastCode=useRef('');
 const [taken,setTaken]=useState<{code:string;suggest:string}|null>(null);
 const manage=data.manage;

 async function load(next:Filter,more=false){
  if(busy)return;
  lock(true);tell('');
  const offset=more?data.buildings.length:0;
  const {data:res,error}=await property<BuildingList>('list',{q:next.q,archived:next.archived,limit:LIMIT,offset});
  if(res){
   setShown(next);
   set(d=>more?{...res,buildings:[...d.buildings,...res.buildings.filter(b=>!d.buildings.some(x=>x.id===b.id))]}:res);
  }else tell(error);
  lock(false);
 }

 // One request id per form until it succeeds: a retry after a lost response returns the same building.
 async function create(draft:BuildingDraft,code:string,force=false){
  if(busy)return;
  lock(true);tell('');setDup(null);setTaken(null);
  if(!request.current)request.current=newRequestId();
  last.current=draft;lastCode.current=code;
  const {data:res,error}=await property2<Created>('create',{...draft,code,request_id:request.current,force});
  if(res?.state==='duplicate'&&res.building)setDup(res.building);
  else if(res?.state==='code_taken')setTaken({code:res.code??code,suggest:res.suggest??''});
  else if(res?.id){
   request.current='';last.current=null;
   tell('Đã lưu tòa nhà. Đang mở trang tòa nhà…');
   router.push('/buildings/'+res.id);
   return;
  }else tell(error);
  lock(false);
 }

 return <main className={s.page}>
  <h1>Tòa nhà</h1>
  <p className={s.muted}>{manage
   ?'Quản lý tòa nhà, gom các phòng cùng tòa nhà và đăng phòng nhanh theo tòa nhà.'
   :'Tìm phòng còn trống theo tòa nhà và đăng phòng mới trong tòa nhà có sẵn.'}</p>
  <p role="status">{info}</p>
  {manage&&!adding&&<div className={s.row}>
   <button disabled={busy} onClick={()=>{add(true);setDup(null);tell('')}}>＋ Thêm tòa nhà</button>
   <Link className={`${s.button} ${s.secondary}`} href="/buildings/suggestions">Gợi ý gom phòng theo địa chỉ</Link>
   <Link className={`${s.button} ${s.secondary}`} href="/buildings/duplicates">Phòng có thể trùng</Link>
   <Link className={`${s.button} ${s.secondary}`} href="/buildings/display">Thông tin hiển thị cho khách & CTV</Link>
  </div>}
  {manage&&adding&&<BuildingForm initial={last.current??emptyDraft()} code={lastCode.current} busy={busy} title="Thêm tòa nhà" submit="Lưu tòa nhà"
   onSubmit={(d,c)=>void create(d,c)} onCancel={()=>{add(false);setDup(null);setTaken(null);request.current='';last.current=null;lastCode.current=''}}>
   {taken&&<section className={s.warn} role="alert"><p>Mã <b>{taken.code}</b> đã được dùng cho tòa nhà khác.{taken.suggest&&<> Gợi ý mã còn trống: <b>{taken.suggest}</b>.</>} Sửa ô “Mã tòa nhà” rồi lưu lại.</p>
    {taken.suggest&&last.current&&<button type="button" disabled={busy} onClick={()=>{if(last.current)void create(last.current,taken.suggest)}}>Dùng mã {taken.suggest} và lưu</button>}</section>}
   {dup&&<section className={s.warn} role="alert">
    <p>Đã có tòa nhà cùng địa chỉ thực tế: <Link href={'/buildings/'+dup.id}>{dup.name}</Link>. Mở tòa nhà đó để gắn phòng;
     chỉ tạo mới khi đây thật sự là một tòa nhà khác.</p>
    <button type="button" className={s.danger} disabled={busy} onClick={()=>{if(last.current)void create(last.current,lastCode.current,true)}}>Vẫn tạo tòa nhà mới</button>
   </section>}
  </BuildingForm>}
  <form role="search" onSubmit={e=>{e.preventDefault();void load(filter)}}>
   <label>Tìm tòa nhà<input type="search" maxLength={100} value={filter.q} onChange={e=>setFilter(f=>({...f,q:e.target.value}))}
    placeholder={manage?'Mã, tên, tên đường, phường, khu vực hoặc địa chỉ thật':'Mã hoặc tên tòa nhà, tên đường, phường, khu vực'}/></label>
   {manage&&<label><input type="checkbox" checked={filter.archived} onChange={e=>setFilter(f=>({...f,archived:e.target.checked}))}/>Tòa nhà đã lưu trữ</label>}
   <div className={s.row}>
    <button disabled={busy}>Tìm</button>
    {(shown.q||shown.archived)&&<button type="button" className={s.secondary} disabled={busy}
     onClick={()=>{const f={q:'',archived:false};setFilter(f);void load(f)}}>Xóa bộ lọc</button>}
   </div>
  </form>
  <h2>{shown.archived?'Đã lưu trữ':'Danh sách tòa nhà'} · {data.total}</h2>
  {!data.buildings.length&&<p>{shown.q?'Không có tòa nhà phù hợp.':manage
   ?'Chưa có tòa nhà. Bấm "Thêm tòa nhà" hoặc xem gợi ý gom phòng theo địa chỉ.':'Chưa có tòa nhà nào.'}</p>}
  {data.buildings.map(b=><article key={b.id}>
   <h3>{b.code&&<span className={s.code}>{b.code}</span>}<Link href={'/buildings/'+b.id}>{b.name}</Link></h3>
   <p className={s.muted}>{place(b)}</p>
   {manage&&b.real_address&&<p className={s.muted}>Địa chỉ thật: {b.real_address}</p>}
   <p>{b.archived&&<span className={s.badge}>Đã lưu trữ</span>}
    <span className={s.badge}>{b.available} phòng trống</span>
    {manage&&<span className={s.badge}>{b.rooms} phòng</span>}</p>
  </article>)}
  {data.more&&<button disabled={busy} onClick={()=>void load(shown,true)}>
   {busy?'Đang tải…':`Xem thêm (${data.buildings.length}/${data.total})`}</button>}
 </main>;
}

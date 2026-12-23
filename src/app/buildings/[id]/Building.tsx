'use client';
import {useRef,useState} from 'react';
import Link from 'next/link';
import {ROOM_STATUS,APPROVAL,normalizeCode,unitLabel,propertyError} from '@/lib/hati-property.mjs';
import BuildingForm,{type BuildingDraft} from '../BuildingForm';
import {property,property2} from '../rpc';
import {groupByFloor,floorLabel,phoneDigits} from '../floors.mjs';
import {place,money,price,vnTime,type Building as Data,type BuildingDetail,type BuildingRoom,type BuildingList,type BuildingRow,type FoundRoom,type MoveResult,type Ref} from '../shared';
import s from '../buildings.module.css';

type State={state:string;rev?:number;building?:Ref;code?:string;suggest?:string};
const OPS:Record<string,string>={create:'Tạo tòa nhà',update:'Sửa thông tin',archive:'Lưu trữ',restore:'Khôi phục',
 link:'Gắn phòng',unlink:'Gỡ phòng',post:'Đăng phòng mới',code:'Đổi mã tòa nhà'};
const LINKED:Record<string,string>={linked:'gắn mới',updated:'sửa tầng/số phòng',moved:'chuyển từ tòa nhà khác'};
const draftOf=(b:Data):BuildingDraft=>({name:b.name,city:b.city,district:b.district??'',ward:b.ward??'',street:b.street??'',
 real_address:b.real_address??'',owner_name:b.owner_name??'',owner_phone:b.owner_phone??'',owner_zalo:b.owner_zalo??'',
 public_note:b.public_note??'',private_note:b.private_note??''});
const label=(map:Record<string,string>,v:string|null|undefined)=>v?map[v]??v:'';

export default function Building({initial}:{initial:BuildingDetail}){
 const [data,set]=useState(initial);
 const [busy,lock]=useState(false),[info,tell]=useState('');
 const [editing,edit]=useState(false),[dup,setDup]=useState<Ref|null>(null);
 const [q,setQ]=useState(''),[found,setFound]=useState<FoundRoom[]|null>(null);
 const [onlyFree,setOnlyFree]=useState(false);
 const [picking,setPicking]=useState(false),[picked,setPicked]=useState<string[]>([]);
 const [codeEdit,setCodeEdit]=useState<string|null>(null);
 const last=useRef<BuildingDraft|null>(null),message=useRef<HTMLParagraphElement>(null);
 const b=data.building,manage=data.manage;
 const isFree=(r:BuildingRoom)=>r.status==='available'&&(!manage||r.approval==='approved');
 const available=data.rooms.filter(isFree).length;
 const shown=onlyFree?data.rooms.filter(isFree):data.rooms;
 const floors=groupByFloor(shown);
 const grouped=floors.length>1||floors[0]?.floor!==null&&floors[0]?.floor!==undefined;

 // Runs one action at a time; the page then shows the latest state from the database.
 async function run(task:()=>Promise<string|null>){
  if(busy)return;
  lock(true);tell('');
  const done=await task();
  if(done!==null){
   const {data:fresh,error}=await property<BuildingDetail>('get',{id:b.id});
   if(fresh){set(fresh);tell(done)}else tell(error||done);
  }
  lock(false);
  message.current?.scrollIntoView({block:'nearest'});
 }
 const fail=(error:string)=>{tell(error);return null};

 const update=(draft:BuildingDraft,force=false)=>run(async()=>{
  last.current=draft;setDup(null);
  const {data:res,error}=await property<State>('update',{...draft,id:b.id,rev:b.rev,force});
  if(!res)return fail(error);
  if(res.state==='duplicate'&&res.building){setDup(res.building);return null}
  edit(false);
  return res.state==='unchanged'?'Không có thay đổi.':'Đã lưu thay đổi.';
 });
 const archive=()=>{
  if(!confirm('Lưu trữ tòa nhà này? Nhân viên sẽ không thấy tòa nhà nữa; các phòng vẫn giữ nguyên trong kho phòng.'))return;
  void run(async()=>{const {data:res,error}=await property<State>('archive',{id:b.id,rev:b.rev});return res?'Đã lưu trữ tòa nhà.':fail(error)});
 };
 const restore=(force=false)=>run(async()=>{
  setDup(null);
  const {data:res,error}=await property<State>('restore',{id:b.id,rev:b.rev,force});
  if(!res)return fail(error);
  if(res.state==='duplicate'&&res.building){setDup(res.building);return null}
  return 'Đã khôi phục tòa nhà.';
 });
 async function search(){
  const {data:res,error}=await property<{rooms:FoundRoom[]}>('rooms',{q});
  if(res)setFound(res.rooms);else tell(error);
 }
 // One room into this building (or new floor/unit): hati_property2 'move' checks the unit; nothing is merged.
 const link=(room:{id:string;code:string|null;building?:Ref|null},floor:string,unit:string)=>run(async()=>{
  if(room.building&&room.building.id!==b.id&&!confirm(`Phòng ${room.code??''} đang thuộc tòa nhà "${room.building.name}". Chuyển phòng sang tòa nhà này?`))return null;
  const one=(force:boolean)=>property2<{results:MoveResult[]}>('move',{building:b.id,force,rooms:[{id:room.id,floor,unit}]});
  let {data:res,error}=await one(false);
  let r=res?.results?.[0];
  if(r?.state==='unit_taken'){
   const other=(r.rooms??[]).map(x=>x.code??'').filter(Boolean).join(', ');
   if(!confirm(`Số phòng "${unit}" đã có trong tòa nhà${other?' ('+other+')':''}. Có thể là phòng trùng. Vẫn lưu?`))return null;
   ({data:res,error}=await one(true));r=res?.results?.[0];
  }
  if(!r)return fail(error);
  if(r.state==='error')return fail(propertyError(r.error??'invalid'));
  if(found)await search();
  return r.state==='unchanged'?'Không có thay đổi.':r.state==='updated'?'Đã lưu tầng / số phòng.':
   r.state==='moved'?'Đã chuyển phòng vào tòa nhà này.':'Đã gắn phòng vào tòa nhà.';
 });
 const saveCode=(code:string)=>run(async()=>{
  const {data:res,error}=await property2<State>('set_code',{id:b.id,rev:b.rev,code});
  if(!res)return fail(error);
  if(res.state==='code_taken')return fail(`Mã ${res.code} đã được dùng cho tòa nhà khác.${res.suggest?' Gợi ý: '+res.suggest+'.':''}`);
  setCodeEdit(null);
  return res.state==='unchanged'?'Không có thay đổi.':'Đã đổi mã tòa nhà thành '+res.code+'.';
 });
 const unlink=(room:BuildingRoom)=>{
  if(!confirm(`Gỡ phòng ${room.code??''} khỏi tòa nhà? Phòng vẫn giữ nguyên trong kho phòng.`))return;
  void run(async()=>{
   const {data:res,error}=await property<State>('unlink',{building:b.id,room:room.id});
   if(!res)return fail(error);
   if(found)await search();
   return 'Đã gỡ phòng khỏi tòa nhà.';
  });
 };

 return <main className={s.page}>
  <h1>{b.code&&<span className={s.code}>{b.code}</span>}{b.name}</h1>
  <p className={s.muted}>{place(b)}</p>
  {manage&&!b.archived&&(codeEdit===null
   ?<button type="button" className={`${s.small} ${s.secondary}`} disabled={busy} onClick={()=>setCodeEdit(b.code??'')}>{b.code?'Đổi mã tòa nhà':'Đặt mã tòa nhà'}</button>
   :<form className={s.inline} onSubmit={e=>{e.preventDefault();const c=normalizeCode(codeEdit);if(c)void saveCode(c);else tell('Mã tòa nhà gồm 2–12 chữ cái không dấu hoặc số, có thể có dấu gạch ngang.')}}>
    <label>Mã tòa nhà<input value={codeEdit} maxLength={30} autoCapitalize="characters" spellCheck={false} onChange={e=>setCodeEdit(e.target.value)}/></label>
    <button disabled={busy}>Lưu mã</button>
    <button type="button" className={s.secondary} onClick={()=>setCodeEdit(null)}>Đóng</button>
    <small className={s.hint}>Đổi mã chỉ đổi nhãn tòa nhà; mã phòng hệ thống, lịch dẫn và lịch sử giữ nguyên.</small>
   </form>)}
  <p>{b.archived&&<span className={s.badge}>Đã lưu trữ</span>}
   <span className={s.badge}>{available} phòng trống</span>
   {manage&&<span className={s.badge}>{data.rooms.length} phòng</span>}</p>
  <p role="status" ref={message}>{info}</p>
  {!b.archived&&<div className={s.row}><Link className={s.button} href={'/rooms/new?building='+b.id}>＋ Đăng phòng trong tòa nhà</Link></div>}
  {b.public_note&&<section><h2>Ghi chú chung</h2><p className={s.note}>{b.public_note}</p></section>}
  {manage&&!editing&&<section className={s.private}>
   <h2>Thông tin nội bộ</h2>
   <p>Địa chỉ thực tế: {b.real_address}</p>
   <p>Chủ nhà: {b.owner_name||(b.owner_phone||b.owner_zalo?'':'Chưa có')}</p>
   {(b.owner_phone||b.owner_zalo)&&<div className={s.row}>
    <Contact kind="tel" value={b.owner_phone}/>
    <Contact kind="zalo" value={b.owner_zalo}/>
   </div>}
   {b.private_note&&<p className={s.note}>{b.private_note}</p>}
   {b.updated_at&&<p className={s.muted}>Cập nhật {vnTime(b.updated_at)}</p>}
   <div className={s.row}>
    {!b.archived&&<button disabled={busy} onClick={()=>{edit(true);setDup(null);tell('')}}>Sửa thông tin</button>}
    {!b.archived&&<button className={s.danger} disabled={busy} onClick={archive}>Lưu trữ</button>}
    {b.archived&&<button disabled={busy} onClick={()=>void restore()}>Khôi phục</button>}
   </div>
   {dup&&b.archived&&<div role="alert">
    <p>Đang có tòa nhà khác cùng địa chỉ thực tế: <Link href={'/buildings/'+dup.id}>{dup.name}</Link>.</p>
    <button className={s.danger} disabled={busy} onClick={()=>void restore(true)}>Vẫn khôi phục</button>
   </div>}
  </section>}
  {manage&&editing&&<BuildingForm initial={draftOf(b)} busy={busy} title="Sửa tòa nhà" submit="Lưu thay đổi"
   onSubmit={d=>void update(d)} onCancel={()=>{edit(false);setDup(null)}}>
   {dup&&<section className={s.warn} role="alert">
    <p>Đã có tòa nhà khác cùng địa chỉ thực tế: <Link href={'/buildings/'+dup.id}>{dup.name}</Link>.</p>
    <button type="button" className={s.danger} disabled={busy} onClick={()=>{if(last.current)void update(last.current,true)}}>Vẫn lưu</button>
   </section>}
  </BuildingForm>}
  <section>
   <h2>{manage?'Phòng trong tòa nhà':'Phòng còn trống'} · {data.rooms.length}</h2>
   {manage&&data.rooms.length>0&&<div className={s.chips} role="group" aria-label="Lọc phòng">
    <button type="button" aria-pressed={!onlyFree} onClick={()=>setOnlyFree(false)}>Tất cả · {data.rooms.length}</button>
    <button type="button" aria-pressed={onlyFree} onClick={()=>setOnlyFree(true)}>Còn trống · {available}</button>
    {!b.archived&&<button type="button" aria-pressed={picking} onClick={()=>{setPicking(p=>!p);setPicked([])}}>{picking?'Thôi chọn':'Chọn nhiều phòng'}</button>}
   </div>}
   {!data.rooms.length&&<p>{manage?'Chưa có phòng. Tìm phòng có sẵn bên dưới để gắn vào, hoặc đăng phòng mới.':'Hiện chưa có phòng trống trong tòa nhà này.'}</p>}
   {data.rooms.length>0&&!shown.length&&<p className={s.muted}>Không có phòng trống trong tòa nhà này.</p>}
   {floors.map(g=><div key={String(g.floor)} className={s.floor}>
    {grouped&&<h3 className={s.floorTitle}>{floorLabel(g.floor)} <span>· {g.rooms.length} phòng</span></h3>}
    {g.rooms.map(r=><div key={`${r.id}:${r.floor}:${r.unit}`}>
     {picking&&<label className={s.pick}><input type="checkbox" checked={picked.includes(r.id)} disabled={busy}
      onChange={e=>setPicked(p=>e.target.checked?[...p,r.id]:p.filter(x=>x!==r.id))}/>Chọn {r.unit||r.code||'phòng'}</label>}
     <RoomRow room={r} code={b.code} manage={manage} busy={busy||b.archived} onSave={(f,u)=>void link(r,f,u)} onUnlink={()=>unlink(r)}/>
    </div>)}
   </div>)}
   {picking&&<MoveBar here={b} rooms={data.rooms.filter(r=>picked.includes(r.id))} busy={busy}
    onDone={msg=>void run(async()=>{setPicked([]);setPicking(false);return msg})}/>}
  </section>
  {manage&&!b.archived&&<section>
   <h2>Gắn phòng có sẵn</h2>
   <form role="search" onSubmit={e=>{e.preventDefault();if(!busy){lock(true);tell('');void search().finally(()=>lock(false))}}}>
    <label>Tìm phòng<input type="search" minLength={2} maxLength={100} required value={q} onChange={e=>setQ(e.target.value)}
     placeholder="Mã phòng, tên phòng, tên đường hoặc địa chỉ thật"/></label>
    <button disabled={busy}>Tìm phòng</button>
   </form>
   {found&&!found.length&&<p>Không tìm thấy phòng phù hợp.</p>}
   {found?.map(r=><FoundRow key={`${r.id}:${r.building?.id??''}`} room={r} here={r.building?.id===b.id} busy={busy} onLink={(f,u)=>void link(r,f,u)}/>)}
  </section>}
  {manage&&data.history&&<details>
   <summary>Lịch sử thay đổi ({data.history.length} gần nhất)</summary>
   {data.history.map((h,i)=><p key={i} className={s.muted}>{vnTime(h.at)} · {label(OPS,h.op)}{h.room?' · '+h.room:''}
    {h.op==='link'&&h.state?' ('+label(LINKED,h.state)+')':''}{h.actor?' · '+h.actor:''}</p>)}
  </details>}
 </main>;
}

function Contact({kind,value}:{kind:'tel'|'zalo';value:string|null|undefined}){
 if(!value)return null;
 const digits=phoneDigits(value);
 const text=(kind==='tel'?'Gọi ':'Zalo ')+value;
 if(!digits)return <span className={s.badge}>{text}</span>;
 return <a className={`${s.button} ${s.secondary}`} href={kind==='tel'?'tel:'+digits:'https://zalo.me/'+digits.replace(/^\+84/,'0')}
  {...(kind==='zalo'?{target:'_blank',rel:'noopener noreferrer'}:{})}>{text}</a>;
}

function RoomRow({room:r,code,manage,busy,onSave,onUnlink}:{room:BuildingRoom;code?:string;manage:boolean;busy:boolean;
 onSave:(floor:string,unit:string)=>void;onUnlink:()=>void}){
 const [floor,setFloor]=useState(r.floor===null?'':String(r.floor)),[unit,setUnit]=useState(r.unit??'');
 const [open,setOpen]=useState(false);
 const where=[r.floor!==null?'Tầng '+r.floor:'',r.unit?'Phòng '+r.unit:''].filter(Boolean).join(' · ');
 const free=r.status==='available'&&(!manage||r.approval==='approved');
 return <article className={s.room}>
  <Link className={s.roomLink} href={'/rooms/'+r.id} prefetch={false}>
   <span className={s.roomHead}><strong>{r.unit?unitLabel(code,r.unit)+' · ':''}{r.code??'Chưa có mã'}</strong>
    <span className={free?s.free:s.busy}>{label(ROOM_STATUS,r.status)||'Chưa rõ'}</span></span>
   {r.name&&<span className={s.roomName}>{r.name}</span>}
   <span className={s.muted}><b className={s.price}>{money(price(r))}</b>{r.area?` · ${r.area} m²`:''}
    {manage&&r.approval&&r.approval!=='approved'?' · '+label(APPROVAL,r.approval):''}{where&&!r.unit?' · '+where:''}</span>
  </Link>
  {manage&&!open&&<button type="button" className={`${s.small} ${s.secondary}`} disabled={busy} onClick={()=>setOpen(true)}>Sửa tầng / số phòng</button>}
  {manage&&open&&<form className={s.inline} onSubmit={e=>{e.preventDefault();onSave(floor,unit)}}>
   <label>Tầng<input type="number" min={-5} max={200} step={1} value={floor} onChange={e=>setFloor(e.target.value)}/></label>
   <label>Số phòng<input maxLength={30} value={unit} onChange={e=>setUnit(e.target.value)}/></label>
   <button disabled={busy}>Lưu</button>
   <button type="button" className={s.danger} disabled={busy} onClick={onUnlink}>Gỡ khỏi tòa</button>
   <button type="button" className={s.secondary} onClick={()=>{setOpen(false);setFloor(r.floor===null?'':String(r.floor));setUnit(r.unit??'')}}>Đóng</button>
  </form>}
 </article>;
}

function FoundRow({room:r,here,busy,onLink}:{room:FoundRoom;here:boolean;busy:boolean;onLink:(floor:string,unit:string)=>void}){
 const [floor,setFloor]=useState(''),[unit,setUnit]=useState('');
 return <article>
  <strong>{r.code??'Chưa có mã'}{r.name?' · '+r.name:''}</strong>
  <p className={s.muted}>{place(r)} · {label(ROOM_STATUS,r.status)} · {label(APPROVAL,r.approval)}</p>
  {r.building&&<p className={s.muted}>{here?'Đã thuộc tòa nhà này':'Đang thuộc tòa nhà: '+r.building.name}</p>}
  {!here&&<form className={s.inline} onSubmit={e=>{e.preventDefault();onLink(floor,unit)}}>
   <label>Tầng<input type="number" min={-5} max={200} step={1} value={floor} onChange={e=>setFloor(e.target.value)}/></label>
   <label>Số phòng<input maxLength={30} value={unit} onChange={e=>setUnit(e.target.value)}/></label>
   <button disabled={busy}>{r.building?'Chuyển vào đây':'Gắn vào tòa nhà'}</button>
  </form>}
 </article>;
}

// Several rooms of this building → another building, or out of any building. Each room is reported on its own.
function MoveBar({here,rooms,busy,onDone}:{here:Data;rooms:BuildingRoom[];busy:boolean;onDone:(msg:string)=>void}){
 const [q,setQ]=useState(''),[list,setList]=useState<BuildingRow[]|null>(null),[target,setTarget]=useState<BuildingRow|null>(null);
 const [working,setWorking]=useState(false),[report,setReport]=useState<{room:BuildingRoom;r:MoveResult}[]|null>(null),[error,setError]=useState('');
 async function find(){
  setError('');
  const {data,error}=await property<BuildingList>('list',{q,limit:20});
  if(data)setList(data.buildings.filter(x=>x.id!==here.id&&!x.archived));else setError(error);
 }
 async function go(to:BuildingRow|null,force=false,only?:BuildingRoom[]){
  const pick=only??rooms;
  if(!pick.length||working)return;
  if(!force&&!confirm(to?`Chuyển ${pick.length} phòng sang tòa nhà "${to.name}"? Tầng và số phòng được giữ nguyên.`:`Gỡ ${pick.length} phòng khỏi tòa nhà? Phòng vẫn giữ nguyên trong kho phòng.`))return;
  setWorking(true);setError('');
  const {data,error}=await property2<{results:MoveResult[]}>('move',{building:to?to.id:null,force,
   rooms:pick.map(r=>({id:r.id,floor:r.floor,unit:r.unit}))});
  setWorking(false);
  if(!data){setError(error);return}
  const rows=pick.map((room,i)=>({room,r:data.results[i]}));
  setReport(rows);
  if(rows.every(x=>x.r&&x.r.state!=='unit_taken'&&x.r.state!=='error'))onDone(to?`Đã chuyển ${rows.length} phòng sang ${to.name}.`:`Đã gỡ ${rows.length} phòng khỏi tòa nhà.`);
 }
 const failed=report?.filter(x=>x.r?.state==='unit_taken').map(x=>x.room)??[];
 return <div className={s.sticky} role="region" aria-label="Chuyển phòng đã chọn">
  <strong>Đã chọn {rooms.length} phòng</strong>
  <form role="search" className={s.inline} onSubmit={e=>{e.preventDefault();void find()}}>
   <label>Chuyển sang tòa nhà<input type="search" maxLength={100} value={q} onChange={e=>setQ(e.target.value)} placeholder="Mã hoặc tên tòa nhà"/></label>
   <button className={s.secondary} disabled={busy||working}>Tìm</button>
  </form>
  {list&&!list.length&&<span className={s.muted}>Không có tòa nhà khác phù hợp.</span>}
  {list&&list.length>0&&<select aria-label="Tòa nhà đích" value={target?.id??''} onChange={e=>setTarget(list.find(x=>x.id===e.target.value)??null)}>
   <option value="">Chọn tòa nhà…</option>
   {list.map(x=><option key={x.id} value={x.id}>{x.code?x.code+' · ':''}{x.name}</option>)}
  </select>}
  <button disabled={busy||working||!rooms.length||!target} onClick={()=>void go(target)}>{working?'Đang chuyển…':'Chuyển'}</button>
  <button className={s.danger} disabled={busy||working||!rooms.length} onClick={()=>void go(null)}>Gỡ khỏi tòa</button>
  {error&&<p role="alert" className={s.bad}>{error}</p>}
  {report&&<ul style={{width:'100%',margin:0,paddingLeft:18}}>{report.map(({room,r})=><li key={room.id}>
   {room.unit||room.code}: {!r?<span className={s.bad}>không có kết quả</span>:r.state==='unit_taken'
    ?<span className={s.bad}>số phòng đã có ở tòa đích ({(r.rooms??[]).map(x=>x.code).filter(Boolean).join(', ')})</span>
    :r.state==='error'?<span className={s.bad}>{propertyError(r.error??'invalid')}</span>:<span className={s.ok}>xong</span>}</li>)}</ul>}
  {failed.length>0&&target&&<button className={s.danger} disabled={working} onClick={()=>void go(target,true,failed)}>Vẫn chuyển {failed.length} phòng trùng số</button>}
 </div>;
}

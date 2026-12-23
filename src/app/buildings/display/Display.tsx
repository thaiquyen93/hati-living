'use client';
import {useState} from 'react';
import Link from 'next/link';
import {property2} from '../rpc';
import {vnTime} from '../shared';
import s from '../buildings.module.css';

type Audience={address:'district'|'ward'|'street';building:boolean;unit:boolean;code:boolean;description:boolean;move_in:boolean};
type Value={ctv:Audience;customer:Audience};
export type DisplayData={value:Value;defaults:Value;rev:number;updated_at:string|null;updated_by:string|null};

const FLAGS:[keyof Omit<Audience,'address'>,string,string][]=[
 ['code','Mã phòng HATI','Mã hệ thống để báo dẫn và tra cứu.'],
 ['building','Tên và mã tòa nhà','Tên công khai của tòa nhà, không có địa chỉ thật.'],
 ['unit','Tầng và số phòng trong tòa','Ví dụ Tầng 3 · P302.'],
 ['move_in','Thời gian vào ở',''],
 ['description','Mô tả công khai','Máy chủ tự bỏ các dòng có số điện thoại, đường dẫn, số tài khoản, chủ nhà, hoa hồng, địa chỉ.'],
];
const ADDRESS:[Audience['address'],string][]=[['district','Chỉ quận/huyện'],['ward','Phường/xã + quận'],['street','Tên đường + phường + quận']];

// Admin/manager decide what CTV see and what staff/CTV may send to customers. Enforced by public.hati_room_view.
export default function Display({initial}:{initial:DisplayData}){
 const [data,setData]=useState(initial),[value,setValue]=useState<Value>(initial.value);
 const [busy,setBusy]=useState(false),[info,setInfo]=useState('');
 const set=(a:keyof Value,patch:Partial<Audience>)=>setValue(v=>({...v,[a]:{...v[a],...patch}}));
 const changed=JSON.stringify(value)!==JSON.stringify(data.value);
 async function save(next:Value){
  setBusy(true);setInfo('');
  const {data:res,error}=await property2<{rev:number;value:Value}>('display_set',{rev:data.rev,value:next});
  setBusy(false);
  if(!res){setInfo(error);return}
  setData(d=>({...d,rev:res.rev,value:res.value,updated_at:new Date().toISOString()}));setValue(res.value);
  setInfo('Đã lưu. Áp dụng ngay cho trang CTV và nội dung chia sẻ cho khách.');
 }
 const column=(a:keyof Value,title:string,note:string)=><section>
  <h2>{title}</h2><p className={s.muted}>{note}</p>
  <fieldset disabled={busy} style={{border:0,padding:0,margin:0}}>
   {a==='customer'?<label>Địa chỉ hiển thị<select value={value[a].address} onChange={e=>set(a,{address:e.target.value as Audience['address']})}>
    {ADDRESS.map(([k,t])=><option key={k} value={k}>{t}</option>)}</select>
    <small className={s.hint}>Số nhà, hẻm và địa chỉ thật không bao giờ được gửi.</small></label>
   :<label className={s.toggle}><input type="checkbox" checked={value.ctv.address==='street'} onChange={e=>set('ctv',{address:e.target.checked?'street':'ward'})}/>
    <span>Tên đường<small>Không có số nhà, hẻm hay địa chỉ thật.</small></span></label>}
   {FLAGS.filter(([k])=>a==='customer'||(k!=='code'&&k!=='move_in'&&k!=='description')).map(([k,t,h])=><label key={k} className={s.toggle}><input type="checkbox" checked={value[a][k]} onChange={e=>set(a,{[k]:e.target.checked})}/>
    <span>{t}{h&&<small>{h}</small>}</span></label>)}
  </fieldset>
 </section>;
 return <main className={s.page}>
  <p><Link href="/buildings">← Tòa nhà</Link></p>
  <h1>Thông tin hiển thị cho khách & CTV</h1>
  <p className={s.muted}>Luôn ẩn với khách và CTV, ở máy chủ: địa chỉ thật, số nhà, thông tin và số điện thoại chủ nhà, hoa hồng, tiền cọc nội bộ,
   ghi chú nội bộ. Giá, diện tích, thiết kế và quận luôn hiển thị.</p>
  <p role="status">{info}</p>
  <div className={s.cols}>
   {column('ctv','CTV (HATI Partner)','Trang HATI PARTNER luôn có mã phòng, giá, diện tích, thiết kế, phường/quận, thời gian vào ở và mô tả công khai đã lọc ở máy chủ. Có thể thêm:')}
   {column('customer','Gửi cho khách','Nội dung khi Saler hoặc CTV bấm "Chia sẻ cho khách".')}
  </div>
  <div className={s.sticky}>
   <button disabled={busy||!changed} onClick={()=>void save(value)}>{busy?'Đang lưu…':'Lưu thiết lập'}</button>
   <button className={s.secondary} disabled={busy||!changed} onClick={()=>setValue(data.value)}>Hoàn tác</button>
   <button className={s.secondary} disabled={busy} onClick={()=>setValue(data.defaults)}>Về mặc định</button>
   {data.updated_at&&<span className={s.muted}>Cập nhật {vnTime(data.updated_at)}{data.updated_by?' · '+data.updated_by:''}</span>}
  </div>
 </main>;
}

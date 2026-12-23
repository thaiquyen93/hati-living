'use client';
import {useState,type FormEvent,type ReactNode} from 'react';
import {LocationPicker,INITIAL_LOCATION} from '@/components/LocationPicker';
import {buildingPayload,normalizeCode,suggestCode,type BuildingFields} from '@/lib/hati-property.mjs';
import s from './buildings.module.css';

export type BuildingDraft=BuildingFields;
export const emptyDraft=():BuildingDraft=>({...buildingPayload(null),...INITIAL_LOCATION});
type Opts={required?:boolean;max:number;min?:number;hint?:string;type?:string;multiline?:boolean;placeholder?:string};

// Create / edit form for one building (admin & manager). Validation is repeated by the database.
// code: undefined hides the building-code field; a string shows it (blank = the database picks one from the name).
export default function BuildingForm({initial,busy,title,submit,onSubmit,onCancel,children,code:initialCode}:{
 initial:BuildingDraft;busy:boolean;title:string;submit:string;
 onSubmit:(draft:BuildingDraft,code:string)=>void;onCancel:()=>void;children?:ReactNode;code?:string;
}){
 const [draft,setDraft]=useState(initial);
 const [code,setCode]=useState(initialCode??'');
 const codeOk=!code.trim()||!!normalizeCode(code);
 const suggested=suggestCode(draft.name);
 const change=(key:keyof BuildingDraft,value:string)=>setDraft(d=>({...d,[key]:value}));
 const field=(key:keyof BuildingDraft,label:string,o:Opts)=><label>{label}{o.required&&' *'}
  {o.multiline
   ?<textarea value={draft[key]} maxLength={o.max} placeholder={o.placeholder} onChange={e=>change(key,e.target.value)}/>
   :<input value={draft[key]} type={o.type??'text'} required={o.required} minLength={o.min} maxLength={o.max} placeholder={o.placeholder} onChange={e=>change(key,e.target.value)}/>}
  {o.hint&&<small className={s.hint}>{o.hint}</small>}</label>;
 function send(e:FormEvent){e.preventDefault();if(!codeOk)return;onSubmit(buildingPayload(draft),normalizeCode(code));}
 return <form onSubmit={send}><fieldset disabled={busy} style={{border:0,padding:0,margin:0,minWidth:0}}>
  <h2>{title}</h2>
  {field('name','Tên tòa nhà',{required:true,min:2,max:120,placeholder:'Ví dụ: CHDV Sunrise Bình Thạnh',
   hint:'Mọi nhân viên đều thấy tên này: không ghi số nhà, số hẻm hay số điện thoại.'})}
  {initialCode!==undefined&&<label>Mã tòa nhà
   <input value={code} maxLength={30} autoCapitalize="characters" spellCheck={false} placeholder={suggested?`Để trống: tự cấp (ví dụ ${suggested})`:'Ví dụ: HDV'}
    aria-invalid={!codeOk} onChange={e=>setCode(e.target.value)}/>
   <small className={s.hint}>{codeOk
    ?<>Mã ngắn, duy nhất cho mỗi tòa: đi kèm số phòng thành mã trong tòa (ví dụ {(normalizeCode(code)||suggested||'HDV')} · P101). Mã phòng hệ thống giữ nguyên.
     {!code.trim()&&suggested&&<> <button type="button" className={s.linkButton} onClick={()=>setCode(suggested)}>Dùng {suggested}</button></>}</>
    :'Chỉ dùng chữ không dấu, số và dấu gạch ngang; 2–12 ký tự.'}</small>
  </label>}
  <LocationPicker title="Vị trí tòa nhà" note="Khu vực công khai, dùng chung cho các phòng trong tòa nhà"
   value={{city:draft.city,district:draft.district,ward:draft.ward,street:draft.street}}
   onChange={l=>setDraft(d=>({...d,...l}))} required disabled={busy}/>
  {field('public_note','Ghi chú chung cho nhân viên',{max:2000,multiline:true,placeholder:'Điện: … đ/kWh\nNước: … đ/người\nPhí dịch vụ, giữ xe, giờ giấc, quy định…',
   hint:'Được điền sẵn vào mô tả khi đăng phòng trong tòa nhà. Không ghi số điện thoại, địa chỉ thật, hoa hồng.'})}
  <section className={s.private}><h3>Thông tin nội bộ · chỉ Admin và Manager xem</h3>
   {field('real_address','Địa chỉ thực tế',{required:true,min:5,max:250,placeholder:'Số nhà, hẻm, tên đường',
    hint:'Dùng để phát hiện tòa nhà trùng và gợi ý gom các phòng cùng địa chỉ.'})}
   <div className={s.grid}>
    {field('owner_name','Tên chủ nhà',{max:120})}
    {field('owner_phone','Số điện thoại chủ nhà',{max:20,type:'tel',hint:'Phòng đăng trong tòa nhà dùng số này nếu để trống.'})}
    {field('owner_zalo','Zalo chủ nhà',{max:50})}
   </div>
   {field('private_note','Ghi chú nội bộ',{max:2000,multiline:true})}
  </section>
  {children}
  <div className={s.row}>
   <button disabled={busy||!codeOk}>{busy?'Đang lưu…':submit}</button>
   <button type="button" className={s.secondary} disabled={busy} onClick={onCancel}>Đóng</button>
  </div>
 </fieldset></form>;
}

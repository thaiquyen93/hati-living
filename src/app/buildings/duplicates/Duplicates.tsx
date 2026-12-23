import Link from 'next/link';
import {ROOM_STATUS,APPROVAL} from '@/lib/hati-property.mjs';
import {money,vnTime,type Ref} from '../shared';
import s from '../buildings.module.css';

type DupRoom={id:string;code:string|null;floor?:number|null;unit?:string|null;status:string|null;approval:string|null;price:number|null;area?:number|null;created_at:string;building?:Ref|null};
export type DuplicateData={unit:{building:Ref;unit:string;rooms:DupRoom[]}[];listing:{real_address:string;name:string;rooms:DupRoom[]}[]};
const lab=(m:Readonly<Record<string,string>>,v:string|null)=>v?m[v]??v:'';

function Rooms({rooms}:{rooms:DupRoom[]}){
 return <ul style={{margin:'6px 0 0',paddingLeft:18}}>{rooms.map(r=><li key={r.id}>
  <Link href={'/rooms/'+r.id+'/manage'} prefetch={false}>{r.code??'Chưa có mã'}</Link>
  {r.building&&<> · <Link href={'/buildings/'+r.building.id}>{r.building.code?r.building.code+' ':''}{r.building.name}</Link></>}
  {r.unit&&<> · {r.floor!=null?'Tầng '+r.floor+' · ':''}{r.unit}</>}
  {' · '}{lab(ROOM_STATUS,r.status)} · {lab(APPROVAL,r.approval)} · {money(r.price)} · đăng {vnTime(r.created_at)}
 </li>)}</ul>;
}

// Possible duplicates for review. Nothing here deletes, hides or merges rooms: open each room to decide.
export default function Duplicates({data}:{data:DuplicateData}){
 return <main className={s.page}>
  <p><Link href="/buildings">← Tòa nhà</Link></p>
  <h1>Phòng có thể trùng</h1>
  <p className={s.muted}>Danh sách để rà soát. Hệ thống không tự xóa, ẩn hay gộp phòng. Mở từng phòng để sửa số phòng, gỡ khỏi tòa nhà
   hoặc gửi yêu cầu xóa theo quy trình hiện có.</p>
  <section>
   <h2>Trùng số phòng trong cùng tòa nhà · {data.unit.length}</h2>
   {!data.unit.length&&<p>Không có.</p>}
   {data.unit.map(g=><article key={g.building.id+g.unit}>
    <strong><Link href={'/buildings/'+g.building.id}>{g.building.code?<span className={s.code}>{g.building.code}</span>:null}{g.building.name}</Link> · số phòng {g.unit}</strong>
    <Rooms rooms={g.rooms}/>
   </article>)}
  </section>
  <section>
   <h2>Cùng địa chỉ thật và cùng tên phòng · {data.listing.length}</h2>
   {!data.listing.length&&<p>Không có.</p>}
   {data.listing.map((g,i)=><article key={i}>
    <strong>{g.name}</strong>
    <p className={s.muted}>Địa chỉ thật: {g.real_address}</p>
    <Rooms rooms={g.rooms}/>
   </article>)}
  </section>
 </main>;
}

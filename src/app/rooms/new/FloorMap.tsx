'use client';
// Rooms already in the building, floor by floor. A room is never posted twice: picking one offers to open its listing
// (to put it back on the market) or to copy its details into a new room; "+ Phòng mới" starts a room on that floor.
import Link from 'next/link';
import {ROOM_STATUS,APPROVAL} from '@/lib/hati-property.mjs';
import {groupByFloor,floorLabel} from '@/app/buildings/floors.mjs';
import {money,price,type BuildingRoom} from '@/app/buildings/shared';
import {DESIGN_LABEL,tileState} from './building-step.mjs';
import './building-step.css';

const STATE={open:'Đang mở tin',pending:'Chờ duyệt',closed:'Không mở tin'} as const;
const label=(map:Record<string,string>,v:string|null|undefined)=>v?map[v]??v:'';
const name=(r:BuildingRoom)=>r.unit||r.code||'Phòng chưa có số';
const facts=(r:BuildingRoom)=>[r.design&&(DESIGN_LABEL[r.design]??r.design),r.area?`${r.area} m²`:null].filter(Boolean).join(' · ');

type Props={rooms:BuildingRoom[];manage:boolean;picked:string|null;disabled?:boolean;
 onPick:(id:string|null)=>void;onCopy:(room:BuildingRoom)=>void;onNew:(floor:number|null)=>void};

export default function FloorMap({rooms,manage,picked,disabled,onPick,onCopy,onNew}:Props){
 const groups=groupByFloor(rooms);
 const room=rooms.find(r=>r.id===picked)??null;
 const state=room?tileState(room,manage):null;
 const href=(r:BuildingRoom)=>manage?`/rooms/${r.id}/manage`:`/rooms/${r.id}`;
 if(!rooms.length)return <div className="bs-map">
  <p className="bs-empty">{manage?'Tòa nhà chưa có phòng nào.':'Tòa nhà chưa có phòng nào đang mở tin.'} Nhập tầng và số phòng ở bước Thông tin.</p>
 </div>;
 return <div className="bs-map">
  <div className="bs-map-head">
   <span className="bs-label">Phòng đã có trong tòa nhà · {rooms.length}</span>
   <span className="bs-legend" aria-hidden="true">
    <span><i className="bs-dot bs-open"/>Đang mở tin</span>
    {manage&&<span><i className="bs-dot bs-pending"/>Chờ duyệt</span>}
    {manage&&<span><i className="bs-dot bs-closed"/>Không mở tin</span>}
   </span>
  </div>
  {groups.map(g=><div key={String(g.floor)} className="bs-floor">
   <div className="bs-floor-head">
    <strong>{floorLabel(g.floor)}</strong>
    <button type="button" className="bs-link" disabled={disabled} onClick={()=>onNew(g.floor)}>＋ Phòng mới{g.floor===null?'':' ở tầng này'}</button>
   </div>
   <div className="bs-tiles">{g.rooms.map(r=>{const st=tileState(r,manage);return <button type="button" key={r.id} disabled={disabled}
     className={`bs-tile bs-${st}`} aria-pressed={picked===r.id} onClick={()=>onPick(picked===r.id?null:r.id)}
     aria-label={`${name(r)}, ${facts(r)||'chưa có thông tin'}, ${st==='closed'?label(ROOM_STATUS,r.status)||STATE.closed:STATE[st]}`}>
    <strong>{name(r)}</strong>
    <small>{facts(r)||'Chưa có thông tin'}</small>
    <small className="bs-tile-state">{st==='closed'?label(ROOM_STATUS,r.status)||STATE.closed:STATE[st]}</small>
   </button>})}</div>
  </div>)}

  {room&&state&&<div className="bs-picked" role="status">
   <p><strong>{name(room)}</strong>{room.code&&room.unit?` · mã ${room.code}`:''} · {money(price(room))}
    {manage&&room.approval?` · ${label(APPROVAL,room.approval)}`:''}</p>
   <p>{state==='open'
    ?'Phòng này đã có tin đang mở. Đăng lại sẽ tạo tin trùng: hãy sửa tin cũ nếu cần đổi giá hoặc ảnh.'
    :state==='pending'
     ?'Phòng này đang chờ duyệt. Không cần đăng lại.'
     :`Phòng đang ở trạng thái "${label(ROOM_STATUS,room.status)||label(APPROVAL,room.approval)}". Nếu phòng đã trống lại, mở tin cũ để chuyển về Còn trống: giữ lịch sử và không tạo tin trùng.`}</p>
   <div className="bs-actions">
    <Link className="nr-secondary" href={href(room)} target="_blank" rel="noopener">Mở tin cũ</Link>
    <button type="button" className="nr-primary" disabled={disabled} onClick={()=>onCopy(room)}>Sao chép sang phòng mới</button>
   </div>
  </div>}
 </div>;
}

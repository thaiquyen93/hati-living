// Types and small formatters shared by the building pages (data comes from public.hati_property).
export type Place={street?:string|null;ward?:string|null;district?:string|null};
export type BuildingRow=Place&{id:string;code?:string;name:string;city:string;archived:boolean;rev:number;has_owner:boolean;real_address?:string;rooms:number;available:number};
export type BuildingList={role:string;manage:boolean;buildings:BuildingRow[];total:number;more:boolean};
export type Building=BuildingRow&{public_note:string|null;owner_name?:string|null;owner_phone?:string|null;owner_zalo?:string|null;
 private_note?:string|null;archived_at?:string|null;created_at?:string;updated_at?:string};
export type BuildingRoom=Place&{id:string;code:string|null;name:string|null;price:number|null;discount_price:number|null;area:number|null;
 design:string|null;status:string|null;move_in:string|null;thumb:string|null;floor:number|null;unit:string|null;approval?:string|null};
export type HistoryEntry={at:string;op:string;actor:string|null;room:string|null;state:string|null};
export type BuildingDetail={role:string;manage:boolean;building:Building;rooms:BuildingRoom[];history:HistoryEntry[]|null};
export type FoundRoom=Place&{id:string;code:string|null;name:string|null;status:string|null;approval:string|null;building:{id:string;name:string}|null};
export type Ref={id:string;name:string;code?:string};
export type MoveResult={room:string;state:'linked'|'updated'|'moved'|'unchanged'|'unlinked'|'unit_taken'|'error'|'linked_elsewhere';error?:string;rooms?:{id:string;code:string|null;unit:string|null}[]};

export const place=(p:Place)=>[p.street,p.ward,p.district].filter(Boolean).join(', ');
const vnd=new Intl.NumberFormat('vi-VN',{style:'currency',currency:'VND',maximumFractionDigits:0});
export const money=(n:number|null|undefined)=>typeof n==='number'&&n>0?vnd.format(n):'Chưa có giá';
/** The price a customer pays: the discount when it is lower than the list price (as elsewhere in the app). */
export const price=(r:{price:number|null;discount_price:number|null})=>
 r.discount_price&&r.discount_price>0&&r.price&&r.discount_price<r.price?r.discount_price:r.price;
export const vnTime=(at:string)=>new Date(at).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh',hour12:false,
 year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'});
export const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

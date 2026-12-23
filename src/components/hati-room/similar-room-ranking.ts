export type SimilarRoom = {id:string;room_name:string;room_code?:string|null;district?:string|null;design?:string|null;price:number|string;discount_price?:number|string|null;area?:number|null;cover?:string|null};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const norm=(s:unknown)=>typeof s==='string'?s.trim().normalize('NFC').toLocaleLowerCase('vi-VN'):'';
export function effectiveRoomPrice(r:Pick<SimilarRoom,'price'|'discount_price'>){const p=Number(r.price),d=Number(r.discount_price);return Number.isFinite(p)&&p>0?(Number.isFinite(d)&&d>0&&d<p?d:p):0;}
export function rankSimilarRooms(current:SimilarRoom, candidates:unknown[]):SimilarRoom[]{
 const district=norm(current.district), price=effectiveRoomPrice(current),design=norm(current.design);
 if(!district||!price)return [];
 const seen=new Set<string>();const result:SimilarRoom[]=[];
 for(const item of candidates.slice(0,25)){
  if(!item||typeof item!=='object')continue;const r=item as SimilarRoom;
  if(typeof r.id!=='string'||!uuid.test(r.id)||r.id===current.id||seen.has(r.id)||typeof r.room_name!=='string'||!r.room_name.trim()||norm(r.district)!==district)continue;
  const p=effectiveRoomPrice(r);if(p<price*0.7||p>price*1.3)continue;
  seen.add(r.id);result.push({id:r.id,room_name:r.room_name,room_code:typeof r.room_code==='string'?r.room_code:null,district:typeof r.district==='string'?r.district:null,design:typeof r.design==='string'?r.design:null,price:r.price,discount_price:r.discount_price,area:r.area!=null&&Number.isFinite(Number(r.area))?Number(r.area):null});
 }
 const score=(r:SimilarRoom)=>Math.abs(effectiveRoomPrice(r)-price)/price+(design&&norm(r.design)!==design?0.15:0);
 return result.sort((a,b)=>score(a)-score(b)||a.id.localeCompare(b.id)).slice(0,3);
}

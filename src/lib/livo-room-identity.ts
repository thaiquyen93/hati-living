// LIVO V6 — shared room identity rules (no dependencies)
export const AREA_CODES: Record<string,string> = {
  "Quận 1": "Q01",
  "Quận 3": "Q03",
  "Quận 4": "Q04",
  "Quận 5": "Q05",
  "Quận 6": "Q06",
  "Quận 7": "Q07",
  "Quận 8": "Q08",
  "Quận 10": "Q10",
  "Quận 11": "Q11",
  "Quận 12": "Q12",
  "Gò Vấp": "GV",
  "Bình Thạnh": "BT",
  "Phú Nhuận": "PN",
  "Tân Bình": "TB",
  "Tân Phú": "TP",
  "Bình Tân": "BTN",
  "Thủ Đức": "TD",
  "Bình Chánh": "BC",
  "Nhà Bè": "NB",
  "Hóc Môn": "HM",
  "Củ Chi": "CC",
  "Cần Giờ": "CG"
};
const norm=(v:string)=>v.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/gi,'d').toLowerCase().trim().replace(/\s+/g,' ');
export function roomPrefix(district:string):string {const key=Object.keys(AREA_CODES).find(k=>norm(k)===norm(district));return key?'LV'+AREA_CODES[key]:'LVXX';}
export function streetName(value:string):string {
 const street=value.split(',')[0].trim().replace(/\s+/g,' ');
 // Preserve numeric street names, including Vietnamese date-style names.
 if (/^\d+\s+tháng\s+\d+/iu.test(street) || /^\d{1,2}\/\d{1,2}$/u.test(street)) return street;
 return street.replace(/^(?:số\s+)?\d+[a-zđ]?(?:[\/.-]\d+[a-zđ]?)*\s+/iu,'').trim();
}
export function defaultRoomName(design:string, street:string):string {
 const labels:Record<string,string>={studio:'Studio',duplex:'Duplex','1pn':'1PN','2pn':'2PN','3pn':'3PN',gac:'Có gác','co gac':'Có gác','1 phong ngu':'1PN','2 phong ngu':'2PN','3 phong ngu':'3PN'};
 const d=labels[norm(design)]||design.trim(), s=streetName(street);
 return d&&s?`${d} ${s}`:'';
}
// Test/preview only. Production sequence is assigned by the database, not the browser.
export function formatRoomCode(district:string, serial:number):string {
 if (!Number.isSafeInteger(serial)||serial<1) throw new Error('Số thứ tự không hợp lệ');
 return roomPrefix(district)+String(serial).padStart(5,'0');
}

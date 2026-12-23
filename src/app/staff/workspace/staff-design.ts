export const DESIGNS=['Studio','Có gác','1PN','2PN','3PN','Duplex','Căn hộ dịch vụ','Phòng trọ thường','Penthouse','Officetel','Khác'] as const;
export function canonicalDesign(value:string|null|undefined,empty='Khác'):string{
 const raw=value?.trim()??'';const k=raw.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d').replace(/[_-]/g,' ').replace(/\s+/g,' ').trim();
 if(!k)return empty;
 if(['studio','can ho studio','phong studio'].includes(k))return 'Studio';
 if(['duplex','loft','can ho duplex'].includes(k))return 'Duplex';
 if(['gac','co gac','mezzanine','gac lung','co gac lung','phong co gac','phong co gac lung'].includes(k))return 'Có gác';
 if(/^(1\s*pn(?=\b|\d)|one bedroom\b|1 phong ngu\b)/.test(k))return '1PN';
 if(/^(2\s*pn(?=\b|\d)|two bedroom\b|2 phong ngu\b)/.test(k))return '2PN';
 if(/^(3\s*pn(?=\b|\d)|three bedroom\b|3 phong ngu\b)/.test(k))return '3PN';
 if(['serviced apartment','can ho dich vu','chdv'].includes(k))return 'Căn hộ dịch vụ';
 if(['normal room','phong tro','phong tro thuong'].includes(k))return 'Phòng trọ thường';
 if(k==='penthouse')return 'Penthouse';if(k==='officetel')return 'Officetel';if(['other','khac'].includes(k))return 'Khác';return raw;
}

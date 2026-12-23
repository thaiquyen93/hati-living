import Image from "next/image";
import Link from "next/link";
import { CalendarCheck, ImageOff, Images, MapPin, Ruler } from "lucide-react";
import { partnerPrices, partnerShareText, vnd } from "@/lib/hati-partner.mjs";
import type { PartnerCover } from "./partner-media";
import { PartnerReportLink } from "./partner-report";
import { PartnerShareButton } from "./partner-share";
import s from "./ctv.module.css";

/** A room as livo_partner_v4_catalog / livo_partner_v4_detail return it: public listing fields only. */
export type PartnerRoom = {
  id: string;
  room_code: string | null;
  room_name: string;
  district: string | null;
  price: number | string;
  discount_price?: number | string | null;
  area: number | null;
  design: string | null;
  move_in_time: string | null;
};

export function PartnerRoomCard({ room, cover, assigned, priority = false }: {
  room: PartnerRoom; cover?: PartnerCover; assigned: boolean; priority?: boolean;
}) {
  const p = partnerPrices(room);
  const href = "/partner/rooms/" + encodeURIComponent(room.id);
  const code = room.room_code || "Chưa cấp mã";
  return <article className={s.card}>
    <Link href={href} className={s.media} prefetch={false} aria-label={`Xem ảnh và chi tiết ${room.room_name}`}>
      {cover
        ? <Image src={cover.url} alt="" fill unoptimized priority={priority} loading={priority ? undefined : "lazy"}
            sizes="(max-width: 559px) 100vw, (max-width: 959px) 50vw, 380px" />
        : <span className={s.noPhoto}><ImageOff size={30} strokeWidth={1.5} aria-hidden="true" />Ảnh phòng đang cập nhật</span>}
      {cover && <span className={s.mediaShade} />}
      <span className={s.badgeRow}>
        <span className={`${s.pill} ${s.pillAvailable}`}>Đang trống</span>
        {p.discounted && p.percent > 0 && <span className={`${s.pill} ${s.pillSale}`}>−{p.percent}%</span>}
      </span>
      <span className={s.mediaFoot}>
        <span className={s.mediaCode}>{code}</span>
        {cover && cover.count > 0 && <span className={s.mediaCount}><Images size={14} aria-hidden="true" />{cover.count}<span className={s.srOnly}> ảnh</span></span>}
      </span>
    </Link>
    <div className={s.body}>
      <p className={s.design}>{room.design || "Thiết kế đang cập nhật"}</p>
      <h3 className={s.title}><Link href={href} prefetch={false}>{room.room_name}</Link></h3>
      <ul className={s.facts} aria-label="Thông tin chính">
        <li><MapPin size={14} aria-hidden="true" />{room.district || "Khu vực đang cập nhật"}</li>
        {room.area != null && <li><Ruler size={14} aria-hidden="true" />{room.area} m²</li>}
        {room.move_in_time && <li><CalendarCheck size={14} aria-hidden="true" />{room.move_in_time}</li>}
      </ul>
      <div className={s.priceRow}>
        <strong className={`${s.price} ${p.discounted ? s.priceSale : ""}`}>
          {p.effective > 0 ? vnd(p.effective) : "Liên hệ"}{p.effective > 0 && <small>/tháng</small>}
        </strong>
        {p.discounted && <del aria-label={`Giá niêm yết ${vnd(p.base)}`}>{vnd(p.base)}</del>}
      </div>
      <div className={s.actions}>
        <PartnerReportLink roomId={room.id} assigned={assigned} />
        <Link href={href} className={s.btnSecondary} prefetch={false}>Chi tiết</Link>
        <PartnerShareButton text={partnerShareText(room)} title={room.room_code || room.room_name} />
      </div>
    </div>
  </article>;
}

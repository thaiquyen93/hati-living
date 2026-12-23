import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import {
  ArrowLeft, Building2, CalendarPlus, ClipboardList, MapPin, ReceiptText, Share2, Sparkles,
} from "lucide-react";
import { serverApiFetch } from "@/lib/server-api";
import { ApiError, type AuthActor } from "@/lib/api-client";
import { HatiSalesSummary, HatiRoomShare } from "@/components/hati-room/HatiRoomDetail";
import { HatiSimilarList } from "@/components/hati-room/HatiSimilarRooms";
import { rankSimilarRooms, effectiveRoomPrice, type SimilarRoom } from "@/components/hati-room/similar-room-ranking";
import { parseRoomFees } from "@/lib/hati-room-fees";
import { ROOM_ID, partnerPrices, partnerShareText, vnd } from "@/lib/hati-partner.mjs";
import { partnerCatalogEnabled } from "../../catalog-enabled";
import { PartnerGallery } from "../../partner-gallery";
import { PartnerAutoRefresh } from "../../partner-refresh";
import { PartnerReportLink } from "../../partner-report";
import { PartnerShareButton } from "../../partner-share";
import { PartnerTopbar } from "../../partner-shell";
import s from "../../ctv.module.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Chi tiết phòng | HATI PARTNER", robots: { index: false, follow: false } };

type RoomApiDetail = {
  id: string; room_code: string; room_name: string; price: number; discount_price: number | null;
  area: number | null; design: string; move_in_time: string | null; description: string | null;
  city?: string | null; district?: string | null; ward?: string | null; street?: string | null;
  building_name?: string | null; building_code?: string | null; floor?: number | null; unit_label?: string | null;
  last_verified_at?: string | null; images?: string[]; video_url?: string | null;
};

export default async function PartnerRoomDetail({ params }: { params: Promise<{ id: string }> }) {
  if (!partnerCatalogEnabled()) notFound();
  const { id } = await params;
  if (!ROOM_ID.test(id)) notFound();

  let me: AuthActor;
  try {
    me = await serverApiFetch<AuthActor>("/api/v1/auth/me");
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) redirect("/login");
    notFound();
  }
  if (me.role !== "ctv") notFound();

  let room: RoomApiDetail;
  try {
    room = await serverApiFetch<RoomApiDetail>(`/api/v1/rooms/${encodeURIComponent(id)}`);
  } catch {
    notFound();
  }

  const p = partnerPrices(room);
  const { fees, remainingDescription } = parseRoomFees(room.description ?? null);
  const notes = remainingDescription.split("\n").map(l => l.trim().replace(/^[-•*+]\s*/, "")).filter(Boolean);
  const location = [room.ward, room.district, room.city].filter(Boolean).join(", ");
  const spot = [typeof room.floor === "number" ? "Tầng " + room.floor : "", room.unit_label ?? ""].filter(Boolean).join(" · ");
  const images = Array.isArray(room.images) ? room.images : [];

  let similar: SimilarRoom[] = [];
  const currentPrice = effectiveRoomPrice(room);
  if (room.district?.trim() && currentPrice > 0) {
    try {
      const candidates = await serverApiFetch<(RoomApiDetail & SimilarRoom)[]>(`/api/v1/rooms?district=${encodeURIComponent(room.district)}`);
      similar = rankSimilarRooms(room, candidates).map(r => ({
        ...r,
        cover: Array.isArray((r as RoomApiDetail).images) ? (r as RoomApiDetail).images![0] ?? null : null,
      }));
    } catch { /* non-blocking */ }
  }

  return (
    <div className={`${s.page} ${s.detailPage}`}>
      <PartnerAutoRefresh />
      <PartnerTopbar>
        <Link href="/partner" className={s.topLink}><ArrowLeft size={18} aria-hidden="true" />Kho phòng</Link>
      </PartnerTopbar>
      <main className={`${s.container} ${s.detailGrid}`}>
        <div className={s.detailMain}>
          <div>
            <PartnerGallery images={images} video={room.video_url ?? null} title={room.room_name} />
            <p className={s.mediaNote}>Ảnh và video phòng đang trống, đã duyệt.</p>
          </div>
          <HatiSalesSummary room={{ ...room, district: location || room.district || null, status: "available" }} />

          <section className={s.infoCard} aria-labelledby="thong-tin">
            <h2 id="thong-tin"><ClipboardList size={18} aria-hidden="true" />Thông tin phòng</h2>
            <dl className={s.kv}>
              <dt>Mã phòng</dt><dd>{room.room_code || "Chưa cấp mã"}</dd>
              <dt>Thiết kế</dt><dd>{room.design || "Đang cập nhật"}</dd>
              <dt>Diện tích</dt><dd>{room.area != null ? `${room.area} m²` : "Đang cập nhật"}</dd>
              <dt>Giá thuê</dt><dd>{p.effective > 0 ? `${vnd(p.effective)}/tháng` : "Liên hệ Saler"}</dd>
              {p.discounted && <><dt>Giá niêm yết</dt><dd>{vnd(p.base)}/tháng (đang giảm {vnd(p.saving)})</dd></>}
              <dt>Vào ở</dt><dd>{room.move_in_time || "Hỏi Saler phụ trách"}</dd>
              <dt>Tình trạng</dt><dd>Đang trống · đã duyệt</dd>
            </dl>
          </section>

          <section className={s.infoCard} aria-labelledby="vi-tri">
            <h2 id="vi-tri"><MapPin size={18} aria-hidden="true" />Vị trí</h2>
            <dl className={s.kv}>
              {room.ward && <><dt>Phường/Xã</dt><dd>{room.ward}</dd></>}
              <dt>Quận/Huyện</dt><dd>{room.district || "Đang cập nhật"}</dd>
              {room.city && <><dt>Thành phố</dt><dd>{room.city}</dd></>}
              {room.street && <><dt>Đường</dt><dd>{room.street}</dd></>}
              {room.building_name && <><dt>Tòa nhà</dt><dd>{room.building_code ? room.building_code + " · " : ""}{room.building_name}</dd></>}
              {spot && <><dt>Phòng</dt><dd>{spot}</dd></>}
            </dl>
            <p className={s.hint}>Địa chỉ chính xác được gửi tới Saler khi bạn tạo ticket báo dẫn trên nhóm Telegram.</p>
          </section>

          <section className={s.infoCard} aria-labelledby="chi-phi">
            <h2 id="chi-phi"><ReceiptText size={18} aria-hidden="true" />Chi phí hằng tháng</h2>
            {fees.length
              ? <ul className={s.feeList}>{fees.map(f => <li key={f.label + f.value}><small>{f.label}</small><b>{f.value}</b></li>)}</ul>
              : <p>Phòng chưa ghi chi phí điện, nước, dịch vụ.</p>}
          </section>

          <section className={s.infoCard} aria-labelledby="mo-ta">
            <h2 id="mo-ta"><Sparkles size={18} aria-hidden="true" />Mô tả &amp; tiện ích</h2>
            {notes.length
              ? <ul className={s.descList}>{notes.map((n, i) => <li key={i}>{n}</li>)}</ul>
              : <p>Chưa có mô tả công khai cho phòng này.</p>}
          </section>
        </div>

        <aside className={s.detailSide} aria-label="Hành động cho CTV">
          <section className={s.infoCard} aria-labelledby="bao-dan">
            <h2 id="bao-dan"><CalendarPlus size={18} aria-hidden="true" />Báo dẫn khách</h2>
            <p><Building2 size={15} aria-hidden="true" /> Tạo ticket dẫn khách qua hệ thống &amp; nhóm Telegram để Saler xác nhận dẫn phòng.</p>
            <PartnerReportLink roomId={room.id} assigned={true} label="Báo dẫn khách cho phòng này" />
          </section>
          <section className={s.infoCard} aria-labelledby="chia-se">
            <h2 id="chia-se"><Share2 size={18} aria-hidden="true" />Chia sẻ cho khách</h2>
            <HatiRoomShare key={id} room={{ ...room, district: location || room.district || null }} images={images} />
          </section>
        </aside>

        <div className={s.detailWide}>
          <HatiSimilarList rooms={similar} partner error={false} district={room.district ?? null} />
        </div>
      </main>

      <div className={s.actionBar}>
        <div className={s.actionBarInner}>
          <span className={s.actionPrice}>{p.effective > 0 ? `${vnd(p.effective)}/tháng` : "Liên hệ"}</span>
          <PartnerShareButton text={partnerShareText(room)} title={room.room_code || room.room_name} />
          <PartnerReportLink roomId={room.id} assigned={true} />
        </div>
      </div>
    </div>
  );
}

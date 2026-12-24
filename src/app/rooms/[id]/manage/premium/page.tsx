"use client";
// HATI_GLOBAL_BACK_V1

import { HatiRoomShare } from "@/components/hati-room/HatiRoomDetail";
import { HatiGallery } from "@/components/hati-room/HatiGallery";
import { HatiMediaManager, type SavedMedia } from "@/components/hati-room/HatiMediaManager";
import { HatiDiscountEditor } from "@/components/hati-room/HatiDiscountEditor";


import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { RoomDeleteButton } from "@/components/livo-room-delete/RoomDelete";

import {
  ArrowLeft,
  Building2,
  MapPin,
  ContactRound,
  Wallet,
  History,
  ShieldAlert,
  RefreshCw,
  ExternalLink,
  LockKeyhole,
} from "lucide-react";

import { apiFetch, type AuthActor } from "@/lib/api-client";
import { useRoomGallery } from "@/lib/use-livo-room-media";

// LIVO MANAGE PREMIUM V1.2

import "../manage.css";
import { RoomHistory } from "../RoomHistory";
import "./manage-premium.css";
import hatiActions from "./hati-admin-actions.module.css"; // HATI_D13B3_ACTIONBAR
// LIVO V4.7 REFINED
import { LivoRoomSkeleton } from "@/components/livo-v47/SmartExperience";
import {RoomApproval} from "./RoomApproval";
import { HatiBuildingRooms } from "@/components/hati-room/HatiBuildingRooms";
// LIVO_V473_COMPACT_APPROVAL

type Room = {
  id: string;
  room_name: string;
  room_code?: string | null;
  address: string | null;
  real_address?: string | null;
  city: string | null;
  district: string | null;
  ward: string | null;
  street: string | null;
  price: number;
  discount_price: number | null;
  area: number | null;
  design: string | null;
  description: string | null;
  move_in_time: string | null;
  images: string[] | null;
  video_url: string | null;
  status: string;
  approval_status: string;
  rejection_reason: string | null;
  created_by: string | null;
  approved_by: string | null;
  created_at: string;
  updated_at: string | null;
  approved_at: string | null;
  last_verified_at: string | null;
  reserved_at: string | null;
  rented_at: string | null;
  expected_available_at: string | null;
};

type PrivateDetails = {
  real_address: string | null;
  owner_name: string | null;
  owner_phone: string | null;
  owner_zalo: string | null;
  owner_note: string | null;
  commission_type: string | null;
  commission_value: number | null;
  commission_policy: string | null;
  commission_payment_terms: string | null;
  deposit_amount: number | null;
  minimum_lease_months: number | null;
  internal_note: string | null;
};

const currency = new Intl.NumberFormat("vi-VN", {
  style: "currency",
  currency: "VND",
  maximumFractionDigits: 0,
});

const dateFormatter = new Intl.DateTimeFormat("vi-VN", {
  timeZone: "Asia/Ho_Chi_Minh",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hour12: false,
});

function dateTime(value?: string | null) {
  if (!value) return "Chưa cập nhật";

  const date = new Date(value);

  return Number.isNaN(date.getTime())
    ? "Chưa cập nhật"
    : dateFormatter.format(date);
}

// LIVO ROOM FRESHNESS V1
function roomFreshness(value: string | null) {
  const time = value ? new Date(value).getTime() : NaN;

  if (!Number.isFinite(time))
    return { label: "Chưa xác minh", color: "#64748B", background: "#F1F5F9" };

  const hours = Math.max(0, (Date.now() - time) / 3600000);

  if (hours < 24)
    return { label: "Vừa xác minh", color: "#15803D", background: "#DCFCE7" };

  if (hours < 72)
    return { label: "Mới cập nhật", color: "#0E7490", background: "#CFFAFE" };

  if (hours < 168)
    return { label: "Cần kiểm tra lại", color: "#B45309", background: "#FEF3C7" };

  return { label: "Thông tin đã cũ", color: "#B91C1C", background: "#FEE2E2" };
}

function money(value?: number | null) {
  return value == null
    ? "Chưa cập nhật"
    : currency.format(Number(value));
}

const statuses: Record<string, string> = {
  available: "Đang trống",
  reserved: "Đã giữ chỗ",
  rented: "Đã cho thuê",
  maintenance: "Bảo trì",
};

const approvals: Record<string, string> = {
  pending: "Chờ duyệt",
  approved: "Đã duyệt",
  rejected: "Bị từ chối",
};

const designs: Record<string, string> = {
  studio: "Studio",
  duplex: "Duplex",
  "1pn": "1 phòng ngủ",
  "2pn": "2 phòng ngủ",
  "3pn": "3 phòng ngủ",
  one_bedroom: "1 phòng ngủ",
  gac: "Có gác",
  mezzanine: "Có gác lửng",
  serviced_apartment: "Căn hộ dịch vụ",
  normal_room: "Phòng trọ thường",
  penthouse: "Penthouse",
  officetel: "Officetel",
};


function Field({
  label,
  value,
}: {
  label: string;
  value?: string | number | null;
}) {
  return (
    <div className="rm-field">
      <span>{label}</span>
      <strong>{value == null || value === ""
        ? "Chưa cập nhật"
        : value}</strong>
    </div>
  );
}

export default function ManageRoomPage() {
  const params = useParams<{ id: string }>();
  const roomId = params.id;

  const [room, setRoom] = useState<Room | null>(null);
  const [privateData, setPrivateData] = useState<PrivateDetails | null>(null);
  const [staffNames, setStaffNames] = useState<Record<string, string>>({});
  const [historyOpen, setHistoryOpen] = useState(false);
  const [reveal, setReveal] = useState(false);
  const [loading, setLoading] = useState(true);
  const [allowed, setAllowed] = useState(false);
  const [deleteRole, setDeleteRole] = useState<"admin" | "manager" | null>(null);
  const [error, setError] = useState("");
  const [privateError, setPrivateError] = useState("");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;

    async function load() {
      setLoading(true);
      setReveal(false);
      setDeleteRole(null);
      setAllowed(false);
      setError("");
      setPrivateError("");
      setRoom(null);
      setPrivateData(null);
      setStaffNames({});

      try {
        const actor = await apiFetch<AuthActor>("/api/v1/auth/me");
        if (!active) return;
        if (!actor || actor.role !== "admin") {
          setError("Trang này chỉ dành cho Admin.");
          return;
        }
        setDeleteRole("admin");
        setAllowed(true);

        const [roomData, users] = await Promise.all([
          apiFetch<Room & { real_address?: string | null; building_name?: string | null; private_details?: Partial<PrivateDetails> | null }>(`/api/v1/rooms/${encodeURIComponent(roomId)}`),
          apiFetch<Array<{ id: string; full_name?: string; fullName?: string }>>("/api/v1/users").catch(() => []),
        ]);
        if (!active) return;

        const address = [roomData.street, roomData.ward, roomData.district, roomData.city].filter(Boolean).join(", ") || roomData.building_name || null;
        setRoom({ ...roomData, address, real_address: roomData.real_address ?? null });

        const priv = roomData.private_details ?? {};
        setPrivateData({
          real_address: roomData.real_address ?? null,
          owner_name: priv.owner_name ?? null,
          owner_phone: priv.owner_phone ?? null,
          owner_zalo: priv.owner_zalo ?? null,
          owner_note: priv.owner_note ?? null,
          commission_type: priv.commission_type ?? null,
          commission_value: priv.commission_value == null ? null : Number(priv.commission_value),
          commission_policy: priv.commission_policy ?? null,
          commission_payment_terms: priv.commission_payment_terms ?? null,
          deposit_amount: priv.deposit_amount ?? null,
          minimum_lease_months: priv.minimum_lease_months ?? null,
          internal_note: priv.internal_note ?? null,
        });

        const names: Record<string, string> = {};
        if (Array.isArray(users)) {
          for (const u of users) names[u.id] = u.full_name || u.fullName || "Chưa có tên";
        }
        setStaffNames(names);
      } catch (err: unknown) {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Không thể tải thông tin hoặc xác minh quyền.");
      } finally {
        if (active) setLoading(false);
      }
    }

    void load();
    return () => { active = false; };
  }, [roomId, retry]);

  // One signed set of this room's photos for the gallery, the photo manager and sharing.
  const gallery = useRoomGallery(room?.images, room?.video_url, !!room && allowed);
  const [photoIndex, setPhotoIndex] = useState(0);
  const mediaSaved = useCallback((saved: SavedMedia) => setRoom(old => old && old.id === roomId
    ? { ...old, images: saved.images, video_url: saved.video, updated_at: saved.updatedAt ?? old.updated_at } : old), [roomId]);

  if (loading || (room !== null && room.id !== roomId)) {
    return <LivoRoomSkeleton/>;
  }

  if (!allowed || error || !room) {
    return (
      <main className={"rm-page rm-premium hati-admin-layout "+hatiActions.page}>
        <div className="rm-state">
          <ShieldAlert size={38}/>

          <h2>Không thể mở trang quản lý</h2>

          <p>{error || "Không tìm thấy phòng."}</p>

          <Link href="/">
            <ArrowLeft size={16}/> Trang chủ
          </Link>

          <button
            type="button"
            className="rm-secondary"
            onClick={() => setRetry(n => n + 1)}
          >
            Thử lại
          </button>
        </div>
      </main>
    );
  }

  const commissionType = privateData?.commission_type;
  const commissionValue = privateData?.commission_value;

  let commissionAmount: number | null = null;

  if (commissionValue != null) {
    if (commissionType === "percentage") {
      commissionAmount =
        Number(room.price) * Number(commissionValue) / 100;
    } else if (commissionType === "fixed") {
      commissionAmount = Number(commissionValue);
    } else if (commissionType === "months") {
      commissionAmount =
        Number(room.price) * Number(commissionValue);
    }
  }

  const formula = commissionAmount == null ? null : commissionType === "percentage" ? `${money(room.price)} × ${commissionValue}%` : commissionType === "months" ? `${money(room.price)} × ${commissionValue} tháng` : commissionType === "fixed" ? "Khoản cố định theo thỏa thuận" : null;

  return (
    <main className="rm-page rm-premium">
      <div className="rm-container">

        {/* HATI_D13B_ADMIN_LAYOUT */}<div className="rmp-heading" style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:12,flexWrap:"wrap",marginTop:6}}><div><small>QUẢN LÝ NGUỒN PHÒNG</small><h2>Quản lý phòng</h2></div><button className="rm-secondary" type="button" onClick={() => setRetry(n => n + 1)}><RefreshCw size={15}/> Làm mới</button></div>
        {room.approval_status === "pending" && <RoomApproval key={"approval:"+room.id} roomId={room.id} onReviewed={()=>setRetry(n=>n+1)}/>}
        <section className="rm-hero">
          <div className="hati-admin-gallery">
            <HatiGallery key={"gallery:"+room.id} photos={gallery.photos} video={gallery.video} title={room.room_name} fit="contain" showCover onReload={gallery.reload} onIndex={setPhotoIndex}/>
            <HatiMediaManager key={"media:"+room.id} room={room} gallery={gallery} index={photoIndex} onSaved={mediaSaved}/>
          </div>

          <div className="rm-hero-content">
            <small>THÔNG TIN PHÒNG</small>

            <h1>{room.room_name}</h1>
            <p><strong>Mã phòng: {room.room_code || "Chưa cấp mã"}</strong></p>
            <HatiRoomShare key={"share:"+room.id} room={room} images={gallery.urls} />

            <p>
              <MapPin size={16}/>
              <span>Công khai: {room.address || "Chưa có địa chỉ"}</span>
            </p>
            <p style={{color:"#9a4100",fontWeight:700}}>
              <MapPin size={16}/>
              <span>Địa chỉ thực tế: {room.real_address || privateData?.real_address || "Chưa cập nhật"}</span>
            </p>

            <div className="rm-hero-price">
              {room.discount_price != null && <del style={{display:"block",color:"#64748B",fontSize:14}}>{money(room.price)}</del>}
              <strong className={room.discount_price!=null&&Number(room.discount_price)>0&&Number(room.discount_price)<Number(room.price)?"hati-price-green":"hati-price-regular"}>{money(room.discount_price ?? room.price)}</strong>{room.discount_price!=null&&Number(room.discount_price)>0&&Number(room.discount_price)<Number(room.price)&&<span className="hati-price-percent">−{((1-Number(room.discount_price)/Number(room.price))*100).toLocaleString("vi-VN",{maximumFractionDigits:1})}%</span>}
              <span> / tháng</span>
              <Link className="livo47-price-edit" href={`/rooms/${room.id}/manage/edit`}>Sửa giá <ExternalLink size={13}/></Link>
            </div>
<div className="hati-admin-discount-visible">{/* HATI_D13B4_DISCOUNT_VISIBLE */}<HatiDiscountEditor key={room.id+":"+retry} room={room} onSaved={()=>setRetry(n=>n+1)} /></div>

            <div className="rm-badges">
              <span className={`rm-badge ${room.status}`}>
                {statuses[room.status] ?? room.status}
              </span>

              <span className={`rm-badge ${room.approval_status}`}>
                {approvals[room.approval_status] ??
                  room.approval_status}
              </span>
              <Link className="livo47-status-link" href={`/rooms/${room.id}/manage/edit`}>Sửa trạng thái <ExternalLink size={13}/></Link>
            </div>

            <div style={{margin:"12px 0"}}>
  <span style={{
    display:"inline-block",
    background:roomFreshness(room.last_verified_at).background,
    color:roomFreshness(room.last_verified_at).color,
    padding:"7px 11px",
    borderRadius:8,
    fontSize:12,
    fontWeight:700
  }}>
    {roomFreshness(room.last_verified_at).label}
  </span>
  <p style={{fontSize:12, margin:"8px 0"}}>
    Xác minh: {dateTime(room.last_verified_at)}
  </p>
</div>

<div className="rmp-facts"><Field label="Diện tích" value={room.area == null ? null : `${room.area} m²`}/><Field label="Thiết kế" value={designs[room.design ?? ""] ?? room.design}/><Field label="Vào ở" value={room.move_in_time}/></div>
            <div className="rmp-hero-commission"><span>Hoa hồng dự kiến</span><strong>{privateError ? "Không thể tải" : commissionAmount == null ? commissionType === "negotiable" ? "Thỏa thuận" : "Chưa xác định" : money(commissionAmount)}</strong>{formula && <small>{formula}</small>}<button type="button" onClick={() => document.getElementById("hati-commission")?.scrollIntoView({behavior:"smooth",block:"start"})}>Chi tiết hoa hồng</button></div>

            {/* LIVO_DELETE_V1 */}
<small className="rmp-id">ID: {room.id}</small>
          </div>

        </section>



        <>

            <section className="rm-card">
              <h2>
                <Building2 size={20}/>
                Thông tin nguồn phòng
              </h2>

              <div className="rm-grid">






                <Field label="Tiền đặt cọc"
                  value={privateError
                    ? "Không thể tải"
                    : money(privateData?.deposit_amount)}/>


              </div>

              {room.rejection_reason && (
                <Field
                  label="Lý do từ chối"
                  value={room.rejection_reason}
                />
              )}

              <div className="rm-grid"><Field label="Thành phố" value={room.city}/><Field label="Khu vực" value={room.district}/><Field label="Phường / xã" value={room.ward}/><Field label="Tên đường" value={room.street}/></div>
              <Field label="Địa chỉ thực tế (nội bộ Admin)" value={room.real_address || privateData?.real_address}/>
              <Field label="Địa chỉ công khai" value={room.address}/>
              <Field label="Mô tả" value={room.description}/>
            </section>

            <HatiBuildingRooms key={"building:"+room.id} roomId={room.id} manage />

            <details className="hati-admin-fold"><summary>Thông tin thời gian</summary><section className="rm-card">
              <h2>
                <History size={20}/>
                Thông tin thời gian
              </h2>

              <div className="rm-grid">

                <Field label="Người đăng"
                  value={room.created_by
                    ? staffNames[room.created_by] ??
                      "Chưa xác định tên"
                    : null}/>

                <Field label="Người duyệt"
                  value={room.approved_by
                    ? staffNames[room.approved_by] ??
                      "Chưa xác định tên"
                    : null}/>

                <Field label="Ngày đăng"
                  value={dateTime(room.created_at)}/>

                <Field label="Cập nhật gần nhất"
                  value={dateTime(room.updated_at)}/>

                <Field label="Ngày phê duyệt"
                  value={dateTime(room.approved_at)}/>

                <Field label="Xác minh gần nhất"
                  value={dateTime(room.last_verified_at)}/>

                <Field label="Thời điểm giữ chỗ"
                  value={dateTime(room.reserved_at)}/>

                <Field label="Thời điểm cho thuê"
                  value={dateTime(room.rented_at)}/>

                <Field label="Dự kiến trống lại"
                  value={dateTime(room.expected_available_at)}/>

              </div>

              <p className="rm-note">
                Tất cả thời gian hiển thị theo giờ Việt Nam.
              </p>
            </section></details>

          </>

        <div className="hati-admin-internal"><div id="hati-owner" className="hati-management-group"><section className="rm-card">
            <h2>
              <ContactRound size={20}/>
              Thông tin chủ nhà
            </h2>

            {privateError ? (
              <p role="alert">{privateError}</p>
            ) : !privateData ? (
              <p>Chưa có hồ sơ thông tin nội bộ.</p>
            ) : (
              <div className="rm-grid">
                <Field label="Tên chủ nhà"
                  value={privateData.owner_name}/>
                <Field label="Số điện thoại"
                  value={reveal ? privateData.owner_phone : privateData.owner_phone ? "Đang ẩn" : null}/>
                <Field label="Zalo"
                  value={reveal ? privateData.owner_zalo : privateData.owner_zalo ? "Đang ẩn" : null}/>
                <Field label="Địa chỉ thực tế"
                  value={privateData.real_address}/>
                <Field label="Ghi chú chủ nhà"
                  value={privateData.owner_note}/>
                <Field label="Ghi chú nội bộ"
                  value={privateData.internal_note}/>
              </div>
            )}

            {privateData && !privateError && <button className="rm-secondary" type="button" aria-pressed={reveal} onClick={() => setReveal(v => !v)}>{reveal ? "Ẩn thông tin liên hệ" : "Hiện thông tin liên hệ"}</button>}
            <p className="rm-private-note">
              <LockKeyhole size={15}/>
              Thông tin dành riêng cho quản lý.
            </p>
          <Link className="rm-secondary hati-admin-private-edit" href={`/rooms/${room.id}/manage/private`}>Cập nhật thông tin nội bộ</Link></section></div>
<div id="hati-commission" className="hati-management-group"><section className="rm-card">
            <h2>
              <Wallet size={20}/>
              Hoa hồng chủ nhà trả
            </h2>

            {privateError ? (
              <p role="alert">{privateError}</p>
            ) : !privateData ? (
              <p>Chưa có thông tin hoa hồng.</p>
            ) : (
              <>
                <div className="rm-commission">
                  <span>Hoa hồng dự kiến</span>

                  <strong>
                    {commissionAmount == null
                      ? "Chưa xác định"
                      : money(commissionAmount)}
                  </strong>

                  <small>
                    Khoản dự kiến theo thỏa thuận, không phải số tiền đã nhận.
                  </small>
                </div>

                <div className="rm-grid">

                  <Field label="Hình thức"
                    value={
                      commissionType === "percentage"
                        ? "Theo phần trăm"
                        : commissionType === "fixed"
                          ? "Tiền cố định"
                          : commissionType === "months"
                            ? "Theo số tháng tiền thuê"
                            : commissionType === "negotiable"
                              ? "Thỏa thuận sau"
                              : null
                    }/>

                  <Field label="Giá trị hoa hồng"
                    value={
                      commissionValue == null
                        ? null
                        : commissionType === "percentage"
                          ? `${commissionValue}%`
                          : commissionType === "fixed"
                            ? money(commissionValue)
                            : commissionType === "months"
                              ? `${commissionValue} tháng`
                              : null
                    }/>

                  <Field label="Cách tính" value={formula ?? (commissionType === "negotiable" ? "Thỏa thuận sau" : null)}/>
                  <Field label="Tiền đặt cọc" value={money(privateData.deposit_amount)}/>
                  <Field label="Hợp đồng tối thiểu"
                    value={privateData.minimum_lease_months == null
                      ? null
                      : `${privateData.minimum_lease_months} tháng`}/>

                  <Field label="Thời điểm nhận"
                    value={privateData.commission_payment_terms}/>

                  <Field label="Chính sách hoa hồng"
                    value={privateData.commission_policy}/>

                </div>
              </>
            )}
          </section></div></div>



        <details id="hati-history" className="rm-card hati-management-group" onToggle={e=>setHistoryOpen(e.currentTarget.open)}><summary>Lịch sử hoạt động</summary>{historyOpen&&<RoomHistory key={`${room.id}:${retry}`} roomId={room.id} />}</details>

        {/* HATI_D09C_DISCOUNT */}

        <section className={hatiActions.bar} aria-label="Thao tác quản lý phòng">{room.approval_status === "approved" && room.status === "available" && (
            <Link className={hatiActions.secondary} href={`/visits?room=${encodeURIComponent(room.id)}`}>
              Báo dẫn phòng
            </Link>
          )}
{room.approval_status === "approved" && true && (
            <Link
              href={`/rooms/${room.id}/manage/verify`}
              className={hatiActions.verify}
            >
              Xác minh
            </Link>
          )}
<Link
            href={`/rooms/${room.id}/manage/edit`}
            className={hatiActions.primary}
          >
            Chỉnh sửa phòng
          </Link>
{room.approval_status === "pending" && true && (
            <Link
              href="#livo-room-approval"
              className={hatiActions.verify}
            >
              Duyệt phòng
            </Link>
          )}<details className={hatiActions.more}><summary className={hatiActions.trigger}><span aria-hidden="true">⋯</span> Thêm</summary><div className={hatiActions.menu}><button className={hatiActions.menuLink} type="button" onClick={() => {setReveal(false);window.scrollTo({top:0,behavior:"smooth"});}}><Building2 size={18}/>Về đầu trang</button>
{/* HATI_D04A_ROOM_VIEWING: existing CRM permissions remain authoritative */}
<Link
            href={`/rooms/${room.id}/manage/private`}
            className={hatiActions.menuLink}
          >
            <LockKeyhole size={16}/>
            Chỉnh sửa chủ nhà &amp; hoa hồng
          </Link>

{room.approval_status === "pending" && (
            <Link href="/notifications" className={hatiActions.menuLink}>Thông báo phê duyệt</Link>
          )}
<RoomDeleteButton key={"delete:"+room.id} roomId={room.id} verifiedRole={deleteRole}/></div></details></section>

      </div>
    </main>
  );
}





// HATI_D13_ROLE_ROUTE

/* HATI_D13B6_DISCOUNT_UNITS */


"use client";
import { HatiStaffSimilarRooms } from "@/components/hati-room/HatiSimilarRooms";
import { HatiBuildingRooms } from "@/components/hati-room/HatiBuildingRooms";
import { HatiSalesSummary, HatiRoomShare } from "@/components/hati-room/HatiRoomDetail";
import { HatiGallery } from "@/components/hati-room/HatiGallery";
import { StaffBack, StaffNav } from '@/components/livo-staff/StaffNavigation';
import Link from "next/link";
import { ReportVisitLink } from '@/components/hati-room/ReportVisitLink';


import { useEffect, useState } from "react";
import { useParams } from "next/navigation";

import { ArrowLeft, MapPin, Phone } from "lucide-react";

import { apiFetch, type AuthActor } from "@/lib/api-client";
import { useRoomGallery } from "@/lib/use-livo-room-media";

type Room = {
  district?: string | null;
  last_verified_at?: string | null;

  id: string;
  room_name: string;
  room_code?: string | null;
  address: string | null;
  price: number;
  discount_price: number | null;
  area: number | null;
  design: string | null;
  move_in_time: string | null;
  status: string;
  approval_status: string;
  description: string | null;
  images: string[] | null;
  video_url: string | null;
  created_at: string;
};

type ApiRoom = Room & {
  city?: string | null;
  ward?: string | null;
  street?: string | null;
  building_name?: string | null;
};

const currency = new Intl.NumberFormat("vi-VN", {
  style: "currency",
  currency: "VND",
  maximumFractionDigits: 0,
});



export default function RoomDetailPage() {
  const params = useParams<{ id: string }>();
  const roomId = params.id;

  const [room, setRoom] = useState<Room | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [isStaffNav, setIsStaffNav] = useState(false);

  useEffect(() => {
    let active = true;

    async function loadRoom() {
      setLoading(true);
      setError("");
      setIsStaffNav(false);

      try {
        const [actor, roomData] = await Promise.all([
          apiFetch<AuthActor>("/api/v1/auth/me"),
          apiFetch<ApiRoom>(`/api/v1/rooms/${encodeURIComponent(roomId)}`),
        ]);
        if (!active) return;

        if (!actor || !["admin", "saler", "ctv"].includes(actor.role)) {
          setRoom(null);
          setError("Tài khoản không có quyền xem phòng.");
          return;
        }
        if (actor.role === "admin" && new URLSearchParams(window.location.search).get("view") !== "sales") {
          setRoom(null);
          window.location.replace("/rooms/" + encodeURIComponent(roomId) + "/manage/premium");
          return;
        }
        const address = [roomData.street, roomData.ward, roomData.district, roomData.city].filter(Boolean).join(", ") || roomData.building_name || null;
        setRoom({ ...roomData, address });
        setNotice("");
        setIsStaffNav(actor.role === "saler");
      } catch (e) {
        if (active) {
          setRoom(null);
          setError(e instanceof Error ? e.message : "Không thể tải thông tin phòng.");
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadRoom();
    return () => { active = false; };
  }, [roomId]);

  async function copyText(value: string, message: string) {
    try {
      await navigator.clipboard.writeText(value);
      setNotice(message);
    } catch {
      setNotice("Không thể sao chép. Hãy kiểm tra quyền clipboard.");
    }
  }


  async function handleLead() {
    if (!room) return;

    const message = [
      "BÁO DẪN PHÒNG - HATI LIVING",
      `Mã phòng: ${room.room_code || "Chưa cấp mã"}`,
      `ID phòng: ${room.id}`,
      `Tên phòng: ${room.room_name}`,
      `Giá thuê: ${currency.format(room.price)}/tháng`,
      `Địa chỉ: ${room.address || "Chưa cập nhật"}`,
      `Liên kết: ${window.location.href}`,
    ].join("\n");

    await copyText(
      message,
      "Đã sao chép nội dung báo dẫn phòng. Bạn có thể gửi qua kênh nội bộ."
    );
  }

  const gallery=useRoomGallery(room?.images,room?.video_url,!!room&&!loading&&room.id===roomId);

  if (loading || (room!==null&&room.id!==roomId)) {
    return (
      <main style={{
        minHeight: "100vh",
        background: "#f5f7fa",
        padding: 24,
        color: "#142033",
      }}>
        Đang tải thông tin phòng...
      </main>
    );
  }

  if (error || !room) {
    return (
      <main style={{
        minHeight: "100vh",
        background: "#f5f7fa",
        padding: 24,
        color: "#142033",
      }}>
        <Link href="/rooms/premium" style={{ color: "#142033" }}>
          <ArrowLeft size={18} /> Quay lại kho phòng
        </Link>
        <p style={{ color: "#dc2626", marginTop: 24 }}>
          {error || "Không tìm thấy phòng."}
        </p>
      </main>
    );
  }


  return (
    <main style={{
      minHeight: "100vh",
      background: "#f5f7fa",
      color: "#142033",
      paddingBottom: 110,
    }}>
      <div style={{
        maxWidth: 1100,
        margin: "0 auto",
        padding: "20px 16px",
      }}>
        {isStaffNav?<StaffBack/>:<Link
          href="/rooms/premium"
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 8,
            color: "#142033",
            textDecoration: "none",
            fontWeight: 600,
            marginBottom: 20,
          }}
        >
          <ArrowLeft size={19} />
          Kho phòng
        </Link>}

{/* Breadcrumb */}
<div style={{
  fontSize: 12,
  color: "#94A3B8",
  marginBottom: 16,
  lineHeight: 1.8,
}}>
  <Link href={isStaffNav?"/staff/workspace":"/rooms/premium"} style={{ color: "#64748B", textDecoration: "none" }}>
    Kho phòng
  </Link>
  {" / "}
  Chi tiết phòng
</div>
<div className="hati-detail-grid"><div className="hati-detail-gallery">
<HatiGallery key={"gallery:"+room.id} photos={gallery.photos} video={gallery.video} title={room.room_name} fit="contain" onReload={gallery.reload} />
</div>
{isStaffNav && room.status === "available" && room.approval_status === "approved" && (
  <ReportVisitLink roomId={room.id} />
)}
<HatiSalesSummary room={room} onCopyCode={() => void copyText(room.room_code || room.id, "Đã sao chép mã phòng.")} /></div>
<HatiBuildingRooms key={"building:"+room.id} roomId={room.id} />
<HatiStaffSimilarRooms key={room.id} room={room} />
{/* XEM TRÊN BẢN ĐỒ */}
{room.address?.trim() && (<section style={{ marginTop: 24 }}>
  <h2
    style={{
      fontSize: 19,
      fontWeight: 800,
      color: "#142033",
      marginBottom: 14,
    }}
  >
    Xem trên bản đồ
  </h2>

  {room.address?.trim() ? (
    <a
      href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(room.address.trim())}`}
      target="_blank"
      rel="noopener noreferrer"
      style={{
        background: "#FFFFFF",
        border: "1px solid #EDF0F4",
        borderRadius: 18,
        padding: 18,
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 12,
        textDecoration: "none",
        cursor: "pointer",
      }}
    >
      <div style={{
        display: "flex",
        alignItems: "center",
        gap: 12,
        minWidth: 0,
      }}>
        <MapPin size={23} color="#b54b00" />

        <div>
          <strong style={{
            color: "#142033",
            fontSize: 14,
          }}>
            Địa chỉ phòng
          </strong>

          <p style={{
            color: "#64748B",
            fontSize: 13,
            margin: "5px 0 0",
            lineHeight: 1.5,
          }}>
            {room.address}
          </p>

          <span style={{
            display: "inline-block",
            marginTop: 8,
            color: "#b54b00",
            fontSize: 13,
            fontWeight: 700,
          }}>
            Mở Google Maps ↗
          </span>
        </div>
      </div>
    </a>
  ) : (
    <div style={{
      background: "#FFFFFF",
      border: "1px solid #EDF0F4",
      borderRadius: 18,
      padding: 18,
      color: "#94A3B8",
      fontSize: 14,
    }}>
      Chưa cập nhật địa chỉ phòng.
    </div>
  )}
</section>)}


        {/* Mô tả và quy định */}
{room.description?.trim() && (<section style={{
          background: "white",
          border: "1px solid #EDF0F4",
          borderRadius: 18,
          padding: 18,
          marginTop: 14,
        }}>
          <h2 style={{ fontSize: 17, fontWeight: 800, marginTop: 0 }}>
            Quy định & mô tả
          </h2>

          {room.description ? (
            <p style={{
              color: "#475569",
              lineHeight: 1.7,
              whiteSpace: "pre-wrap",
              fontSize: 14,
            }}>
              {room.description}
            </p>
          ) : (
            <p style={{ color: "#94A3B8", fontSize: 14 }}>
              Chưa có mô tả hoặc quy định cho phòng này.
            </p>
          )}

        </section>)}
      </div>

      {/* Thông báo thao tác */}
      {notice && (
        <div style={{
          position: "fixed",
          bottom: 94,
          left: 16,
          right: 16,
          margin: "0 auto",
          maxWidth: 420,
          background: "#142033",
          color: "white",
          padding: 13,
          borderRadius: 12,
          textAlign: "center",
          fontSize: 13,
          zIndex: 20,
        }}>
          {notice}
        </div>

      )}

      {/* Thanh hành động dưới đáy */}
      <footer style={{
        position: isStaffNav ? "static" : "fixed",
        bottom: 0,
        left: 0,
        right: 0,
        background: "white",
        borderTop: "1px solid #E2E8F0",
        padding: "12px 16px",
        display: "flex",
        justifyContent: "center",
        gap: 10,
        zIndex: 10,
      }}>
        <HatiRoomShare key={room.id} room={room} images={gallery.urls} />

        {isStaffNav ? (
          room.status === "available" && room.approval_status === "approved"
            ? <Link href={`/visits?room=${encodeURIComponent(room.id)}`} prefetch={false}>Báo dẫn khách (gửi Telegram)</Link>
            : <Link href={`/visits`}>Lịch dẫn khách</Link>
        ) : <button
          onClick={handleLead}
          style={{
            flex: 1,
            maxWidth: 220,
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            gap: 8,
            background: "#142033",
            color: "white",
            border: "none",
            borderRadius: 14,
            padding: 15,
            fontWeight: 700,
            cursor: "pointer",
          }}
        >
          <Phone size={18} />
          Sao chép thông tin dẫn phòng
        </button>}
      </footer>
      {isStaffNav&&<StaffNav/>}
    </main>
  );
}

"use client";
import HatiDirectImage from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Building2, ChevronRight, MapPin } from "lucide-react";
import { apiFetch } from "@/lib/api-client";
import { roomImageRefs } from "@/lib/livo-room-media";
import { effectiveRoomPrice, rankSimilarRooms, type SimilarRoom } from "./similar-room-ranking";
import "./hati-similar-rooms.css";

function approvedCover(raw: string | null | undefined) {
  if (!raw) return null;
  if (raw.startsWith("/api/v1/media/") || /^https?:\/\//i.test(raw)) return raw;
  return null;
}

function CardCover({ url, title }: { url: string | null; title: string }) {
  const [failed, setFailed] = useState(false);
  return (
    <div className="hati-similar-photo">
      {url && !failed ? (
        <HatiDirectImage
          unoptimized
          width={1}
          data-hati-auto-width=""
          height={1}
          data-hati-auto-height=""
          src={url}
          alt={title}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
        />
      ) : (
        <Building2 size={28} aria-label="Chưa có ảnh" />
      )}
    </div>
  );
}

export function HatiSimilarList({ rooms, partner = false, error = false, district }: { rooms: SimilarRoom[]; partner?: boolean; error?: boolean; district?: string | null }) {
  return (
    <section className="hati-similar" aria-label="Phòng tương tự">
      <header>
        <h2>Phòng tương tự</h2>
        {district && (
          <Link href={partner ? "/partner?" + new URLSearchParams({ district }).toString() : "/staff/workspace"} prefetch={false}>
            Xem kho phòng <ChevronRight size={15} />
          </Link>
        )}
      </header>
      {error ? (
        <p role="status">Chưa tải được phòng tương tự.</p>
      ) : !district ? (
        <p>Chưa có khu vực để gợi ý chính xác.</p>
      ) : !rooms.length ? (
        <p>Chưa tìm thấy phòng phù hợp trong nhóm giá này.</p>
      ) : (
        <div className="hati-similar-grid">
          {rooms.map(r => (
            <Link key={r.id} href={(partner ? "/partner/rooms/" : "/rooms/") + encodeURIComponent(r.id)} prefetch={false} className="hati-similar-item">
              <CardCover key={r.cover ?? r.id} url={approvedCover(r.cover)} title={r.room_name} />
              <div className="hati-similar-info">
                <small>{r.room_code || "Chưa cấp mã"}</small>
                <strong>{r.room_name}</strong>
                <span><MapPin size={13} />{r.district}{r.area != null ? " · " + r.area + " m²" : ""}</span>
                <b style={effectiveRoomPrice(r) > 0 && effectiveRoomPrice(r) < Number(r.price) ? { color: "#15803D" } : undefined}>
                  {effectiveRoomPrice(r).toLocaleString("vi-VN")} đ<small>/tháng</small>
                </b>
              </div>
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}

export function HatiStaffSimilarRooms({ room }: { room: SimilarRoom }) {
  const [state, setState] = useState<{ rooms: SimilarRoom[]; error: boolean } | null>(null);
  const [requested, setRequested] = useState(false);
  const district = room.district?.trim() || "";
  const price = effectiveRoomPrice(room);
  const id = room.id;
  const design = room.design ?? null;

  useEffect(() => {
    if (!requested || !district || !price) return;
    let active = true;
    async function load() {
      try {
        const list = await apiFetch<Array<SimilarRoom & { images?: string[] | null }>>(
          `/api/v1/rooms?status=available&approval=approved&district=${encodeURIComponent(district)}`
        );
        const min = Math.floor(price * 0.7);
        const max = Math.ceil(price * 1.3);
        const candidates = (Array.isArray(list) ? list : []).filter(r => {
          if (r.id === id) return false;
          const p = effectiveRoomPrice(r);
          return p >= min && p <= max;
        });
        const ranked = rankSimilarRooms({ id, room_name: "", district, price, design }, candidates);
        const enriched = ranked.map(r => {
          const orig = candidates.find(x => x.id === r.id);
          return { ...r, cover: roomImageRefs(orig?.images)[0] ?? null };
        });
        if (active) setState({ rooms: enriched, error: false });
      } catch {
        if (active) setState({ rooms: [], error: true });
      }
    }
    void load();
    return () => { active = false; };
  }, [requested, district, price, id, design]);

  if (!district || !price) return null;
  if (!requested) {
    return (
      <section className="hati-similar">
        <header>
          <h2>Phòng tương tự</h2>
          <button type="button" onClick={() => { setState(null); setRequested(true); }}>Xem gợi ý <ChevronRight size={16} /></button>
        </header>
        <p>Cùng khu vực, mức giá gần nhau.</p>
      </section>
    );
  }
  if (!state) return <section className="hati-similar" aria-live="polite"><h2>Phòng tương tự</h2><p>Đang tìm phòng phù hợp…</p></section>;
  return <HatiSimilarList rooms={state.rooms} district={district} error={state.error} />;
}

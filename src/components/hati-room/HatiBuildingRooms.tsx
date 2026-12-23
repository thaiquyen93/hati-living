"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Building2 } from "lucide-react";
import { apiFetch, type AuthActor } from "@/lib/api-client";
import { ROOM_STATUS, unitLabel } from "@/lib/hati-property.mjs";
import s from "./hati-building-rooms.module.css";

type Sibling = {
  id: string;
  code: string | null;
  name: string | null;
  price: number | null;
  discount_price: number | null;
  area: number | null;
  status: string | null;
  floor: number | null;
  unit: string | null;
  approval?: string | null;
};

type Info = {
  manage: boolean;
  building: { id: string; code?: string; name: string; archived?: boolean } | null;
  floor?: number | null;
  unit?: string | null;
  total: number;
  siblings: Sibling[];
};

const vnd = new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND", maximumFractionDigits: 0 });
const pay = (r: Sibling) => (r.discount_price && r.discount_price > 0 && r.price && r.discount_price < r.price ? r.discount_price : r.price);
const spot = (floor: number | null | undefined, unit: string | null | undefined) =>
  [typeof floor === "number" ? `Tầng ${floor}` : "", unit ?? ""].filter(Boolean).join(" · ");

export function HatiBuildingRooms({ roomId, manage = false }: { roomId: string; manage?: boolean }) {
  const [info, setInfo] = useState<Info | null>(null);

  useEffect(() => {
    let live = true;
    setInfo(null);
    async function load() {
      try {
        const [actor, room] = await Promise.all([
          apiFetch<AuthActor>("/api/v1/auth/me"),
          apiFetch<{
            building_id?: string | null;
            building_code?: string | null;
            building_name?: string | null;
            floor?: number | null;
            unit_label?: string | null;
          }>(`/api/v1/rooms/${encodeURIComponent(roomId)}`),
        ]);
        if (!live) return;
        const isManage = actor.role === "admin";
        if (!room.building_id || !room.building_name) {
          setInfo({ manage: isManage, building: null, total: 0, siblings: [] });
          return;
        }
        const bDetail = await apiFetch<{
          manage?: boolean;
          building?: { id: string; code?: string; name: string; archived?: boolean };
          rooms?: Sibling[];
        }>(`/api/v1/buildings/${encodeURIComponent(room.building_id)}`);
        if (!live || !bDetail.building) return;
        const siblings = (bDetail.rooms ?? []).filter(r => r.id !== roomId && (isManage || (r.status === "available" && r.approval === "approved")));
        setInfo({
          manage: isManage,
          building: bDetail.building,
          floor: room.floor ?? null,
          unit: room.unit_label ?? null,
          total: siblings.length,
          siblings: siblings.slice(0, 12),
        });
      } catch {
        // optional widget
      }
    }
    void load();
    return () => { live = false; };
  }, [roomId]);

  if (!info) return null;
  const b = info.building;
  if (!b) {
    return manage && info.manage ? (
      <section className={s.box} aria-label="Tòa nhà">
        <p className={s.muted}><Building2 size={16} /> Phòng chưa thuộc tòa nhà nào. <Link href="/buildings">Quản lý tòa nhà →</Link></p>
      </section>
    ) : null;
  }

  const list = info.siblings;
  const here = spot(info.floor, info.unit);
  const href = (id: string) => (manage ? `/rooms/${id}/manage/premium` : `/rooms/${id}`);

  return (
    <section className={s.box} aria-label="Cùng tòa nhà">
      <header className={s.head}>
        <div>
          <small>Cùng tòa nhà</small>
          <h2><Building2 size={18} /> {b.code ? b.code + " · " : ""}{b.name}</h2>
          {here && <p className={s.muted}>Phòng này: {here}{b.code && info.unit ? " · Mã trong tòa " + unitLabel(b.code, info.unit) : ""}</p>}
          {b.archived && <p className={s.muted}>Tòa nhà đã lưu trữ.</p>}
        </div>
        <Link href={`/buildings/${b.id}`}>Xem tòa nhà →</Link>
      </header>
      {list.length === 0 ? (
        <p className={s.muted}>Chưa có phòng {info.manage ? "nào khác" : "trống khác"} trong tòa nhà.</p>
      ) : (
        <ul className={s.list}>
          {list.map(r => {
            const p = pay(r);
            return (
              <li key={r.id}>
                <Link href={href(r.id)}>
                  <strong>{r.unit && b.code ? unitLabel(b.code, r.unit) + " · " : ""}{r.code ?? "Chưa có mã"}</strong>
                  {r.name && <span>{r.name}</span>}
                  <span>{typeof p === "number" && p > 0 ? vnd.format(p) : "Chưa có giá"}{r.area ? ` · ${r.area} m²` : ""}</span>
                  <span className={s.muted}>{[spot(r.floor, r.unit), ROOM_STATUS[r.status ?? ""] ?? r.status].filter(Boolean).join(" · ")}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      {info.total > list.length && <p className={s.muted}><Link href={`/buildings/${b.id}`}>Xem tất cả {info.total} phòng</Link></p>}
    </section>
  );
}

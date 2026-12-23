import Link from "next/link";
import { CalendarPlus, Clock3 } from "lucide-react";
import s from "./ctv.module.css";

// Báo dẫn khách: the V3 booking form (/visits?room=…) links the CTV, the Saler in charge (hati_v3.assignments), the
// customer's name and phone, the room and the time. hati_v3 refuses a CTV that no Admin has assigned yet, so the button
// then points to the explanation instead of a form that would fail.
export function PartnerReportLink({ roomId, assigned, label = "Báo dẫn" }: { roomId: string; assigned: boolean; label?: string }) {
  if (!assigned) return <Link href="/partner#phan-cong" className={s.btnPrimary} aria-disabled="true" prefetch={false}
    title="Tài khoản chưa được gán Saler phụ trách">
    <Clock3 size={18} aria-hidden="true" />Chờ phân công
  </Link>;
  return <Link href={`/visits?room=${encodeURIComponent(roomId)}`} className={s.btnPrimary} prefetch={false}>
    <CalendarPlus size={18} aria-hidden="true" />{label}
  </Link>;
}

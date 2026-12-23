import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import {
  BadgeCheck, BadgePercent, Building2, CalendarDays, ChevronLeft, ChevronRight, SearchX,
  ShieldCheck, UserRound, Wallet,
} from "lucide-react";
import { serverApiFetch } from "@/lib/server-api";
import { ApiError, type AuthActor } from "@/lib/api-client";
import { AccountSwitch } from "@/components/AccountSwitch";
import {
  PARTNER_COMMISSION_LONG, PARTNER_PAGE_SIZE, activePartnerFilters, parsePartnerFilters, partnerQuery,
} from "@/lib/hati-partner.mjs";
import { partnerCatalogEnabled } from "./catalog-enabled";
import { PartnerCatalog } from "./partner-catalog";
import { type PartnerCover } from "./partner-media";
import { PartnerAutoRefresh } from "./partner-refresh";
import { PartnerRoomCard, type PartnerRoom } from "./partner-room-card";
import { PartnerBottomNav, PartnerTopbar } from "./partner-shell";
import s from "./ctv.module.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "HATI PARTNER | Kho phòng cộng tác viên",
  robots: { index: false, follow: false },
};

type ApiRoom = PartnerRoom & {
  images?: string[]; city?: string; ward?: string; street?: string;
  approval_status?: string; rejection_reason?: string | null;
};
type Params = Promise<Record<string, string | string[] | undefined>>;

function Denied() {
  return (
    <div className={s.page}>
      <PartnerTopbar />
      <main className={s.container}>
        <section className={s.section} role="alert">
          <h1 style={{ margin: "0 0 8px", fontSize: 20 }}>HATI PARTNER</h1>
          <p>Tài khoản chưa được cấp quyền cộng tác viên hoặc đang tạm khóa. Vui lòng liên hệ Admin HATI Living.</p>
          <div className={s.sectionLinks}>
            <Link href="/" className={s.btnSecondary}>Về trang chủ</Link>
            <AccountSwitch />
          </div>
        </section>
      </main>
    </div>
  );
}

export default async function PartnerPage({ searchParams }: { searchParams: Params }) {
  if (!partnerCatalogEnabled()) notFound();
  let me: AuthActor;
  try {
    me = await serverApiFetch<AuthActor>("/api/v1/auth/me");
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) redirect("/login");
    return <Denied />;
  }
  if (me.role !== "ctv") return <Denied />;

  const f = parsePartnerFilters(await searchParams);
  let allRooms: ApiRoom[] = [];
  let mySubmissions: ApiRoom[] = [];
  try {
    const [catalog, mine] = await Promise.all([
      serverApiFetch<ApiRoom[]>("/api/v1/rooms"),
      serverApiFetch<ApiRoom[]>("/api/v1/rooms?mine=true").catch(() => []),
    ]);
    allRooms = catalog;
    mySubmissions = Array.isArray(mine) ? mine : [];
  } catch {
    allRooms = [];
  }

  const districts = Array.from(new Set(allRooms.map(r => r.district).filter((x): x is string => Boolean(x)))).sort();
  const designs = Array.from(new Set(allRooms.map(r => r.design).filter((x): x is string => Boolean(x)))).sort();

  const kw = f.q.toLowerCase();
  const minVal = f.min ? Number(f.min) * 1_000_000 : null;
  const maxVal = f.max ? Number(f.max) * 1_000_000 : null;
  const minArea = f.area ? Number(f.area) : null;

  const filteredRooms = allRooms.filter(r => {
    const basePrice = Number(r.price);
    const salePrice = r.discount_price == null ? null : Number(r.discount_price);
    const eff = salePrice && salePrice < basePrice ? salePrice : basePrice;
    if (kw && !`${r.room_name} ${r.room_code ?? ""} ${r.district ?? ""} ${r.ward ?? ""}`.toLowerCase().includes(kw)) return false;
    if (f.district && r.district !== f.district) return false;
    if (f.design && r.design !== f.design) return false;
    if (minVal !== null && eff < minVal) return false;
    if (maxVal !== null && eff > maxVal) return false;
    if (minArea !== null && (r.area == null || r.area < minArea)) return false;
    if (f.discountOnly && !(salePrice && salePrice < basePrice)) return false;
    return true;
  });

  if (f.sort === "price_asc") filteredRooms.sort((a, b) => Number(a.price) - Number(b.price));
  else if (f.sort === "price_desc") filteredRooms.sort((a, b) => Number(b.price) - Number(a.price));

  const pages = Math.max(1, Math.ceil(filteredRooms.length / PARTNER_PAGE_SIZE));
  const slice = filteredRooms.slice((f.page - 1) * PARTNER_PAGE_SIZE, f.page * PARTNER_PAGE_SIZE);

  const covers = new Map<string, PartnerCover>();
  for (const r of slice) {
    if (Array.isArray(r.images) && r.images.length > 0) {
      covers.set(r.id, { url: r.images[0], count: r.images.length });
    }
  }
  const filtered = activePartnerFilters(f) > 0 || !!f.q || !!f.district;

  return (
    <div className={s.page}>
      <PartnerAutoRefresh />
      <PartnerTopbar><span className={s.codeChip}><BadgeCheck size={14} aria-hidden="true" />{me.userCode}</span></PartnerTopbar>

      <header className={s.hero}>
        <div className={s.container}>
          <p className={s.eyebrow}>Cổng cộng tác viên</p>
          <h1>Xin chào, {me.fullName}</h1>
          <div className={s.heroMeta}>
            <span className={`${s.heroChip} ${s.heroChipOk}`}><ShieldCheck size={14} aria-hidden="true" />Đang hoạt động</span>
            {me.level && <span className={s.heroChip}>{me.level.code} · {me.level.name}</span>}
            <span className={s.heroChip}><Building2 size={14} aria-hidden="true" />HATI Living Ticket Telegram</span>
          </div>
          <div className={s.stats}>
            <a href="#kho-phong" className={s.stat}>
              <b>{filteredRooms.length.toLocaleString("vi-VN")}</b>
              <small>{filtered ? "phòng phù hợp bộ lọc" : "phòng trống đã duyệt"}</small>
            </a>
            <Link href="/visits" className={`${s.stat} ${s.statLink}`} prefetch={false}><b><CalendarDays size={16} aria-hidden="true" /> Lịch dẫn</b><small>Báo dẫn &amp; ticket Telegram</small></Link>
            <Link href="/partner/finance" className={`${s.stat} ${s.statLink}`} prefetch={false}><b><Wallet size={16} aria-hidden="true" /> Tài chính</b><small>Hoa hồng &amp; lịch sử chốt</small></Link>
          </div>
        </div>
      </header>

      <main className={s.container} id="kho-phong">
        <PartnerCatalog key={partnerQuery(f, { page: f.page })} filters={f} total={filteredRooms.length} pages={pages}
          districts={districts} designs={designs} before={null}>
          {!slice.length ? (
            <div className={s.empty}>
              <SearchX size={30} aria-hidden="true" />
              <strong>Chưa có phòng phù hợp</strong>
              <Link href={partnerQuery(f, { q: "", district: "", design: "", min: "", max: "", area: "", immediate: false, discountOnly: false, sort: "newest" })}>Xóa bộ lọc</Link>
            </div>
          ) : (
            <section className={`${s.grid} ${f.view === "list" ? s.list : ""}`} aria-label="Danh sách phòng">
              {slice.map((room, i) => (
                <PartnerRoomCard key={room.id} room={room} cover={covers.get(room.id)} assigned={true} priority={i < 2} />
              ))}
            </section>
          )}
          {filteredRooms.length > PARTNER_PAGE_SIZE && (
            <nav className={s.pagination} aria-label="Phân trang kho phòng">
              {f.page > 1 ? <Link href={partnerQuery(f, { page: f.page - 1 })} rel="prev"><ChevronLeft size={16} />Trước</Link> : <span className={s.disabled}>Trước</span>}
              <span>Trang {f.page}/{pages}</span>
              {f.page < pages ? <Link href={partnerQuery(f, { page: f.page + 1 })} rel="next">Sau<ChevronRight size={16} /></Link> : <span className={s.disabled}>Sau</span>}
            </nav>
          )}
        </PartnerCatalog>

        <section className={s.section}>
          <h2><Building2 size={20} aria-hidden="true" />Đăng phòng &amp; Phòng tôi đã gửi ({mySubmissions.length})</h2>
          <p>CTV có thể gửi phòng mới để Admin kiểm duyệt. Khi được duyệt, phòng sẽ hiển thị trên toàn hệ thống.</p>
          <div className={s.sectionLinks} style={{ marginBottom: 12 }}>
            <Link href="/rooms/new" className={s.btnSecondary}>+ Đăng phòng mới</Link>
          </div>
          {mySubmissions.length > 0 && (
            <ul style={{ margin: 0, paddingLeft: 18, display: "grid", gap: 6, fontSize: 13 }}>
              {mySubmissions.slice(0, 8).map(r => (
                <li key={r.id}>
                  <Link href={`/partner/rooms/${encodeURIComponent(r.id)}`} style={{ fontWeight: 700 }}>
                    {r.room_code} · {r.room_name}
                  </Link>{" "}
                  — <b>{r.approval_status === "approved" ? "Đã duyệt" : r.approval_status === "rejected" ? "Từ chối" : "Chờ Admin duyệt"}</b>
                  {r.approval_status === "rejected" && r.rejection_reason ? ` (${r.rejection_reason})` : ""}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className={s.section}>
          <h2><BadgePercent size={20} aria-hidden="true" />Tài chính CTV</h2>
          <p>{PARTNER_COMMISSION_LONG}</p>
          <div className={s.sectionLinks}><Link href="/partner/finance" className={s.btnSecondary}>Xem tài chính của tôi</Link></div>
        </section>

        <section className={s.section} id="tai-khoan">
          <h2><UserRound size={20} aria-hidden="true" />Tài khoản cộng tác viên</h2>
          <dl className={s.kv}>
            <dt>Họ tên</dt><dd>{me.fullName}</dd>
            <dt>Mã CTV</dt><dd>{me.userCode}</dd>
            {me.level && <><dt>Cấp bậc</dt><dd>{me.level.code} · {me.level.name}</dd></>}
            <dt>Trạng thái</dt><dd>Đang hoạt động</dd>
          </dl>
          <div className={s.sectionLinks}><AccountSwitch /></div>
        </section>
      </main>
      <PartnerBottomNav active="rooms" />
    </div>
  );
}

"use client";
import { effectiveRoomPrice } from "@/components/hati-room/similar-room-ranking";
import { HatiHeaderLogo } from "@/components/LivoLogo";
import { ExecutiveRail } from "@/components/livo-news/News";
import { NotificationBell } from "@/components/livo-notifications/NotificationCenter";
import { downloadRoomImage, prepareRoom, publicRoomText, type PreparedRoom } from "@/app/staff/workspace/room-share";
import type { Room as StaffRoom } from "@/app/staff/workspace/room-data";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { apiFetch } from "@/lib/api-client";
import { useMediaVisibility, useRoomMediaRefs } from "@/lib/use-livo-room-media";
import {
  Menu, Search, SlidersHorizontal, LayoutGrid, BedDouble, Layers,
  DoorOpen, MapPin, Wallet, ArrowDownUp, ChevronDown, ChevronLeft,
  ChevronRight, Heart, Images, Maximize2, House, Building2,
  Plus, Ellipsis, X, ShieldCheck, CalendarPlus, Share2, Copy, Download,
} from "lucide-react";
import { loadLiveRooms, type LiveRoom, type StaffRole } from "./live-data";
import "./preview.css";
import { PremiumMenu } from "./premium-menu";
import "./premium-menu.css";
import { SmartFilterPro, INITIAL, type Filters, getDistricts, changeFilter, filterRooms, activeFilterCount } from "./smart-filter";
import "./smart-filter.css";
import "./navigation-premium.css";
import "./room-card-premium.css";

const CATEGORIES = [
  { value: "all", label: "Tất cả", icon: LayoutGrid },
  { value: "studio", label: "Studio", icon: BedDouble },
  { value: "loft", label: "Có gác", icon: Layers },
  { value: "1pn", label: "1PN", icon: DoorOpen },
  { value: "2pn", label: "2PN", icon: BedDouble },
] as const;

type Price = "all" | "under5" | "5to8" | "8to12" | "over12";
type Sort = "newest" | "price_asc" | "price_desc" | "area_desc";
const PRICES: { value: Price; label: string }[] = [
  { value: "all", label: "Khoảng giá" }, { value: "under5", label: "Dưới 5 triệu" },
  { value: "5to8", label: "5 – dưới 8 triệu" }, { value: "8to12", label: "8 – dưới 12 triệu" },
  { value: "over12", label: "Từ 12 triệu" },
];
const SORTS: { value: Sort; label: string }[] = [
  { value: "newest", label: "Sắp xếp" }, { value: "price_asc", label: "Giá thấp trước" },
  { value: "price_desc", label: "Giá cao trước" }, { value: "area_desc", label: "Diện tích lớn" },
];
const NAV = [
  { label: "Trang chủ", icon: House }, { label: "Phòng", icon: DoorOpen },
  { label: "Đăng phòng", icon: Plus }, { label: "Kho phòng", icon: Building2 },
  { label: "Khác", icon: Ellipsis },
] as const;

type Panel = { type: "filter" } | { type: "menu" } | { type: "share"; room: LiveRoom };

const formatDong = (v: number) =>
  Number.isFinite(v) ? `${Math.round(v).toLocaleString("vi-VN")} ₫` : "Chưa cập nhật";

function toStaffRoom(room: LiveRoom, resolvedImages?: string[]): StaffRoom {
  return {
    id: room.id,
    room_code: room.room_code ?? null,
    room_name: room.title,
    address: room.address,
    price: room.price,
    discount_price: room.discount_price ?? null,
    area: room.area,
    design: room.design || null,
    move_in_time: room.status,
    images: resolvedImages ?? room.images,
    video_url: null,
    description: room.description ?? null,
    district: room.district || null,
    ward: room.ward || null,
    street: room.street || null,
    building: null,
  };
}

function SelectPill({ label, value, onChange, children, icon }: { label: string; value: string; onChange: (v: string) => void; children: ReactNode; icon: ReactNode }) {
  return <label className="lvp:relative lvp:flex lvp:min-w-0 lvp:items-center lvp:rounded-full lvp:bg-white lvp:shadow-sm lvp:ring-1 lvp:ring-[#e9edf4]">
    <span className="lvp:pointer-events-none lvp:absolute lvp:left-2.5 lvp:flex lvp:text-[#142033]">{icon}</span>
    <select aria-label={label} value={value} onChange={e => onChange(e.target.value)} className="lvp:h-8 lvp:w-full lvp:min-w-0 lvp:appearance-none lvp:rounded-full lvp:bg-transparent lvp:pl-7 lvp:pr-5 lvp:text-[11px] lvp:sm:text-xs lvp:font-semibold lvp:text-ellipsis">{children}</select>
    <ChevronDown aria-hidden="true" size={11} className="lvp:pointer-events-none lvp:absolute lvp:right-2" />
  </label>;
}

function RoomCard({
  room,
  favorite,
  onFavorite,
  onDetail,
  onShare,
}: {
  room: LiveRoom;
  favorite: boolean;
  onFavorite: () => void;
  onDetail: () => void;
  onShare: () => void;
}) {
  const [photo, setPhoto] = useState(0);
  const touch = useRef<number | null>(null);
  const count = room.images.length;
  const effective = effectiveRoomPrice(room);
  const discounted = effective > 0 && effective < Number(room.price);
  const discountPercent = discounted ? (1 - effective / Number(room.price)) * 100 : 0;
  const { ref, visible } = useMediaVisibility<HTMLDivElement>();
  const raw = count ? room.images[photo % count] : null;
  const [photoUrl] = useRoomMediaRefs(raw ? [raw] : [], visible);
  const move = (delta: number) => { if (count) setPhoto(i => (i + delta + count) % count); };
  return <article className="premium-room-card lvp:group lvp:flex lvp:min-w-0 lvp:h-full lvp:flex-col lvp:rounded-[16px] lvp:bg-white lvp:p-1 lvp:shadow-[0_3px_12px_rgba(11,34,73,0.07)] lvp:ring-1 lvp:ring-[#e7ebf1] lvp:motion-safe:transition-shadow lvp:hover:shadow-md">
    <div ref={ref} className="premium-room-image lvp:relative lvp:aspect-[3/2] lvp:overflow-hidden lvp:rounded-[12px] lvp:bg-[#e8edf3] lvp:touch-pan-y"
      style={{ cursor: "pointer" }}
      onClick={onDetail}
      onTouchStart={e => { touch.current = e.touches[0]?.clientX ?? null; }}
      onTouchEnd={e => { if (touch.current !== null) { const delta = (e.changedTouches[0]?.clientX ?? touch.current) - touch.current; if (Math.abs(delta) > 35) move(delta < 0 ? 1 : -1); } touch.current = null; }}>
      {photoUrl ? <Image src={photoUrl} referrerPolicy="no-referrer" alt={`${room.title} – ảnh ${photo + 1}`} fill unoptimized sizes="(max-width: 767px) 50vw, (max-width: 1279px) 33vw, 25vw" className="lvp:object-cover" /> : <div className="lvp:grid lvp:h-full lvp:place-items-center lvp:text-xs lvp:text-slate-500">Chưa có ảnh</div>}
      <div className="lvp:pointer-events-none lvp:absolute lvp:inset-0 lvp:bg-[linear-gradient(180deg,rgba(0,0,0,.08),transparent_35%,transparent_65%,rgba(0,0,0,.22))]" />
      <span className="lvp:absolute lvp:top-2 lvp:left-2 lvp:max-w-[calc(100%-56px)] lvp:truncate lvp:rounded-full lvp:bg-[#dcfce7] lvp:px-2 lvp:py-1 lvp:text-[10px] lvp:sm:text-xs lvp:font-bold lvp:text-[#166534]">{room.status}</span>
      <button type="button" aria-label={`${favorite ? "Bỏ yêu thích" : "Yêu thích"} ${room.title}`} aria-pressed={favorite} onClick={e => { e.stopPropagation(); onFavorite(); }} className="lvp:absolute lvp:top-1 lvp:right-1 lvp:grid lvp:size-11 lvp:place-items-center lvp:rounded-full lvp:bg-transparent">
        <span className="lvp:grid lvp:size-8 lvp:place-items-center lvp:rounded-full lvp:bg-white lvp:shadow-sm"><Heart size={18} fill={favorite ? "#FF6500" : "none"} color={favorite ? "#FF6500" : "#142033"} /></span>
      </button>
      {count > 1 && <>
        <button type="button" aria-label="Ảnh trước" onClick={e => { e.stopPropagation(); move(-1); }} className="lvp:absolute lvp:left-1 lvp:top-1/2 lvp:-translate-y-1/2 lvp:grid lvp:size-8 lvp:place-items-center lvp:rounded-full lvp:bg-white/90 lvp:opacity-0 lvp:focus:opacity-100 lvp:group-hover:opacity-100"><ChevronLeft size={16} /></button>
        <button type="button" aria-label="Ảnh tiếp" onClick={e => { e.stopPropagation(); move(1); }} className="lvp:absolute lvp:right-1 lvp:top-1/2 lvp:-translate-y-1/2 lvp:grid lvp:size-8 lvp:place-items-center lvp:rounded-full lvp:bg-white/90 lvp:opacity-0 lvp:focus:opacity-100 lvp:group-hover:opacity-100"><ChevronRight size={16} /></button>
        <div className="lvp:absolute lvp:bottom-1 lvp:left-2 lvp:flex lvp:items-center" aria-label="Chọn ảnh">{room.images.slice(Math.floor(photo / 3) * 3, Math.floor(photo / 3) * 3 + 3).map((_, j) => { const i = Math.floor(photo / 3) * 3 + j; return <button key={i} type="button" aria-label={`Ảnh ${i + 1}`} aria-pressed={i === photo} onClick={e => { e.stopPropagation(); setPhoto(i); }} className="lvp:grid lvp:h-7 lvp:w-5 lvp:place-items-center lvp:rounded-full"><span className={`lvp:size-2 lvp:rounded-full ${i === photo ? "lvp:bg-[#FF7900]" : "lvp:bg-white/90"}`} /></button>; })}</div>
      </>}
      {count > 0 && <span className="lvp:absolute lvp:right-1.5 lvp:bottom-1.5 lvp:flex lvp:items-center lvp:gap-1 lvp:rounded-full lvp:bg-black/55 lvp:px-1.5 lvp:py-1 lvp:text-[10px] lvp:font-semibold lvp:text-white"><Images size={12} />{count} ảnh</span>}
    </div>
    <div className="premium-room-content lvp:flex lvp:min-w-0 lvp:flex-1 lvp:flex-col lvp:gap-1.5 lvp:px-2 lvp:pt-2 lvp:pb-1.5 lvp:sm:px-3">
      <button type="button" onClick={onDetail} title={room.title} className="premium-room-title lvp:truncate lvp:text-left lvp:text-[13px] lvp:sm:text-base lvp:font-extrabold lvp:tracking-tight lvp:leading-tight">{room.title}</button>
      {room.room_code && <span style={{ fontSize: 11.5, color: "#64748b", fontWeight: 600 }}>{room.room_code}</span>}
      <div title={room.address} className="lvp:flex lvp:min-w-0 lvp:items-center lvp:gap-1 lvp:text-[11px] lvp:sm:text-sm lvp:text-[#475569]"><MapPin size={13} className="lvp:shrink-0" /><span className="lvp:truncate">{room.address}</span></div>
      <div className="lvp:flex lvp:items-center lvp:gap-1 lvp:text-[11px] lvp:sm:text-sm lvp:text-[#475569]"><Maximize2 size={12} />
        <span style={{ flex: 1, minWidth: 0 }}>
          {room.area == null ? "Chưa rõ diện tích" : `${room.area} m²`}
        </span>
      </div>
      <div className="premium-room-price lvp:mt-auto lvp:flex lvp:items-center lvp:justify-between lvp:gap-1">
        <div className="hati-card-price-stack">
          <div className="hati-card-price-before">{discounted && <><del>{formatDong(room.price)}</del><span className="hati-card-price-percent">−{discountPercent.toLocaleString("vi-VN", { maximumFractionDigits: 1 })}%</span></>}</div>
          <div className="hati-card-price-current"><strong className={discounted ? "hati-card-price-main hati-card-price-sale" : "hati-card-price-main"}>{formatDong(effective)}</strong><small>/ tháng</small></div>
          <div className="hati-card-price-saving">{discounted && <>Tiết kiệm {formatDong(Number(room.price) - effective)}/tháng</>}</div>
        </div>
      </div>
    </div>
    <div className="premium-room-actions">
      <Link href={`/visits?room=${encodeURIComponent(room.id)}`} className="premium-btn-visit" prefetch={false}>
        <CalendarPlus size={14} aria-hidden="true" />
        <span>Báo dẫn khách</span>
      </Link>
      <button type="button" className="premium-btn-share" onClick={onShare}>
        <Share2 size={14} aria-hidden="true" />
        <span>Chia sẻ</span>
      </button>
    </div>
  </article>;
}

function AdminShareModal({ room }: { room: LiveRoom }) {
  const imageUrls = useRoomMediaRefs(room.images, true);
  const adapted = useMemo(
    () => toStaffRoom(room, imageUrls.filter((x): x is string => Boolean(x))),
    [room, imageUrls],
  );
  const shareText = useMemo(() => publicRoomText(adapted), [adapted]);
  const [prepared, setPrepared] = useState<PreparedRoom | null>(null);
  const [preparing, setPreparing] = useState(false);
  const [notice, setNotice] = useState("");
  const [fallback, setFallback] = useState(false);

  useEffect(() => {
    let active = true;
    setPrepared(null);
    setPreparing(true);
    setNotice("");
    setFallback(false);
    void prepareRoom(adapted, shareText)
      .then(p => { if (active) setPrepared(p); })
      .catch(() => { if (active) setNotice("Không chuẩn bị được ảnh tổng hợp. Bạn vẫn có thể sao chép văn bản."); })
      .finally(() => { if (active) setPreparing(false); });
    return () => { active = false; };
  }, [adapted, shareText]);

  async function copyRoom() {
    if (preparing) return;
    setNotice("");
    setFallback(false);
    try {
      if (prepared?.image && typeof ClipboardItem !== "undefined" && navigator.clipboard?.write) {
        await navigator.clipboard.write([
          new ClipboardItem({
            "text/plain": new Blob([shareText], { type: "text/plain" }),
            "text/html": prepared.html,
            "image/png": prepared.image,
          }),
        ]);
        setNotice(`Đã sao chép nội dung và ảnh tổng hợp (${prepared.loaded}/${prepared.total} ảnh).`);
        setFallback(true);
        return;
      }
      await navigator.clipboard.writeText(shareText);
      setNotice("Đã sao chép văn bản công khai.");
      setFallback(true);
    } catch {
      setFallback(true);
      setNotice("Trình duyệt không hỗ trợ sao chép đồng thời. Vui lòng chọn sao chép bên dưới.");
    }
  }

  async function sendToCustomer() {
    if (!shareText.trim()) return;
    if (typeof navigator.share === "function") {
      try { await navigator.share({ text: shareText }); return; }
      catch (e) { if ((e as { name?: string }).name === "AbortError") return; }
    }
    try {
      await navigator.clipboard.writeText(shareText);
      setNotice("Đã sao chép văn bản công khai.");
    } catch {
      setNotice("Chọn và sao chép văn bản bên dưới.");
    }
    setFallback(true);
  }

  const effective = effectiveRoomPrice(room);

  return (
    <div className="premium-share-box">
      <div className="premium-share-preview">
        {imageUrls[0]
          ? <Image src={imageUrls[0]} alt={room.title} width={84} height={68} unoptimized referrerPolicy="no-referrer" />
          : <Building2 size={32} />}
        <div>
          <strong>{room.title}</strong>
          <small>Mã phòng: {room.room_code || "Chưa cấp mã"}</small>
          <b>{formatDong(effective)}/tháng</b>
          <small>{room.address || "Chưa cập nhật"}</small>
        </div>
      </div>

      <button type="button" className="premium-share-option" disabled={preparing} onClick={() => void copyRoom()}>
        <span className="premium-share-icon premium-share-orange"><Copy size={20} /></span>
        <span>
          <strong>Copy phòng</strong>
          <small>{preparing ? "Đang chuẩn bị ảnh…" : "Sao chép thông tin công khai và hình ảnh."}</small>
        </span>
      </button>

      <button type="button" className="premium-share-option" onClick={() => void sendToCustomer()}>
        <span className="premium-share-icon"><Share2 size={20} /></span>
        <span>
          <strong>Gửi khách</strong>
          <small>Chia sẻ nhanh thông tin phòng.</small>
        </span>
      </button>

      {notice && <p role="status" style={{ margin: 0, fontSize: 12.5, color: "#166534", fontWeight: 600 }}>{notice}</p>}

      {fallback && (
        <div className="premium-share-fallback">
          <textarea readOnly rows={6} value={shareText} aria-label="Nội dung chia sẻ công khai" />
          {prepared?.image && (
            <button
              type="button"
              onClick={() => downloadRoomImage(prepared.image!)}
            >
              <Download size={15} /> Tải ảnh tổng hợp
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export default function AdminRoomCatalog() {
  const router = useRouter();
  const [rooms, setRooms] = useState<LiveRoom[]>([]);
  const [role, setRole] = useState<StaffRole | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setLoadError("");
      setRooms([]);
      setRole(null);
      try {
        const result = await loadLiveRooms();
        if (active) { setRooms(result.rooms); setRole(result.role); }
      } catch (err) {
        if (active) setLoadError(err instanceof Error ? err.message : "Không thể tải danh sách phòng.");
      } finally { if (active) setLoading(false); }
    }
    void load();
    return () => { active = false; };
  }, [retry]);

  const canManage = role === "admin" || role === "manager";
  const navItems = role ? (canManage ? NAV : NAV.filter(n => ["Trang chủ", "Đăng phòng", "Khác"].includes(n.label))) : NAV.filter(n => n.label === "Trang chủ");
  const districts = useMemo(() => getDistricts(rooms), [rooms]);
  const [filters, setFilters] = useState<Filters>(INITIAL);
  const [keyword, setKeyword] = useState("");
  const [favorites, setFavorites] = useState<string[]>([]);
  const [panel, setPanel] = useState<Panel | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const update = <K extends keyof Filters>(key: K, value: Filters[K]) => setFilters(f => changeFilter(f, key, value));
  const toggleFavorite = (id: string) => setFavorites(old => old.includes(id) ? old.filter(x => x !== id) : [...old, id]);
  const reset = () => { setFilters(INITIAL); setKeyword(""); };
  const filtered = useMemo(() => filterRooms(rooms, filters, keyword, favorites), [rooms, filters, keyword, favorites]);
  const activeCount = activeFilterCount(filters);
  useEffect(() => { const d = dialogRef.current; if (panel && d && !d.open) d.showModal(); }, [panel]);
  const close = () => dialogRef.current?.close();
  async function logoutPremium() {
    await apiFetch("/api/v1/auth/logout", { method: "POST" });
    setRooms([]);
    setRole(null);
    setFavorites([]);
    window.location.replace("/login");
  }
  const openNavigation = (label: string) => {
    if (label === "Trang chủ") { close(); router.push("/"); }
    else if (label === "Đăng phòng" && role) { close(); router.push("/rooms/new"); }
    else if (label === "Phòng" && canManage) { close(); router.push("/notifications"); }
    else if (label === "Kho phòng" && canManage) { close(); router.push("/rooms/premium"); }
    else if (label === "Khác") setPanel({ type: "menu" });
  };

  return <main className="livo-premium-preview livo-live-v2 lvp:min-h-screen lvp:bg-[#f5f7fb] lvp:text-[#142033] lvp:pb-[calc(98px+env(safe-area-inset-bottom))]">
    {canManage && <ExecutiveRail role={role} />}
    <header className="premium-header lvp:bg-[linear-gradient(180deg,#142033_0%,#102c51_100%)] lvp:px-3 lvp:pt-4 lvp:pb-4 lvp:sm:px-6">
      <div className="lvp:mx-auto lvp:max-w-[1200px]">
        <div className="premium-brand-row lvp:grid lvp:grid-cols-[44px_minmax(0,1fr)_44px] lvp:items-center lvp:text-white lvp:mb-4">
          <button type="button" aria-label="Menu" onClick={() => setPanel({ type: "menu" })} className="lvp:grid lvp:size-11 lvp:place-items-center lvp:rounded-xl lvp:hover:bg-white/10"><Menu size={24} /></button>
          <HatiHeaderLogo />
          {canManage ? <div className="lnews-header-bell"><NotificationBell /></div> : <span aria-hidden="true" />}
        </div>
        <div className="premium-search-row lvp:flex lvp:gap-2 lvp:items-center">
          <div className="lvp:flex lvp:min-w-0 lvp:flex-1 lvp:items-center lvp:gap-2 lvp:rounded-[18px] lvp:bg-white/95 lvp:px-3 lvp:shadow-[0_6px_20px_rgba(11,34,73,.12)]">
            <Search size={20} className="lvp:shrink-0" /><input aria-label="Tìm phòng" value={keyword} onChange={e => setKeyword(e.target.value)} placeholder="Tìm phòng, khu vực, thiết kế..." className="lvp:min-w-0 lvp:w-full lvp:h-12 lvp:bg-transparent lvp:text-[16px] lvp:placeholder:text-[#64748b]" />
            {keyword && <button type="button" aria-label="Xóa từ khóa" onClick={() => setKeyword("")} className="lvp:grid lvp:size-9 lvp:shrink-0 lvp:place-items-center"><X size={16} /></button>}
          </div>
          <button type="button" aria-label={`Bộ lọc nâng cao${activeCount ? ` (${activeCount})` : ""}`} onClick={() => setPanel({ type: "filter" })} style={{ position: "relative" }} className="lvp:grid lvp:size-12 lvp:shrink-0 lvp:place-items-center lvp:rounded-[17px] lvp:bg-white lvp:shadow-md"><SlidersHorizontal size={24} />{activeCount > 0 && <span style={{ position: "absolute", top: -3, right: -3, minWidth: 18, height: 18, padding: "0 4px", borderRadius: 99, background: "#F28522", color: "#142033", fontSize: 11, fontWeight: 800, display: "grid", placeItems: "center" }}>{activeCount}</span>}</button>
        </div>
      </div>
    </header>
    <div className="lvp:mx-auto lvp:max-w-[1200px] lvp:px-3 lvp:sm:px-6 lvp:pt-3">
      <nav aria-label="Loại phòng" className="premium-categories lvp:grid lvp:grid-cols-5 lvp:gap-1.5 lvp:sm:gap-2 lvp:mt-1">
        {CATEGORIES.map(({ value, label, icon: Icon }) => <button type="button" key={value} aria-pressed={filters.category === value} onClick={() => update("category", value)} className={`lvp:flex lvp:min-w-0 lvp:flex-row lvp:items-center lvp:justify-center lvp:gap-1.5 lvp:rounded-[10px] lvp:min-h-[34px] lvp:sm:min-h-[38px] lvp:px-1.5 lvp:text-[11px] lvp:sm:text-xs lvp:font-bold lvp:motion-safe:transition-all ${filters.category === value ? "lvp:bg-[linear-gradient(145deg,#ff8500,#ffad44)] lvp:text-white lvp:shadow-[0_3px_10px_rgba(255,121,0,.24)]" : "lvp:bg-white/95 lvp:shadow-sm lvp:ring-1 lvp:ring-[#e9edf4]"}`}><Icon size={15} strokeWidth={1.9} /><span className="lvp:truncate">{label}</span></button>)}
      </nav>
      <div className="premium-filters lvp:grid lvp:grid-cols-3 lvp:gap-1.5 lvp:sm:gap-2 lvp:mt-2">
        <SelectPill label="Khu vực" value={filters.district} onChange={v => update("district", v)} icon={<MapPin size={13} />}><option value="all">Khu vực</option>{districts.map(d => <option key={d} value={d}>{d}</option>)}</SelectPill>
        <SelectPill label="Khoảng giá" value={filters.minPrice || filters.maxPrice ? "custom" : filters.price} onChange={v => update("price", v as Price)} icon={<Wallet size={13} />}>{(filters.minPrice || filters.maxPrice) && <option value="custom" disabled>Giá tùy chỉnh</option>}{PRICES.map(p => <option key={p.value} value={p.value}>{p.label}</option>)}</SelectPill>
        <SelectPill label="Sắp xếp" value={filters.sort} onChange={v => update("sort", v as Sort)} icon={<ArrowDownUp size={13} />}>{SORTS.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}</SelectPill>
      </div>
      <div className="premium-summary lvp:my-4 lvp:flex lvp:items-center lvp:justify-between lvp:gap-2">
        <h1 aria-live="polite" className="lvp:text-base lvp:sm:text-xl lvp:font-extrabold lvp:tracking-tight">{loading ? "Đang tải…" : loadError ? "Không thể tải" : `${filtered.length} phòng`}</h1>
        <span className="lvp:flex lvp:items-center lvp:gap-1 lvp:rounded-full lvp:bg-[#fff0df] lvp:px-2.5 lvp:py-1.5 lvp:text-[10px] lvp:sm:text-xs lvp:font-bold lvp:text-[#c44a00]"><ShieldCheck size={15} />Đã duyệt · còn trống</span>
      </div>
      {loading ? <p role="status">Đang tải danh sách phòng…</p> : loadError ? <div role="alert"><p>{loadError}</p><button type="button" onClick={() => setRetry(n => n + 1)} className="lvp:mt-3 lvp:rounded-full lvp:bg-[#142033] lvp:px-4 lvp:py-2 lvp:text-white">Thử lại</button></div> : filtered.length ? <section aria-label="Danh sách phòng" className="lvp:grid lvp:grid-cols-2 lvp:gap-2.5 lvp:md:grid-cols-3 lvp:xl:grid-cols-4 lvp:sm:gap-4">{filtered.map(room => <RoomCard key={room.id} room={room} favorite={favorites.includes(room.id)} onFavorite={() => toggleFavorite(room.id)} onDetail={() => router.push(`/rooms/${encodeURIComponent(room.id)}`)} onShare={() => setPanel({ type: "share", room })} />)}</section> : <div className="lvp:rounded-2xl lvp:bg-white lvp:p-8 lvp:text-center lvp:text-sm lvp:text-slate-600"><p>Không có phòng phù hợp.</p><button type="button" onClick={reset} className="lvp:mt-3 lvp:rounded-full lvp:bg-[#142033] lvp:px-4 lvp:py-2 lvp:text-white">Xóa bộ lọc</button></div>}
      <p className="lvp:mt-5 lvp:text-center lvp:text-xs lvp:text-slate-500">Bản thử nghiệm · dữ liệu thật, chỉ đọc · Yêu thích chỉ lưu trong phiên trang này.</p>
    </div>
    <nav aria-label="Điều hướng thử nghiệm" className="premium-bottom-nav lvp:fixed lvp:bottom-0 lvp:inset-x-0 lvp:z-30 lvp:mx-auto lvp:max-w-[780px] lvp:grid lvp:items-end lvp:rounded-t-[22px] lvp:bg-white/95 lvp:px-1 lvp:pt-2 lvp:pb-[calc(10px+env(safe-area-inset-bottom))] lvp:shadow-[0_-3px_22px_rgba(11,34,73,.09)] lvp:backdrop-blur-md" style={{ gridTemplateColumns: `repeat(${navItems.length}, minmax(0,1fr))` }}>
      {navItems.map(({ label, icon: Icon }) => {
        const isCurrent = label === "Phòng";
        return <button key={label} type="button" aria-current={isCurrent ? "page" : undefined} onClick={() => openNavigation(label)} className={`lvp:flex lvp:min-w-0 lvp:min-h-[55px] lvp:flex-col lvp:items-center lvp:justify-end lvp:gap-1 lvp:text-[10px] lvp:sm:text-xs lvp:font-semibold ${isCurrent ? "lvp:text-[#d94b00]" : "lvp:text-[#142033]"}`}>
          {label === "Đăng phòng" ? <span className="premium-add-button lvp:-mt-5 lvp:grid lvp:size-12 lvp:place-items-center lvp:rounded-full lvp:bg-[#ff7900] lvp:text-white lvp:shadow-[0_4px_14px_rgba(255,121,0,.35)]"><Icon size={28} /></span> : <Icon size={23} strokeWidth={isCurrent ? 2.4 : 1.8} />}
          <span className="lvp:whitespace-nowrap">{label}</span>
        </button>;
      })}
    </nav>
    <dialog data-premium-menu={panel?.type === "menu" ? "true" : undefined} data-smart-filter={panel?.type === "filter" ? "true" : undefined} ref={dialogRef} aria-labelledby="livo-preview-dialog-title" onClose={() => setPanel(null)} className="lvp:fixed lvp:inset-0 lvp:m-auto lvp:w-[calc(100%-24px)] lvp:max-w-[420px] lvp:max-h-[85dvh] lvp:overflow-auto lvp:rounded-[22px] lvp:bg-white lvp:p-5 lvp:shadow-xl lvp:text-[#142033]">
      {panel && <><div className="lvp:flex lvp:items-center lvp:justify-between lvp:gap-2 lvp:mb-4"><h2 id="livo-preview-dialog-title" className="lvp:text-lg lvp:font-bold">{panel.type === "filter" ? "Bộ lọc thông minh" : panel.type === "share" ? "Chia sẻ cho khách" : "Menu & tài khoản"}</h2><button type="button" aria-label="Đóng" onClick={close} className="lvp:grid lvp:size-11 lvp:place-items-center lvp:rounded-full lvp:bg-slate-100"><X size={20} /></button></div>
      {panel.type === "filter" && <SmartFilterPro filters={filters} rooms={rooms} keyword={keyword} favorites={favorites} onApply={next => { setFilters(next); close(); }} />}
      {panel.type === "share" && <AdminShareModal room={panel.room} />}
      {panel.type === "menu" && (
        <PremiumMenu
          role={role}
          favoriteCount={favorites.length}
          onFavorites={() => { update("favoritesOnly", true); close(); }}
          onNavigate={href => { close(); router.push(href); }}
          onNotifications={() => { close(); router.push("/"); }}
          onLogout={logoutPremium}
        />
      )}
      </>}
    </dialog>
  </main>;
}

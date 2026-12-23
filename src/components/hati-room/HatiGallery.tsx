"use client";

// One gallery for every room screen: management page, Saler detail, Saler workspace and the CTV portal. Swipe between
// photos, real thumbnails, full-screen viewer. It shows only the links it is given (signed elsewhere for the current
// user) and fetches what is on screen plus its neighbours, so opening a room does not download every photo.
import Image from "next/image";
import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type ReactNode, type TouchEvent, type UIEvent } from "react";
import { ChevronLeft, ChevronRight, Expand, ImageOff, X } from "lucide-react";
import s from "./hati-gallery.module.css";

/** `id` is the stored reference (stable when a link is renewed); `pending` means the link is still being signed. */
export type GalleryItem = { id: string; url: string | null; pending?: boolean };
type Props = {
  photos: readonly GalleryItem[];
  video?: GalleryItem | null;
  title: string;
  /** "contain" shows the whole photo (management), "cover" fills the frame (browsing). */
  fit?: "cover" | "contain";
  /** Label the first photo as the cover. */
  showCover?: boolean;
  /** Edge to edge on phones (CTV portal). */
  bleed?: boolean;
  empty?: ReactNode;
  onReload?: () => void;
  /** Position on screen, counting the video as the last one. */
  onIndex?: (index: number) => void;
};

export function HatiGallery({ photos, video = null, title, fit = "cover", showCover = false, bleed = false, empty, onReload, onIndex }: Props) {
  const track = useRef<HTMLDivElement>(null);
  const strip = useRef<HTMLDivElement>(null);
  const viewer = useRef<HTMLDialogElement>(null);
  const viewerTrack = useRef<HTMLDivElement>(null);
  const at = useRef(0);
  const going = useRef<{ to: number; timer: number } | null>(null);
  const touchX = useRef(0);
  const [index, setIndexState] = useState(0);
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState<string[]>([]);
  const [seen, setSeen] = useState<string[]>([]);
  const total = photos.length + (video ? 1 : 0);
  const first = photos[0]?.id ?? "";
  const setIndex = useCallback((i: number) => { at.current = i; setIndexState(i); }, []);

  const jump = useCallback((el: HTMLDivElement | null, i: number) => {
    if (el) el.scrollLeft = i * el.clientWidth;
    setIndex(i);
  }, [setIndex]);
  // After an edit: show a new cover at once (also when the browser has followed the old one to its new place), otherwise
  // stay where we are inside the new length.
  const cover = useRef(first);
  useEffect(() => {
    const last = Math.max(0, total - 1);
    if (cover.current !== first) { cover.current = first; jump(track.current, 0); }
    else if (at.current > last) jump(track.current, last);
  }, [first, total, jump]);
  useEffect(() => { onIndex?.(index); }, [index, onIndex]);

  // Photos that have been on screen (or next to it) keep their image.
  const near = [index - 1, index, index + 1].map(i => photos[i]?.id).filter(Boolean).join("\n");
  useEffect(() => {
    const ids = near.split("\n").filter(Boolean);
    setSeen(old => ids.every(id => old.includes(id)) ? old : Array.from(new Set([...old, ...ids])));
  }, [near]);

  // Keep the current thumbnail in view without moving the page.
  useEffect(() => {
    const box = strip.current, thumb = box?.children[index] as HTMLElement | undefined;
    if (box && thumb) box.scrollTo({ left: thumb.offsetLeft - (box.clientWidth - thumb.clientWidth) / 2, behavior: "smooth" });
  }, [index]);
  useEffect(() => { if (open) jump(viewerTrack.current, at.current); }, [open, jump]);

  function settle(el: HTMLDivElement) {
    if (el.clientWidth) setIndex(Math.min(total - 1, Math.max(0, Math.round(el.scrollLeft / el.clientWidth))));
  }
  function onScroll(e: UIEvent<HTMLDivElement>) {
    const el = e.currentTarget;
    // While a button press is sliding the track, the positions it passes are not "the current photo".
    if (!going.current) settle(el);
    else if (Math.abs(el.scrollLeft - going.current.to * el.clientWidth) < 2) { window.clearTimeout(going.current.timer); going.current = null; settle(el); }
  }
  function goTo(i: number) {
    const el = open ? viewerTrack.current : track.current;
    if (!el || !total) return;
    const to = (i + total) % total;
    window.clearTimeout(going.current?.timer);
    going.current = null;
    // Neighbours slide; a longer jump is instant, so the photos in between are not fetched.
    if (Math.abs(to - at.current) !== 1) { jump(el, to); return; }
    going.current = { to, timer: window.setTimeout(() => { going.current = null; settle(el); }, 700) };
    setIndex(to);
    el.scrollTo({ left: to * el.clientWidth, behavior: "smooth" });
  }
  function release() { window.clearTimeout(going.current?.timer); going.current = null; }
  function onKeyDown(e: KeyboardEvent) {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault(); e.stopPropagation();
    goTo(at.current + (e.key === "ArrowRight" ? 1 : -1));
  }
  function openViewer() {
    if (!viewer.current || viewer.current.open) return;
    viewer.current.showModal();
    setOpen(true);
  }
  function viewerClosed() { setOpen(false); jump(track.current, at.current); }
  const fail = (url: string) => setFailed(old => old.includes(url) ? old : [...old, url]);

  function picture(photo: GalleryItem, i: number, sizes: string) {
    if (!seen.includes(photo.id) && Math.abs(i - index) > 1) return <span className={s.wait} />;
    if (!photo.url || failed.includes(photo.url)) return photo.pending
      ? <span className={s.wait} role="img" aria-label="Đang tải ảnh" />
      : <span className={s.broken}><ImageOff size={28} strokeWidth={1.5} aria-hidden="true" />Ảnh tạm thời không tải được.</span>;
    const url = photo.url;
    return <Image src={url} alt={`${title} — ảnh ${i + 1}`} fill unoptimized loading="eager" sizes={sizes} draggable={false} referrerPolicy="no-referrer" onError={() => fail(url)} />;
  }
  const lost = (photo: GalleryItem) => !photo.pending && (!photo.url || failed.includes(photo.url));
  const reload = onReload && <button type="button" className={s.reload} onClick={() => { setFailed([]); onReload(); }}>Tải lại ảnh</button>;
  // The arrows lie over the photo, outside the scrolling track: a swipe that starts on one is a swipe, not a tap.
  const swipe = {
    onTouchStart: (e: TouchEvent) => { touchX.current = e.changedTouches[0].clientX; },
    onTouchEnd: (e: TouchEvent) => {
      const dx = e.changedTouches[0].clientX - touchX.current;
      if (Math.abs(dx) > 24) { if (e.cancelable) e.preventDefault(); goTo(Math.min(total - 1, Math.max(0, at.current - Math.sign(dx)))); }
    },
  };
  const arrows = total > 1 && <>
    <button type="button" className={`${s.nav} ${s.prev}`} {...swipe} onClick={() => goTo(at.current - 1)} aria-label="Ảnh trước"><ChevronLeft size={22} /></button>
    <button type="button" className={`${s.nav} ${s.next}`} {...swipe} onClick={() => goTo(at.current + 1)} aria-label="Ảnh tiếp theo"><ChevronRight size={22} /></button>
  </>;

  if (!total) return <div className={s.root} data-fit={fit} data-bleed={bleed || undefined}><div className={s.frame}>
    <div className={s.empty}><ImageOff size={34} strokeWidth={1.4} aria-hidden="true" /><span>{empty ?? "Chưa có hình ảnh hoặc video"}</span></div>
  </div></div>;

  return <div className={s.root} data-fit={fit} data-bleed={bleed || undefined}>
    <div className={s.frame} role="region" aria-roledescription="thư viện ảnh" aria-label={`Ảnh phòng ${title}`}>
      <div className={s.track} ref={track} onScroll={onScroll} onPointerDown={release} onWheel={release} onKeyDown={onKeyDown}>
        {photos.map((photo, i) => <div key={photo.id} className={s.slide}>
          <button type="button" className={s.open} tabIndex={i === index ? 0 : -1} onClick={openViewer} disabled={lost(photo)} aria-label={`Ảnh ${i + 1}/${total} — xem toàn màn hình`}>
            {picture(photo, i, "(max-width: 959px) 100vw, 700px")}
          </button>
          {lost(photo) && reload}
        </div>)}
        {video && <VideoSlide key={video.id} video={video} active={index === photos.length && !open} reload={reload} />}
      </div>
      {arrows}
      {showCover && index === 0 && photos.length > 0 && <span className={s.cover}>Ảnh bìa</span>}
      <span className={s.count} aria-live="polite">{index + 1}/{total}{index < photos.length ? <> <Expand size={12} aria-hidden="true" /></> : " · Video"}</span>
    </div>
    {total > 1 && <div className={s.thumbs} ref={strip} role="group" aria-label="Chọn ảnh">
      {photos.map((photo, i) => <Thumb key={photo.id} photo={photo} n={i + 1} current={i === index} cover={showCover && i === 0}
        broken={!!photo.url && failed.includes(photo.url)} onPick={() => goTo(i)} onError={fail} />)}
      {video && <button type="button" className={`${s.thumb} ${s.thumbVideo}`} aria-current={index === photos.length} onClick={() => goTo(photos.length)}>▶ Video</button>}
    </div>}

    {/* React passes close/cancel on to parent dialogs: without stopPropagation the Saler sheet would close with the viewer. */}
    <dialog ref={viewer} className={s.viewer} aria-label={`Xem ảnh toàn màn hình — ${title}`} onKeyDown={onKeyDown}
      onCancel={e => e.stopPropagation()} onClose={e => { e.stopPropagation(); viewerClosed(); }}>
      {open && <>
        <div className={s.viewerHead}>
          <span aria-live="polite">{index + 1}/{total}</span><strong>{title}</strong>
          <button type="button" aria-label="Đóng" onClick={() => viewer.current?.close()}><X size={22} /></button>
        </div>
        <div className={s.viewerBody}>
          <div className={s.viewerTrack} ref={viewerTrack} onScroll={onScroll} onPointerDown={release} onWheel={release}>
            {photos.map((photo, i) => <div key={photo.id} className={s.viewerSlide}>{picture(photo, i, "100vw")}{lost(photo) && reload}</div>)}
            {video && <VideoSlide key={video.id} video={video} active={index === photos.length} reload={reload} />}
          </div>
          {arrows}
        </div>
      </>}
    </dialog>
  </div>;
}

/** Fetches its picture when it first scrolls into the strip; from then on it stays. */
function Thumb({ photo, n, current, cover, broken, onPick, onError }: {
  photo: GalleryItem; n: number; current: boolean; cover: boolean; broken: boolean; onPick: () => void; onError: (url: string) => void;
}) {
  const box = useRef<HTMLButtonElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const el = box.current;
    if (!el || visible) return;
    if (typeof IntersectionObserver === "undefined") { setVisible(true); return; }
    const observer = new IntersectionObserver(entries => { if (entries.some(e => e.isIntersecting)) setVisible(true); }, { rootMargin: "120px" });
    observer.observe(el);
    return () => observer.disconnect();
  }, [visible]);
  const url = photo.url;
  return <button ref={box} type="button" className={s.thumb} aria-current={current} aria-label={cover ? `Xem ảnh ${n}, ảnh bìa` : `Xem ảnh ${n}`} onClick={onPick}>
    {url && !broken
      ? visible && <Image src={url} alt="" fill unoptimized loading="eager" sizes="84px" draggable={false} referrerPolicy="no-referrer" onError={() => onError(url)} />
      : photo.pending ? <span className={s.wait} /> : <ImageOff size={18} aria-hidden="true" />}
  </button>;
}

/** Nothing is fetched until the viewer presses play; leaving the slide stops the video. */
function VideoSlide({ video, active, reload }: { video: GalleryItem; active: boolean; reload: ReactNode }) {
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState(false);
  useEffect(() => { if (!active) setPlaying(false); }, [active]);
  useEffect(() => { setError(false); setPlaying(false); }, [video.url]);
  return <div className={s.videoSlide}>
    {video.url && playing && !error
      ? <video src={video.url} controls autoPlay playsInline preload="metadata" onError={() => setError(true)} />
      : error || (!video.url && !video.pending)
        ? <div className={s.broken}>Không tải được video.{reload}</div>
        : <button type="button" className={s.play} disabled={!video.url} onClick={() => setPlaying(true)}><b aria-hidden="true">▶</b>Xem video phòng</button>}
  </div>;
}

"use client";

import Image from "next/image";
import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import { Check, ImageOff, ImagePlus, Images, LoaderCircle, RefreshCw, Trash2, Video, X } from "lucide-react";
import { apiFetch, apiUpload } from "@/lib/api-client";
import { optimizeRoomPhoto } from "@/lib/livo-eco-media";
import { roomImageRefs } from "@/lib/livo-room-media";
import type { RoomGallery } from "@/lib/use-livo-room-media";
import { MAX_ROOM_IMAGES, fileProblem, mediaAccept, type MediaKind } from "@/lib/hati-room-media.mjs";
import s from "./hati-media-manager.module.css";

type Media = { images: string[]; video: string | null };
export type SavedMedia = Media & { updatedAt: string | null };
type Target = "new" | "video" | (string & {});
type Upload = { id: string; preview: string; failed: boolean; target: Target };
type Note = { tone: "ok" | "error"; text: string };
type Props = {
  room: { id: string; room_code?: string | null; images: string[] | null; video_url: string | null };
  gallery: RoomGallery;
  index?: number;
  onSaved: (saved: SavedMedia) => void;
};

function mediaIdFromRef(ref: string): string | null {
  const part = ref.split("?")[0].split("/").pop()?.trim() ?? "";
  return /^[0-9a-f-]{36}$/i.test(part) ? part : null;
}

export function HatiMediaManager({ room, gallery, index = 0, onSaved }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const addInput = useRef<HTMLInputElement>(null);
  const swapInput = useRef<HTMLInputElement>(null);
  const videoInput = useRef<HTMLInputElement>(null);
  const lock = useRef(false);
  const swapping = useRef<string | null>(null);
  const made = useRef<string[]>([]);

  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [many, setMany] = useState(false);
  const [asking, setAsking] = useState<{ kind: "images"; refs: string[] } | { kind: "video" } | null>(null);
  const [busy, setBusy] = useState("");
  const [uploads, setUploads] = useState<Upload[]>([]);
  const [note, setNote] = useState<Note | null>(null);

  const list = useMemo(() => roomImageRefs(room.images), [room.images]);
  const video = room.video_url;
  const picked = selected.filter(ref => list.includes(ref));
  const free = Math.max(0, MAX_ROOM_IMAGES - list.length);
  const links = new Map(gallery.photos.map(photo => [photo.id, photo]));

  useEffect(() => {
    const urls = made.current;
    return () => urls.forEach(url => URL.revokeObjectURL(url));
  }, []);

  const reread = useCallback(async (): Promise<SavedMedia | null> => {
    try {
      const data = await apiFetch<{ images?: string[] | null; video_url?: string | null; updated_at?: string | null }>(
        `/api/v1/rooms/${encodeURIComponent(room.id)}`
      );
      return { images: data.images ?? [], video: data.video_url ?? null, updatedAt: data.updated_at ?? null };
    } catch {
      return null;
    }
  }, [room.id]);

  async function once(task: () => Promise<unknown>) {
    if (lock.current) return;
    lock.current = true;
    try {
      await task();
    } finally {
      lock.current = false;
      setBusy("");
    }
  }

  function preview(file: File) {
    const url = URL.createObjectURL(file);
    made.current.push(url);
    return url;
  }

  async function uploadFile(file: File, kind: MediaKind, cover: boolean) {
    const body = kind === "images" ? await optimizeRoomPhoto(file) : file;
    const fd = new FormData();
    fd.append("file", body);
    const qType = kind === "video" ? "video" : "image";
    await apiUpload(`/api/v1/media/rooms/${encodeURIComponent(room.id)}?type=${qType}&cover=${cover}`, fd);
  }

  const add = (files: File[]) =>
    once(async () => {
      const problems = Array.from(new Set(files.map(file => fileProblem(file, "images")).filter(Boolean)));
      const usable = files.filter(file => !fileProblem(file, "images"));
      const chosen = usable.slice(0, free);
      if (usable.length > chosen.length) problems.push(`Chỉ thêm được ${chosen.length} ảnh (tối đa ${MAX_ROOM_IMAGES} ảnh).`);
      if (!chosen.length) {
        setNote({ tone: "error", text: problems.join(" ") || "Không có ảnh hợp lệ." });
        return;
      }
      const local = chosen.map(preview);
      setNote(null);
      setAsking(null);
      setSelected([]);
      setUploads(local.map(u => ({ id: u, preview: u, failed: false, target: "new" })));

      let uploaded = 0;
      for (let i = 0; i < chosen.length; i++) {
        setBusy(`Đang tải ảnh ${i + 1}/${chosen.length}…`);
        try {
          await uploadFile(chosen[i], "images", list.length === 0 && i === 0);
          uploaded++;
        } catch {
          problems.push(`Ảnh ${i + 1} chưa tải lên được.`);
        }
      }
      setUploads([]);
      const now = await reread();
      if (now) onSaved(now);
      if (problems.length) {
        setNote({ tone: "error", text: problems.join(" ") });
      } else {
        setNote({ tone: "ok", text: `Đã thêm ${uploaded} ảnh.` });
      }
    });

  const swap = (file: File, target: Target) =>
    once(async () => {
      const clip = target === "video";
      const kind: MediaKind = clip ? "video" : "images";
      const problem = fileProblem(file, kind);
      if (problem) {
        setNote({ tone: "error", text: problem });
        return;
      }
      const local = preview(file);
      setNote(null);
      setAsking(null);
      setUploads([{ id: local, preview: local, failed: false, target }]);
      setBusy(clip ? "Đang tải video…" : "Đang thay thế ảnh…");
      try {
        const oldRef = clip ? video : target;
        const oldId = oldRef ? mediaIdFromRef(oldRef) : null;
        if (oldId) {
          await apiFetch(`/api/v1/media/files/${encodeURIComponent(oldId)}`, { method: "DELETE" });
        }
        await uploadFile(file, kind, !clip && target === list[0]);
        const now = await reread();
        if (now) onSaved(now);
        setNote({ tone: "ok", text: clip ? (video ? "Đã thay video." : "Đã thêm video.") : "Đã thay ảnh." });
      } catch (err) {
        setNote({ tone: "error", text: err instanceof Error ? err.message : "Không thể cập nhật tệp." });
      } finally {
        setUploads([]);
      }
    });

  const remove = (refs: string[]) =>
    once(async () => {
      setBusy("Đang xóa ảnh…");
      setAsking(null);
      try {
        for (const ref of refs) {
          const id = mediaIdFromRef(ref);
          if (id) await apiFetch(`/api/v1/media/files/${encodeURIComponent(id)}`, { method: "DELETE" });
        }
        const now = await reread();
        if (now) onSaved(now);
        setSelected([]);
        setMany(false);
        setNote({ tone: "ok", text: `Đã xóa ${refs.length} ảnh.` });
      } catch (err) {
        setNote({ tone: "error", text: err instanceof Error ? err.message : "Không thể xóa ảnh." });
      }
    });

  const removeVideo = () =>
    once(async () => {
      if (!video) return;
      setBusy("Đang xóa video…");
      setAsking(null);
      try {
        const id = mediaIdFromRef(video);
        if (id) await apiFetch(`/api/v1/media/files/${encodeURIComponent(id)}`, { method: "DELETE" });
        const now = await reread();
        if (now) onSaved(now);
        setNote({ tone: "ok", text: "Đã xóa video." });
      } catch (err) {
        setNote({ tone: "error", text: err instanceof Error ? err.message : "Không thể xóa video." });
      }
    });

  function show() {
    const ref = list[index];
    setSelected(ref ? [ref] : []);
    setMany(false);
    setAsking(null);
    if (!dialog.current?.open) dialog.current?.showModal();
    setOpen(true);
    void reread().then(now => { if (now && !lock.current) onSaved(now); });
  }

  function close() {
    dialog.current?.close();
  }

  function files(e: ChangeEvent<HTMLInputElement>) {
    const chosen = Array.from(e.target.files ?? []);
    e.target.value = "";
    return chosen;
  }

  function pick(ref: string) {
    if (busy) return;
    setAsking(null);
    setSelected(old => (many ? (old.includes(ref) ? old.filter(v => v !== ref) : [...old, ref]) : old.includes(ref) ? [] : [ref]));
  }

  const toast = note && (
    <div className={s.note} data-tone={note.tone} role={note.tone === "error" ? "alert" : "status"}>
      <span>{note.text}</span>
      <button type="button" className={s.noteClose} aria-label="Đóng thông báo" onClick={() => setNote(null)}><X size={16} /></button>
    </div>
  );
  const one = !many && picked.length === 1 ? picked[0] : null;

  return (
    <div className={s.root}>
      <button type="button" className={s.entry} onClick={show}><Images size={18} aria-hidden="true" />Quản lý ảnh</button>
      {!open && toast && <div className={s.outside}>{toast}</div>}

      <dialog
        ref={dialog}
        className={s.dialog}
        aria-labelledby="hati-media-title"
        onClose={() => setOpen(false)}
        onCancel={e => { e.preventDefault(); if (asking) setAsking(null); else close(); }}
        onClick={e => { if (e.target === e.currentTarget) close(); }}
      >
        {open && (
          <div className={s.sheet}>
            <header className={s.head}>
              <div>
                <h2 id="hati-media-title">Quản lý ảnh</h2>
                <p>{[room.room_code, `${list.length}/${MAX_ROOM_IMAGES} ảnh`, video ? "có video" : ""].filter(Boolean).join(" · ")}</p>
              </div>
              {list.length > 1 && (
                <button
                  type="button"
                  className={s.mode}
                  aria-pressed={many}
                  onClick={() => { if (!busy) { setMany(!many); setSelected([]); setAsking(null); } }}
                >
                  {many ? "Xong" : "Chọn nhiều"}
                </button>
              )}
              <button type="button" className={s.close} aria-label="Đóng quản lý ảnh" onClick={close}><X size={22} /></button>
            </header>

            <div className={s.body}>
              <ul className={s.grid}>
                {list.map((ref, i) => {
                  const link = links.get(ref);
                  const url = link?.url ?? ref;
                  const on = selected.includes(ref);
                  return (
                    <li key={ref} className={s.tile} data-tile="" data-on={on || undefined}>
                      <button type="button" className={s.pick} aria-pressed={on} aria-disabled={!!busy} onClick={() => pick(ref)}>
                        {url ? <Image src={url} alt="" fill unoptimized loading="eager" sizes="(max-width: 640px) 33vw, 180px" /> : <ImageOff size={22} />}
                        <span className={s.badge} data-cover={i === 0 || undefined}>{i === 0 ? "Ảnh bìa" : i + 1}</span>
                        {(on || many) && <span className={s.check} data-on={on || undefined}>{on && <Check size={14} strokeWidth={3} />}</span>}
                      </button>
                    </li>
                  );
                })}
                {uploads.filter(u => u.target === "new").map(u => (
                  <li key={u.id} className={s.tile}>
                    <span className={s.pick} style={{ backgroundImage: `url(${u.preview})` }}><span className={s.cloud}><LoaderCircle size={22} /></span></span>
                  </li>
                ))}
                {free > 0 && !many && !uploads.length && (
                  <li className={s.tile}>
                    <button type="button" className={s.add} aria-disabled={!!busy} onClick={() => { if (!busy) addInput.current?.click(); }}>
                      <ImagePlus size={22} aria-hidden="true" />Thêm ảnh
                    </button>
                  </li>
                )}
              </ul>

              <section className={s.video} aria-label="Video phòng">
                <Video size={20} aria-hidden="true" />
                <div><strong>Video</strong><small>{video ? "Phòng có 1 video" : "Chưa có video · MP4 hoặc WEBM, tối đa 50 MB"}</small></div>
                <button type="button" disabled={!!busy} onClick={() => videoInput.current?.click()}>{video ? "Thay" : "Thêm"}</button>
                {video && <button type="button" data-danger="" disabled={!!busy} onClick={() => setAsking({ kind: "video" })}>Xóa</button>}
              </section>
            </div>

            <div className={s.foot}>
              {toast}
              {busy ? (
                <p className={s.busy} role="status"><LoaderCircle size={18} aria-hidden="true" />{busy}</p>
              ) : asking ? (
                <div className={s.ask} role="alertdialog" aria-label="Xác nhận xóa">
                  <p><strong>{asking.kind === "video" ? "Xóa video của phòng?" : `Xóa ${asking.refs.length} ảnh khỏi phòng?`}</strong></p>
                  <div className={s.actions} data-two="">
                    <button type="button" autoFocus onClick={() => setAsking(null)}>Giữ lại</button>
                    <button type="button" data-danger="solid" onClick={() => void (asking.kind === "video" ? removeVideo() : remove(asking.refs))}>
                      <Trash2 size={17} aria-hidden="true" />Xóa
                    </button>
                  </div>
                </div>
              ) : many ? (
                <div className={s.actions} data-two="">
                  <button type="button" onClick={() => setSelected(picked.length === list.length ? [] : list)}>
                    {picked.length === list.length ? "Bỏ chọn" : "Chọn tất cả"}
                  </button>
                  <button type="button" data-danger="" disabled={!picked.length} onClick={() => setAsking({ kind: "images", refs: list.filter(ref => picked.includes(ref)) })}>
                    <Trash2 size={17} aria-hidden="true" />{picked.length ? `Xóa ${picked.length} ảnh` : "Xóa"}
                  </button>
                </div>
              ) : one ? (
                <div className={s.actions}>
                  <button type="button" onClick={() => { swapping.current = one; swapInput.current?.click(); }}>
                    <RefreshCw size={17} aria-hidden="true" />Thay thế
                  </button>
                  <button type="button" data-danger="" onClick={() => setAsking({ kind: "images", refs: [one] })}>
                    <Trash2 size={17} aria-hidden="true" />Xóa
                  </button>
                </div>
              ) : (
                <p className={s.hint}>{list.length ? "Chọn một ảnh để thay thế hoặc xóa." : "Thêm ảnh JPG, PNG hoặc WEBP, tối đa 50 MB mỗi ảnh."}</p>
              )}
            </div>
            <input ref={addInput} className={s.file} type="file" multiple accept={mediaAccept("images")} aria-label="Chọn ảnh để thêm" tabIndex={-1} onChange={e => void add(files(e))} />
            <input ref={swapInput} className={s.file} type="file" accept={mediaAccept("images")} aria-label="Chọn ảnh thay thế" tabIndex={-1} onChange={e => { const [file] = files(e); if (file && swapping.current) void swap(file, swapping.current); }} />
            <input ref={videoInput} className={s.file} type="file" accept={mediaAccept("video")} aria-label="Chọn video" tabIndex={-1} onChange={e => { const [file] = files(e); if (file) void swap(file, "video"); }} />
          </div>
        )}
      </dialog>
    </div>
  );
}

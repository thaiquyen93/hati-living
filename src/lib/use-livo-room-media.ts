"use client";
import { useCallback, useRef, type RefObject } from "react";
import { isRoomMediaRef, roomImageRefs } from "@/lib/livo-room-media";

export function useMediaVisibility<T extends HTMLElement>(): { ref: RefObject<T | null>; visible: boolean } {
  const ref = useRef<T>(null);
  return { ref, visible: true };
}

export type RoomMediaLinks = {
  urls: (string | null)[];
  pending: boolean[];
  reload: () => void;
};

export function useRoomMediaLinks(values: readonly string[], enabled = true): RoomMediaLinks {
  const reload = useCallback(() => {}, []);
  const urls = enabled ? values.map(v => (typeof v === "string" && v ? v : null)) : values.map(() => null);
  return { urls, pending: values.map(() => false), reload };
}

export function useRoomMediaRefs(values: readonly string[], enabled = true): (string | null)[] {
  return useRoomMediaLinks(values, enabled).urls;
}

export type RoomPhoto = { id: string; url: string | null; pending: boolean };
export type RoomGallery = {
  photos: RoomPhoto[];
  video: RoomPhoto | null;
  urls: string[];
  reload: () => void;
};

export function useRoomGallery(images: readonly unknown[] | null | undefined, video: string | null | undefined, enabled = true): RoomGallery {
  const refs = roomImageRefs(images);
  const clip = isRoomMediaRef(video) ? video : null;
  const links = useRoomMediaLinks(clip ? [...refs, clip] : refs, enabled);
  const slot = (id: string, i: number): RoomPhoto => ({ id, url: links.urls[i] ?? null, pending: false });
  return {
    photos: refs.map(slot),
    video: clip ? slot(clip, refs.length) : null,
    urls: links.urls.slice(0, refs.length).filter((url): url is string => url !== null),
    reload: links.reload,
  };
}

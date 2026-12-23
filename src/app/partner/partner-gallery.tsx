"use client";

import { useRouter } from "next/navigation";
import { HatiGallery } from "@/components/hati-room/HatiGallery";

// Photo gallery of one room for a CTV. `images` and `video` are short-lived signed links made on the server with the
// CTV's own session (partner-media.ts); a link that fails or expires offers a reload instead of a broken image.
const item = (url: string) => ({ id: url.split("?")[0], url });

export function PartnerGallery({ images, video, title }: { images: string[]; video: string | null; title: string }) {
  const router = useRouter();
  return <HatiGallery photos={images.map(item)} video={video ? item(video) : null} title={title} bleed onReload={() => router.refresh()}
    empty={<>Phòng chưa có ảnh khả dụng.<br />Liên hệ Saler phụ trách để nhận ảnh mới nhất.</>} />;
}

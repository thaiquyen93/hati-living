"use client";
import Image from "next/image";
import Link from "next/link";
import "./smart-experience.css";
import {useSeason} from "@/components/livo-season/useSeason";

export function LivoSmartLoading({message="Đang chuẩn bị không gian làm việc"}:{message?:string}) {
  const season=useSeason();
  return <main className="livo47-loading livo-season-loading" data-livo-season={season} aria-busy="true" role="status">
    <div className="livo47-load-content">
      <Image src="/livo-workspace/logo.webp" alt="Hati Living" width={192} height={192} priority unoptimized style={{ display: "block", margin: "0 auto", maxWidth: "100%", height: "auto", mixBlendMode: "multiply" }} />
      <div className="livo47-progress" aria-hidden="true"><i/></div><p>{message}</p>
    </div><small>YOUR LIFE – YOUR HOUSE</small>
  </main>;
}
export function LivoAccessError({message,onRetry}:{message:string;onRetry:()=>void}) {
 return <main className="livo47-access-error"><section><span aria-hidden="true">!</span><h1>Không thể mở kho phòng</h1><p role="alert">{message||"Vui lòng kiểm tra kết nối hoặc đăng nhập lại."}</p><div><Link href="/login">Đăng nhập</Link><button type="button" onClick={onRetry}>Thử lại</button></div></section></main>;
}
export function LivoRoomSkeleton(){return <main className="livo47-skeleton" role="status" aria-busy="true"><p>Đang tải thông tin quản lý phòng…</p><div className="livo47-skeleton-grid" aria-hidden="true"><div className="livo47-skeleton-photo"/><div className="livo47-skeleton-lines"><i/><i/><i/><i/><i/></div></div><div className="livo47-skeleton-bottom" aria-hidden="true"/></main>;}

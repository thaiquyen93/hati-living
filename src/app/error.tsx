"use client";
// Shown when a page fails for a reason other than "no access" (network, timeout, database briefly unavailable).
// Never prints the error text: it can contain internal details. The digest lets Admin match the Vercel log line.
import { startTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import s from "./status-page.module.css";

export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const router = useRouter();
  return (
    <main className={s.page}>
      <section className={s.card} role="alert">
        <p className={s.code}>TẠM THỜI GIÁN ĐOẠN</p>
        <h1>Chưa tải được trang này</h1>
        <p>Kết nối hoặc máy chủ dữ liệu đang chậm. Dữ liệu của bạn không bị ảnh hưởng. Vui lòng thử lại sau vài giây.</p>
        <div className={s.actions}>
          <button type="button" className={s.primary}
            onClick={() => startTransition(() => { router.refresh(); reset(); })}>Thử lại</button>
          <Link href="/" className={s.secondary}>Về trang chủ</Link>
        </div>
        {error.digest ? <p style={{ margin: "18px 0 0", fontSize: 12 }}>Mã lỗi: {error.digest}</p> : null}
      </section>
    </main>
  );
}

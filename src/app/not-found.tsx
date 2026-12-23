// Vietnamese 404. Also shown when an account opens a page its role cannot use (the RPC refuses → notFound()).
import Link from "next/link";
import s from "./status-page.module.css";

export default function NotFound() {
  return (
    <main className={s.page}>
      <section className={s.card}>
        <p className={s.code}>404</p>
        <h1>Không tìm thấy trang</h1>
        <p>Trang không tồn tại, đã được chuyển đi, hoặc tài khoản của bạn không có quyền mở trang này.</p>
        <div className={s.actions}>
          <Link href="/" className={s.primary}>Về trang chủ</Link>
        </div>
      </section>
    </main>
  );
}

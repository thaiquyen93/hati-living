import Link from 'next/link';
import { serverApiFetch } from '@/lib/server-api';
import type { AuthActor } from '@/lib/api-client';
import { savedTheme } from '@/lib/livo-season';
import ThemeEditor from './ThemeEditor';

export const dynamic = 'force-dynamic';

export default async function AppearancePage() {
  let admin = false;
  let theme = savedTheme;
  try {
    const me = await serverApiFetch<AuthActor>('/api/v1/auth/me');
    admin = me?.role === 'admin';
    if (admin) {
      const cfg = await serverApiFetch<{ value?: typeof savedTheme }>('/api/v1/appearance');
      if (cfg?.value && 'mode' in cfg.value) theme = cfg.value;
    }
  } catch {
    /* Fail closed */
  }
  if (!admin) {
    return (
      <main style={{ maxWidth: 600, margin: '40px auto', padding: 24 }}>
        <h1>Không có quyền truy cập</h1>
        <p>Chỉ Admin đang hoạt động được mở cấu hình giao diện.</p>
        <Link href="/">Về trang chủ</Link>
      </main>
    );
  }
  return <ThemeEditor initial={theme} />;
}

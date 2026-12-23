'use client';
import { useEffect, useState } from 'react';
import { apiFetch, type AuthActor } from '@/lib/api-client';
import { NotificationCenter } from '@/components/livo-notifications/NotificationCenter';
import AdminRoomCatalog from '@/app/livo-preview-live/AdminRoomCatalog';

export default function NotificationsPage() {
  const [role, setRole] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;
    void apiFetch<AuthActor>('/api/v1/auth/me')
      .then(actor => {
        if (active) setRole(actor?.role ?? null);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setReady(true);
      });
    return () => { active = false; };
  }, []);

  if (!ready) {
    return (
      <main style={{ minHeight: '60vh', display: 'grid', placeItems: 'center', color: '#475569' }}>
        <p role="status">Đang tải…</p>
      </main>
    );
  }

  if (role === 'admin') {
    return <AdminRoomCatalog />;
  }

  return <NotificationCenter />;
}

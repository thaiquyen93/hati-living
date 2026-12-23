'use client';
import { useEffect, useState } from 'react';
import { apiFetch, type AuthActor } from '@/lib/api-client';

export default function HatiCode() {
  const [code, set] = useState('');
  useEffect(() => {
    let active = true;
    void apiFetch<AuthActor>('/api/v1/auth/me')
      .then(me => { if (active && me?.userCode) set(me.userCode); })
      .catch(() => {});
    return () => { active = false; };
  }, []);
  return code ? <strong>Mã HATI · {code}</strong> : null;
}

'use client';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { KeyRound, LogOut } from 'lucide-react';
import { apiFetch, ApiError, type AuthActor } from '@/lib/api-client';
import { NETWORK_MESSAGE, passwordProblem } from '@/lib/hati-account.mjs';
import './password.css';

type Phase = 'checking' | 'form' | 'leaving' | 'error';

export default function TemporaryPasswordPage() {
  const [phase, setPhase] = useState<Phase>('checking');
  const [email, setEmail] = useState('');
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const lock = useRef(false);

  const check = useCallback(async () => {
    setPhase('checking');
    setError('');
    try {
      const me = await apiFetch<AuthActor>('/api/v1/auth/me');
      setEmail(me.email ?? '');
      if (!me.mustChangePassword) {
        setPhase('leaving');
        window.location.replace('/');
        return;
      }
      setPhase('form');
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        window.location.replace('/login');
        return;
      }
      setError(NETWORK_MESSAGE);
      setPhase('error');
    }
  }, []);

  useEffect(() => { void check(); }, [check]);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (lock.current || phase !== 'form') return;
    const problem = passwordProblem(current, next, confirm);
    if (problem) { setError(problem); return; }
    lock.current = true;
    setBusy(true);
    setError('');
    try {
      await apiFetch('/api/v1/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword: current, newPassword: next }),
      });
      setCurrent(''); setNext(''); setConfirm('');
      setPhase('leaving');
      window.location.replace('/');
    } catch (err) {
      setError(err instanceof Error ? err.message : NETWORK_MESSAGE);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  async function signOut() {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    try { await apiFetch('/api/v1/auth/logout', { method: 'POST' }); } catch { /* redirect ends session */ }
    window.location.replace('/login');
  }

  const kind = show ? 'text' : 'password';
  return (
    <main className="hp">
      <section className="hp-card" aria-labelledby="hp-title">
        <div className="hp-brand"><b>HATI <em>LIVING</em></b><KeyRound size={22} aria-hidden="true" /></div>
        <h1 id="hp-title">Đổi mật khẩu tạm thời</h1>
        {phase === 'checking' && <p className="hp-note" role="status">Đang kiểm tra tài khoản…</p>}
        {phase === 'leaving' && <p className="hp-ok" role="status">Đã đổi mật khẩu. Đang vào hệ thống…</p>}
        {phase === 'error' && <>
          <p className="hp-error" role="alert">{error}</p>
          <button type="button" className="hp-primary" disabled={busy} onClick={() => void check()}>Kiểm tra lại</button>
        </>}
        {phase === 'form' && <>
          <p className="hp-note">Tài khoản <b>{email || 'của bạn'}</b> đang dùng mật khẩu tạm do Admin cấp. Đặt mật khẩu mới để tiếp tục sử dụng HATI.</p>
          <form onSubmit={submit}>
            <fieldset disabled={busy}>
              <input type="email" name="username" autoComplete="username" value={email} readOnly hidden />
              <label>Mật khẩu tạm hiện tại
                <input type={kind} required autoComplete="current-password" value={current} onChange={e => setCurrent(e.target.value)} />
              </label>
              <label>Mật khẩu mới (10–72 ký tự)
                <input type={kind} required minLength={10} maxLength={72} autoComplete="new-password" value={next} onChange={e => setNext(e.target.value)} />
              </label>
              <label>Nhập lại mật khẩu mới
                <input type={kind} required minLength={10} maxLength={72} autoComplete="new-password" value={confirm} onChange={e => setConfirm(e.target.value)} />
              </label>
              <label className="hp-check"><input type="checkbox" checked={show} onChange={e => setShow(e.target.checked)} /> Hiện mật khẩu</label>
              {error && <p className="hp-error" role="alert">{error}</p>}
              <button type="submit" className="hp-primary">{busy ? 'Đang đổi…' : 'Đổi mật khẩu và tiếp tục'}</button>
            </fieldset>
          </form>
        </>}
        <button type="button" className="hp-out" disabled={busy} onClick={() => void signOut()}><LogOut size={15} aria-hidden="true" /> Đăng xuất</button>
      </section>
    </main>
  );
}

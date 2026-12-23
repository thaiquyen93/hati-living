'use client';

import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, ExternalLink, Send, Unlink } from 'lucide-react';
import { apiFetch, clearAuthCache, type AuthActor } from '@/lib/api-client';
import './notifications.css';

export function TelegramConnectCard({
  variant = 'compact',
}: {
  variant?: 'compact' | 'full';
}) {
  const [actor, setActor] = useState<AuthActor | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [inviteUrl, setInviteUrl] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const me = await apiFetch<AuthActor>('/api/v1/auth/me');
      setActor(me);
    } catch {
      setActor(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const onTelegramLinked = (ev: Event) => {
      const detail = (ev as CustomEvent<{ ok?: boolean; linked?: boolean; telegram_username?: string; message?: string }>).detail;
      clearAuthCache();
      setInviteUrl('');
      if (detail?.ok === false && detail.message) {
        setError(detail.message);
        setNote('');
      } else if (detail?.linked) {
        setError('');
        setNote(
          detail.telegram_username
            ? `Đã xác minh & kết nối Telegram @${detail.telegram_username}!`
            : 'Đã xác minh & kết nối tài khoản Telegram thành công!'
        );
      } else if (detail?.linked === false) {
        setNote('Đã hủy liên kết Telegram.');
      }
      void load();
    };
    window.addEventListener('hati:telegram-linked', onTelegramLinked);
    return () => window.removeEventListener('hati:telegram-linked', onTelegramLinked);
  }, [load]);

  if (loading || !actor) return null;
  if (actor.role !== 'saler' && actor.role !== 'admin') return null;

  const linked = Boolean(actor.telegramLinked);
  if (variant === 'compact' && linked) return null;

  async function joinTelegram() {
    if (busy) return;
    setBusy(true);
    setError('');
    setNote('');
    try {
      const res = await apiFetch<{ invite_link: string }>('/api/v1/telegram/join-link', { method: 'POST' });
      if (res?.invite_link) {
        setInviteUrl(res.invite_link);
        setNote('Đã tạo link mời riêng cho bạn. Bấm "Request to Join" trong Telegram để vào nhóm & tự động liên kết tài khoản.');
        window.open(res.invite_link, '_blank', 'noopener,noreferrer');
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không tạo được link tham gia Telegram.');
    } finally {
      setBusy(false);
    }
  }

  async function unlink() {
    if (busy) return;
    setBusy(true);
    setError('');
    setNote('');
    try {
      await apiFetch('/api/v1/telegram/unlink', { method: 'POST' });
      clearAuthCache();
      setInviteUrl('');
      setNote('Đã hủy liên kết tài khoản Telegram.');
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không thể hủy liên kết.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className={`lvn-tg-card ${linked ? 'lvn-tg-linked' : ''}`} aria-label="Kết nối nhóm Telegram">
      <div className="lvn-tg-row">
        <div className="lvn-tg-icon" aria-hidden="true">
          {linked ? <CheckCircle2 size={20} /> : <Send size={19} />}
        </div>
        <div className="lvn-tg-copy">
          <strong>
            {linked
              ? `Đã liên kết Telegram${actor.telegramUsername ? ' · @' + actor.telegramUsername : ''}`
              : 'Tham gia nhóm Telegram nhận ticket báo dẫn'}
          </strong>
          <p>
            {linked
              ? 'Bạn có thể thả ❤️ vào tin nhắn ticket trong nhóm Telegram để nhận dẫn khách ngay lập tức.'
              : 'Bấm tham gia để vào nhóm kín Saler & tự xác minh tài khoản (cho phép thả ❤️ nhận ticket trực tiếp).'}
          </p>
        </div>
        <div className="lvn-tg-actions">
          {!linked ? (
            <button type="button" className="lvn-tg-btn" disabled={busy} onClick={() => void joinTelegram()}>
              <Send size={15} /> {busy ? 'Đang tạo link…' : 'Tham gia nhóm Telegram'}
            </button>
          ) : (
            <>
              <button type="button" className="lvn-plain" disabled={busy} onClick={() => void joinTelegram()}>
                <ExternalLink size={14} /> Tạo lại link nhóm
              </button>
              <button type="button" className="lvn-plain" disabled={busy} onClick={() => void unlink()}>
                <Unlink size={14} /> Hủy liên kết
              </button>
            </>
          )}
        </div>
      </div>

      {inviteUrl && !linked && (
        <p className="lvn-tg-hint" role="status">
          Nếu Telegram chưa tự mở:{' '}
          <a href={inviteUrl} target="_blank" rel="noopener noreferrer">
            Mở link mời Telegram →
          </a>
        </p>
      )}
      {note && <p className="lvn-tg-hint" role="status">{note}</p>}
      {error && <p className="lvn-error" style={{ margin: '8px 0 0' }} role="alert">{error}</p>}
    </section>
  );
}

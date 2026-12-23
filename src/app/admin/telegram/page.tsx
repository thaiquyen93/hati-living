'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Bot, RefreshCw, Send, CheckCircle2, CalendarDays } from 'lucide-react';
import { apiFetch, ApiError, type AuthActor } from '@/lib/api-client';
import { TelegramTemplateEditor } from '@/app/visits/TelegramTemplateEditor';
import s from './telegram.module.css';

type TelegramChat = {
  chat_id: string;
  title: string;
  chat_type: string;
  bot_status: string;
};

type TelegramStatus = {
  enabled: boolean;
  has_token: boolean;
  env_chat_id: string;
  active_chat_id: string;
  setting_state: string;
  setting_chat_id: string;
  inbound_mode?: string;
  polling_active?: boolean;
  chats: TelegramChat[];
  pending_count: number;
  failed_count: number;
  bot_username?: string;
  note?: string;
};

export default function AdminTelegramPage() {
  const [role, setRole] = useState<string | null>(null);
  const [status, setStatus] = useState<TelegramStatus | null>(null);
  const [chatInput, setChatInput] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const me = await apiFetch<AuthActor>('/api/v1/auth/me');
      setRole(me.role);
      if (me.role !== 'admin') {
        setError('Trang cấu hình Bot Telegram chỉ dành cho Admin.');
        return;
      }
      const st = await apiFetch<TelegramStatus>('/api/v1/telegram/status');
      setStatus(st);
      setChatInput(st.active_chat_id || st.setting_chat_id || '');
    } catch (e) {
      setError(
        e instanceof ApiError && e.status === 403
          ? 'Chỉ Admin mới có quyền cấu hình Bot Telegram.'
          : e instanceof Error
            ? e.message
            : 'Không tải được trạng thái Bot Telegram.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function runAction(action: 'discover' | 'group' | 'test') {
    if (busy) return;
    setBusy(true);
    setMsg('');
    setError('');
    try {
      let res: TelegramStatus;
      if (action === 'discover') {
        res = await apiFetch<TelegramStatus>('/api/v1/telegram/discover', { method: 'POST' });
        setMsg(
          res.note ||
            (res.chats.length
              ? `Đã kết nối bot${res.bot_username ? ' @' + res.bot_username : ''}, tìm thấy ${res.chats.length} nhóm.`
              : `Đã kết nối bot${res.bot_username ? ' @' + res.bot_username : ''}. Hãy thêm bot vào nhóm Telegram, cấp quyền Admin và nhắn /start trong nhóm rồi bấm Quét lại.`),
        );
      } else if (action === 'group') {
        res = await apiFetch<TelegramStatus>('/api/v1/telegram/group', {
          method: 'POST',
          body: JSON.stringify({ chat_id: chatInput.trim() }),
        });
        setMsg('Đã lưu nhóm Telegram nhận thông báo ticket.');
      } else {
        res = await apiFetch<TelegramStatus>('/api/v1/telegram/test', {
          method: 'POST',
          body: JSON.stringify({ chat_id: chatInput.trim() || undefined }),
        });
        setMsg('Đã gửi tin nhắn kiểm tra vào nhóm Telegram thành công!');
      }
      setStatus(res);
      if (res.active_chat_id) setChatInput(res.active_chat_id);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Thao tác Telegram thất bại.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className={s.page}>
      <section className={s.hero}>
        <div>
          <small>ADMIN · TÍCH HỢP TELEGRAM</small>
          <h1>Cấu hình Bot Telegram</h1>
          <p>Kết nối nhóm nhận ticket báo dẫn khách, kiểm tra gửi tin và tùy chỉnh mẫu thông báo tự động.</p>
        </div>
        <Link href="/visits" className={s.linkBtn}>
          <CalendarDays size={16} /> Xem Lịch dẫn khách →
        </Link>
      </section>

      {error && <div className={s.error} role="alert">{error}</div>}
      {msg && <div className={s.notice} role="status">{msg}</div>}

      {loading ? (
        <div className={s.card}><p>Đang tải cấu hình Telegram…</p></div>
      ) : role === 'admin' && status && (
        <>
          <div className={s.stats}>
            <div className={s.stat}>
              <small>Biến HATI_TELEGRAM_ENABLED</small>
              <strong className={status.enabled ? s.ok : s.warn}>
                {status.enabled ? 'Đang bật (true)' : 'Đang tắt (false)'}
              </strong>
            </div>
            <div className={s.stat}>
              <small>TELEGRAM_BOT_TOKEN</small>
              <strong className={status.has_token ? s.ok : s.warn}>
                {status.has_token ? 'Đã cấu hình' : 'Chưa cấu hình'}
              </strong>
            </div>
            <div className={s.stat}>
              <small>Nhóm nhận ticket đang dùng</small>
              <strong className={status.active_chat_id ? s.ok : s.warn}>
                {status.active_chat_id || 'Chưa chọn nhóm'}
              </strong>
            </div>
            <div className={s.stat}>
              <small>Chế độ nhận phản hồi / Hàng đợi</small>
              <strong>
                {status.polling_active ? 'Polling' : 'Webhook'} · {status.pending_count} chờ / {status.failed_count} lỗi
              </strong>
            </div>
          </div>

          <section className={s.card}>
            <h2><Bot size={20} color="#f28522" /> Kết nối nhóm Telegram nhận Ticket</h2>
            <p>
              Thêm Bot vào Private Group trên Telegram với quyền <b>Administrator (Send/Edit Messages + Invite Users via Link)</b>,
              nhắn 1 tin bất kỳ vào nhóm rồi bấm <b>Quét nhóm</b> để hệ thống nhận diện.
            </p>

            <div className={s.row}>
              <button type="button" className={s.btnOutline} disabled={busy} onClick={() => void runAction('discover')}>
                <RefreshCw size={15} /> Quét nhóm đã thêm Bot
              </button>
              <button type="button" className={s.btnPrimary} disabled={busy} onClick={() => void runAction('test')}>
                <Send size={15} /> Gửi tin nhắn test vào nhóm
              </button>
            </div>

            {status.chats.length > 0 && (
              <label className={s.field}>
                Chọn nhóm đã phát hiện ({status.chats.length})
                <select value={chatInput} onChange={e => setChatInput(e.target.value)}>
                  <option value="">-- Chọn nhóm Telegram --</option>
                  {status.chats.map(c => (
                    <option key={c.chat_id} value={c.chat_id}>
                      {c.title || c.chat_id} ({c.chat_id})
                    </option>
                  ))}
                </select>
              </label>
            )}

            <label className={s.field}>
              Chat ID nhóm Telegram (số âm, ví dụ: -1001234567890)
              <input
                value={chatInput}
                onChange={e => setChatInput(e.target.value)}
                placeholder="-1001234567890"
              />
            </label>

            <div className={s.row}>
              <button type="button" className={s.btnNavy} disabled={busy || !chatInput.trim()} onClick={() => void runAction('group')}>
                <CheckCircle2 size={15} /> Lưu nhóm Telegram
              </button>
            </div>
          </section>

          <section className={s.card}>
            <h2>Mẫu tin nhắn Bot Telegram tự động</h2>
            <TelegramTemplateEditor defaultOpen />
          </section>
        </>
      )}
    </main>
  );
}

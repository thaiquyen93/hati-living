'use client';
import { useState } from 'react';
import Link from 'next/link';
import { apiFetch } from '@/lib/api-client';
import { modes, resolveSeason, validConfig, type Mode, type ThemeConfig } from '@/lib/livo-season';
import './editor.css';

const names: Record<Mode, string> = {
  auto: 'Tự động theo dịp', none: 'Tắt trang trí', christmas: 'Giáng sinh', newyear: 'Năm mới', tet: 'Tết Nguyên đán',
};

export default function ThemeEditor({ initial }: { initial: ThemeConfig }) {
  const [draft, setDraft] = useState(initial);
  const [mobile, setMobile] = useState(false);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const valid = validConfig(draft);
  const preview = draft.mode === 'auto' ? resolveSeason(draft) : draft.mode;

  async function saveTheme() {
    if (!valid || busy) return;
    setBusy(true); setMessage('');
    try {
      await apiFetch('/api/v1/appearance', { method: 'PUT', body: JSON.stringify({ value: draft }) });
      setMessage('Đã lưu cấu hình giao diện vào Spring Boot backend.');
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Không lưu được cấu hình.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="livo-theme-editor">
      <Link href="/livo-preview-live">← Về trang quản trị</Link>
      <h1>Giao diện theo mùa</h1>
      <p>Cấu hình chung cho hệ thống (Admin, Saler, CTV, đăng nhập).</p>
      <div className="livo-theme-grid">
        <section>
          <label>Chủ đề
            <select value={draft.mode} onChange={e => setDraft({ ...draft, mode: e.target.value as Mode })}>
              {modes.map(m => <option key={m} value={m}>{names[m]}</option>)}
            </select>
          </label>
          <label>Độ nổi bật
            <select value={draft.strength ?? 'soft'} onChange={e => setDraft({ ...draft, strength: e.target.value as 'soft' | 'normal' })}>
              <option value="soft">Nhẹ nhàng</option>
              <option value="normal">Rõ hơn</option>
            </select>
          </label>
          <label>Ngày bắt đầu (tùy chọn)<input type="date" value={draft.start} onChange={e => setDraft({ ...draft, start: e.target.value })} /></label>
          <label>Ngày kết thúc (tùy chọn)<input type="date" value={draft.end} onChange={e => setDraft({ ...draft, end: e.target.value })} /></label>
          {!valid && <p role="alert">Khoảng ngày không hợp lệ.</p>}
          <button type="button" disabled={!valid || busy} onClick={() => void saveTheme()}>
            {busy ? 'Đang lưu…' : 'Lưu cấu hình'}
          </button>
          <button type="button" onClick={() => { setDraft(initial); setMessage(''); }}>Khôi phục</button>
          <p role="status">{message}</p>
        </section>
        <section>
          <div className="livo-theme-tabs">
            <button aria-pressed={!mobile} onClick={() => setMobile(false)}>Máy tính</button>
            <button aria-pressed={mobile} onClick={() => setMobile(true)}>Điện thoại</button>
          </div>
          <div className={`livo-season-preview livo-system-preview ${mobile ? 'is-mobile' : ''}`} data-preview-season={preview} data-preview-strength={draft.strength ?? 'soft'}>
            <div><strong>HATI<span>LIVING</span></strong><small>3NF</small><p>Xem trước giao diện…</p></div>
          </div>
        </section>
      </div>
    </main>
  );
}

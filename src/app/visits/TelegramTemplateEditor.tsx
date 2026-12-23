'use client';

import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api-client';

type TemplateField = {
  key: string;
  label: string;
  description: string;
  default_value: string;
  placeholders: string[];
};

type TemplatesResponse = {
  templates: Record<string, string>;
  defaults: Record<string, string>;
  fields: TemplateField[];
};

const SAMPLE_VARS: Record<string, string> = {
  visit_code: 'LD-00000018',
  room: 'HT-000024 - Studio Ban Công Q.Bình Thạnh',
  area: '25 D2, Phường 25, Bình Thạnh',
  scheduled_at: '24/12/2026 14:30',
  customer_name: 'Nguyễn Văn Khách',
  customer_phone: '0909123456',
  actor_role: 'CTV',
  actor_name: 'Trần Minh CTV',
  actor_code: 'CTV-0012',
  note: 'Khách ưu tiên tầng cao có nắng',
  action_hint: "👉 Saler bấm 'Nhận dẫn khách' trên thông báo web hoặc thả ❤️ vào tin nhắn này để nhận ticket.",
  saler_name: 'Lê Hoàng Saler',
  saler_code: 'SL-0005',
  channel_label: 'qua ❤️ Telegram',
  message: 'Ticket LD-00000018 vừa được Lê Hoàng Saler nhận dẫn trước đó.',
  deposit_code: 'DC-202612-0008',
  deposit_amount: '5.500.000 đ',
  rent_price: '5.500.000 đ',
};

function renderPreview(tpl: string): string {
  return tpl
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map(line => {
      let hadToken = false;
      let hadNonBlank = false;
      const out = line.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_, k: string) => {
        hadToken = true;
        const val = SAMPLE_VARS[k] ?? '';
        if (val.trim()) hadNonBlank = true;
        return val;
      }).trim();
      if (hadToken && !hadNonBlank) return '';
      return out;
    })
    .filter(Boolean)
    .join('\n');
}

export function TelegramTemplateEditor({ defaultOpen = false }: { defaultOpen?: boolean }) {
  const [fields, setFields] = useState<TemplateField[]>([]);
  const [values, setValues] = useState<Record<string, string>>({});
  const [defaults, setDefaults] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [previewKey, setPreviewKey] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiFetch<TemplatesResponse>('/api/v1/telegram/templates');
      setFields(Array.isArray(res?.fields) ? res.fields : []);
      setValues(res?.templates ?? {});
      setDefaults(res?.defaults ?? {});
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không tải được cấu hình tin nhắn Telegram.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function insertPlaceholder(fieldKey: string, token: string) {
    setValues(prev => {
      const cur = prev[fieldKey] ?? '';
      const sep = cur.length > 0 && !cur.endsWith(' ') && !cur.endsWith('\n') ? ' ' : '';
      return { ...prev, [fieldKey]: `${cur}${sep}{{${token}}}` };
    });
  }

  async function saveAll() {
    if (saving) return;
    setSaving(true);
    setStatus('');
    setError('');
    try {
      const res = await apiFetch<TemplatesResponse>('/api/v1/telegram/templates', {
        method: 'PUT',
        body: JSON.stringify(values),
      });
      setValues(res?.templates ?? values);
      setDefaults(res?.defaults ?? defaults);
      setStatus('Đã lưu mẫu tin nhắn Bot Telegram!');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không lưu được mẫu tin nhắn.');
    } finally {
      setSaving(false);
    }
  }

  async function resetAll() {
    if (saving || !confirm('Khôi phục toàn bộ 5 mẫu tin nhắn Telegram về mặc định?')) return;
    setValues({ ...defaults });
    setSaving(true);
    setStatus('');
    setError('');
    try {
      const res = await apiFetch<TemplatesResponse>('/api/v1/telegram/templates', {
        method: 'PUT',
        body: JSON.stringify({}),
      });
      setValues(res?.templates ?? defaults);
      setStatus('Đã khôi phục toàn bộ mẫu tin nhắn về mặc định.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không khôi phục được mẫu mặc định.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <details open={defaultOpen} style={{ marginTop: defaultOpen ? 0 : 14, borderTop: defaultOpen ? 0 : '1px solid #e2e8f0', paddingTop: defaultOpen ? 0 : 12 }}>
      <summary style={{ cursor: 'pointer', fontWeight: 700 }}>Mẫu tin nhắn Bot Telegram (5 mẫu · Tùy chỉnh nội dung)</summary>
      {loading ? (
        <p style={{ marginTop: 8, fontSize: 13, color: '#64748b' }}>Đang tải mẫu tin nhắn…</p>
      ) : (
        <div style={{ display: 'grid', gap: 14, marginTop: 10 }}>
          <p style={{ margin: 0, fontSize: 13, color: '#475569' }}>
            Bấm vào các biến <code>{'{{...}}'}</code> để chèn nhanh. Các dòng có biến bị trống (ví dụ không có ghi chú) sẽ tự động ẩn khi gửi.
          </p>
          {fields.map(f => {
            const cur = values[f.key] ?? f.default_value;
            const isDefault = cur.trim() === (defaults[f.key] ?? f.default_value).trim();
            return (
              <div key={f.key} style={{ border: '1px solid #e2e8f0', borderRadius: 12, padding: 12, background: '#f8fafc' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <strong style={{ fontSize: 14 }}>{f.label}</strong>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      onClick={() => setPreviewKey(k => (k === f.key ? null : f.key))}
                      style={{ minHeight: 30, padding: '4px 10px', fontSize: 12, borderRadius: 8 }}
                    >
                      {previewKey === f.key ? 'Ẩn xem trước' : 'Xem trước'}
                    </button>
                    {!isDefault && (
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => setValues(prev => ({ ...prev, [f.key]: defaults[f.key] ?? f.default_value }))}
                        style={{ minHeight: 30, padding: '4px 10px', fontSize: 12, borderRadius: 8 }}
                      >
                        Mặc định
                      </button>
                    )}
                  </div>
                </div>
                <p style={{ margin: '4px 0 8px', fontSize: 12.5, color: '#64748b' }}>{f.description}</p>
                <textarea
                  rows={f.key === 'visit_ticket' ? 7 : 3}
                  maxLength={2000}
                  value={cur}
                  onChange={e => setValues(prev => ({ ...prev, [f.key]: e.target.value }))}
                  style={{ fontFamily: 'ui-monospace, Consolas, monospace', fontSize: 13 }}
                />
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
                  {f.placeholders.map(ph => (
                    <button
                      key={ph}
                      type="button"
                      disabled={saving}
                      onClick={() => insertPlaceholder(f.key, ph)}
                      title={`Chèn {{${ph}}}`}
                      style={{
                        minHeight: 26,
                        padding: '2px 8px',
                        fontSize: 11.5,
                        borderRadius: 999,
                        background: '#fff',
                        color: '#1e293b',
                        border: '1px solid #cbd5e1',
                      }}
                    >
                      + {`{{${ph}}}`}
                    </button>
                  ))}
                </div>
                {previewKey === f.key && (
                  <pre
                    style={{
                      margin: '8px 0 0',
                      padding: 10,
                      borderRadius: 8,
                      background: '#142033',
                      color: '#f8fafc',
                      fontSize: 12.5,
                      whiteSpace: 'pre-wrap',
                      fontFamily: 'inherit',
                    }}
                  >
                    {renderPreview(cur)}
                  </pre>
                )}
              </div>
            );
          })}

          {status && <p role="status" style={{ margin: 0, color: '#15803d', fontWeight: 700 }}>{status}</p>}
          {error && <p role="alert" style={{ margin: 0, color: '#b91c1c', fontWeight: 700 }}>{error}</p>}

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" disabled={saving} onClick={() => void saveAll()}>
              {saving ? 'Đang lưu…' : 'Lưu mẫu tin nhắn Bot'}
            </button>
            <button type="button" disabled={saving} onClick={() => void resetAll()}>
              Đặt lại tất cả về mặc định
            </button>
          </div>
        </div>
      )}
    </details>
  );
}

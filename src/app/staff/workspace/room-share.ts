import { effectiveRoomPrice } from '../../../components/hati-room/similar-room-ranking';
import { kind, money, type Room } from './room-data';
import { parseRoomFees } from '@/lib/hati-room-fees';

export function publicRoomText(r: Room) {
  const { fees, remainingDescription } = parseRoomFees(r.description);
  return [
    `🔖 Mã phòng: ${r.room_code?.trim() || 'Chưa có mã hiển thị'}`,
    r.room_name?.trim() ? `🏠 Tên phòng: ${r.room_name.trim()}` : '',
    effectiveRoomPrice(r) > 0 ? `💰 Giá thuê: ${money(effectiveRoomPrice(r))}/tháng` : '',
    effectiveRoomPrice(r) > 0 && effectiveRoomPrice(r) < Number(r.price)
      ? `Giá cũ: ${money(r.price)} — Giảm ${money(Number(r.price) - effectiveRoomPrice(r))}/tháng`
      : '',
    r.address?.trim() ? `📍 Địa chỉ: ${r.address.trim()}` : '',
    r.area != null && Number.isFinite(r.area) ? `📐 Diện tích: ${r.area.toLocaleString('vi-VN')} m²` : '',
    r.design?.trim() ? `🛋️ Thiết kế: ${kind(r.design)}` : '',
    r.move_in_time?.trim() ? `📅 Vào ở: ${r.move_in_time.trim()}` : '',
    fees.length ? `Chi phí dịch vụ:\n${fees.map(f => f.label + ': ' + f.value).join('\n')}` : '',
    remainingDescription.trim() ? `📝 Mô tả: ${remainingDescription.trim()}` : '',
  ].filter(Boolean).join('\n');
}

const esc = (s: string) => s.replace(/[&<>"']/g, x => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[x] || x));

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    let finished = false;
    const end = (err?: Error) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      img.onload = null;
      img.onerror = null;
      if (err) reject(err);
      else resolve(img);
    };
    const timer = window.setTimeout(() => end(Error('Image timeout')), 8000);
    img.crossOrigin = 'anonymous';
    img.onload = () => end();
    img.onerror = () => end(Error('Image unavailable'));
    img.src = url;
  });
}

function png(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => canvas.toBlob(b => (b ? resolve(b) : reject(Error('PNG unavailable'))), 'image/png'));
}

export type PreparedRoom = { image: Blob | null; html: Blob; loaded: number; total: number };

export async function prepareRoom(r: Room, text: string): Promise<PreparedRoom> {
  const urls = (r.images ?? []).slice(0, 10);
  const imgs = (await Promise.all(urls.map(url => (url ? loadImage(url).catch(() => null) : Promise.resolve(null))))).filter(
    (img): img is HTMLImageElement => img !== null
  );
  const textHtml = '<div style="white-space:pre-wrap">' + esc(text).replace(/\n/g, '<br>') + '</div>';
  if (!imgs.length) return { image: null, html: new Blob([textHtml], { type: 'text/html' }), loaded: 0, total: urls.length };
  const canvas = document.createElement('canvas');
  const width = 1080, pad = 32, gap = 18, tile = (width - pad * 2 - gap) / 2, height = 330;
  const lines: string[] = [];
  const measure = canvas.getContext('2d');
  if (!measure) throw Error('Canvas unavailable');
  measure.font = '27px Arial';
  for (const paragraph of text.split('\n')) {
    let line = '';
    for (const ch of paragraph) {
      if (line && measure.measureText(line + ch).width > width - pad * 2) {
        lines.push(line);
        line = ch;
      } else line += ch;
    }
    lines.push(line);
  }
  const visible = lines.slice(0, 18);
  if (lines.length > 18) visible.push('… Nội dung đầy đủ có trong văn bản sao chép.');
  const header = 94 + visible.length * 37 + pad;
  canvas.width = width;
  canvas.height = header + Math.ceil(imgs.length / 2) * (height + gap) + pad;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw Error('Canvas unavailable');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#0B2249';
  ctx.fillRect(0, 0, width, 75);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 36px Arial';
  ctx.fillText('HATI LIVING', pad, 49);
  ctx.font = '27px Arial';
  ctx.fillStyle = '#0B2249';
  visible.forEach((l, i) => ctx.fillText(l, pad, 110 + i * 37));
  const htmlImages: string[] = [];
  for (let i = 0; i < imgs.length; i++) {
    const img = imgs[i];
    const x = pad + (i % 2) * (tile + gap), y = header + Math.floor(i / 2) * (height + gap);
    const ratio = Math.min(tile / img.naturalWidth, height / img.naturalHeight);
    const w = img.naturalWidth * ratio, h = img.naturalHeight * ratio;
    ctx.fillStyle = '#f1f3f6';
    ctx.fillRect(x, y, tile, height);
    ctx.drawImage(img, x + (tile - w) / 2, y + (height - h) / 2, w, h);
    const c = document.createElement('canvas');
    const scale = Math.min(1, 900 / Math.max(img.naturalWidth, img.naturalHeight));
    c.width = Math.max(1, Math.round(img.naturalWidth * scale));
    c.height = Math.max(1, Math.round(img.naturalHeight * scale));
    c.getContext('2d')?.drawImage(img, 0, 0, c.width, c.height);
    htmlImages.push(`<img src="${c.toDataURL('image/jpeg', 0.82)}" alt="Ảnh phòng ${i + 1}" style="max-width:100%;height:auto"><br>`);
  }
  return { image: await png(canvas), html: new Blob([textHtml, ...htmlImages], { type: 'text/html' }), loaded: imgs.length, total: urls.length };
}

export function downloadRoomImage(image: Blob) {
  const url = URL.createObjectURL(image);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'HATI-phong.png';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

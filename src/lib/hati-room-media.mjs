// Room photo & video management: rules shared by HatiMediaManager, BulkPost, Spring Boot RoomMediaService and unit tests.

export const MAX_ROOM_IMAGES = 10; // submit_room and hati_room_media refuse more
export const MAX_MEDIA_BYTES = 50 * 1024 * 1024; // limit of the room-media bucket
/** Accepted files, by folder in the bucket. The MIME types are the ones the bucket allows. */
export const MEDIA_TYPES = {
  images: { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' },
  video: { 'video/mp4': 'mp4', 'video/webm': 'webm' },
};
export const mediaAccept = (kind) => Object.keys(MEDIA_TYPES[kind]).join(',');

/** Why a picked file cannot be used ('' when it can). */
export function fileProblem(file, kind) {
  if (!MEDIA_TYPES[kind][file.type]) return kind === 'images' ? 'Ảnh phải là JPG, PNG hoặc WEBP.' : 'Video phải là MP4 hoặc WEBM.';
  if (!file.size) return 'Tệp trống, không có nội dung.';
  if (file.size > MAX_MEDIA_BYTES) return 'Mỗi tệp tối đa 50 MB.';
  return '';
}

/** Where a new file of this room goes: hati_room_media accepts new files from the room's own folder only. */
export function newMediaPath(roomId, kind, type, random = globalThis.crypto) {
  const ext = MEDIA_TYPES[kind][type];
  if (!ext) throw new Error('unsupported media type');
  const hex = Array.from(random.getRandomValues(new Uint8Array(16)), (n) => n.toString(16).padStart(2, '0')).join('');
  return `${String(roomId).toLowerCase()}/${kind}/${hex}.${ext}`;
}

export const sameList = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);

/** The list with the item at `from` moved to `to`. Out-of-range positions return the list as it was. */
export function moveItem(list, from, to) {
  if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return [...list];
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}
/** The chosen photo first (the cover), the others in their order. */
export const toCover = (list, ref) => moveItem(list, list.indexOf(ref), 0);
export const replaceRef = (list, ref, next) => list.map((v) => (v === ref ? next : v));
export const withoutRefs = (list, refs) => list.filter((v) => !refs.includes(v));

const MESSAGES = {
  denied: 'Phiên đăng nhập đã hết hạn hoặc tài khoản không có quyền sửa ảnh. Hãy tải lại trang.',
  not_found: 'Không tìm thấy phòng hoặc phòng đã bị xóa. Hãy tải lại trang.',
  not_uploaded: 'Tệp mới chưa có trong kho ảnh nên ảnh cũ được giữ nguyên. Hãy thử lại.',
  missing_file: 'Không khôi phục được: có ảnh cũ không còn trong kho.',
  too_many: `Mỗi phòng tối đa ${MAX_ROOM_IMAGES} ảnh.`,
  invalid: 'Dữ liệu ảnh không hợp lệ. Hãy tải lại trang rồi thử lại.',
};
export const MEDIA_OFFLINE = 'Mất kết nối nên chưa lưu được. Ảnh của phòng được giữ nguyên.';
/** Message for an error of the hati_room_media RPC. `status` 0 means the request never got an answer. */
export function mediaError(error, status) {
  if (status === 0) return MEDIA_OFFLINE;
  const text = String(error?.message ?? error ?? '');
  if (MESSAGES[text]) return MESSAGES[text];
  if (error?.code === '42501' || status === 401 || status === 403) return MESSAGES.denied;
  if (error?.code === 'PGRST202') return 'Chức năng quản lý ảnh chưa sẵn sàng trên máy chủ. Hãy báo quản trị.';
  return 'Chưa lưu được thay đổi. Ảnh của phòng được giữ nguyên, hãy thử lại.';
}

/**
 * Cell each item is drawn in while the item `from` is held over cell `to` (the list itself changes on drop only).
 * Returns the index of the cell item `i` moves to.
 */
export function shiftedCell(i, from, to) {
  if (i === from) return to;
  if (from < to && i > from && i <= to) return i - 1;
  if (from > to && i >= to && i < from) return i + 1;
  return i;
}
/** Index of the cell whose centre is nearest to the point. `cells` are {x, y, w, h} in the same coordinates. */
export function nearestCell(cells, x, y) {
  let best = -1, distance = Infinity;
  cells.forEach((c, i) => {
    const d = (c.x + c.w / 2 - x) ** 2 + (c.y + c.h / 2 - y) ** 2;
    if (d < distance) { distance = d; best = i; }
  });
  return best;
}

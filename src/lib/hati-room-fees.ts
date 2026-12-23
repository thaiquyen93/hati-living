// Preserve the entered price and units; never infer missing amounts.
export type RoomFee = { label: string; value: string };
export function parseRoomFees(description: string | null | undefined): { fees: RoomFee[]; remainingDescription: string } {
  const fees: RoomFee[] = [];
  const remaining: string[] = [];
  const seen = new Set<string>();
  const rules: Array<[string, RegExp]> = [
    ['Điện', /^(?:tiền\s+)?(?:điện|dien)\s*[:=\-–]?\s*(?=\d|free\b|miễn phí(?=\s|$|[.,;])|mien phi\b)(.+)$/iu],
    ['Nước', /^(?:tiền\s+)?(?:nước|nuoc)\s*[:=\-–]?\s*(?=\d|free\b|miễn phí(?=\s|$|[.,;])|mien phi\b)(.+)$/iu],
    ['Phí dịch vụ', /^(?:phí\s*(?:dịch\s*vụ|dv)|phi\s*(?:dich\s*vu|dv)|dịch\s*vụ|dich\s*vu)\s*[:=\-–]?\s*(?=\d|free\b|miễn phí(?=\s|$|[.,;])|mien phi\b)(.+)$/iu],
    ['Phí gửi xe', /^(?:phí\s*(?:gửi\s*xe|giữ\s*xe|xe)|phi\s*(?:gui\s*xe|giu\s*xe|xe)|gửi\s*xe|giữ\s*xe|gui\s*xe|giu\s*xe|parking)\s*[:=\-–]?\s*(?=\d|free\b|miễn phí(?=\s|$|[.,;])|mien phi\b)(.+)$/iu],
  ];
  const normalizeValue = (s: string) => s.trim().replace(/[\s,;]+$/, '');
  function add(label: string, value: string) {
    const key = label + '\u0000' + value.toLocaleLowerCase('vi-VN');
    if (!seen.has(key)) { seen.add(key); fees.push({ label, value }); }
  }
  for (const line of (description ?? '').normalize('NFC').split(/\r?\n/)) {
    const raw = line.trim();
    // Split only at delimiters followed by another known fee label; keep decimal commas.
    const segments = raw.split(/[,;]\s*(?=(?:tiền\s+)?(?:điện|dien|nước|nuoc|phí\s*(?:dv|dịch\s*vụ|xe|gửi\s*xe|giữ\s*xe)|phi\s*(?:dv|dich\s*vu|xe|gui\s*xe|giu\s*xe)|dịch\s*vụ|gửi\s*xe|giữ\s*xe|parking|free\s+\d+\s*xe|miễn\s+phí\s+\d+\s*xe|mien\s+phi\s+\d+\s*xe)(?:\s|[:=.]|$))/iu);
    for (const segment of segments) {
      const part = normalizeValue(segment.trim().replace(/^[-•*]\s*/, ''));
      if (!part) continue;
      const free = part.match(/^(?:free|miễn\s+phí|mien\s+phi)\s+(\d+)\s*xe\.?$/iu);
      if (free) { add('Phí gửi xe', `Miễn phí ${free[1]} xe`); continue; }
      const matched = rules.find(([, rule]) => rule.test(part));
      if (!matched) { remaining.push(segment.trim()); continue; }
      const value = normalizeValue(part.match(matched[1])?.[1] ?? '');
      if (!value || /https?:|www\.|@|(?:\d[\s().+-]*){8,}/i.test(value) || !/^(?:\d[\d.,]*(?:\s*(?:k|tr|triệu|nghìn|ngàn|đ|vnd|vnđ))?(?:\s*\/\s*(?:ng|người|nguoi|p|phòng|phong|xe|tháng|thang|kwh|kw|m3|m³|khối|khoi|số|so))?|(?:free|miễn\s+phí|mien\s+phi)(?:\s+\d+\s*xe)?)\s*\.?$/iu.test(value)) { remaining.push(segment.trim()); continue; }
      add(matched[0], value);
    }
  }
  return { fees, remainingDescription: remaining.join('\n') };
}

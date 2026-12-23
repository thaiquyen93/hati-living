import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import {
  PARTNER_PAGE_SIZE, activePartnerFilters, isPartnerObjectPath, millions, parsePartnerFilters, partnerCatalogArgs,
  partnerPrices, partnerQuery, partnerShareText, vnd,
} from '../src/lib/hati-partner.mjs';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const V1_SQL = read('backend/src/main/resources/db/migration/V1__hati_3nf_schema.sql');
const ROOM_SERVICE = read('backend/src/main/java/com/hatiliving/backend/service/RoomService.java');
const MEDIA_SERVICE = read('backend/src/main/java/com/hatiliving/backend/service/RoomMediaService.java');

test('parsePartnerFilters keeps valid values and drops the rest', () => {
  const f = parsePartnerFilters({
    q: '  studio  ', district: 'Tân Bình', design: 'Studio', min: '4', max: '8.5', area: '25', sort: 'price_asc',
    immediate: '1', discountOnly: '1', view: 'list', page: '3',
  });
  assert.deepEqual(f, {
    q: 'studio', district: 'Tân Bình', design: 'Studio', min: '4', max: '8.5', area: '25', sort: 'price_asc',
    immediate: true, discountOnly: true, view: 'list', page: 3,
  });
  const bad = parsePartnerFilters({ q: 'x'.repeat(200), min: '-1', max: 'abc', area: '2000000', sort: 'drop table', page: '99999', view: 'big' });
  assert.equal(bad.q.length, 80);
  assert.equal(bad.min, '');
  assert.equal(bad.max, '');
  assert.equal(bad.area, '');
  assert.equal(bad.sort, 'newest');
  assert.equal(bad.page, 4001);
  assert.equal(bad.view, 'grid');
  assert.equal(parsePartnerFilters({ page: '0' }).page, 1);
  assert.equal(parsePartnerFilters(null).page, 1);
  assert.equal(parsePartnerFilters({ q: ['a', 'b'] }).q, 'a');
  const swapped = parsePartnerFilters({ min: '9', max: '3' });
  assert.equal(swapped.min, '');
  assert.equal(swapped.max, '');
});

test('partnerCatalogArgs converts millions → đồng and uses 25 per page', () => {
  const args = partnerCatalogArgs(parsePartnerFilters({ min: '4.5', max: '8', area: '20', page: '2', sort: 'area_desc' }));
  assert.deepEqual(args, {
    p_query: '', p_design: '', p_district: '', p_min: 4500000, p_max: 8000000, p_area: 20, p_immediate: false,
    p_sort: 'area_desc', p_offset: PARTNER_PAGE_SIZE, p_discount_only: false,
  });
  const none = partnerCatalogArgs(parsePartnerFilters({}));
  assert.equal(none.p_min, null);
  assert.equal(none.p_offset, 0);
});

test('partnerQuery builds short links and resets the page unless asked', () => {
  const f = parsePartnerFilters({ q: 'gác', district: 'Quận 3', sort: 'price_desc', page: '4', view: 'list' });
  assert.equal(partnerQuery(parsePartnerFilters({})), '/partner');
  const link = new URL('https://x' + partnerQuery(f, { immediate: true }));
  assert.equal(link.searchParams.get('q'), 'gác');
  assert.equal(link.searchParams.get('district'), 'Quận 3');
  assert.equal(link.searchParams.get('immediate'), '1');
  assert.equal(link.searchParams.get('view'), 'list');
  assert.equal(link.searchParams.get('page'), null);
  assert.equal(new URL('https://x' + partnerQuery(f, { page: 5 })).searchParams.get('page'), '5');
  assert.equal(new URL('https://x' + partnerQuery(f, { sort: 'newest' })).searchParams.get('sort'), null);
});

test('activePartnerFilters counts what the filter sheet sets', () => {
  assert.equal(activePartnerFilters(parsePartnerFilters({})), 0);
  assert.equal(activePartnerFilters(parsePartnerFilters({ q: 'x', district: 'Q1' })), 0);
  assert.equal(activePartnerFilters(parsePartnerFilters({ design: 'Studio', min: '3', max: '5', immediate: '1', sort: 'price_asc' })), 4);
});

test('partnerPrices: a discount counts only when it is lower than the listed price', () => {
  assert.deepEqual(partnerPrices({ price: 6000000, discount_price: 5400000 }),
    { base: 6000000, effective: 5400000, discounted: true, saving: 600000, percent: 10 });
  assert.equal(partnerPrices({ price: 6000000, discount_price: 6000000 }).discounted, false);
  assert.equal(partnerPrices({ price: 6000000, discount_price: 0 }).effective, 6000000);
  assert.equal(partnerPrices({ price: '5000000', discount_price: null }).effective, 5000000);
  assert.equal(vnd(5400000), (5400000).toLocaleString('vi-VN') + ' đ');
  assert.equal(vnd('x'), '—');
  assert.equal(millions(0), 'Liên hệ');
  assert.match(millions(6500000), /^6,5 triệu$/);
});

test('partnerShareText carries public fields only: no links, no commission, no internal notes', () => {
  const text = partnerShareText({
    room_name: 'Studio ban công https://evil.example/x', room_code: 'HTBT00020', district: 'Bình Thạnh', area: 28,
    design: 'Studio', move_in_time: 'Ở ngay', price: 7000000, discount_price: 6500000,
    commission_amount: 999, owner_phone: '0900000000', internal_note: 'chủ nhà khó tính',
  });
  assert.match(text, /HTBT00020/);
  assert.match(text, /Bình Thạnh/);
  assert.match(text, /28 m²/);
  assert.match(text, /Giá niêm yết/);
  assert.doesNotMatch(text, /https?:/);
  assert.doesNotMatch(text, /999|0900000000|khó tính|hoa hồng/i);
});

test('isPartnerObjectPath accepts room-media object paths only', () => {
  assert.ok(isPartnerObjectPath('3f1c2d4e-0000-4000-a000-000000000001/images/9a8b7c6d.jpg'));
  assert.ok(isPartnerObjectPath('rooms/abc/video.mp4'));
  for (const bad of ['', '/abs/path.jpg', 'a/../b.jpg', 'a/./b.jpg', 'https://x.supabase.co/storage/v1/object/public/room-media/a.jpg',
    'a.jpg?token=1', 'a b.jpg', 'x'.repeat(301), null, 42]) assert.equal(isPartnerObjectPath(bad), false, String(bad));
});

test('3NF Spring Boot CTV isolation: hides private_details, real_address, and unapproved rooms', () => {
  assert.match(V1_SQL, /create table hati\.room_media/);
  assert.match(V1_SQL, /must_change_password boolean not null default false/);
  assert.match(ROOM_SERVICE, /isCtv = actor\.isCtv\(\)/);
  assert.match(ROOM_SERVICE, /if \(canSeeSensitive\)\s*\{\s*m\.put\("real_address"/);
  assert.match(ROOM_SERVICE, /if \(actor\.isAdmin\(\) && priv != null\)/);
  assert.match(MEDIA_SERVICE, /actor\.isCtv\(\)/);
});

test('CTV pages call authenticated BFF endpoints only and never render owner commission', () => {
  const dir = 'src/app/partner/';
  const files = [...readdirSync(new URL('../' + dir, import.meta.url)).filter(f => /\.(tsx?|mjs)$/.test(f)).map(f => dir + f),
    dir + 'rooms/[id]/page.tsx', 'src/lib/hati-partner.mjs'];
  for (const f of files) {
    const src = read(f);
    assert.doesNotMatch(src, /SERVICE_ROLE|service_role|createAdminClient|getPublicUrl|supabase/, f);
    assert.doesNotMatch(src, /commission_(rate|amount|percent|type)|room_private_details|owner_phone/, f);
  }
  assert.match(read(dir + 'page.tsx'), /serverApiFetch<ApiRoom\[\]>\("\/api\/v1\/rooms"\)/);
  assert.match(read(dir + 'partner-report.tsx'), /\/visits\?room=\$\{encodeURIComponent\(roomId\)\}/);
  assert.match(read(dir + 'page.tsx'), /href="\/partner\/finance"/, 'finance entry stays on the CTV home');
});

test('room card and room detail show no commission line; the policy stays in Tài chính CTV', () => {
  for (const f of ['src/app/partner/partner-room-card.tsx', 'src/app/partner/rooms/[id]/page.tsx']) {
    assert.doesNotMatch(readFileSync(f, 'utf8'), /hoa hồng|COMMISSION/i, f);
  }
  assert.match(readFileSync('src/app/partner/page.tsx', 'utf8'), /PARTNER_COMMISSION_LONG/);
});

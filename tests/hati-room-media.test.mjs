// Quản lý ảnh và video phòng: list rules, file checks, messages, and Spring Boot media enforcement.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import {
  MAX_ROOM_IMAGES, MEDIA_OFFLINE, MEDIA_TYPES, fileProblem, mediaAccept, mediaError, moveItem, nearestCell, newMediaPath,
  replaceRef, sameList, shiftedCell, toCover, withoutRefs,
} from '../src/lib/hati-room-media.mjs';
import { roomImageRefs, isRoomMediaRef } from '../src/lib/livo-room-media.ts';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const SCHEMA_SQL = read('backend/src/main/resources/db/migration/V1__hati_3nf_schema.sql');
const MEDIA_SERVICE = read('backend/src/main/java/com/hatiliving/backend/service/RoomMediaService.java');
const BASE = 'http://127.0.0.1:3000';
const ROOM = '7ef45f5d-b929-4d57-b831-f65aff17b40e';

test('list changes keep every other photo and its order', () => {
  const list = ['a', 'b', 'c', 'd'];
  assert.deepEqual(toCover(list, 'c'), ['c', 'a', 'b', 'd']);
  assert.deepEqual(toCover(list, 'x'), list, 'an unknown photo changes nothing');
  assert.deepEqual(replaceRef(list, 'b', 'n'), ['a', 'n', 'c', 'd']);
  assert.deepEqual(withoutRefs(list, ['a', 'd']), ['b', 'c']);
  assert.deepEqual(moveItem(list, 0, 2), ['b', 'c', 'a', 'd']);
  assert.deepEqual(moveItem(list, 3, 1), ['a', 'd', 'b', 'c']);
  for (const [from, to] of [[0, 0], [-1, 2], [0, 4], [9, 0]]) assert.deepEqual(moveItem(list, from, to), list);
  assert.deepEqual(list, ['a', 'b', 'c', 'd'], 'the given list is never modified');
  assert.ok(sameList(['a'], ['a']) && !sameList(['a'], ['b']) && !sameList(['a'], ['a', 'b']));
});

test('what is drawn while dragging is the order saved on drop', () => {
  const list = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
  for (let from = 0; from < list.length; from++) for (let to = 0; to < list.length; to++) {
    const drawn = [];
    list.forEach((v, i) => { drawn[shiftedCell(i, from, to)] = v; });
    assert.deepEqual(drawn, moveItem(list, from, to), `${from} → ${to}`);
  }
  const cells = [0, 1, 2, 3].map(i => ({ x: (i % 2) * 100, y: Math.floor(i / 2) * 80, w: 90, h: 70 }));
  assert.equal(nearestCell(cells, 45, 35), 0);
  assert.equal(nearestCell(cells, 140, 120), 3);
  assert.equal(nearestCell(cells, -500, 900), 2);
  assert.equal(nearestCell([], 0, 0), -1);
});

test('only usable files are accepted', () => {
  assert.equal(fileProblem({ type: 'image/webp', size: 1 }, 'images'), '');
  assert.equal(fileProblem({ type: 'video/mp4', size: 50 * 1024 * 1024 }, 'video'), '');
  assert.match(fileProblem({ type: 'image/gif', size: 9 }, 'images'), /JPG, PNG hoặc WEBP/);
  assert.match(fileProblem({ type: 'video/mp4', size: 9 }, 'images'), /JPG, PNG hoặc WEBP/);
  assert.match(fileProblem({ type: 'image/png', size: 9 }, 'video'), /MP4 hoặc WEBM/);
  assert.match(fileProblem({ type: 'image/png', size: 0 }, 'images'), /trống/);
  assert.match(fileProblem({ type: 'image/png', size: 50 * 1024 * 1024 + 1 }, 'images'), /50 MB/);
  assert.equal(mediaAccept('images'), 'image/jpeg,image/png,image/webp');
});

test('new files get an unguessable name and strict MIME validation in 3NF schema & Spring Boot', () => {
  assert.match(SCHEMA_SQL, /create table hati\.room_media/);
  assert.match(SCHEMA_SQL, /'image\/jpeg','image\/png','image\/webp','video\/mp4','video\/webm'/);
  assert.match(MEDIA_SERVICE, /image\/jpeg.*image\/png.*image\/webp/);
  assert.match(MEDIA_SERVICE, /video\/mp4.*video\/webm/);
  for (const kind of ['images', 'video']) for (const [type, ext] of Object.entries(MEDIA_TYPES[kind])) {
    const path = newMediaPath(ROOM.toUpperCase(), kind, type);
    assert.match(path, new RegExp(`^${ROOM}/${kind}/[0-9a-f]{32}\\.${ext}$`));
    assert.notEqual(path, newMediaPath(ROOM, kind, type));
    assert.ok(isRoomMediaRef(path, BASE), 'every screen can show it');
  }
  assert.throws(() => newMediaPath(ROOM, 'images', 'image/gif'));
});

test('one list of photos: API media endpoints and valid paths count, anything else does not', () => {
  const ten = Array.from({ length: 10 }, (_, i) => `/api/v1/media/files/${ROOM.slice(0, 35)}${i}`);
  assert.equal(roomImageRefs(ten, BASE).length, 10);
  const rel = `${ROOM}/images/cu.jpg`;
  assert.deepEqual(
    roomImageRefs([ten[1], rel, ten[0], ten[1], '', null, 7, '../x.jpg', '/x.jpg', 'a b.jpg'], BASE),
    [ten[1], rel, ten[0]]
  );
  assert.deepEqual(roomImageRefs(null, BASE), []);
  for (const badBase of ['https://127.0.0.1.evil.test', 'https://localhost.evil', '', 'x']) {
    assert.equal(roomImageRefs([rel], badBase).length, 0, badBase);
  }
});

test('the same limit everywhere', () => {
  assert.match(MEDIA_SERVICE, new RegExp(`>= ${MAX_ROOM_IMAGES}`));
  assert.match(read('src/app/rooms/new/BulkPost.tsx'), /MAX_PHOTOS = MAX_ROOM_IMAGES/);
});

test('mediaError translates server codes and lost network requests accurately', () => {
  const fallback = mediaError({ message: 'something else' }, 400);
  for (const code of ['denied', 'invalid', 'not_found', 'not_uploaded', 'missing_file', 'too_many']) {
    const text = mediaError({ message: code }, 400);
    assert.ok(text && text !== fallback, code);
  }
  assert.equal(mediaError({ message: 'TypeError: Failed to fetch' }, 0), MEDIA_OFFLINE);
  assert.equal(mediaError({ code: '42501', message: 'permission denied' }, 403), mediaError({ message: 'denied' }));
});

test('HatiMediaManager uploads and deletes strictly through Spring Boot /api/v1/media endpoints', () => {
  const files = readdirSync(new URL('../src', import.meta.url), { recursive: true }).map(String).filter(f => /\.tsx?$/.test(f) && !f.endsWith('livo-room-media.ts'));
  for (const f of files) assert.doesNotMatch(read(`src/${f}`), /images\b[^;\n]{0,60}\.(?:filter|find)\([^;\n]{0,80}(?:https\?|validMedia|roomMediaObjectPath)/, f);
  const manager = read('src/components/hati-room/HatiMediaManager.tsx');
  assert.match(manager, /\/api\/v1\/media\/rooms\//);
  assert.match(manager, /\/api\/v1\/media\/files\//);
  assert.doesNotMatch(manager, /supabase/, 'no direct storage writes from frontend');
});

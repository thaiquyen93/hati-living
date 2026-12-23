"use client";

import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent, type PointerEvent } from "react";
import { moveItem, nearestCell, shiftedCell, type Cell } from "@/lib/hati-room-media.mjs";

type Press = { id: number; index: number; x: number; y: number; hold: boolean; timer: number };
type Held = { from: number; to: number; dx: number; dy: number; cells: Cell[] };
const HOLD_MS = 220;

/**
 * Drag-and-drop order for a grid of equal tiles (`[data-tile]`, handles `[data-handle]`), without a library:
 *   mouse   drag any tile · touch  drag the handle at once, or hold a tile and drag · keyboard  arrows on the handle.
 * The list stays as it is while dragging (tiles only move with CSS transforms, so the browser keeps the touch) and
 * `onOrder` receives the new order once, on drop.
 */
export function useDragOrder<T>(items: readonly T[], enabled: boolean, onOrder: (next: T[], from: number, to: number) => void) {
  const grid = useRef<HTMLUListElement>(null);
  const press = useRef<Press | null>(null);
  const live = useRef<Held | null>(null);
  const dropped = useRef(false);
  const [held, setHeld] = useState<Held | null>(null);
  const put = (next: Held | null) => { live.current = next; setHeld(next); };

  // React listens to touchmove passively: the page would scroll under a held tile.
  useEffect(() => {
    const el = grid.current;
    if (!el) return;
    const block = (e: TouchEvent) => { if (live.current && e.cancelable) e.preventDefault(); };
    el.addEventListener("touchmove", block, { passive: false });
    return () => el.removeEventListener("touchmove", block);
  }, []);

  function clear() { window.clearTimeout(press.current?.timer); press.current = null; put(null); }
  function begin() {
    const p = press.current, el = grid.current;
    if (!p || !el) return;
    const box = el.getBoundingClientRect();
    const cells = Array.from(el.querySelectorAll<HTMLElement>("[data-tile]"), tile => {
      const r = tile.getBoundingClientRect();
      return { x: r.left - box.left, y: r.top - box.top, w: r.width, h: r.height };
    });
    if (cells.length !== items.length) { clear(); return; }
    try { el.setPointerCapture(p.id); } catch { /* the pointer is already up */ }
    if (p.hold) navigator.vibrate?.(12);
    put({ from: p.index, to: p.index, dx: 0, dy: 0, cells });
  }
  function onPointerDown(e: PointerEvent<HTMLUListElement>) {
    const el = grid.current, target = e.target as Element, tile = target.closest<HTMLElement>("[data-tile]");
    dropped.current = false;
    if (live.current) return;
    clear(); // a press released outside the grid never reported its end
    if (!enabled || !el || !tile || e.button !== 0) return;
    const box = el.getBoundingClientRect();
    const hold = e.pointerType === "touch" && !target.closest("[data-handle]");
    press.current = {
      id: e.pointerId, index: Array.from(el.querySelectorAll("[data-tile]")).indexOf(tile),
      x: e.clientX - box.left, y: e.clientY - box.top, hold, timer: hold ? window.setTimeout(begin, HOLD_MS) : 0,
    };
  }
  function onPointerMove(e: PointerEvent<HTMLUListElement>) {
    const p = press.current, el = grid.current;
    if (!p || !el || e.pointerId !== p.id) return;
    const box = el.getBoundingClientRect();
    const dx = e.clientX - box.left - p.x, dy = e.clientY - box.top - p.y;
    if (!live.current) {
      // Moving before the hold is over is a scroll, not a drag.
      if (p.hold) { if (Math.hypot(dx, dy) > 10) clear(); return; }
      if (Math.hypot(dx, dy) < 5) return;
      begin();
    }
    const h = live.current as Held | null;
    if (!h) return;
    const own = h.cells[h.from];
    put({ ...h, dx, dy, to: nearestCell(h.cells, own.x + own.w / 2 + dx, own.y + own.h / 2 + dy) });
  }
  function onPointerUp(e: PointerEvent<HTMLUListElement>) {
    const h = live.current;
    if (!press.current || e.pointerId !== press.current.id) return;
    clear();
    if (!h) return;
    dropped.current = true; // the click that may follow must not select the tile
    window.setTimeout(() => { dropped.current = false; }, 60);
    if (h.to !== h.from) onOrder(moveItem(items, h.from, h.to), h.from, h.to);
  }
  function onPointerCancel(e: PointerEvent<HTMLUListElement>) { if (press.current?.id === e.pointerId) clear(); }
  function onClickCapture(e: MouseEvent) { if (dropped.current) { dropped.current = false; e.preventDefault(); e.stopPropagation(); } }
  function onContextMenu(e: MouseEvent) { if (press.current || live.current) e.preventDefault(); }

  /** Keyboard order, for the handle of tile `index`. */
  function onHandleKey(e: KeyboardEvent, index: number) {
    const tiles = Array.from(grid.current?.querySelectorAll<HTMLElement>("[data-tile]") ?? []);
    const columns = Math.max(1, tiles.filter(tile => tile.offsetTop === tiles[0].offsetTop).length);
    const step = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : e.key === "ArrowUp" ? -columns : e.key === "ArrowDown" ? columns : 0;
    if (!step) return;
    e.preventDefault();
    const to = index + step;
    if (enabled && to >= 0 && to < items.length) onOrder(moveItem(items, index, to), index, to);
  }
  /** Where tile `i` would be if the held one were dropped now. */
  const placeOf = (i: number) => !held ? i : i === held.from ? held.to : shiftedCell(i, held.from, held.to);
  function tileStyle(i: number): CSSProperties | undefined {
    if (!held) return undefined;
    if (i === held.from) return { transform: `translate(${held.dx}px, ${held.dy}px) scale(1.05)`, zIndex: 2, transition: "none" };
    const cell = held.cells[placeOf(i)], own = held.cells[i];
    return { transform: `translate(${cell.x - own.x}px, ${cell.y - own.y}px)`, transition: "transform .18s ease" };
  }

  return {
    grid, held: held?.from ?? null, placeOf, tileStyle, onHandleKey,
    gridProps: { onPointerDown, onPointerMove, onPointerUp, onPointerCancel, onClickCapture, onContextMenu },
  };
}

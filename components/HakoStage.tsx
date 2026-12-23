'use client';

import { useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from 'react';
import { createHakoniwa, PAINT, VIEW, type HakoScene, type Hakoniwa } from './hakoEngine';
import { InkBorder } from './skillArt';
import styles from './HakoStage.module.css';

/*
 * 箱庭を並べる台。
 * カーソルを合わせる（スマホはタップ）と、くるっと回りながら大きくなって詳細が出る。
 * 左右になぞると回せる。詳細にリンクがあれば、箱庭のクリックでも開く。
 */

export type HakoItem = {
  id: string;
  name: string;
  note?: string;                           // 名前の上の、小さな分類
  tone: string;                            // 足もとの影の色（hakoEngine の PAINT の名前）
  scene: () => HakoScene;
  detail: (on: boolean) => ReactNode;
};

type Area = { cell: DOMRect; stay: { x0: number; y0: number; x1: number; y1: number } };
const inside = (x: number, y: number, r: Area['stay']) => x > r.x0 && x < r.x1 && y > r.y0 && y < r.y1;

/** items は、描きなおしのたびに作らず、固定のものを渡す */
export default function HakoStage({ items, cardWidth = 400 }: { items: HakoItem[]; cardWidth?: number }) {
  const stage = useRef<HTMLDivElement>(null);
  const cells = useRef<(HTMLLIElement | null)[]>([]);
  const canvases = useRef<(HTMLCanvasElement | null)[]>([]);
  const names = useRef<(HTMLHeadingElement | null)[]>([]);
  const cards = useRef<(HTMLDivElement | null)[]>([]);
  const engine = useRef<Hakoniwa | null>(null);
  const areas = useRef<Area[]>([]);
  const intent = useRef<{ to: number; timer?: ReturnType<typeof setTimeout> }>({ to: -1 });
  const grab = useRef<{ x: number; moved: number; touch: boolean; down: boolean }>({ x: 0, moved: 0, touch: false, down: false });
  const [open, setOpen] = useState(-1);

  const show = useCallback((i: number) => {
    clearTimeout(intent.current.timer);
    intent.current = { to: i };
    setOpen(i);
  }, []);

  useEffect(() => {
    const box = stage.current;
    if (!box) return;
    const scene = createHakoniwa({
      parts: items.map((s, i) => ({ canvas: canvases.current[i]!, scene: s.scene(), shadow: s.tone })),
      reduce: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    });
    engine.current = scene;

    const layout = () => {
      const W = box.clientWidth;
      const H = box.clientHeight;
      const narrow = W < 640;
      const cardW = narrow ? W : Math.min(cardWidth, W * 0.7);
      const s = (narrow ? W * 1.06 : Math.min(500, Math.max(W * 0.43, 400))) / VIEW.w;
      areas.current = items.map((_, i) => {
        const li = cells.current[i]!;
        const card = cards.current[i]!;
        const cell = new DOMRect(li.offsetLeft, li.offsetTop, li.offsetWidth, li.offsetHeight);
        const room = cell.height - names.current[i]!.offsetHeight;
        const s0 = Math.min((cell.width * 1.06) / VIEW.w, (room * 1.08) / VIEW.h);
        card.style.width = `${cardW}px`;
        const viewH = (VIEW.h / 2 + VIEW.down + VIEW.foot) * s;
        const total = viewH + card.offsetHeight;
        const half = Math.min(W, Math.max(cardW, VIEW.w * s * 0.94)) / 2;
        // 広がっても、はみ出さない位置へ少しずらす
        const x = Math.min(Math.max(cell.x + cell.width / 2, half), W - half);
        const top = Math.min(Math.max(cell.y + cell.height / 2 - total / 2, -0.9 * s), Math.max(-0.9 * s, H - total));
        scene.layout(i,
          { x: cell.x + cell.width / 2, y: cell.y + room / 2, s: s0 },
          { x, y: top + (VIEW.h * s) / 2, s });
        card.style.left = `${x - cardW / 2}px`;
        card.style.top = `${top + viewH}px`;
        const reach = narrow ? half : cardW / 2;
        return { cell, stay: { x0: x - reach, y0: narrow ? top : top + viewH - 24, x1: x + reach, y1: top + total } };
      });
    };
    layout();
    const ro = new ResizeObserver(layout);
    ro.observe(box);

    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => scene.setVisible(cells.current.indexOf(e.target as HTMLLIElement), e.isIntersecting)),
      { threshold: 0.25 }
    );
    cells.current.forEach((li) => li && io.observe(li));

    const outside = (e: globalThis.PointerEvent) => {
      if (!box.contains(e.target as Node)) show(-1);
    };
    document.addEventListener('pointerdown', outside);
    const pending = intent;
    return () => {
      clearTimeout(pending.current.timer);
      document.removeEventListener('pointerdown', outside);
      io.disconnect();
      ro.disconnect();
      scene.destroy();
      engine.current = null;
    };
  }, [items, cardWidth, show]);

  useEffect(() => engine.current?.setOpen(open), [open]);

  const point = (e: { clientX: number; clientY: number }) => {
    const r = stage.current!.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top] as const;
  };
  const under = (x: number, y: number) => {
    // 詳細を読んでいるあいだは、となりの箱庭に切りかわらない
    if (open >= 0 && inside(x, y, areas.current[open].stay)) return open;
    return areas.current.findIndex(({ cell }) => x >= cell.left && x < cell.right && y >= cell.top && y < cell.bottom);
  };
  const aim = (i: number) => {
    if (intent.current.to === i) return;
    clearTimeout(intent.current.timer);
    // 通りすぎただけでは開かないように、ひと呼吸おく
    intent.current = { to: i, timer: setTimeout(() => setOpen(i), i < 0 ? 180 : 90) };
  };

  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const g = grab.current;
    const [x, y] = point(e);
    if (g.down && open >= 0) {
      const dx = e.clientX - g.x;
      g.x = e.clientX;
      g.moved += Math.abs(dx);
      engine.current?.drag(dx);
      return;
    }
    if (e.pointerType !== 'mouse') return;
    const i = under(x, y);
    aim(i);
    if (i < 0) return;
    const { cell } = areas.current[i];
    engine.current?.look(((x - cell.x) / cell.width) * 2 - 1, ((y - cell.y) / cell.height) * 2 - 1);
  };

  return (
    <div
      ref={stage}
      className={`${styles.stage} ${open >= 0 ? styles.busy : ''}`}
      onPointerDown={(e) => {
        const link = (e.target as Element).closest('a');
        grab.current = { x: e.clientX, moved: 0, touch: e.pointerType !== 'mouse', down: !link && open >= 0 && under(...point(e)) === open };
        if (grab.current.down) e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={onMove}
      onPointerUp={() => { grab.current.down = false; }}
      onPointerCancel={() => { grab.current.down = false; }}
      onPointerLeave={(e) => e.pointerType === 'mouse' && !grab.current.down && aim(-1)}
      onClick={(e) => {
        if ((e.target as Element).closest('a') || grab.current.moved > 6) return;
        const i = under(...point(e));
        if (i !== open) show(i);
        else if (grab.current.touch) show(-1);
        else if (i >= 0) cards.current[i]?.querySelector('a')?.click();
      }}
      onKeyDown={(e) => e.key === 'Escape' && show(-1)}
      onBlur={(e) => {
        // キーボードで台の外へ出たら閉じる
        if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) show(-1);
      }}
    >
      <ul className={styles.grid}>
        {items.map((item, i) => {
          const on = open === i;
          return (
            <li
              key={item.id}
              ref={(n) => { cells.current[i] = n; }}
              className={on ? styles.on : undefined}
              style={{ '--pastel': PAINT[item.tone] } as CSSProperties}
            >
              <canvas ref={(n) => { canvases.current[i] = n; }} className={styles.hako} aria-hidden="true" />
              <h3 ref={(n) => { names.current[i] = n; }} className={styles.name}>
                <button
                  type="button"
                  aria-expanded={on}
                  aria-controls={`hako-${item.id}`}
                  onClick={(e) => {
                    if (e.detail) return;            // マウスとタップは、台のほうで受ける
                    e.stopPropagation();
                    show(on ? -1 : i);
                  }}
                  onFocus={(e) => e.currentTarget.matches(':focus-visible') && show(i)}
                >
                  {item.note && <span className={styles.note}>{item.note}</span>}
                  {item.name}
                </button>
              </h3>
              <div ref={(n) => { cards.current[i] = n; }} id={`hako-${item.id}`} className={styles.card}>
                <div className={styles.back} />
                <div className={styles.paper}>
                  <InkBorder seed={i + 3} className={styles.border} />
                  {item.detail(on)}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

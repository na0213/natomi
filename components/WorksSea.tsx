'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent } from 'react';
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import type { Sea } from './sea';
import { arrange, BEAST, hit, HORIZON, placeOf, project, SHAPE, shoreOf, stageOf, tagOf, type Face, type GroupId, type Place, type Stage } from './seaPlan';
import WorkLayers, { faceOf } from './WorkLayers';
import { works, type WorkItem } from './WorksSection';
import styles from './WorksSea.module.css';

/*
 * 「つくったもの」を、海で見せる。
 * トップの絵の くじら・たい・いるか が、背中に WEB・アプリ・インタラクティブ の島をのせて浮かんでいる。
 * カーソルを合わせる（スマホはタップ）と名前が出て、潮（たいは、あわ）といっしょに、つくったものが飛び出す。
 * 作品に合わせると、3つの層に分かれる。
 * 並べ方は seaPlan.ts、立体と水は sea.ts（Three.js）、うしろの景色は絵（blender/sea.py の shore）。
 */

const GROUPS: { id: GroupId; name: string; works: WorkItem[] }[] = (
  [['web', 'WEB', ['1', '3']], ['app', 'アプリ', ['pushly']], ['play', 'インタラクティブ', ['shinsouku', 'punien', 'hakoniwa']]] as [GroupId, string, string[]][]
).map(([id, name, ids]) => ({ id, name, works: ids.map((w) => works.find((x) => x.id === w)!) }));
const faces = Object.fromEntries(GROUPS.map((g) => [g.id, g.works.map(faceOf)])) as Record<GroupId, Face[]>;

// 立体を出せないときの絵：横の目盛りと、まん中の高さ（blender/finish.py の still）
const STILL = { w: 14, up: 3.32 };

function Work({ work, j, group, place, onOpen }: { work: WorkItem; j: number; group: GroupId; place?: Place; onOpen: (e: MouseEvent) => void }) {
  const link = useRef<HTMLAnchorElement>(null);
  const on = place?.state === 'open';
  return (
    <Link
      ref={link}
      href={work.href ?? `/works/${work.id}`}
      className={styles.link}
      data-work={work.id}
      data-group={group}
      data-state={place?.state ?? 'in'}
      data-on={on ? '1' : undefined}
      style={place && ({
        '--j': j, '--k': place.k, '--cy': `${place.top}px`,
        left: place.x - place.w / 2, top: place.y - place.h / 2, width: place.w, height: place.h,
      } as CSSProperties)}
      draggable={false}
      onClick={onOpen}
      {...(work.external && { target: '_blank', rel: 'noopener noreferrer' })}
    >
      <WorkLayers work={work} on={on} area={link} />
      <span className={styles.label} aria-hidden="true">{work.title}</span>
      <span className={styles.card}>
        <span className={styles.category}>{work.category}</span>
        <span className={styles.title}>{work.title}</span>
        <span className={styles.description}>{work.description}</span>
        <span className={styles.more}>
          {work.external ? 'デモを開く' : 'VIEW DETAIL'}
          <ArrowUpRight size={14} aria-hidden="true" />
        </span>
      </span>
    </Link>
  );
}

export default function WorksSea() {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const sea = useRef<Sea | null>(null);
  const [stage, setStage] = useState<Stage | null>(null);
  const [zone, setZone] = useState<GroupId | null>(null);           // 持ち上がっている分類
  const [work, setWork] = useState<string | null>(null);         // 層に分かれている作品
  const [show, setShow] = useState<'wait' | 'live' | 'still'>('wait');
  // カーソルの行き先。すこし待ってから切りかえて、通りすぎただけでは動かないようにする
  const aim = useRef<{ zone: GroupId | null; work: string | null; toZone?: GroupId | null; toWork?: string | null; tz?: ReturnType<typeof setTimeout>; tw?: ReturnType<typeof setTimeout>; since: number }>({ zone: null, work: null, since: 0 });
  const pointer = useRef('mouse');

  const open = useCallback((z: GroupId | null, w: string | null = null) => {
    const a = aim.current;
    clearTimeout(a.tz);
    clearTimeout(a.tw);
    a.toZone = a.toWork = undefined;
    if (z !== a.zone) a.since = performance.now();
    a.zone = z;
    a.work = w;
    setZone(z);
    setWork(w);
  }, []);

  const toZone = (z: GroupId | null) => {
    const a = aim.current;
    if (z === a.zone) { clearTimeout(a.tz); a.toZone = undefined; return; }
    if (z === a.toZone) return;
    clearTimeout(a.tz);
    a.toZone = z;
    a.tz = setTimeout(() => open(z), a.zone === null ? 50 : z === null ? 420 : 200);
  };
  const toWork = (w: string | null) => {
    const a = aim.current;
    if (w === a.work) { clearTimeout(a.tw); a.toWork = undefined; return; }
    if (w === a.toWork) return;
    clearTimeout(a.tw);
    a.toWork = w;
    a.tw = setTimeout(() => { a.toWork = undefined; a.work = w; setWork(w); }, w ? 90 : 160);
  };

  useEffect(() => {
    const el = box.current!;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let gone = false;
    let seen = false;
    let now: Stage | null = null;

    const measure = () => {
      if (!el.clientWidth) return;
      now = stageOf(el.clientWidth);
      setStage(now);
      sea.current?.layout(now);
    };
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; sea.current?.setVisible(seen); }, { threshold: 0.2 });
    io.observe(el);
    // 近づいてから読みこむ
    const near = new IntersectionObserver(async ([e]) => {
      if (!e.isIntersecting) return;
      near.disconnect();
      try {
        const { createSea } = await import('./sea');
        const made = await createSea({ canvas: canvas.current!, reduce, faces });
        if (gone) return made.destroy();
        sea.current = made;
        if (now) made.layout(now);
        made.setVisible(seen);
        setShow('live');
      } catch {
        if (!gone) setShow('still');                   // 立体を出せないときは、絵で見せる
      }
    }, { rootMargin: '900px 0px' });
    near.observe(el);

    const outside = (e: globalThis.PointerEvent) => { if (!el.contains(e.target as Node)) open(null); };
    document.addEventListener('pointerdown', outside);
    const a = aim.current;
    return () => {
      gone = true;
      clearTimeout(a.tz);
      clearTimeout(a.tw);
      document.removeEventListener('pointerdown', outside);
      ro.disconnect();
      io.disconnect();
      near.disconnect();
      sea.current?.destroy();
      sea.current = null;
    };
  }, [open]);

  useEffect(() => { sea.current?.setGroup(zone); }, [zone, show]);
  useEffect(() => { sea.current?.setWork(work); }, [work, show]);

  const places = useMemo(() => {
    if (!stage) return {};
    return Object.assign({}, ...GROUPS.map((g) => arrange(stage, g.id, faces[g.id], zone === g.id, zone === g.id ? work : null))) as Record<string, Place>;
  }, [stage, zone, work]);

  const spot = (e: PointerEvent | MouseEvent) => {
    const r = box.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top, w: r.width };
  };
  const over = (e: PointerEvent | MouseEvent): { zone: GroupId | null; work: string | null } => {
    const el = (e.target as Element).closest<HTMLElement>('[data-group]');
    if (el) return { zone: el.dataset.group as GroupId, work: el.dataset.work ?? null };
    if (!stage) return { zone: null, work: null };
    const { x, y } = spot(e);
    const found = hit(stage, x, y);
    if (found || !zone || pointer.current !== 'mouse') return { zone: found, work: null };
    // 生きものから画面へカーソルを動かすあいだは、閉じない
    const [ax, ay] = placeOf(stage, zone);
    const a = project(stage, ax + SHAPE[zone].left, ay + SHAPE[zone].top);
    const b = project(stage, ax + SHAPE[zone].right, ay - 1.2);
    const cards = faces[zone].map((f) => places[f.id]);
    const left = Math.min(a.x, ...cards.map((p) => p.x - p.w / 2));
    const right = Math.max(b.x, ...cards.map((p) => p.x + p.w / 2));
    const top = Math.min(a.y, ...cards.map((p) => p.y - p.h / 2));
    return { zone: x > left && x < right && y > top && y < b.y ? zone : null, work: null };
  };

  const tag = (z: GroupId) => {
    const p = stage && tagOf(stage, z);
    return p ? { left: p.x, top: p.y } : undefined;
  };

  return (
    <section id="works" className="overflow-x-clip bg-[#f6fbfb] py-20 scroll-mt-24" onKeyDown={(e) => e.key === 'Escape' && open(null)}>
      <div className="mx-auto max-w-7xl px-4">
        <div className="mx-auto mb-10 max-w-3xl text-center">
          <p className="mb-3 text-xs font-bold tracking-[0.22em] text-[#08aeb8]">WORKS</p>
          <h2 className="text-3xl text-[#243033]">つくったもの</h2>
        </div>

        <div className={styles.frame}>
          <div
            ref={box}
            className={styles.stage}
            data-show={show}
            data-zone={zone ?? undefined}
            data-work={work ?? undefined}
            onPointerDown={(e) => { pointer.current = e.pointerType; }}
            onPointerMove={(e) => {
              if (e.pointerType !== 'mouse') return;
              const { x, w } = spot(e);
              sea.current?.look((x / w) * 2 - 1);
              box.current!.style.setProperty('--look', ((x / w) * 2 - 1).toFixed(3));
              const to = over(e);
              toZone(to.zone);
              // 飛び出した画面がちょうどカーソルの下に来ても、すぐには開かない
              if (performance.now() - aim.current.since > 500) toWork(to.zone === aim.current.zone ? to.work : null);
              box.current!.style.cursor = to.zone ? 'pointer' : '';
            }}
            onPointerLeave={(e) => {
              if (e.pointerType !== 'mouse') return;
              sea.current?.look(0);
              box.current!.style.setProperty('--look', '0');
              toZone(null);
              toWork(null);
            }}
            onClick={(e) => {
              if ((e.target as Element).closest('[data-group]')) return;
              const to = over(e);
              if (pointer.current === 'mouse') return open(to.zone);
              open(to.zone === zone && !work ? null : to.zone);
            }}
            onBlur={(e) => { if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) open(null); }}
          >
            <div className={styles.view} aria-hidden="true">
              <i className={styles.sun} />
              <i className={styles.cloud} />
              <i className={styles.cloud} />
              <i className={styles.cloud} />
              {stage && (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/hako/shore.webp" alt="" className={styles.shore} style={{ left: stage.cx, bottom: stage.h - project(stage, 0, HORIZON).y, width: shoreOf(stage) }} />
                  <i className={styles.water} style={{ top: project(stage, 0, HORIZON).y }} />
                </>
              )}
            </div>
            <canvas ref={canvas} className={styles.canvas} aria-hidden="true" />
            {show === 'still' && stage && GROUPS.map(({ id }) => {
              const [x, up] = placeOf(stage, id);
              const p = project(stage, x, up + STILL.up);
              // eslint-disable-next-line @next/next/no-img-element
              return <img key={id} src={`/hako/${BEAST[id]}-still.webp`} alt="" className={styles.still} data-on={zone === id ? '1' : undefined} style={{ left: p.x, top: p.y, width: STILL.w * stage.u }} />;
            })}

            {GROUPS.map((g) => (
              <div key={g.id}>
                <h3 className={styles.tag} data-on={zone === g.id ? '1' : undefined} style={tag(g.id)}>
                  <button
                    type="button"
                    data-group={g.id}
                    aria-expanded={zone === g.id}
                    aria-controls={`works-${g.id}`}
                    onClick={(e) => open(e.detail && zone === g.id && pointer.current !== 'mouse' ? null : g.id)}
                    onFocus={(e) => e.target.matches(':focus-visible') && open(g.id)}
                  >
                    {g.name}
                  </button>
                </h3>
                <ul id={`works-${g.id}`}>
                  {g.works.map((w, j) => (
                    <li key={w.id} onFocus={(e) => (e.target as Element).matches(':focus-visible') && open(g.id, w.id)}>
                      <Work
                        work={w}
                        j={j}
                        group={g.id}
                        place={places[w.id]}
                        onOpen={(e) => {
                          // 1回めのタップで開き、もう一度タップすると作品へ進む
                          if (work === w.id || !e.detail || pointer.current === 'mouse') return;
                          e.preventDefault();
                          open(g.id, w.id);
                        }}
                      />
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        <div className="mx-auto mt-14 max-w-3xl text-center">
          <p className="text-xs font-bold tracking-[0.28em] text-[#08aeb8]">COMING NEXT</p>
          <h3 className="mt-3 text-base font-semibold text-[#243033]">随時追加予定</h3>
        </div>
      </div>
    </section>
  );
}

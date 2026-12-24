'use client';

import { useEffect, useRef, type CSSProperties, type RefObject } from 'react';
import Image from 'next/image';
import type { WorkItem } from './WorksSection';
import styles from './WorkLayers.module.css';

/* 海の上に飛び出す、作品の画面。
   ふだんは3枚が重なっていて、on になると層に分かれ、引き出し線でそれぞれの名前を示す。 */

const posters: Record<string, string> = {
  '1': '/works/1/page-story.jpg',
  '3': '/works/portfolio/page-hero.jpg',
};
const DOTS = ['#f08e78', '#6fb6dc', '#f8c64a'];
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));

/** 層に分かれたときの大きさがそろうように、縦横比から幅を決める */
const width = (ratio: number) => Math.round(Math.min(272 / (0.839 + 0.545 / ratio), 256 * ratio));

/** 画面1枚の大きさ(px) */
export const faceOf = ({ id, ratio = 1.6, phone }: WorkItem) => ({ id, w: width(ratio), h: width(ratio) / ratio, phone });

/** area は、ラベルを置く範囲（作品ひとつぶんのリンク） */
export default function WorkLayers({ work, on, area }: { work: WorkItem; on: boolean; area: RefObject<HTMLElement | null> }) {
  const stack = useRef<HTMLSpanElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const pins = useRef<(HTMLElement | null)[]>([]);
  const labels = useRef<(HTMLElement | null)[]>([]);
  const lines = useRef<(SVGLineElement | null)[]>([]);
  const dots = useRef<(SVGCircleElement | null)[]>([]);

  useEffect(() => {
    const v = video.current;
    if (!v) return;
    if (on && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) v.play().catch(() => {});
    else if (v.currentTime) v.load();       // 閉じたら、最初の画面に戻す
  }, [on]);

  // 開いているあいだ：カーソルに合わせた視差と、引き出し線の追従
  useEffect(() => {
    const root = area.current;
    const st = stack.current;
    const line = svg.current;
    if (!on || !root || !st || !line) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const t0 = performance.now();
    const to = { x: 0, y: 0 };
    const at = { x: 0, y: 0 };
    let raf = 0;
    let ready = 0;

    const move = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      const r = root.getBoundingClientRect();
      to.x = clamp(((e.clientX - r.left) / r.width - 0.5) * 2, -1, 1);
      to.y = clamp(((e.clientY - r.top) / r.height - 0.5) * 2, -1, 1);
    };
    const place = () => {
      const r = root.getBoundingClientRect();
      const ys = pins.current.map((p) => p!.getBoundingClientRect().top - r.top);
      for (let i = 1; i < ys.length; i++) ys[i] = Math.max(ys[i], ys[i - 1] + 34);
      labels.current.forEach((l, i) => { l!.style.top = `${ys[i] - l!.offsetHeight / 2}px`; });
      line.setAttribute('viewBox', `0 0 ${r.width} ${r.height}`);
    };
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (!pins.current[0] || !labels.current[0]) return;   // ページを離れる途中
      if (!reduce) {
        at.x += (to.x - at.x) * 0.08;
        at.y += (to.y - at.y) * 0.08;
        st.style.setProperty('--px', at.x.toFixed(3));
        st.style.setProperty('--py', at.y.toFixed(3));
      }
      // 層が落ち着いてから、名前を出す
      if (!ready) {
        if (now - t0 < (reduce ? 0 : 720)) return;
        place();
        ready = now;
        root.dataset.ready = '1';
      }
      const k = reduce ? 1 : clamp((now - ready) / 420);
      const e = 1 - Math.pow(1 - k, 3);
      const r = root.getBoundingClientRect();
      pins.current.forEach((p, i) => {
        const a = labels.current[i]!.getBoundingClientRect();
        const b = p!.getBoundingClientRect();
        const x1 = a.left - r.left - 4;
        const y1 = a.top - r.top + a.height / 2;
        const x2 = b.left - r.left;
        const y2 = b.top - r.top;
        const ln = lines.current[i]!;
        ln.style.opacity = x2 < x1 ? '1' : '0';       // せまい画面で名前が層に重なるときは、線を引かない
        ln.setAttribute('x1', x1.toFixed(1));
        ln.setAttribute('y1', y1.toFixed(1));
        ln.setAttribute('x2', (x1 + (x2 - x1) * e).toFixed(1));
        ln.setAttribute('y2', (y1 + (y2 - y1) * e).toFixed(1));
        const d = dots.current[i]!;
        d.setAttribute('cx', x2.toFixed(1));
        d.setAttribute('cy', y2.toFixed(1));
        d.style.opacity = k > 0.92 ? '1' : '0';
      });
    };
    root.addEventListener('pointermove', move);
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      root.removeEventListener('pointermove', move);
      delete root.dataset.ready;
      st.style.removeProperty('--px');
      st.style.removeProperty('--py');
    };
  }, [on, area]);

  const { layers, ratio = 1.6 } = work;
  if (!layers) return null;
  const still = posters[work.id] ?? work.imageSrc ?? '';
  const pin = (i: number) => <i ref={(n) => { pins.current[i] = n; }} className={styles.pin} />;

  return (
    <>
      <span className={styles.float} style={{ '--ratio': ratio, '--p': `${width(ratio)}px`, '--rad': work.phone ? '18px' : '9px' } as CSSProperties}>
        <span className={styles.bob}>
          <span ref={stack} className={styles.stack}>
            <span className={`${styles.plate} ${styles.bottom}`}>
              <Image src={layers.bottom.src} alt="" fill sizes="240px" draggable={false} />
              {pin(2)}
            </span>
            <span className={`${styles.plate} ${styles.mid}`}>
              <Image src={layers.mid.src} alt="" fill sizes="240px" draggable={false} />
              {pin(1)}
            </span>
            <span className={`${styles.plate} ${styles.top}`}>
              {work.videoSrc
                ? <video ref={video} src={work.videoSrc} poster={still} muted loop playsInline preload="none" aria-hidden="true" />
                : <Image src={still} alt="" fill sizes="240px" draggable={false} />}
              {pin(0)}
            </span>
          </span>
        </span>
      </span>
      <svg ref={svg} className={styles.leaders} aria-hidden="true">
        {DOTS.map((c, i) => (
          <g key={c}>
            <line ref={(n) => { lines.current[i] = n; }} />
            <circle ref={(n) => { dots.current[i] = n; }} r="3.2" />
          </g>
        ))}
      </svg>
      {[layers.top, layers.mid.label, layers.bottom.label].map((text, i) => (
        <span key={text} ref={(n) => { labels.current[i] = n; }} className={styles.label} style={{ transitionDelay: `${i * 0.06}s` }} aria-hidden="true">
          <i style={{ background: DOTS[i] }} />
          {text}
        </span>
      ))}
    </>
  );
}

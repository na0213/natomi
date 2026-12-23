'use client';

import { useEffect, useRef } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import HakoStage, { type HakoItem } from './HakoStage';
import { WORK_HAKO } from './hakoWorks';
import { works, type WorkItem } from './WorksSection';
import styles from './WorksHako.module.css';

/* 「つくったもの」を、作品ごとの箱庭で見せる。詳細には、実物の画面といまの紹介文を出す */

const posters: Record<string, string> = {
  '1': '/works/1/page-story.jpg',
  '3': '/works/portfolio/page-hero.jpg',
};

/** 実物の画面。動画は、開いているあいだだけ流す */
function Screen({ work, on }: { work: WorkItem; on: boolean }) {
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const v = video.current;
    if (!v) return;
    if (on && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) v.play().catch(() => {});
    else v.pause();
  }, [on]);
  const still = posters[work.id] ?? work.imageSrc;
  return (
    <span className={`${styles.screen} ${work.phone ? styles.phone : ''}`}>
      {work.videoSrc ? (
        <video ref={video} src={work.videoSrc} poster={still} muted loop playsInline preload="none" aria-hidden="true" />
      ) : (
        still && <Image src={still} alt="" fill sizes="200px" draggable={false} />
      )}
    </span>
  );
}

const items: HakoItem[] = works.flatMap((work) => {
  const hako = WORK_HAKO[work.id];
  if (!hako) return [];
  return [{
    id: work.id,
    name: work.title,
    note: work.category,
    ...hako,
    detail: (on: boolean) => (
      <Link
        className={styles.detail}
        href={work.href ?? `/works/${work.id}`}
        draggable={false}
        {...(work.external && { target: '_blank', rel: 'noopener noreferrer' })}
      >
        <Screen work={work} on={on} />
        <span className={styles.text}>
          <span className={styles.category}>{work.category}</span>
          <span className={styles.title}>
            {work.title}
            <ArrowUpRight size={18} aria-hidden="true" />
          </span>
          <span className={styles.description}>{work.description}</span>
          <span className={styles.more}>{work.external ? 'デモを開く' : 'VIEW DETAIL'}</span>
        </span>
      </Link>
    ),
  }];
});

export default function WorksHako() {
  return (
    <section id="works" className="overflow-x-clip bg-[#f6fbfb] py-20 scroll-mt-24">
      <div className="mx-auto max-w-7xl px-4">
        <div className="mx-auto mb-10 max-w-3xl text-center">
          <p className="mb-3 text-xs font-bold tracking-[0.22em] text-[#08aeb8]">WORKS</p>
          <h2 className="text-3xl text-[#243033]">つくったもの</h2>
        </div>

        <HakoStage items={items} cardWidth={470} />

        <div className="mx-auto mt-14 max-w-3xl text-center">
          <p className="text-xs font-bold tracking-[0.28em] text-[#08aeb8]">COMING NEXT</p>
          <h3 className="mt-3 text-base font-semibold text-[#243033]">随時追加予定</h3>
        </div>
      </div>
    </section>
  );
}

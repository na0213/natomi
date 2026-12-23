/* 「つくったもの」の箱庭。作品の中にあるものを、そのまま小さな風景にする。
   ふだんの向きでは +x が右手前、+z が左手前。背の高いものは奥（-x, -z）に置く。 */
import { Kit, clamp, hash, rect, ring, smooth, type HakoScene, type Live, type Mark, type Sprite, type UV, type V3 } from './hakoEngine';
import type { ActorId } from './heroActors';

const TAU = Math.PI * 2;
const line = (on: Mark['on'], pts: UV[], ink = 0.7, grow?: Mark['grow']): Mark => ({ on, pts, open: true, ink, grow });
const loop = (v: number, n: number) => ((v % n) + n) % n;
/** 開いてから from 秒後に、dur 秒かけて描かれる（閉じているあいだは描き終わった姿） */
const written = (from: number, dur: number) => (l: Live) => (l.open < 0.05 ? 1 : clamp((l.since - from) / dur));
const el = (cx: number, cy: number, rx: number, ry: number) => `M ${cx - rx} ${cy} a ${rx} ${ry} 0 1 0 ${2 * rx} 0 a ${rx} ${ry} 0 1 0 ${-2 * rx} 0 Z`;
/** お花（5枚の花びら）の形 */
const petals = (u: number, v: number, r: number): UV[] =>
  Array.from({ length: 30 }, (_, i) => { const a = (i / 30) * TAU; const q = r * (0.72 + 0.28 * Math.abs(Math.cos(a * 2.5))); return [u + Math.cos(a) * q, v + Math.sin(a) * q] as const; });
/** 角の丸い長方形 */
const pill = (u0: number, v0: number, u1: number, v1: number, r: number): UV[] =>
  [[u1 - r, v1 - r, 0], [u0 + r, v1 - r, 1], [u0 + r, v0 + r, 2], [u1 - r, v0 + r, 3]].flatMap(([u, v, k]) =>
    [0, 1, 2, 3, 4].map((i): UV => { const a = (k + i / 4) * Math.PI / 2; return [u + Math.cos(a) * r, v + Math.sin(a) * r]; }));

/* ---------- この作品たちのための動物（トップの動物と同じ描き方） ---------- */
const ROUND = 'M 0 -40 C 24 -40 40 -22 40 2 C 40 28 24 41 0 41 C -24 41 -40 28 -40 2 C -40 -22 -24 -40 0 -40 Z';
const base = { r: 1, ext: [50, 50] as [number, number] };

const HORN_L = 'M -22 -34 C -32 -40 -34 -52 -27 -60 C -26 -50 -18 -46 -11 -39';
const HORN_R = 'M 22 -34 C 32 -40 34 -52 27 -60 C 26 -50 18 -46 11 -39';
const EAR_L = 'M -33 -22 C -50 -32 -60 -20 -55 -9 C -47 -4 -40 -7 -37 -12';
const EAR_R = 'M 33 -22 C 50 -32 60 -20 55 -9 C 47 -4 40 -7 37 -12';
const PATCH = 'M 5 -40 C 26 -40 39 -24 40 -4 C 30 5 13 3 8 -9 C 4 -20 2 -30 5 -40 Z';
const PATCH2 = 'M -38 12 C -28 8 -20 18 -24 34 C -34 28 -38 20 -38 12 Z';
const cow = (id: string, body: string, spots: boolean): Sprite => ({
  ...base, id,
  strokes: [ROUND, HORN_L, HORN_R, EAR_L, EAR_R, el(0, 17, 21, 12), el(-7, 15, 2, 2.8), el(7, 15, 2, 2.8), 'M -7 23 Q 0 27 7 23', ...(spots ? [PATCH, PATCH2] : [])],
  fills: [
    { d: EAR_L + ' Z', c: body }, { d: EAR_R + ' Z', c: body }, { d: HORN_L + ' Z', c: 'cream' }, { d: HORN_R + ' Z', c: 'cream' }, { d: ROUND, c: body },
    ...(spots ? [{ d: PATCH, c: 'cow' }, { d: PATCH2, c: 'cow' }] : []),
    { d: el(0, 17, 21, 12), c: 'pink' },
  ],
  eyes: [[-16, -7], [16, -7]],
  cheeks: [[-28, 5], [28, 5]],
});
const COMB = 'M -13 -37 C -18 -51 -7 -53 -5 -44 C -3 -57 8 -55 6 -44 C 11 -53 20 -47 13 -36';
const HEN: Sprite = {
  ...base, id: 'hen',
  strokes: [COMB, ROUND, 'M -7 -1 Q 0 -6 7 -1 L 0 9 Z', 'M -40 4 C -52 12 -48 28 -34 27', 'M 40 4 C 52 12 48 28 34 27'],
  fills: [{ d: COMB + ' Z', c: 'rose' }, { d: 'M -40 4 C -52 12 -48 28 -34 27 Z', c: 'white' }, { d: 'M 40 4 C 52 12 48 28 34 27 Z', c: 'white' }, { d: ROUND, c: 'white' }, { d: 'M -7 -1 Q 0 -6 7 -1 L 0 9 Z', c: 'autumn' }],
  eyes: [[-15, -8], [15, -8]],
  cheeks: [[-24, 4], [24, 4]],
};

// ぷにえんのどうぶつ：ゼリーのような、つやのある体
const JELLY = 'M 0 -38 C 27 -38 43 -16 45 9 C 46 32 33 41 0 41 C -33 41 -46 32 -45 9 C -43 -16 -27 -38 0 -38 Z';
const GLOSS = 'M -31 -5 C -31 -20 -19 -30 -8 -31 C -16 -24 -23 -16 -25 -4 Z';
const SMILE = 'M -6 8 Q -3 13 0 9 Q 3 13 6 8';
const puni = (id: string, c: string, ears: { d: string; c: string }[], face: { strokes?: string[]; fills?: { d: string; c: string }[] } = {}): Sprite => ({
  ...base, id,
  strokes: [...ears.map((e) => e.d), JELLY, ...(face.strokes ?? [SMILE])],
  fills: [...ears.map((e) => ({ d: e.d + ' Z', c: e.c })), { d: JELLY, c }, ...(face.fills ?? []), { d: GLOSS, c: 'white' }],
  eyes: [[-13, -2], [13, -2]],
  cheeks: [[-25, 8], [25, 8]],
});
const PUNI = {
  cat: puni('puni-cat', 'lilac', [{ d: 'M -35 -14 L -35 -47 L -10 -36', c: 'lilac' }, { d: 'M 35 -14 L 35 -47 L 10 -36', c: 'lilac' }]),
  bear: puni('puni-bear', 'peach', [{ d: el(-27, -31, 12, 12), c: 'peach' }, { d: el(27, -31, 12, 12), c: 'peach' }], {
    strokes: [el(0, 8, 11, 8), el(0, 5, 2.6, 1.9), 'M 0 7 L 0 11'], fills: [{ d: el(0, 8, 11, 8), c: 'white' }],
  }),
  rabbit: puni('puni-rabbit', 'pink', [{ d: 'M -20 -32 C -36 -58 -32 -86 -21 -86 C -10 -86 -6 -60 -7 -36', c: 'pink' }, { d: 'M 20 -32 C 36 -58 32 -86 21 -86 C 10 -86 6 -60 7 -36', c: 'pink' }]),
  chick: puni('puni-chick', 'yellow', [{ d: 'M -3 -36 C -9 -48 -1 -52 1 -44 C 5 -52 12 -46 6 -36', c: 'yellow' }], { strokes: ['M -6 5 Q 0 1 6 5 Q 0 13 -6 5 Z'], fills: [{ d: 'M -6 5 Q 0 1 6 5 Q 0 13 -6 5 Z', c: 'autumn' }] }),
};

/** 4つとがりの星 */
const star = (u: number, v: number, r: number): UV[] => Array.from({ length: 8 }, (_, i) => { const a = (i / 8) * TAU; const q = i % 2 ? r * 0.36 : r; return [u + Math.cos(a) * q, v + Math.sin(a) * q] as const; });

/* ---------- FARM360：訪ねた牧場 ---------- */
function farm(): HakoScene {
  const k = new Kit();
  k.land(-5, -5, 5, 5, 'grass');
  k.flat([[0.6, 5], [2.6, 5], [2, 2.4], [0.9, 0.2], [-1.6, -1.3], [-3.4, -1.3], [-0.5, 0.8], [0.4, 2.6]], 'sand', { ink: 0.6 });

  // 納屋
  k.shadow(-2.6, -2.8, 2.6, 1.9);
  k.box([-2.8, 0, -3.1], [3.6, 2.3, 2.8], 'rose', {
    marks: [
      { on: 'z+', pts: rect(1, 0, 2.6, 1.75), fill: 'white' },
      line('z+', [[1, 0], [2.6, 1.75]]), line('z+', [[2.6, 0], [1, 1.75]]), line('z+', [[1.8, 0], [1.8, 1.75]]),
      { on: 'x+', pts: rect(0.9, 0.85, 1.9, 1.6), fill: 'white', ink: 0.6 }, line('x+', [[1.4, 0.85], [1.4, 1.6]], 0.55),
    ],
  });
  k.prism('xy', [[-4.95, 2.3], [-0.65, 2.3], [-1.35, 3.5], [-2.8, 4.2], [-4.25, 3.5]], -4.7, -1.5, 'brownp', {
    cap: 'rose', pop: 0.55, marks: [{ on: 'z+', pts: ring(-2.8, 3.05, 0.42, 14), fill: 'white', ink: 0.65 }],
  });
  k.turn([0.3, 0, -4], [[0.75, 0], [0.75, 1.3], [0.75, 2.6], [0.75, 3.7], [0.5, 4.2], [0.1, 4.4]], ['paper', 'mist', 'paper', 'sea', 'sea']);

  // 風車
  k.stick([[3.35, 0.1, -3.5], [3.6, 4.6, -3.7]], 0.14, 'wood').stick([[3.95, 0.1, -3.5], [3.64, 4.6, -3.7]], 0.14, 'wood');
  k.stick([[3.46, 1.9, -3.58], [3.82, 1.9, -3.58]], 0.1, 'wood');
  k.card([3.62, 4.65, -3.4], 0.2, 0.4, (g, ctx, u, l) => {
    ctx.rotate(l.t * 1.1);
    for (let i = 0; i < 6; i++) {
      ctx.rotate(TAU / 6);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-0.2 * u, -1.35 * u);
      ctx.lineTo(0.26 * u, -1.35 * u);
      ctx.closePath();
      ctx.fillStyle = g.flat(i % 2 ? 'white' : 'yellow');
      ctx.fill();
      g.ink(0.85);
    }
    ctx.beginPath();
    ctx.arc(0, 0, 0.17 * u, 0, TAU);
    ctx.fillStyle = g.flat('rose');
    ctx.fill();
    g.ink(0.8);
  }, { pop: 0.9 });

  // 牧場検索：場所をしめすピン
  k.card([-2.8, 4.7, -2.4], 0.5, 1.6, (g, ctx, u, l) => {
    ctx.translate(0, Math.sin(l.t * 1.8) * 0.12 * u);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(-0.25 * u, -0.5 * u, -0.66 * u, -0.7 * u, -0.66 * u, -1.12 * u);
    ctx.arc(0, -1.12 * u, 0.66 * u, Math.PI, 0);
    ctx.bezierCurveTo(0.66 * u, -0.7 * u, 0.25 * u, -0.5 * u, 0, 0);
    ctx.fillStyle = g.flat('autumn');
    ctx.fill();
    g.ink();
    ctx.beginPath();
    ctx.arc(0, -1.12 * u, 0.27 * u, 0, TAU);
    ctx.fillStyle = g.flat('white');
    ctx.fill();
    g.ink(0.8);
  }, { pop: 0.95 });

  // お取り寄せの売店
  k.shadow(3.7, -0.1, 1.1, 1.7);
  k.box([3.7, 0, -0.1], [1.3, 1, 2.8], 'wood', { marks: [0.7, 1.4, 2.1].map((u) => line('x+', [[u, 0], [u, 1]], 0.5)) });
  ([[3.1, -1.4], [4.3, -1.4], [3.1, 1.2], [4.3, 1.2]] as const).forEach(([x, z]) => k.stick([[x, 1.05, z], [x, 2.7, z]], 0.12, 'wood', { pop: 0.6 }));
  const stripes = (on: Mark['on'], len: number, h: number): Mark[] => Array.from({ length: 4 }, (_, i) => ({ on, pts: rect((i * 2 * len) / 7, 0, ((i * 2 + 1) * len) / 7, h), fill: 'yellow', ink: 0.45 }));
  k.box([3.7, 2.72, -0.1], [2, 0.36, 3.2], 'white', { pop: 0.75, marks: [...stripes('x+', 3.2, 0.36), ...stripes('x-', 3.2, 0.36), { on: 'y+', pts: rect(0, 0, 2, 0.46), fill: 'yellow', ink: 0.45 }, { on: 'y+', pts: rect(0, 0.92, 2, 1.38), fill: 'yellow', ink: 0.45 }, { on: 'y+', pts: rect(0, 1.84, 2, 2.3), fill: 'yellow', ink: 0.45 }, { on: 'y+', pts: rect(0, 2.76, 2, 3.2), fill: 'yellow', ink: 0.45 }] });
  k.turn([3.85, 1, -0.9], [[0.25, 0], [0.25, 0.5], [0.13, 0.7], [0.13, 0.85]], ['white', 'white', 'blue'], { pop: 0.8 });
  k.turn([3.85, 1, -0.25], [[0.25, 0], [0.25, 0.5], [0.13, 0.7], [0.13, 0.85]], ['white', 'white', 'rose'], { pop: 0.82 });
  k.turn([3.8, 1, 0.65], [[0.34, 0], [0.46, 0.3]], ['wood'], { pop: 0.84 });
  k.puff([[3.65, 1.38, 0.65, 0.19], [3.95, 1.38, 0.6, 0.19], [3.8, 1.4, 0.85, 0.19]], 'cream', { curls: 0, pop: 0.9 });

  // 柵と、放牧の牛・にわとり
  const post = (x: number, z: number) => k.stick([[x, 0.05, z], [x, 0.95, z]], 0.17, 'wood');
  for (let i = 0; i < 5; i++) post(-4.6, -0.6 + i * 1.28);
  for (let i = 1; i < 4; i++) post(-4.6 + i * 1.28, 4.52);
  k.stick([[-4.6, 0.7, -0.6], [-4.6, 0.7, 4.52]], 0.11, 'wood').stick([[-4.6, 0.7, 4.65], [-0.75, 0.7, 4.65]], 0.11, 'wood');
  const graze = (x: number, z: number, r: number, who: Sprite, d: number) => {
    k.shadow(x, z, r * 0.8);
    k.actor(who, [x, 0, z], r, { move: (l) => ({ y: Math.abs(Math.sin(l.t * 1.9 + d)) * 0.1 * l.open }), squash: (l) => Math.sin(l.t * 1.9 * 2 + d) * 0.025 }).over();
  };
  graze(-2.7, 1.9, 1.35, cow('cow-black', 'cow', false), 0);
  graze(0.1, -0.7, 1.15, cow('cow-spot', 'white', true), 1.4);
  const peck = (x: number, z: number, d: number) => {
    k.shadow(x, z, 0.42);
    k.actor(HEN, [x, 0, z], 0.55, { move: (l) => ({ x: Math.sin(l.t * 0.6 + d) * 0.25, y: Math.abs(Math.sin(l.t * 5 + d)) * 0.09 }) }).over();
  };
  peck(3.4, 3.3, 0);
  peck(4.3, 2.5, 2);
  peck(-0.7, 3.5, 4);
  k.flower(4.5, 4.3, 'pink', 0.7).flower(-3.9, 3.7, 'yellow', 0.6).flower(-1, 2.4, 'white', 0.5).flower(1.6, -2.4, 'pink', 0.7).flower(2.4, -4.4, 'white', 0.8);
  return { items: k.items, ferret: () => [1.5, 0, 3.1] };
}

/* ---------- ポートフォリオ：このサイトのトップと、地面の下の「一本の線」 ---------- */
function portfolio(): HakoScene {
  const k = new Kit();
  // 切り口に、ABOUTの線とお花
  const root = (on: Mark['on'], phase: number): Mark[] => {
    const y = (u: number) => 0.82 + Math.sin(u * 0.95 + phase) * 0.32;
    return [
      line(on, Array.from({ length: 41 }, (_, i): UV => [i / 4, y(i / 4)]), 1, written(0.5, 1.6)),
      ...[1.4, 3.8, 6.2, 8.6].flatMap((u, i): Mark[] => [
        { on, pts: petals(u, y(u), 0.36), fill: ['pink', 'green', 'pink', 'yellow'][i], ink: 0.6 },
        { on, pts: ring(u, y(u), 0.11, 8), fill: i === 3 ? 'white' : 'autumn', ink: 0 },
      ]),
    ];
  };
  k.land(-5, -5, 5, 5, 'grass', { pebbles: false, marks: [...root('z+', 0), ...root('x+', 3.2), ...root('x-', 1), ...root('z-', 2)] });

  const peak = (x: number, z: number, r: number, h: number) => {
    k.turn([x, 0, z], [[r, 0], [r * 0.64, h * 0.4], [r * 0.32, h * 0.72], [0.04, h]], ['mist', 'mist', 'white'], { pop: 0.2 });
  };
  peak(-2, -2.1, 2.9, 5.1);
  peak(2.9, -3, 1.95, 3.4);
  k.stick([[-2, 5, -2.1], [-2, 6.3, -2.1]], 0.08, 'wood', { pop: 0.85 });
  k.card([-2, 5.75, -2.02], 0.1, 0.6, (g, ctx, u, l) => {
    const w = Math.sin(l.t * 4) * 0.08 * u;
    ctx.beginPath();
    ctx.moveTo(0, -0.55 * u);
    ctx.quadraticCurveTo(0.45 * u, -0.5 * u + w, 0.92 * u, -0.26 * u + w);
    ctx.quadraticCurveTo(0.45 * u, -0.12 * u + w, 0, 0);
    ctx.closePath();
    ctx.fillStyle = g.flat('pink');
    ctx.fill();
    g.ink(0.9);
  }, { pop: 0.95 });
  k.card([3.9, 5, -2.6], 0.6, 1.6, (g, ctx, u, l) => {
    ctx.translate(0, -0.8 * u);
    ctx.rotate(l.t * 0.25);
    ctx.beginPath();
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      ctx.moveTo(Math.cos(a) * 1.02 * u, Math.sin(a) * 1.02 * u);
      ctx.lineTo(Math.cos(a) * 1.3 * u, Math.sin(a) * 1.3 * u);
    }
    g.ink(0.9);
    ctx.beginPath();
    ctx.arc(0, 0, 0.8 * u, 0, TAU);
    ctx.fillStyle = g.flat('autumn');
    ctx.fill();
    g.ink();
  }, { pop: 0.9 });
  const cloud = (x: number, y: number, z: number, s: number, d: number) =>
    k.puff([[x, y + 0.12 * s, z, 0.8 * s], [x - 0.8 * s, y - 0.1 * s, z, 0.55 * s], [x + 0.85 * s, y - 0.08 * s, z, 0.6 * s]], 'white', { curls: 1, pop: 0.8, move: (l) => ({ x: Math.sin(l.t * 0.4 + d) * 0.35 }) });
  cloud(-3.9, 5, 1.4, 1, 0);
  cloud(1.2, 5.6, -3.4, 0.85, 2);
  const lollipop = (x: number, z: number, h: number, r: number) => {
    k.shadow(x, z, r * 0.8);
    k.stick([[x, 0.05, z], [x, h, z]], 0.14, 'wood');
    k.puff([[x, h + r * 0.7, z, r]], 'leaf', { curls: 1 });
  };
  lollipop(-4.3, 0.9, 1.1, 0.7);
  lollipop(-3.7, 2, 0.7, 0.5);
  lollipop(4.4, -2, 0.9, 0.6);

  // トップの住人が、いつもの順番で並ぶ（フェレットの席は、開くと埋まる）
  const seat = (t: number, front = 0): [number, number] => [1.3 + t * 0.766 + front * 0.64, 1.8 - t * 0.643 + front * 0.77];
  (['dolphin', 'tai', 'whale', null, 'penguin', 'sloth', 'cat', 'dog'] as (ActorId | null)[]).forEach((id, i) => {
    if (!id) return;
    const t = -4.3 + i * 1.23;
    const [x, z] = seat(t, Math.cos(t / 3.2) * 0.9 - 0.3);
    k.shadow(x, z, 0.62);
    // 開いたら、左から順にぴょん
    const hop = (l: Live) => Math.max(0, Math.sin((l.since - 0.8 - i * 0.12) * 5.2)) * (l.open > 0.3 && loop(l.since - 0.8 - i * 0.12, 3.6) < 0.61 ? 1 : 0);
    k.actor(id, [x, 0, z], 0.74, { pop: 0.75 + i * 0.03, move: (l) => ({ y: hop(l) * 0.85 }), squash: (l) => -hop(l) * 0.08 }).over();
  });
  k.flower(3.8, 3.6, 'pink', 0.6).flower(2.6, 4.5, 'yellow', 0.6).flower(0.4, 4.6, 'white', 0.5).flower(4.6, 1.8, 'white', 0.55).flower(4.3, 4.5, 'white', 0.5).flower(-3.4, 4.3, 'pink', 0.6);
  const [fx, fz] = seat(-4.3 + 3 * 1.23, 0.6);
  return { items: k.items, ferret: () => [fx, 0, fz] };
}

/* ---------- Pushly：わすれたころに、知らせてくれるスマホ ---------- */
function pushly(): HakoScene {
  const k = new Kit();
  const tiles: Mark[] = Array.from({ length: 4 }, (_, i) => [line('y+', [[(i + 1) * 2, 0], [(i + 1) * 2, 10]], 0.35), line('y+', [[0, (i + 1) * 2], [10, (i + 1) * 2]], 0.35)]).flat();
  k.box([0, -1.5, 0], [10, 1.5, 10], { all: 'pink', 'y+': 'blush' }, { marks: tiles, pop: 0 });

  const ringing = (l: Live) => { const q = loop(l.t, 5); return smooth(0.2, 0.4, q) * (1 - smooth(1.6, 2.1, q)); };
  // スマホ：予定のカードと、残り日数の輪
  const X = -1.7;
  const at = (u: number) => X - 1.85 + u;
  const box = (u0: number, v0: number, u1: number, v1: number, r: number) => pill(at(u0), v0, at(u1), v1, r);
  const count = (v: number, r: number, c: string, part: number, d: number): Mark[] => {
    const arc = Array.from({ length: 25 }, (_, i): UV => { const a = Math.PI / 2 - (i / 24) * TAU * part; return [at(2.95) + Math.cos(a) * r, v + Math.sin(a) * r]; });
    return [{ on: 'z+', pts: ring(at(2.95), v, r, 20), fill: 'white', ink: 0.35 }, { on: 'z+', pts: ring(at(2.95), v, r * 0.72, 18), fill: c, ink: 0 }, line('z+', arc, 1.5, written(0.5 + d, 0.9))];
  };
  k.shadow(X, -2.3, 2.3, 0.8);
  k.box([X, 0, -2.5], [2.6, 0.35, 1.3], 'peach');
  k.prism('xy', pill(X - 1.85, 0.35, X + 1.85, 7.2, 0.5), -2.75, -2.3, 'slate', {
    cap: 'white', pop: 0.45,
    marks: [
      { on: 'z+', pts: box(0.17, 0.52, 3.53, 7.03, 0.4), fill: 'blush', ink: 0.7 },
      { on: 'z+', pts: box(1.35, 6.62, 2.35, 6.86, 0.12), fill: 'ink', ink: 0 },
      ...[['ink', 0.4, 1.1], ['white', 1.2, 2.05], ['white', 2.15, 3.2]].map(([c, a, b]): Mark => ({ on: 'z+', pts: box(a as number, 5.95, b as number, 6.32, 0.17), fill: c as string, ink: 0.45 })),
      { on: 'z+', pts: box(0.36, 4.35, 3.4, 5.7, 0.24), fill: 'white', ink: 0.8 },
      line('z+', [[at(0.65), 5.2], [at(1.85), 5.2]], 1), line('z+', [[at(0.65), 4.82], [at(1.5), 4.82]], 0.6),
      ...count(5.02, 0.4, 'pink', 1, 0),
      ...[3.15, 2.1].flatMap((v, i): Mark[] => [
        { on: 'z+', pts: box(0.36, v, 3.4, v + 0.92, 0.2), fill: 'white', ink: 0.6 },
        line('z+', [[at(0.6), v + 0.2], [at(0.6), v + 0.72]], 1.2),
        line('z+', [[at(0.85), v + 0.58], [at(1.8), v + 0.58]], 0.8), line('z+', [[at(0.85), v + 0.3], [at(1.5), v + 0.3]], 0.5),
        ...count(v + 0.46, 0.29, ['peach', 'leaf'][i], [0.8, 0.45][i], 0.3 + i * 0.3),
      ]),
      { on: 'z+', pts: box(0.36, 0.82, 3.4, 1.62, 0.32), fill: 'white', ink: 0.6 },
      ...[0.85, 1.55, 2.2, 2.9].map((u, i): Mark => ({ on: 'z+', pts: ring(at(u), 1.22, 0.17, 10), fill: ['autumn', 'blue', 'leaf', 'pink'][i], ink: 0.5 })),
      // うしろは、アプリのアイコン
      { on: 'z-', pts: ring(X, 3.9, 1.05, 24), fill: 'white', ink: 1.4 },
      { on: 'z-', pts: [[X - 0.55, 4.3], [X - 0.05, 3.25], [X + 0.3, 3.55]], fill: 'ink', ink: 0.6 },
      { on: 'z-', pts: ring(X - 0.74, 4.64, 0.26, 12), fill: 'teal', ink: 0.7 },
      { on: 'z-', pts: ring(X + 1.2, 6.45, 0.26, 12), fill: 'slate', ink: 0.7 },
    ],
  });
  // お知らせが、ぽんと出てくる
  ([[1.6, 5.3, -1.9, 'pink'], [2.3, 4, -1.5, 'leaf'], [1.7, 2.75, -1.1, 'blue']] as const).forEach(([x, y, z, c], i) => {
    const come = (l: Live) => { const q = loop(l.t - i * 0.28, 5); return smooth(0.25, 0.55, q) * (1 - smooth(4.2, 4.5, q)); };
    k.prism('xy', pill(x - 1.15, y, x + 1.15, y + 0.95, 0.25), z, z + 0.18, 'white', {
      pop: 0.9,
      move: (l) => ({ x: (1 - come(l)) * -1.2, y: Math.sin(l.t * 1.6 + i) * 0.07, s: Math.max(0.001, come(l) * (1 + Math.sin(come(l) * Math.PI) * 0.18)) }),
      marks: [
        { on: 'z+', pts: pill(x - 0.97, y + 0.2, x - 0.42, y + 0.75, 0.14), fill: c, ink: 0.6 },
        line('z+', [[x - 0.2, y + 0.62], [x + 0.85, y + 0.62]], 0.8), line('z+', [[x - 0.2, y + 0.32], [x + 0.5, y + 0.32]], 0.55),
        { on: 'z-', pts: pill(x - 0.97, y + 0.2, x - 0.42, y + 0.75, 0.14), fill: c, ink: 0.6 },
      ],
    });
  });
  // ベル
  k.shadow(3.9, -3.2, 0.9);
  k.stick([[3, 0.1, -3.4], [3, 3.4, -3.4], [4.7, 3.4, -3.4], [4.7, 0.1, -3.4]], 0.18, 'wood');
  k.card([3.85, 1.4, -3.2], 0.3, 1.9, (g, ctx, u, l) => {
    ctx.translate(0, -1.85 * u);
    ctx.rotate(Math.sin(l.t * 17) * 0.3 * ringing(l));
    ctx.beginPath();
    ctx.arc(0, 1.42 * u, 0.2 * u, 0, TAU);
    ctx.fillStyle = g.flat('rose');
    ctx.fill();
    g.ink(0.9);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(-0.62 * u, 0.05 * u, -0.5 * u, 0.85 * u, -0.8 * u, 1.32 * u);
    ctx.quadraticCurveTo(0, 1.52 * u, 0.8 * u, 1.32 * u);
    ctx.bezierCurveTo(0.5 * u, 0.85 * u, 0.62 * u, 0.05 * u, 0, 0);
    ctx.fillStyle = g.flat('autumn');
    ctx.fill();
    g.ink();
    if (ringing(l) < 0.3) return;
    ctx.beginPath();
    [-1, 1].forEach((d) => { ctx.moveTo(d * 1.02 * u, 0.4 * u); ctx.quadraticCurveTo(d * 1.22 * u, 0.7 * u, d * 1.12 * u, 1.02 * u); });
    g.ink(0.9);
  }, { pop: 0.85 });
  // カレンダー
  k.shadow(-3.6, 2.2, 1.2);
  k.box([-3.6, 0, 2.2], [2.3, 2, 0.6], 'white', {
    ry: 0.45,
    marks: [
      { on: 'z+', pts: rect(0, 1.5, 2.3, 2), fill: 'rose' },
      ...[0.5, 1.15, 1.8].map((u) => line('z+', [[u, 1.85], [u, 2.12]], 1.1)),
      ...Array.from({ length: 12 }, (_, i): Mark => ({ on: 'z+', pts: rect(0.24 + (i % 4) * 0.48, 1.04 - Math.floor(i / 4) * 0.42, 0.56 + (i % 4) * 0.48, 1.3 - Math.floor(i / 4) * 0.42), fill: i === 6 ? 'autumn' : 'mist', ink: 0.35 })),
      { on: 'z+', pts: ring(1.36, 0.75, 0.29, 14), ink: 1, grow: written(1, 0.7) },
    ],
  });
  // 通知のスイッチ
  k.flat(pill(-0.4, 2.9, 2, 4.1, 0.6), 'leaf', { ink: 0.9 });
  k.turn([0.2, 0.02, 3.5], [[0.5, 0], [0.5, 0.26]], ['white'], { move: (l) => ({ x: 1.2 * smooth(0.1, 0.35, loop(l.t, 5)) * (1 - smooth(4.5, 4.8, loop(l.t, 5))) }) });
  // うとうとしていたナマケモノが、気づいて起きる
  k.shadow(2.9, 1, 1.6);
  k.turn([2.9, 0, 1], [[1.35, 0], [1.55, 0.2], [1.3, 0.42]], ['blue'], { cap: 'blue' });
  k.actor('sloth', [2.9, 0.38, 1], 1.35, {
    move: (l) => ({ y: ringing(l) * Math.abs(Math.sin(l.t * 7)) * 0.4 }),
    squash: (l) => 0.07 * (1 - ringing(l)) + Math.sin(l.t * 1.5) * 0.02,
  }).over();
  return { items: k.items, ferret: () => [-1.1, 0, 0.9] };
}

/* ---------- 深層区：水にしずんだ街 ---------- */
function deep(): HakoScene {
  const k = new Kit();
  const sea = new Kit();
  const F = -1.2;                          // 海の底
  const TOP = 5;                           // 水面
  k.box([0, -2.1, 0], [10, 0.9, 10], { all: 'dusk', 'y+': 'bed' }, { pop: 0 });

  const tower = (x: number, z: number, w: number, h: number, d: number, c: string, seed: number) => {
    const win = (on: Mark['on'], len: number): Mark[] => {
      const n = Math.max(2, Math.round(len / 0.55));
      const m = Math.floor((h - 0.4) / 0.62);
      return Array.from({ length: n * m }, (_, i): Mark => {
        const u = ((i % n) + 0.5) * (len / n);
        const v = 0.45 + Math.floor(i / n) * 0.62;
        const lit = hash(i * 3 + seed + len);
        return { on, pts: rect(u - 0.13, v - 0.15, u + 0.13, v + 0.15), fill: lit > 0.55 ? 'autumn' : lit > 0.42 ? 'pink' : 'abyss', ink: 0.35 };
      });
    };
    sea.box([x, F, z], [w, h, d], c, { marks: [...win('z+', w), ...win('x+', d), ...win('z-', w), ...win('x-', d)] });
  };
  tower(-3.3, -3.4, 2, 5, 1.9, 'slate', 1);
  tower(-0.7, -3.7, 1.7, 3.6, 1.5, 'lilac', 2);
  tower(1.6, -3.5, 1.5, 4.5, 1.6, 'slate', 3);
  tower(3.9, -3.6, 1.6, 2.5, 1.5, 'mist', 4);
  tower(-3.9, 0.9, 1.6, 2.7, 1.6, 'lilac', 5);
  // ネオンの看板
  const neon = (x: number, y: number, z: number, w: number, h: number, c: string, d: number) => sea.box([x, y, z], [w, h, 0.18], c, { pop: 0.8, marks: [line('z+', [[w * 0.3, h * 0.75], [w * 0.7, h * 0.75]], 0.6), line('z+', [[w * 0.3, h * 0.5], [w * 0.7, h * 0.5]], 0.6), line('z+', [[w * 0.3, h * 0.25], [w * 0.7, h * 0.25]], 0.6)], move: (l) => ({ y: Math.sin(l.t * 2 + d) * 0.03 }) });
  neon(-2.7, 1.1, -2.3, 0.5, 1.7, 'rose', 0);
  neon(1.9, 0.9, -2.55, 0.5, 1.6, 'green', 2);
  // しずんだ高架
  [-4.2, -1.4, 1.4, 4.2].forEach((x) => sea.box([x, F, -1.35], [0.4, 1.35, 0.6], 'grey'));
  sea.box([0, F + 1.35, -1.35], [9.7, 0.3, 1.2], 'grey', { marks: [line('z+', [[0, 0.15], [9.7, 0.15]], 0.45), ...[0.8, 2.6, 4.4, 6.2, 8].map((u): Mark => ({ on: 'y+', pts: rect(u, 0.52, u + 0.9, 0.68), fill: 'white', ink: 0 }))] });
  // 沈没船
  const tilt = ([a, y]: UV): UV => [2.7 + a * 0.97 - y * 0.24, F + 0.42 + a * 0.24 + y * 0.97];
  sea.prism('xy', ([[-1.5, -0.1], [1.2, -0.1], [1.9, 1], [-1.8, 1]] as UV[]).map(tilt), 2.1, 3.7, 'peach', { marks: [-0.9, 0, 0.9].map((a): Mark => ({ on: 'z+', pts: ring(...tilt([a, 0.5]), 0.19, 10), fill: 'abyss', ink: 0.6 })) });
  const mast = [tilt([0, 1]), tilt([0, 2.9])];
  sea.stick([[mast[0][0], mast[0][1] + 0.1, 2.9], [mast[1][0], mast[1][1], 2.9]], 0.14, 'wood');
  // 熱水噴出孔
  sea.turn([-1.2, F, 3.4], [[0.95, 0], [0.6, 0.7], [0.36, 1.25]], ['cow', 'brownp'], { cap: 'rose' });
  sea.card([-1.2, 0.1, 3.4], 0.3, 4, (g, ctx, u, l) => {
    for (let i = 0; i < 6; i++) {
      const q = loop(l.t * 0.24 + i / 6, 1);
      ctx.beginPath();
      ctx.arc(Math.sin(q * 9 + i * 2) * 0.26 * u, -q * 3.9 * u, (0.1 + q * 0.17) * u * smooth(0, 0.12, q), 0, TAU);
      ctx.fillStyle = 'rgba(255,255,255,.55)';
      ctx.fill();
      g.ink(0.6);
    }
  }, { pop: 0.9 });
  // くらげは7ひき（7つの視点）
  ([[-1.9, 1.2, 1.9, 0.62, 'pink'], [0.4, 2.7, 0.9, 0.78, 'pink'], [3.9, 1.7, 0.6, 0.5, 'green'], [2.4, 3.2, -1, 0.45, 'lilac'], [-4.1, 3, 3.1, 0.5, 'green'], [0.9, 0.3, 3.9, 0.42, 'lilac'], [4.2, 3.3, 3, 0.48, 'pink']] as const).forEach(([x, y, z, r, c], i) =>
    sea.card([x, y - r * 1.3, z], r * 0.8, r * 2.2, (g, ctx, u, l) => {
      const p = l.t * 1.9 + i * 1.3;
      const s = r * u;
      const sq = Math.sin(p) * 0.12;
      ctx.translate(0, -1.3 * s);
      const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, s * 2.3);
      glow.addColorStop(0, 'rgba(255,255,255,.75)');
      glow.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(-s * 2.3, -s * 2.3, s * 4.6, s * 4.6);
      ctx.beginPath();
      [-0.6, -0.2, 0.2, 0.6].forEach((a, n) => {
        ctx.moveTo(a * s, 0);
        for (let j = 1; j <= 6; j++) ctx.lineTo((a + Math.sin(p * 1.1 - j * 0.8 + n) * 0.13) * s, (j / 6) * (1.25 - Math.abs(a) * 0.4) * s);
      });
      g.ink(0.7);
      ctx.beginPath();
      ctx.moveTo(-s * (1 + sq), 0.08 * s);
      ctx.bezierCurveTo(-s * (1 + sq), -1.25 * s * (1 - sq), s * (1 + sq), -1.25 * s * (1 - sq), s * (1 + sq), 0.08 * s);
      ctx.quadraticCurveTo(0.67 * s, 0.26 * s, 0.33 * s, 0.05 * s);
      ctx.quadraticCurveTo(0, 0.26 * s, -0.33 * s, 0.05 * s);
      ctx.quadraticCurveTo(-0.67 * s, 0.26 * s, -s * (1 + sq), 0.08 * s);
      ctx.fillStyle = g.flat(c);
      ctx.fill();
      g.ink(0.9);
      ctx.fillStyle = '#4a3a30';
      [-0.3, 0.3].forEach((a) => { ctx.beginPath(); ctx.arc(a * s, -0.28 * s, 0.085 * s, 0, TAU); ctx.fill(); });
    }, { pop: 0.9, move: (l) => ({ y: Math.sin(l.t * 0.95 + i * 1.3) * 0.28, x: Math.sin(l.t * 0.4 + i) * 0.14 }) })
  );
  // ライトで照らしながら進む探査機
  sea.card([0, 1.9, 2.3], 0.6, 1.2, (g, ctx, u, l) => {
    const dir = Math.cos(l.t * 0.42) * Math.cos(l.yaw) >= 0 ? 1 : -1;
    ctx.translate(0, -0.6 * u);
    ctx.scale(dir * Math.max(0.35, Math.min(1, Math.abs(Math.cos(l.t * 0.42)) * 3)), 1);
    const beam = ctx.createLinearGradient(0.6 * u, 0, 3.8 * u, 0.7 * u);
    beam.addColorStop(0, 'rgba(255,246,205,.9)');
    beam.addColorStop(1, 'rgba(255,246,205,0)');
    ctx.beginPath();
    ctx.moveTo(0.72 * u, 0.08 * u);
    ctx.lineTo(3.9 * u, -0.35 * u);
    ctx.lineTo(3.6 * u, 1.85 * u);
    ctx.closePath();
    ctx.fillStyle = beam;
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-0.95 * u, 0);
    ctx.lineTo(-1.35 * u, -0.34 * u);
    ctx.lineTo(-1.35 * u, 0.34 * u);
    ctx.closePath();
    ctx.fillStyle = g.flat('rose');
    ctx.fill();
    g.ink(0.9);
    ctx.beginPath();
    ctx.rect(-0.25 * u, -0.88 * u, 0.5 * u, 0.42 * u);
    ctx.fill();
    g.ink(0.9);
    ctx.beginPath();
    ctx.ellipse(0, 0, 0.98 * u, 0.56 * u, 0, 0, TAU);
    ctx.fillStyle = g.flat('autumn');
    ctx.fill();
    g.ink();
    [-0.42, 0.3].forEach((a, i) => { ctx.beginPath(); ctx.arc(a * u, -0.04 * u, (i ? 0.27 : 0.17) * u, 0, TAU); ctx.fillStyle = g.flat('white'); ctx.fill(); g.ink(0.8); });
  }, { pop: 0.9, move: (l) => ({ x: Math.sin(l.t * 0.42) * 2.7, y: Math.sin(l.t * 1.1) * 0.14 }) });
  k.water(-5, -5, 5, 5, sea, { y0: F, y1: TOP, tint: 'deep', back: 'abyss', floor: 'bed', glass: 0.12 });
  // 水面には、のぞきに来た小舟
  const bob = (l: Live) => ({ y: Math.sin(l.t * 1.3) * 0.06 });
  k.prism('xy', [[-4.5, TOP + 0.75], [-1.9, TOP + 0.75], [-2.35, TOP], [-4.05, TOP]], 2.3, 3.5, 'pink', { move: bob, pop: 0.7 });
  return { items: k.items, ferret: (l) => [-3.2, TOP + 0.55 + bob(l).y, 2.9] };
}

/* ---------- 本日の太陽系：惑星は、きょうの日付どおりの場所にいる ---------- */
// [軌道の半径（見やすく縮めたもの）, 大きさ, 色, J2000での平均黄経(度), 1日に進む角度(度)]
const PLANETS: [number, number, string, number, number][] = [
  [1.6, 0.18, 'grey', 252.25, 4.0923345],
  [2.15, 0.27, 'cream', 181.98, 1.6021303],
  [2.75, 0.31, 'blue', 100.46, 0.9856091],
  [3.35, 0.24, 'rose', 355.45, 0.5240384],
  [4.15, 0.62, 'peach', 34.4, 0.0830853],
  [4.95, 0.5, 'yellow', 49.94, 0.0334441],
  [5.5, 0.36, 'teal', 313.23, 0.0117283],
  [6, 0.36, 'deep', 304.88, 0.005981],
];
function solar(): HakoScene {
  const k = new Kit();
  const today = (Date.now() - Date.UTC(2000, 0, 1, 12)) / 864e5;
  const sky: Mark[] = (['y+', 'z+', 'x+', 'z-', 'x-'] as const).flatMap((on, s) =>
    Array.from({ length: on === 'y+' ? 26 : 7 }, (_, i): Mark => {
      const h = on === 'y+' ? 10 : 1.4;
      const r = 0.1 + hash(i * 5 + s) * 0.17;
      return { on, pts: star(0.4 + hash(i * 7 + s * 13) * 9.2, 0.3 + hash(i * 11 + s * 5 + 2) * (h - 0.6), r), fill: i % 3 ? 'white' : 'autumn', ink: 0 };
    })
  );
  k.box([0, -1.4, 0], [10, 1.4, 10], { all: 'dusk', 'y+': 'night' }, { marks: sky, pop: 0 });
  // 台座と太陽
  const Y = 3;
  k.shadow(0, 0, 1.6);
  k.turn([0, 0, 0], [[1.35, 0], [1.15, 0.35]], ['wood'], { cap: 'sand' });
  k.turn([0, 0.36, 0], [[0.3, 0], [0.16, 0.4], [0.16, 1.7]], ['wood']);
  PLANETS.forEach(([r]) => k.flat(ring(0, 0, r, 48), null, { ink: 0.5, y: Y, pop: 0.6 }));
  k.card([0, Y - 0.95, 0], 0.7, 1.9, (g, ctx, u, l) => {
    ctx.translate(0, -0.95 * u);
    const glow = ctx.createRadialGradient(0, 0, 0.5 * u, 0, 0, 2 * u);
    glow.addColorStop(0, 'rgba(248,224,140,.85)');
    glow.addColorStop(1, 'rgba(248,224,140,0)');
    ctx.globalAlpha = g.bloom;
    ctx.fillStyle = glow;
    ctx.fillRect(-2 * u, -2 * u, 4 * u, 4 * u);
    ctx.globalAlpha = 1;
    ctx.save();
    ctx.rotate(l.t * 0.3);
    ctx.beginPath();
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      const b = 1.32 + (i % 2) * 0.14;
      ctx.moveTo(Math.cos(a) * 1.12 * u, Math.sin(a) * 1.12 * u);
      ctx.lineTo(Math.cos(a) * b * u, Math.sin(a) * b * u);
    }
    g.ink(0.8);
    ctx.restore();
    ctx.beginPath();
    ctx.arc(0, 0, 0.95 * u, 0, TAU);
    ctx.fillStyle = g.flat('autumn');
    ctx.fill();
    g.ink();
    ctx.fillStyle = '#4a3a30';
    [-0.3, 0.3].forEach((a) => { ctx.beginPath(); ctx.ellipse(a * u, -0.05 * u, 0.08 * u, 0.1 * u, 0, 0, TAU); ctx.fill(); });
    ctx.fillStyle = 'rgba(240,160,152,.6)';
    [-0.55, 0.55].forEach((a) => { ctx.beginPath(); ctx.ellipse(a * u, 0.16 * u, 0.14 * u, 0.09 * u, 0, 0, TAU); ctx.fill(); });
    ctx.beginPath();
    ctx.arc(0, 0.08 * u, 0.16 * u, 0.3, Math.PI - 0.3);
    g.ink(0.8);
  }, { pop: 0.7 });
  // 開くと、少し前の空から進んできて、きょうの位置で止まる
  PLANETS.forEach(([r, size, c, l0, rate], i) => {
    const place = (l: Live) => {
      const back = l.open < 0.05 ? 0 : Math.pow(1 - clamp(l.since / 4), 3) * 220;
      const a = ((l0 + rate * (today - back)) * Math.PI) / 180;
      return { x: Math.cos(a) * r, z: -Math.sin(a) * r };
    };
    k.card([0, Y - size, 0], size * 0.8, size * 2, (g, ctx, u) => {
      const s = size * u;
      ctx.translate(0, -s);
      const halo = (from: number, to: number) => {
        ctx.beginPath();
        ctx.ellipse(0, 0, s * 1.75, s * 0.55, -0.25, from, to);
        ctx.strokeStyle = '#685040';
        ctx.lineWidth = 0.2 * u + g.lw;
        ctx.stroke();
        ctx.strokeStyle = g.flat('peach');
        ctx.lineWidth = 0.2 * u - g.lw * 0.8;
        ctx.stroke();
      };
      if (i === 5) halo(Math.PI, TAU);
      ctx.beginPath();
      ctx.arc(0, 0, s, 0, TAU);
      ctx.fillStyle = g.flat(c, 0.5);
      ctx.fill();
      ctx.save();
      ctx.clip();
      ctx.beginPath();
      ctx.arc(-s * 0.16, -s * 0.18, s * 0.95, 0, TAU);
      ctx.fillStyle = g.flat(c);
      ctx.fill();
      ctx.beginPath();
      if (i === 4) [-0.35, 0.05, 0.45].forEach((v) => { ctx.moveTo(-s, v * s); ctx.quadraticCurveTo(0, (v + 0.16) * s, s, v * s); });
      if (i === 2) { ctx.ellipse(-s * 0.3, -s * 0.2, s * 0.42, s * 0.3, 0.4, 0, TAU); ctx.fillStyle = g.flat('leaf'); ctx.fill(); }
      g.ink(0.6);
      ctx.restore();
      ctx.beginPath();
      ctx.arc(0, 0, s, 0, TAU);
      g.ink(0.95);
      if (i === 5) halo(0, Math.PI);
    }, { move: place, pop: 0.75 + i * 0.03 });
    k.shadow(0, 0, size * 0.8, size * 0.8, place);
  });
  // 天文台と、打ち上げを待つロケット
  k.shadow(-3.5, 3.4, 1.3);
  k.turn([-3.5, 0, 3.4], [[1.1, 0], [1.1, 0.85], [1, 1.25], [0.7, 1.62], [0.1, 1.8]], ['paper', 'sea', 'sea', 'sea']);
  k.shadow(3.9, -3.5, 0.7);
  ([[0.62, 0], [-0.62, 0], [0, 0.62]] as const).forEach(([a, b]) => k.stick([[3.9 + a * 0.6, 0.6, -3.5 + b * 0.6], [3.9 + a * 1.1, 0.08, -3.5 + b * 1.1]], 0.2, 'rose'));
  k.turn([3.9, 0.3, -3.5], [[0.36, 0], [0.5, 0.6], [0.44, 1.3], [0.05, 2.2]], ['white', 'white', 'rose'], { pop: 0.5 });
  // 望遠鏡で見あげるネコ
  k.shadow(3.4, 3.3, 1);
  k.actor('cat', [3.4, 0, 3.3], 1.1).over();
  k.stick([[1.55, 0.05, 4.2], [1.9, 1.05, 4]], 0.08, 'wood').stick([[2.25, 0.05, 4.2], [1.9, 1.05, 4]], 0.08, 'wood').stick([[1.9, 0.05, 3.5], [1.9, 1.05, 4]], 0.08, 'wood');
  k.stick([[2.3, 1.1, 4], [1.2, 1.75, 4]], 0.36, 'white', { pop: 0.85 });
  k.stick([[1.25, 1.72, 4.02], [1.05, 1.84, 4.02]], 0.46, 'rose', { pop: 0.87 });
  return { items: k.items, ferret: () => [4.2, 0, 0.6] };
}

/* ---------- ぷにえん：つついて、ひっぱって、投げて遊ぶ広場 ---------- */
function punien(): HakoScene {
  const k = new Kit();
  k.land(-5, -5, 5, 5, 'blush', { soil: 'pink', depth: 1.8, pebbles: false });
  k.flat(ring(0.2, 0.4, 3.9, 40), 'white', { ink: 0.5 });
  k.flat(ring(0.2, 0.4, 3.4, 40), 'blush', { ink: 0.35 });

  // すべり台
  k.shadow(-2.6, -3.4, 2.4, 1.1);
  k.box([-3.7, 0, -3.5], [1.5, 2.6, 1.5], 'lilac', { marks: [{ on: 'z+', pts: pill(0.4, 0, 1.1, 1.3, 0.3), fill: 'white', ink: 0.65 }, { on: 'x-', pts: pill(0.4, 0, 1.1, 1.3, 0.3), fill: 'white', ink: 0.65 }] });
  k.prism('zy', [[-4.35, 3.6], [-2.65, 3.6], [-3.5, 4.7]], -4.6, -2.8, 'pink', { pop: 0.7 });
  ([[-4.35, -4.15], [-3.05, -4.15], [-4.35, -2.85], [-3.05, -2.85]] as const).forEach(([x, z]) => k.stick([[x, 2.65, z], [x, 3.6, z]], 0.13, 'white', { pop: 0.62 }));
  k.prism('xy', [[-2.93, 0], [0.4, 0], [0.4, 0.2], [-2.93, 2.55]], -4.05, -2.95, 'yellow', { cap: 'yellow' });

  // トランポリンで、はねるうさぎ
  k.shadow(3, -2.5, 1.7);
  k.turn([3, 0, -2.5], [[1.5, 0], [1.6, 0.5]], ['blue'], { cap: 'white' });
  const jump = (l: Live) => loop(l.t * 0.95, 1);
  k.actor(PUNI.rabbit, [3, 0.5, -2.5], 1.05, {
    move: (l) => ({ y: Math.sin(jump(l) * Math.PI) * 2.1 }),
    squash: (l) => { const q = jump(l); return 0.32 * (1 - smooth(0, 0.14, q)) + 0.32 * smooth(0.88, 1, q) - 0.12 * Math.sin(q * Math.PI); },
  }).over();

  // 指でつつくと、ぷにっ
  const poke = (l: Live) => { const q = loop(l.t, 2.4); return smooth(0.5, 0.75, q) * (1 - smooth(1, 1.12, q)); };
  const wobble = (l: Live) => { const q = loop(l.t, 2.4) - 1.1; return q > 0 ? Math.sin(q * 17) * Math.exp(-q * 4.2) * -0.2 : 0; };
  k.shadow(-2.5, 1.9, 1.25);
  k.actor(PUNI.cat, [-2.5, 0, 1.9], 1.35, { squash: (l) => poke(l) * 0.24 + wobble(l) }).over();
  const push = (l: Live) => ({ y: (1 - poke(l)) * 0.75 + Math.sin(l.t * 2) * 0.05 });
  k.card([-2.5, 2.2, 1.9], 0.4, 2.6, (g, ctx, u) => {
    ctx.scale(u, u);
    const path = new Path2D('M -.21 -.2 Q 0 .12 .21 -.2 L .21 -.98 Q .42 -.72 .6 -.98 Q .86 -.78 1 -1.1 L 1.02 -1.7 Q 1 -2.2 .55 -2.25 L -.3 -2.25 Q -.76 -2.2 -.8 -1.75 Q -1.06 -1.42 -.94 -1.12 Q -.76 -.9 -.56 -1.2 L -.21 -1.5 Z');
    ctx.fillStyle = g.flat('white');
    ctx.fill(path);
    ctx.strokeStyle = '#685040';
    ctx.lineWidth = g.lw / u;
    ctx.lineJoin = 'round';
    ctx.stroke(path);
    ctx.stroke(new Path2D('M .21 -.98 L .21 -1.3 M .6 -.98 L .6 -1.28'));
    const cuff = new Path2D('M -.52 -2.24 L .76 -2.24 L .8 -2.62 L -.56 -2.62 Z');
    ctx.fillStyle = g.flat('pink');
    ctx.fill(cuff);
    ctx.stroke(cuff);
  }, { move: push, pop: 0.9 });

  // ひっぱって投げられたひよこは、弧をえがいて着地する
  const fly = (l: Live) => loop(l.t * 0.42, 1);
  const go = (q: number) => smooth(0.22, 0.24, q) * clamp((q - 0.22) / 0.4) - smooth(0.9, 0.98, q);
  const toss = (l: Live) => { const q = fly(l); const p = clamp(go(q)); return { x: -1.9 + p * 4.2, z: 4.1 - p * 3.4, y: q < 0.7 ? Math.sin(p * Math.PI) * 2.7 : Math.sin(p * Math.PI) * 0.5 }; };
  const flat = (l: Live) => ({ x: toss(l).x, z: toss(l).z });
  k.shadow(0, 0, 0.6, 0.6, flat);
  k.actor(PUNI.chick, [0, 0, 0], 0.72, {
    move: toss,
    squash: (l) => { const q = fly(l); return q < 0.22 ? -0.22 * smooth(0, 0.2, q) : q < 0.62 ? -0.06 : Math.sin((q - 0.62) * 48) * Math.exp(-(q - 0.62) * 13) * 0.32; },
  }).over();

  k.shadow(3.6, 1.8, 1.1);
  k.actor(PUNI.bear, [3.6, 0, 1.8], 1.2, { squash: (l) => Math.sin(l.t * 2.6) * 0.05 }).over();
  k.shadow(1.6, 4, 0.8);
  k.actor('penguin', [1.6, 0, 4], 0.85, { squash: (l) => Math.sin(l.t * 2.6 + 2) * 0.06 }).over();

  // 風船
  ([[-4.4, 4.4, -0.7, 'pink'], [-3.8, 5, -1.1, 'lilac'], [-4.7, 5.4, -1.3, 'yellow']] as const).forEach(([x, y, z, c], i) => {
    const sway = (l: Live) => Math.sin(l.t * 0.9 + i * 1.2) * 0.16;
    k.stick((l) => [[-4.3, 0.1, -1], [x + 0.05, y * 0.5, z], [x + sway(l), y - 0.65, z]], 0.04, 'white', { box: [x - 0.1, 0, z - 0.02, x + 0.1, y - 0.66, z + 0.02], pop: 0.8 });
    k.card([x, y - 0.65, z], 0.4, 1.4, (g, ctx, u, l) => {
      ctx.translate(sway(l) * u, 0);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(-0.95 * u, -0.6 * u, -0.72 * u, -1.55 * u, 0, -1.12 * u);
      ctx.bezierCurveTo(0.72 * u, -1.55 * u, 0.95 * u, -0.6 * u, 0, 0);
      ctx.fillStyle = g.flat(c);
      ctx.fill();
      g.ink();
      ctx.beginPath();
      ctx.arc(-0.27 * u, -0.92 * u, 0.13 * u, 0, TAU);
      ctx.fillStyle = 'rgba(255,255,255,.9)';
      ctx.fill();
    }, { pop: 0.88 });
  });
  k.flower(4.4, 4.4, 'pink', 0.6).flower(-4.4, 4.4, 'yellow', 0.6).flower(4.5, -0.4, 'white', 0.6).flower(-0.6, -4.6, 'pink', 0.6).flower(-4.4, 3, 'white', 0.5);
  return { items: k.items, ferret: () => [0.5, 0, 0.1] };
}

/** 作品の id ごとの箱庭と、足もとの影の色 */
export const WORK_HAKO: Record<string, { scene: () => HakoScene; tone: string }> = {
  '1': { scene: farm, tone: 'yellow' },
  '3': { scene: portfolio, tone: 'green' },
  pushly: { scene: pushly, tone: 'peach' },
  shinsouku: { scene: deep, tone: 'sea' },
  hakoniwa: { scene: solar, tone: 'lilac' },
  punien: { scene: punien, tone: 'pink' },
};

/* 箱庭を描く、小さな3Dエンジン（Canvas 2D・ライブラリなし）。
   立体は、サイトの線画と同じ茶色い線とパステルの面で描く。動物は紙人形のように、いつもこちらを向く。
   座標は x: 右 / y: 上 / z: 手前。土台はおよそ 10 × 10、地面が y = 0。 */
import { ACTORS, COLORS, type ActorDef, type ActorId } from './heroActors';
import { INK } from './inkMotifs';

export type V3 = readonly [number, number, number];
export type UV = readonly [number, number];
/** 時刻（秒）・開いてからの秒数・開き具合（0〜1）・いまの向き */
export type Live = { t: number; since: number; open: number; yaw: number };
export type Pose = { x?: number; y?: number; z?: number; ry?: number; s?: number; sy?: number };
export type Side = 'x+' | 'x-' | 'y+' | 'z+' | 'z-';
/** 面に描く絵。座標は、面を外から見たときの左下が原点 */
export type Mark = { on: Side; pts: UV[]; fill?: string; ink?: number; open?: boolean; grow?: (l: Live) => number };
type Marks = Mark[] | ((l: Live) => Mark[]);
type Move = (l: Live) => Pose;
type Bounds = [number, number, number, number, number, number];
export type Item = { box: Bounds; move?: Move; paint: (g: Pen, l: Live) => void; pop: number };
/** 動物の絵。トップの動物の名前か、同じ形式で描いた絵 */
export type Sprite = Omit<ActorDef, 'id'> & { id: string };
export type HakoScene = { items: Item[]; ferret: (l: Live) => V3 };

const DIST = 40;
const TAU = Math.PI * 2;
export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const outBack = (t: number) => 1 + 2.4 * Math.pow(t - 1, 3) + 1.4 * Math.pow(t - 1, 2);
export const hash = (i: number) => {
  const v = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
};

/* ---------- 色 ---------- */
export const PAINT: Record<string, string> = {
  ...COLORS,
  grass: '#cdeccd',
  leaf: '#bfe6c0',
  autumn: '#f8e08c',
  field: '#f3efc4',
  soil: '#f0d6bd',
  wood: '#f0d2b0',
  sand: '#fbf1d6',
  seabed: '#e2efe6',
  paper: '#fffdf8',
  wall: '#fbe4dd',
  floor: '#fbeeda',
  mint: '#dcf3e4',
  grey: '#e4e6e6',
  ink: '#4a3a30',
  mist: '#dcecf1',
  blush: '#fdeeea',
  lilac: '#d8cdf0',
  night: '#b4bfe8',
  dusk: '#9aa8da',
  deep: '#7ea4cf',
  abyss: '#6f93c2',
  bed: '#a9b9d6',
  cow: '#a8978c',
  teal: '#8fd0d4',
};
type RGB = [number, number, number];
const rgb: Record<string, RGB> = {};
for (const [k, v] of Object.entries(PAINT)) {
  rgb[k] = [parseInt(v.slice(1, 3), 16), parseInt(v.slice(3, 5), 16), parseInt(v.slice(5, 7), 16)];
}
const tones = new Map<string, string>();
/** 明るさ m（0: 影 〜 1: 光）と、色の乗り具合 bloom から色を決める */
function tone(c: string, m: number, bloom: number) {
  const key = `${c}${Math.round(m * 14)}_${Math.round(bloom * 10)}`;
  let out = tones.get(key);
  if (!out) {
    const base = rgb[c] ?? rgb.white;
    const lit = smooth(0.28, 0.82, m);
    const up = smooth(0.82, 0.95, m) * 0.16;
    const mul = [lerp(0.87, 1, lit), lerp(0.82, 1, lit), lerp(0.85, 1, lit)];
    const v = base.map((n, i) => Math.round(lerp(255, lerp(n * mul[i], 255, up), bloom)));
    out = `rgb(${v[0]},${v[1]},${v[2]})`;
    tones.set(key, out);
  }
  return out;
}
const LIGHT: V3 = [-0.43, 0.77, 0.47];

/* ---------- ペン（カメラと、いま描いているものの姿勢） ---------- */
export class Pen {
  k = 1;                                   // 1目盛りの大きさ(px)
  lw = 1.5;
  bloom = 1;
  x = 0;
  y = 0;
  u = 1;                                   // その場所での1目盛り(px)
  private cx = 0;
  private cy = 0;
  private cs = 1;
  private sn = 0;
  private cp = 1;
  private sp = 0;
  private yaw = 0;
  private p = { x: 0, y: 0, z: 0, s: 1, sy: 1, c: 1, n: 0, ry: 0 };
  private a: V3 = [0, 0, 0];

  constructor(readonly ctx: CanvasRenderingContext2D) {}

  aim(yaw: number, pitch: number, k: number, cx: number, cy: number, bloom: number) {
    this.yaw = yaw;
    this.cs = Math.cos(yaw);
    this.sn = Math.sin(yaw);
    this.cp = Math.cos(pitch);
    this.sp = Math.sin(pitch);
    this.k = k;
    this.cx = cx;
    this.cy = cy;
    this.bloom = bloom;
    this.lw = clamp(k * 0.072, 1.1, 2.1);
  }

  eye(): V3 {
    return [-this.sn * this.cp * DIST, this.sp * DIST, this.cs * this.cp * DIST];
  }

  hold(pose: Pose | undefined, anchor: V3, pop: number) {
    const p = this.p;
    p.x = pose?.x ?? 0;
    p.y = pose?.y ?? 0;
    p.z = pose?.z ?? 0;
    p.s = (pose?.s ?? 1) * pop;
    p.sy = pose?.sy ?? 1;
    p.ry = pose?.ry ?? 0;
    p.c = Math.cos(p.ry);
    p.n = Math.sin(p.ry);
    this.a = anchor;
  }

  /** 立体の座標を、画面の x / y にする */
  to(X: number, Y: number, Z: number) {
    const { p, a } = this;
    const dx = X - a[0];
    const dz = Z - a[2];
    const x = (dx * p.c + dz * p.n) * p.s + a[0] + p.x;
    const y = (Y - a[1]) * p.s * p.sy + a[1] + p.y;
    const z = (-dx * p.n + dz * p.c) * p.s + a[2] + p.z;
    const xr = x * this.cs + z * this.sn;
    const zr = -x * this.sn + z * this.cs;
    const f = DIST / (DIST - (zr * this.cp + y * this.sp));
    this.u = this.k * f;
    this.x = this.cx + xr * this.u;
    this.y = this.cy + (zr * this.sp - y * this.cp) * this.u;
    return this;
  }

  get size() {
    return this.p.s;
  }

  shade(c: string, n: V3, steps = 0) {
    const a = this.yaw + this.p.ry;
    const cs = Math.cos(a);
    const sn = Math.sin(a);
    let m = 0.5 + 0.5 * ((n[0] * cs + n[2] * sn) * LIGHT[0] + n[1] * LIGHT[1] + (-n[0] * sn + n[2] * cs) * LIGHT[2]);
    if (steps) m = (Math.floor(m * steps) + 0.6) / steps;
    return tone(c, m, this.bloom);
  }

  flat(c: string, m = 0.8) {
    return tone(c, m, this.bloom);
  }

  ink(w = 1) {
    const { ctx } = this;
    ctx.strokeStyle = INK;
    ctx.lineWidth = this.lw * w;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();
  }

  /** 手で引いたように、ほんの少したわむ線 */
  hand(ax: number, ay: number, bx: number, by: number, seed: number) {
    const dx = bx - ax;
    const dy = by - ay;
    const l = Math.hypot(dx, dy) || 1;
    const o = (hash(seed) - 0.5) * 2 * Math.min(l * 0.04, this.lw * 1.3);
    this.ctx.moveTo(ax, ay);
    this.ctx.quadraticCurveTo((ax + bx) / 2 - (dy / l) * o, (ay + by) / 2 + (dx / l) * o, bx, by);
  }

  /** 中心 (x, y) を動かさずに、z 倍で描く（虫めがね用） */
  zoom(x: number, y: number, z: number, draw: () => void) {
    const { k, cx, cy } = this;
    this.k = k * z;
    this.cx = x + (cx - x) * z;
    this.cy = y + (cy - y) * z;
    draw();
    this.k = k;
    this.cx = cx;
    this.cy = cy;
  }
}

/* ---------- 多面体 ---------- */
type Face = { i: number[]; n: V3; c: string; marks: { m: Mark; p: V3[] }[] };
type Edge = { a: number; b: number; f: number; g: number; sharp: boolean };
type Mesh = { v: V3[]; faces: Face[]; edges: Edge[]; X: Float32Array; Y: Float32Array; vis: Uint8Array; seed: number };

let seeds = 1;
function normal(v: V3[], i: number[]): V3 {
  let x = 0;
  let y = 0;
  let z = 0;
  i.forEach((a, k) => {
    const p = v[a];
    const q = v[i[(k + 1) % i.length]];
    x += (p[1] - q[1]) * (p[2] + q[2]);
    y += (p[2] - q[2]) * (p[0] + q[0]);
    z += (p[0] - q[0]) * (p[1] + q[1]);
  });
  const l = Math.hypot(x, y, z) || 1;
  return [x / l, y / l, z / l];
}

/** ふくらんだ立体（へこみのないもの）を組み立てる */
function solid(v: V3[], defs: { i: number[]; c: string }[]): Mesh {
  const seed = (seeds += 97);
  const mid = [0, 1, 2].map((k) => v.reduce((s, p) => s + p[k], 0) / v.length);
  const faces = defs.map(({ i, c }): Face => {
    let idx = i;
    let n = normal(v, idx);
    const at = [0, 1, 2].map((k) => i.reduce((s, a) => s + v[a][k], 0) / i.length - mid[k]);
    if (n[0] * at[0] + n[1] * at[1] + n[2] * at[2] < 0) {
      idx = [...i].reverse();
      n = [-n[0], -n[1], -n[2]];
    }
    return { i: idx, n, c, marks: [] };
  });
  const map = new Map<string, Edge>();
  faces.forEach((f, fi) =>
    f.i.forEach((a, k) => {
      const b = f.i[(k + 1) % f.i.length];
      const lo = Math.min(a, b);
      const hi = Math.max(a, b);
      const e = map.get(`${lo}_${hi}`);
      if (e) e.g = fi;
      else map.set(`${lo}_${hi}`, { a: lo, b: hi, f: fi, g: fi, sharp: true });
    })
  );
  const edges = [...map.values()];
  edges.forEach((e) => {
    const n = faces[e.f].n;
    const m = faces[e.g].n;
    e.sharp = n[0] * m[0] + n[1] * m[1] + n[2] * m[2] < 0.72;
  });
  return { v, faces, edges, X: new Float32Array(v.length), Y: new Float32Array(v.length), vis: new Uint8Array(faces.length), seed };
}

function drawMark(g: Pen, m: Mark, p: V3[], l: Live) {
  const { ctx } = g;
  const part = m.grow ? clamp(m.grow(l)) : 1;
  if (part <= 0) return;
  const upto = (p.length - 1) * part;
  ctx.beginPath();
  for (let i = 0; i < p.length; i++) {
    if (i > upto) {
      const a = p[i - 1];
      const r = upto - (i - 1);
      if (r > 0) {
        g.to(lerp(a[0], p[i][0], r), lerp(a[1], p[i][1], r), lerp(a[2], p[i][2], r));
        ctx.lineTo(g.x, g.y);
      }
      break;
    }
    g.to(p[i][0], p[i][1], p[i][2]);
    if (i) ctx.lineTo(g.x, g.y);
    else ctx.moveTo(g.x, g.y);
  }
  if (!m.open) ctx.closePath();
  if (m.fill) {
    ctx.fillStyle = g.flat(m.fill);
    ctx.fill();
  }
  if (m.ink !== 0) g.ink(m.ink ?? 0.7);
}

function drawMesh(g: Pen, m: Mesh, l: Live, live?: { m: Mark; p: V3[]; f: number }[]) {
  const { ctx } = g;
  const { X, Y, vis } = m;
  m.v.forEach((p, i) => {
    g.to(p[0], p[1], p[2]);
    X[i] = g.x;
    Y[i] = g.y;
  });
  const smoothish = m.faces.length > 8;
  m.faces.forEach((f, fi) => {
    let area = 0;
    f.i.forEach((a, k) => {
      const b = f.i[(k + 1) % f.i.length];
      area += X[a] * Y[b] - X[b] * Y[a];
    });
    vis[fi] = area < 0 ? 1 : 0;
    if (!vis[fi]) return;
    ctx.beginPath();
    f.i.forEach((a, k) => (k ? ctx.lineTo(X[a], Y[a]) : ctx.moveTo(X[a], Y[a])));
    ctx.closePath();
    const col = g.shade(f.c, f.n, smoothish && f.i.length === 4 ? 5 : 0);
    ctx.fillStyle = col;
    ctx.fill();
    if (smoothish) {
      ctx.strokeStyle = col;
      ctx.lineWidth = 0.8;
      ctx.stroke();
    }
    f.marks.forEach(({ m: mk, p }) => drawMark(g, mk, p, l));
    live?.forEach(({ m: mk, p, f: on }) => on === fi && drawMark(g, mk, p, l));
  });
  ctx.beginPath();
  m.edges.forEach((e, i) => {
    const a = vis[e.f];
    const b = vis[e.g];
    if (e.sharp ? a || b : a !== b) g.hand(X[e.a], Y[e.a], X[e.b], Y[e.b], m.seed + i);
  });
  g.ink();
}

/* ---------- 前後の並べかえ ---------- */
function drawItems(g: Pen, items: Item[], l: Live, enter: number) {
  const eye = g.eye();
  const list = items.flatMap((it) => {
    const grow = enter >= 1 ? 1 : outBack(clamp((enter * 1.7 - it.pop) / 0.7));
    const pose = it.move?.(l);
    if (grow <= 0.01 || (pose?.s ?? 1) <= 0.01) return [];
    const b = it.box;
    const anchor: V3 = [(b[0] + b[3]) / 2, b[1], (b[2] + b[5]) / 2];
    let hx = (b[3] - b[0]) / 2;
    let hz = (b[5] - b[2]) / 2;
    if (pose?.ry) hx = hz = Math.hypot(hx, hz);
    const cx = anchor[0] + (pose?.x ?? 0);
    const cz = anchor[2] + (pose?.z ?? 0);
    const y0 = b[1] + (pose?.y ?? 0);
    const w: Bounds = [cx - hx, y0, cz - hz, cx + hx, y0 + (b[4] - b[1]) * (pose?.sy ?? 1), cz + hz];
    g.hold(undefined, [0, 0, 0], 1);
    let x0 = Infinity;
    let sy0 = Infinity;
    let x1 = -Infinity;
    let sy1 = -Infinity;
    for (let c = 0; c < 8; c++) {
      g.to(w[c & 1 ? 3 : 0], w[c & 2 ? 4 : 1], w[c & 4 ? 5 : 2]);
      x0 = Math.min(x0, g.x);
      x1 = Math.max(x1, g.x);
      sy0 = Math.min(sy0, g.y);
      sy1 = Math.max(sy1, g.y);
    }
    const near = (cx * eye[0] + ((w[1] + w[4]) / 2) * eye[1] + cz * eye[2]) / DIST;
    return [{ it, pose, anchor, grow, w, s: [x0, sy0, x1, sy1], near, after: [] as number[], done: 0 }];
  });

  // 箱どうしを分ける面のどちら側に目があるかで、必ず正しい前後が決まる
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      const a = list[i];
      const b = list[j];
      if (a.s[0] > b.s[2] || b.s[0] > a.s[2] || a.s[1] > b.s[3] || b.s[1] > a.s[3]) continue;
      let aHides = true;
      let bHides = true;
      for (let k = 0; k < 3; k++) {
        if (a.w[k + 3] <= b.w[k] + 1e-3) {
          if (eye[k] <= b.w[k]) bHides = false;
          if (eye[k] >= a.w[k + 3]) aHides = false;
        }
        if (b.w[k + 3] <= a.w[k] + 1e-3) {
          if (eye[k] <= a.w[k]) aHides = false;
          if (eye[k] >= b.w[k + 3]) bHides = false;
        }
      }
      if (aHides && bHides) {
        if (a.near > b.near) bHides = false;
        else aHides = false;
      }
      if (aHides) a.after.push(j);
      else if (bHides) b.after.push(i);
    }
  }
  const visit = (i: number) => {
    const n = list[i];
    if (n.done) return;
    n.done = 1;
    n.after.forEach(visit);
    g.hold(n.pose, n.anchor, n.grow);
    n.it.paint(g, l);
  };
  list.forEach((_, i) => visit(i));
}

/* ---------- 部品 ---------- */
export const ring = (u: number, v: number, r: number, n = 14, rv = r): UV[] =>
  Array.from({ length: n }, (_, i) => [u + Math.cos((i / n) * TAU) * r, v + Math.sin((i / n) * TAU) * rv] as const);
export const rect = (u0: number, v0: number, u1: number, v1: number): UV[] => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];

const actorArt = new Map<string, { fills: { p: Path2D; c: string }[]; strokes: Path2D[]; def: Sprite }>();
function art(who: ActorId | Sprite) {
  const id = typeof who === 'string' ? who : who.id;
  let a = actorArt.get(id);
  if (!a) {
    const def = typeof who === 'string' ? ACTORS.find((x) => x.id === id)! : who;
    a = { def, fills: def.fills.map((f) => ({ p: new Path2D(f.d), c: f.c })), strokes: def.strokes.map((d) => new Path2D(d)) };
    actorArt.set(id, a);
  }
  return a;
}

type Colors = string | Partial<Record<Side, string>> & { all: string };
type Opt = { move?: Move; pop?: number };

/** 箱庭ひとつ分の部品を集める */
export class Kit {
  items: Item[] = [];
  private n = 0;

  add(box: Bounds, paint: Item['paint'], o: Opt = {}) {
    const near = (box[0] + box[3] + box[2] + box[5]) / 40 + 0.5;
    this.items.push({ box, paint, move: o.move, pop: o.pop ?? 0.25 + clamp(near) * 0.45 + hash(this.n++) * 0.25 });
    return this;
  }

  /** 箱。at は底面の中心 */
  box(at: V3, size: V3, c: Colors, o: Opt & { marks?: Marks; ry?: number } = {}) {
    const [w, h, d] = size;
    const base = seeds;
    const j = (i: number) => (hash(base + i) - 0.5) * 0.07;
    const cs = Math.cos(o.ry ?? 0);
    const sn = Math.sin(o.ry ?? 0);
    const put = (x: number, y: number, z: number): V3 => [at[0] + x * cs + z * sn, at[1] + y, at[2] - x * sn + z * cs];
    const v = Array.from({ length: 8 }, (_, i) =>
      put((i & 1 ? w / 2 : -w / 2) + j(i), i & 2 ? h + j(i + 9) : 0, (i & 4 ? d / 2 : -d / 2) + j(i + 18))
    );
    const col = (s: Side) => (typeof c === 'string' ? c : c[s] ?? c.all);
    const sides: Side[] = ['x+', 'x-', 'y+', 'z+', 'z-'];
    const mesh = solid(v, [
      { i: [1, 3, 7, 5], c: col('x+') },
      { i: [0, 2, 6, 4], c: col('x-') },
      { i: [2, 3, 7, 6], c: col('y+') },
      { i: [4, 5, 7, 6], c: col('z+') },
      { i: [0, 1, 3, 2], c: col('z-') },
      { i: [0, 1, 5, 4], c: col('z-') },
    ]);
    const on = (s: Side, [u, q]: UV): V3 => {
      if (s === 'x+') return put(w / 2, q, d / 2 - u);
      if (s === 'x-') return put(-w / 2, q, -d / 2 + u);
      if (s === 'y+') return put(-w / 2 + u, h, d / 2 - q);
      if (s === 'z+') return put(-w / 2 + u, q, d / 2);
      return put(w / 2 - u, q, -d / 2);
    };
    const place = (m: Mark) => ({ m, p: m.pts.map((p) => on(m.on, p)), f: sides.indexOf(m.on) });
    const marks = o.marks;
    if (Array.isArray(marks)) marks.map(place).forEach((m) => mesh.faces[m.f].marks.push(m));
    const hx = (Math.abs(cs) * w + Math.abs(sn) * d) / 2;
    const hz = (Math.abs(sn) * w + Math.abs(cs) * d) / 2;
    return this.add(
      [at[0] - hx, at[1], at[2] - hz, at[0] + hx, at[1] + h, at[2] + hz],
      (g, l) => drawMesh(g, mesh, l, typeof marks === 'function' ? marks(l).map(place) : undefined),
      o
    );
  }

  /** 横から見た形（へこみのない多角形）を、奥行き方向へのばした立体 */
  prism(plane: 'xy' | 'zy', poly: UV[], from: number, to: number, c: string, o: Opt & { cap?: string; marks?: Mark[] } = {}) {
    const n = poly.length;
    const put = ([a, y]: UV, d: number): V3 => (plane === 'xy' ? [a, y, d] : [d, y, a]);
    const v = [...poly.map((p) => put(p, from)), ...poly.map((p) => put(p, to))];
    const all = poly.map((_, i) => i);
    const mesh = solid(v, [
      { i: all, c: o.cap ?? c },
      { i: all.map((i) => i + n), c: o.cap ?? c },
      ...all.map((i) => ({ i: [i, (i + 1) % n, ((i + 1) % n) + n, i + n], c })),
    ]);
    // 切り口に描く絵（座標は poly と同じ）
    o.marks?.forEach((m) => {
      const end = m.on === 'z+' || m.on === 'x+';
      mesh.faces[end ? 1 : 0].marks.push({ m, p: m.pts.map((p) => put(p, end ? to : from)) });
    });
    const b = [0, 1, 2].flatMap((k) => [Math.min(...v.map((p) => p[k])), Math.max(...v.map((p) => p[k]))]);
    return this.add([b[0], b[2], b[4], b[1], b[3], b[5]], (g, l) => drawMesh(g, mesh, l), o);
  }

  /** 丸い柱を、下から積む。rings は [半径, 高さ]、colors は段ごとの色 */
  turn(at: V3, rings: UV[], colors: string[], o: Opt & { cap?: string } = {}) {
    const n = 16;
    const bands = rings.slice(1).map((r, i) => {
      const low = rings[i];
      const loop = ([rad, y]: UV) => Array.from({ length: n }, (_, a): V3 => [at[0] + Math.cos((a / n) * TAU) * rad, at[1] + y, at[2] + Math.sin((a / n) * TAU) * rad]);
      const all = Array.from({ length: n }, (_, a) => a);
      const c = colors[i % colors.length];
      return solid([...loop(low), ...loop(r)], [
        { i: all, c },
        { i: all.map((a) => a + n), c: i === rings.length - 2 ? o.cap ?? c : c },
        ...all.map((a) => ({ i: [a, (a + 1) % n, ((a + 1) % n) + n, a + n], c })),
      ]);
    });
    const r = Math.max(...rings.map((q) => q[0]));
    return this.add(
      [at[0] - r, at[1] + rings[0][1], at[2] - r, at[0] + r, at[1] + rings[rings.length - 1][1], at[2] + r],
      (g, l) => bands.forEach((m) => drawMesh(g, m, l)),
      o
    );
  }

  /** 厚みのある板（矢印・いなずまなど、へこみのある形も可）。poly は反時計まわり */
  plate(at: V3, poly: UV[], thick: number, c: string, o: Opt & { plane?: 'xy' | 'zy'; side?: string } = {}) {
    const flip = o.plane === 'zy';
    const put = ([a, y]: UV, d: number): V3 => (flip ? [at[0] + d, at[1] + y, at[2] - a] : [at[0] + a, at[1] + y, at[2] + d]);
    const h = thick / 2;
    const face = (n: UV, w: number): V3 => (flip ? [w, n[1], -n[0]] : [n[0], n[1], w]);
    const seed = (seeds += 97);
    const xs = poly.map((p) => p[0]);
    const ys = poly.map((p) => p[1]);
    const lo = put([Math.min(...xs), Math.min(...ys)], -h);
    const hi = put([Math.max(...xs), Math.max(...ys)], h);
    const loop = (g: Pen, d: number) => poly.map((p) => { const q = put(p, d); g.to(q[0], q[1], q[2]); return [g.x, g.y] as const; });
    return this.add(
      [Math.min(lo[0], hi[0]), lo[1], Math.min(lo[2], hi[2]), Math.max(lo[0], hi[0]), hi[1], Math.max(lo[2], hi[2])],
      (g) => {
        const { ctx } = g;
        const A = loop(g, h);
        const B = loop(g, -h);
        const area = A.reduce((s, p, i) => s + p[0] * A[(i + 1) % A.length][1] - A[(i + 1) % A.length][0] * p[1], 0);
        const front = area < 0;
        const [near, far] = front ? [A, B] : [B, A];
        near.forEach((p, i) => {
          const m = (i + 1) % near.length;
          const quad = [p, near[m], far[m], far[i]];
          const s = quad.reduce((t, q, k) => t + q[0] * quad[(k + 1) % 4][1] - quad[(k + 1) % 4][0] * q[1], 0);
          if (front ? s < 0 : s > 0) return;
          const e: UV = [poly[m][1] - poly[i][1], poly[i][0] - poly[m][0]];
          const len = Math.hypot(e[0], e[1]) || 1;
          ctx.beginPath();
          quad.forEach((q, k) => (k ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])));
          ctx.closePath();
          ctx.fillStyle = g.shade(o.side ?? c, face([e[0] / len, e[1] / len], 0));
          ctx.fill();
          g.ink();
        });
        ctx.beginPath();
        near.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
        ctx.closePath();
        ctx.fillStyle = g.shade(c, face([0, 0], front ? 1 : -1));
        ctx.fill();
        ctx.beginPath();
        near.forEach((p, i) => { const q = near[(i + 1) % near.length]; g.hand(p[0], p[1], q[0], q[1], seed + i); });
        g.ink();
      },
      o
    );
  }

  /** 棒・ロープ・パイプ */
  stick(pts: V3[] | ((l: Live) => V3[]), w: number, c: string, o: Opt & { box?: Bounds } = {}) {
    const still = typeof pts === 'function' ? null : pts;
    const h = w / 2;
    const b: Bounds = o.box ?? [
      Math.min(...still!.map((p) => p[0])) - h, Math.max(0, Math.min(...still!.map((p) => p[1])) - h), Math.min(...still!.map((p) => p[2])) - h,
      Math.max(...still!.map((p) => p[0])) + h, Math.max(...still!.map((p) => p[1])) + h, Math.max(...still!.map((p) => p[2])) + h,
    ];
    return this.add(b, (g, l) => {
      const { ctx } = g;
      const list = still ?? (pts as (l: Live) => V3[])(l);
      ctx.beginPath();
      let u = 0;
      list.forEach((p, i) => {
        g.to(p[0], p[1], p[2]);
        u += g.u / list.length;
        if (i) ctx.lineTo(g.x, g.y);
        else ctx.moveTo(g.x, g.y);
      });
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = INK;
      if (w <= 0.05) return g.ink(0.9);
      ctx.lineWidth = w * u * g.size + g.lw * 1.1;
      ctx.stroke();
      ctx.strokeStyle = g.flat(c);
      ctx.lineWidth = Math.max(0.5, w * u * g.size - g.lw * 0.9);
      ctx.stroke();
    }, o);
  }

  /** もこもこ（木の葉・雲）。まるを重ねて、外側だけに線を引く */
  puff(balls: [number, number, number, number][], c: string, o: Opt & { curls?: number } = {}) {
    const b: Bounds = [0, 1, 2, 0, 1, 2].map((k, i) => (i < 3 ? Math.min(...balls.map((q) => q[k] - q[3] * 0.9)) : Math.max(...balls.map((q) => q[k] + q[3] * 0.9)))) as Bounds;
    const seed = (seeds += 97);
    return this.add(b, (g) => {
      const { ctx } = g;
      const s = balls.map((q) => { g.to(q[0], q[1], q[2]); return [g.x, g.y, q[3] * g.u * g.size]; });
      const pass = (dx: number, dy: number, r: number) => {
        ctx.beginPath();
        s.forEach((q) => {
          const rad = Math.max(0.1, q[2] * r);
          ctx.moveTo(q[0] + q[2] * dx + rad, q[1] + q[2] * dy);
          ctx.arc(q[0] + q[2] * dx, q[1] + q[2] * dy, rad, 0, TAU);
        });
      };
      pass(0, 0, 1);
      g.ink(2);
      ctx.fillStyle = g.flat(c, 0.5);
      ctx.fill();
      pass(-0.07, -0.1, 0.88);
      ctx.fillStyle = g.flat(c, 0.84);
      ctx.fill();
      ctx.beginPath();
      s.slice(0, o.curls ?? 3).forEach((q, i) => {
        const a = hash(seed + i) * 0.9 + 0.5;
        const x = q[0] + (hash(seed + i + 9) - 0.5) * q[2] * 0.5;
        const y = q[1] + (hash(seed + i + 19) - 0.6) * q[2] * 0.5;
        ctx.moveTo(x + Math.cos(a) * q[2] * 0.36, y + Math.sin(a) * q[2] * 0.36);
        ctx.arc(x, y, q[2] * 0.36, a, a + 1.5);
      });
      g.ink(0.7);
    }, o);
  }

  /** 地面にはりつく絵（影・道・波紋） */
  flat(pts: UV[], c: string | null, o: Opt & { ink?: number; y?: number; alpha?: number } = {}) {
    const y = o.y ?? 0;
    const xs = pts.map((p) => p[0]);
    const zs = pts.map((p) => p[1]);
    return this.add([Math.min(...xs), y, Math.min(...zs), Math.max(...xs), y, Math.max(...zs)], (g) => {
      const { ctx } = g;
      ctx.beginPath();
      pts.forEach((p, i) => { g.to(p[0], y, p[1]); if (i) ctx.lineTo(g.x, g.y); else ctx.moveTo(g.x, g.y); });
      ctx.closePath();
      if (c) {
        ctx.globalAlpha = o.alpha ?? 1;
        ctx.fillStyle = c === 'shadow' ? 'rgba(104,80,64,.15)' : g.flat(c);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
      if (o.ink) g.ink(o.ink);
    }, { pop: 0.2, ...o });
  }
  shadow(x: number, z: number, rx: number, rz = rx, move?: Move) {
    return this.flat(ring(x + 0.15, z + 0.1, rx, 18, rz), 'shadow', { move, pop: 0.45 });
  }

  /** こちらを向いたままの絵。u は1目盛りの大きさ(px) */
  card(at: V3, r: number, h: number, draw: (g: Pen, ctx: CanvasRenderingContext2D, u: number, l: Live) => void, o: Opt = {}) {
    return this.add([at[0] - r, at[1], at[2] - r, at[0] + r, at[1] + h, at[2] + r], (g, l) => {
      g.to(at[0], at[1], at[2]);
      const u = g.u * g.size;
      g.ctx.save();
      g.ctx.translate(g.x, g.y);
      draw(g, g.ctx, u, l);
      g.ctx.restore();
    }, o);
  }

  /** トップの動物。at は足もと。swim なら水面の位置で、水の上に出ている部分だけを描く */
  actor(id: ActorId | Sprite, at: V3, r: number, o: Opt & { heading?: number; swim?: number; squash?: (l: Live) => number } = {}) {
    const seed = this.n;
    const paint = (above: boolean) => (g: Pen, ctx: CanvasRenderingContext2D, u: number, l: Live) => {
      const { def, fills, strokes } = art(id);
      const s = (r / 42) * u;
      if (o.swim !== undefined && above) {
        ctx.beginPath();
        ctx.rect(-u * 9, -u * 9, u * 18, u * 9);
        ctx.clip();
      }
      // 横を向いた動物は、箱庭の向きにあわせて裏返る
      const face = o.heading === undefined ? 1 : -Math.cos(l.yaw + o.heading);
      const turn = Math.sign(face || 1) * Math.max(0.3, Math.min(1, Math.abs(face) * 2.2));
      const breath = 1 + Math.sin(l.t * 2.4 + seed) * 0.012;
      const q = o.squash?.(l) ?? 0;          // つぶれ(+)・のび(-)
      ctx.scale(s * turn * (1 + q * 0.7), s * breath * (1 - q));
      ctx.translate(0, o.swim !== undefined ? o.swim : id === 'penguin' ? -47 : -42);
      fills.forEach((f) => {
        ctx.save();
        ctx.translate(0.9, 0.9);
        ctx.fillStyle = g.flat(f.c);
        ctx.fill(f.p);
        ctx.restore();
      });
      ctx.strokeStyle = INK;
      ctx.lineWidth = (g.lw * 0.95) / s;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      strokes.forEach((p) => ctx.stroke(p));
      ctx.fillStyle = 'rgba(240,160,152,.55)';
      def.cheeks.forEach((c) => { ctx.beginPath(); ctx.ellipse(c[0], c[1], 5.4, 3.6, 0, 0, TAU); ctx.fill(); });
      const shut = (l.t + seed * 1.7) % 4.6 < 0.14 ? 0.12 : 1;
      def.eyes.forEach((e) => {
        ctx.fillStyle = '#4a3a30';
        ctx.beginPath();
        ctx.ellipse(e[0], e[1], 3.5, 3.9 * shut, 0, 0, TAU);
        ctx.fill();
        if (shut < 1) return;
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(e[0] + 1, e[1] - 1.3, 1.2, 0, TAU);
        ctx.fill();
      });
    };
    return {
      over: (kit: Kit = this) => kit.card(at, r * 0.9, r * 2, paint(true), o),
      under: (kit: Kit) => kit.card([at[0], at[1] - 0.05, at[2]], r * 0.9, 0, paint(false), o),
    };
  }

  flower(x: number, z: number, c: string, h = 0.9, y = 0) {
    const lean = (hash(x * 7 + z * 3) - 0.5) * 0.3;
    return this.card([x, y, z], 0.2, h + 0.3, (g, ctx, u, l) => {
      const sway = Math.sin(l.t * 1.6 + x * 2) * 0.05 + lean;
      const tx = sway * u;
      const ty = -h * u;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(0, ty * 0.6, tx, ty);
      ctx.moveTo(0, ty * 0.3);
      ctx.quadraticCurveTo(u * 0.22, ty * 0.35, u * 0.26, ty * 0.62);
      g.ink(0.8);
      const r = 0.17 * u;
      ctx.beginPath();
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * TAU - Math.PI / 2;
        ctx.moveTo(tx + Math.cos(a) * r * 1.15 + r, ty + Math.sin(a) * r * 1.15);
        ctx.arc(tx + Math.cos(a) * r * 1.15, ty + Math.sin(a) * r * 1.15, r, 0, TAU);
      }
      g.ink(1.3);
      ctx.fillStyle = g.flat(c);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(tx, ty, r * 0.75, 0, TAU);
      ctx.fillStyle = g.flat(c === 'autumn' || c === 'yellow' ? 'white' : 'autumn');
      ctx.fill();
    });
  }

  tree(x: number, z: number, h: number, r: number, c: string) {
    this.shadow(x, z, r * 0.9);
    this.stick([[x, 0.1, z], [x + 0.08, h, z]], r * 0.3, 'wood');
    return this.puff([
      [x, h + r * 0.55, z, r], [x - r * 0.72, h + r * 0.1, z + r * 0.2, r * 0.66], [x + r * 0.72, h + r * 0.15, z - r * 0.1, r * 0.68],
      [x + r * 0.1, h + r * 0.05, z + r * 0.62, r * 0.62], [x - r * 0.1, h + r * 0.25, z - r * 0.62, r * 0.66], [x - r * 0.3, h + r * 1.05, z, r * 0.66],
    ], c, { curls: 4 });
  }

  /** 土台の地面。切り口に、草のふちと小石が見える */
  land(x0: number, z0: number, x1: number, z1: number, top: string, o: { depth?: number; soil?: string; fringe?: boolean; pebbles?: boolean; marks?: Mark[] } = {}) {
    const depth = o.depth ?? 2.1;
    const w = x1 - x0;
    const d = z1 - z0;
    const marks: Mark[] = [];
    if (o.fringe !== false) {
      (['x+', 'x-', 'z+', 'z-'] as const).forEach((on, s) => {
        const len = on[0] === 'x' ? d : w;
        const n = Math.round(len * 1.1);
        const edge: UV[] = [[0, depth]];
        for (let i = 0; i < n; i++) {
          const dip = 0.36 + hash(i + s * 31 + x0) * 0.26;
          for (const [a, b] of [[0.12, 0.7], [0.5, 1], [0.88, 0.7]]) edge.push([((i + a) / n) * len, depth - dip * b]);
          edge.push([((i + 1) / n) * len, depth - 0.16]);
        }
        edge.push([len, depth]);
        marks.push({ on, pts: edge, fill: top });
        for (let i = 0; o.pebbles !== false && i < Math.round(len * 0.7); i++) {
          const u = 0.5 + hash(i * 3 + s * 17) * (len - 1);
          const v = 0.3 + hash(i * 5 + s * 11) * (depth - 1.25);
          marks.push({ on, pts: ring(u, v, 0.12 + hash(i + s) * 0.13, 9, 0.1 + hash(i + s + 4) * 0.06), fill: i % 2 ? 'sand' : 'brownp', ink: 0.55 });
        }
      });
    }
    return this.box([(x0 + x1) / 2, -depth, (z0 + z1) / 2], [w, depth, d], { all: o.soil ?? 'soil', 'y+': top }, { marks: [...marks, ...(o.marks ?? [])], pop: 0 });
  }

  /** 切り出した水。中身は inside に入れると、水ごしに見える */
  water(x0: number, z0: number, x1: number, z1: number, inside: Kit, o: { y0?: number; y1?: number; tint?: string; back?: string; floor?: string; glass?: number } = {}) {
    const y0 = o.y0 ?? -2.1;
    const y1 = o.y1 ?? 0;
    const tint = o.tint ?? 'blue';
    const glass = o.glass ?? 0.5;
    const n = 9;
    const wave = (x: number, z: number, t: number) => y1 + 0.07 * Math.sin(x * 1.3 + t * 1.7) + 0.06 * Math.sin(z * 1.6 - t * 1.3);
    const corners: UV[] = [[x0, z1], [x1, z1], [x1, z0], [x0, z0]];
    return this.add([x0, y0, z0, x1, y1, z1], (g, l) => {
      const { ctx } = g;
      const grow = g.size;
      const path = (pts: V3[]) => {
        ctx.beginPath();
        pts.forEach((p, i) => { g.to(p[0], p[1], p[2]); if (i) ctx.lineTo(g.x, g.y); else ctx.moveTo(g.x, g.y); });
      };
      const base = corners.map(([x, z]): V3 => [x, y0, z]);
      path(base);
      ctx.closePath();
      ctx.fillStyle = g.flat(o.floor ?? 'seabed');
      ctx.fill();
      const wall = (i: number) => {
        const a = corners[i];
        const b = corners[(i + 1) % 4];
        const top = Array.from({ length: n + 1 }, (_, k): V3 => {
          const x = lerp(a[0], b[0], k / n);
          const z = lerp(a[1], b[1], k / n);
          return [x, wave(x, z, l.t), z];
        });
        const nx = b[1] - a[1];
        const nz = -(b[0] - a[0]);
        const eye = g.eye();
        return { top, a, b, front: -nx * eye[0] - nz * eye[2] > 0 };
      };
      const walls = [0, 1, 2, 3].map(wall);
      const sheet = (w: (typeof walls)[number], alpha: number, c = tint) => {
        path([[w.a[0], y0, w.a[1]], ...w.top, [w.b[0], y0, w.b[1]]]);
        ctx.closePath();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = g.flat(c, 0.75);
        ctx.fill();
        ctx.globalAlpha = 1;
      };
      walls.filter((w) => !w.front).forEach((w) => sheet(w, o.back ? 0.92 : 0.5, o.back));
      drawItems(g, inside.items, l, grow >= 1 ? 1 : 0);
      g.hold(undefined, [0, 0, 0], 1);
      path(walls.flatMap((w) => w.top.slice(0, -1)));
      ctx.closePath();
      ctx.globalAlpha = Math.min(1, glass + 0.12);
      ctx.fillStyle = g.flat(tint, 0.9);
      ctx.fill();
      ctx.globalAlpha = 1;
      g.ink(0.9);
      walls.filter((w) => w.front).forEach((w) => {
        sheet(w, glass);
        path([[w.a[0], y0, w.a[1]], ...w.top, [w.b[0], y0, w.b[1]]]);
        ctx.closePath();
        g.ink();
      });
      ctx.beginPath();
      for (let i = 0; i < 9; i++) {
        const x = lerp(x0 + 0.8, x1 - 1.6, hash(i * 7 + 2));
        const z = lerp(z0 + 0.6, z1 - 0.6, hash(i * 11 + 5));
        const s = Math.sin(l.t * 1.1 + i) * 0.14;
        [0, 0.3, 0.6, 0.9].forEach((q, k) => {
          g.to(x + q + s, wave(x + q, z, l.t) + 0.02, z + (k % 2 ? 0.12 : 0));
          if (k) ctx.lineTo(g.x, g.y);
          else ctx.moveTo(g.x, g.y);
        });
      }
      ctx.strokeStyle = 'rgba(255,255,255,.95)';
      ctx.lineWidth = g.lw * 0.9;
      ctx.stroke();
    }, { pop: 0.05 });
  }
}

/* ---------- 本体 ---------- */
export type Spot = { x: number; y: number; s: number };   // 箱庭の中心と、1目盛りの大きさ
export type Hakoniwa = {
  layout: (i: number, closed: Spot, open: Spot) => void;
  setOpen: (i: number) => void;
  /** -1〜1。カーソルの位置だけ、のぞきこむように向きが変わる */
  look: (x: number, y: number) => void;
  drag: (dx: number) => void;
  setVisible: (i: number, on: boolean) => void;
  destroy: () => void;
};

/** 絵がおさまる大きさ（目盛り）。down は絵の原点を下げる量、foot は原点から土台の下までの高さ */
export const VIEW = { w: 16.4, h: 15.8, down: 0.9, foot: 6.5 };
const REST = -0.7;
const PITCH = 0.49;

export function createHakoniwa(opts: {
  parts: { canvas: HTMLCanvasElement; scene: HakoScene; shadow: string }[];
  reduce: boolean;
}): Hakoniwa {
  const { parts, reduce } = opts;
  const ferret = new Image();
  ferret.src = '/icons/up.png';
  ferret.onload = () => units.forEach((u) => { u.dirty = true; });

  const units = parts.map(({ canvas, scene, shadow }, i) => {
    const kit = new Kit();
    // フェレットは、開いている箱庭にだけ、ぽんと降りてくる
    kit.add([-0.4, 0, -0.4, 0.4, 1.9, 0.4], (g, l) => {
      if (!ferret.naturalWidth) return;
      g.to(0, 0, 0);
      const h = 2 * g.u * g.size;
      const w = (h * ferret.naturalWidth) / ferret.naturalHeight;
      const beat = Math.abs(Math.sin(l.t * 3.2));
      g.ctx.imageSmoothingEnabled = false;
      g.ctx.drawImage(ferret, g.x - w / 2, g.y - h * (0.97 + beat * 0.05), w, h * (1 + beat * 0.02));
    }, {
      pop: 0,
      move: (l) => {
        const p = scene.ferret(l);
        const t = reduce ? l.open : clamp((l.since - 0.55) / 0.6);
        const fall = t < 0.7 ? 1 - Math.pow(t / 0.7, 2) : Math.sin(((t - 0.7) / 0.3) * Math.PI) * 0.08;
        return { x: p[0], y: p[1] + fall * 6, z: p[2], s: t > 0.02 && l.open > 0.25 ? smooth(0.25, 0.6, l.open) : 0 };
      },
    });
    return {
      canvas, pen: new Pen(canvas.getContext('2d')!), items: [...scene.items, ...kit.items], shadow,
      closed: { x: 0, y: 0, s: 10 }, wide: { x: 0, y: 0, s: 10 },
      t: i * 1.3, open: 0, vel: 0, target: 0, enter: reduce ? 1 : 0, seen: false, visible: false, dirty: true, wait: i * 0.13,
      drag: 0, spin: 0, openedAt: 0,
    };
  });

  const look = { x: 0, y: 0, tx: 0, ty: 0 };
  let fling = 0;
  let current = -1;
  let raf = 0;
  let last = 0;
  let tick = 0;

  function draw(i: number) {
    const n = units[i];
    const { canvas, pen, closed, wide, open } = n;
    const ctx = pen.ctx;
    const dpr = canvas.width / (canvas.clientWidth || 1);
    const w = canvas.width / dpr;
    const h = canvas.height / dpr;
    const near = clamp(open);
    const enter = n.enter;
    const calm = reduce ? 0 : Math.sin(n.t * 0.55 + i * 1.1) * 0.07 * (1 - near);
    const turn = (1 - smooth(0, 1, enter)) * -2.4 - n.spin;
    const yaw = REST + calm + turn + (look.x * 0.75 * near) + n.drag;
    canvas.style.transform = `translate3d(${(lerp(closed.x, wide.x, open) - w / 2).toFixed(2)}px, ${(lerp(closed.y, wide.y, open) - h / 2).toFixed(2)}px, 0)`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    if (enter <= 0) return;
    const k = lerp(closed.s, wide.s, open);
    pen.aim(yaw, PITCH + look.y * 0.1 * near, k, w / 2, h / 2 + VIEW.down * k, smooth(0.35, 0.95, enter));
    // 紙の上に落ちる、パステルの影（カードの版ズレと同じ見た目）
    pen.hold(undefined, [0, 0, 0], outBack(clamp(enter * 2)));
    ctx.beginPath();
    const s = 5.7;
    for (let a = 0; a < 40; a++) {
      const q = (a / 40) * TAU;
      const c = Math.cos(q);
      const e = Math.sin(q);
      const r = s / Math.pow(Math.pow(Math.abs(c), 6) + Math.pow(Math.abs(e), 6), 1 / 6);
      pen.to(c * r, -2.2, e * r);
      if (a) ctx.lineTo(pen.x + k * 0.22, pen.y + k * 0.3);
      else ctx.moveTo(pen.x + k * 0.22, pen.y + k * 0.3);
    }
    ctx.closePath();
    ctx.fillStyle = pen.flat(n.shadow);
    ctx.fill();
    drawItems(pen, n.items, { t: n.t, since: n.t - n.openedAt, open: near, yaw }, enter);
  }

  function loop(now: number) {
    raf = requestAnimationFrame(loop);
    const dt = Math.min(0.05, (now - last) / 1000 || 0);
    last = now;
    tick++;
    look.x += (look.tx - look.x) * Math.min(1, dt * 7);
    look.y += (look.ty - look.y) * Math.min(1, dt * 7);
    units.forEach((n, i) => {
      if (n.seen && n.enter < 1) {
        n.wait -= dt;
        if (n.wait <= 0) n.enter = Math.min(1, n.enter + dt / 1.7);
        n.dirty = true;
      }
      if (reduce) {
        if (n.open !== n.target) n.dirty = true;
        n.open = n.target;
      } else if (Math.abs(n.target - n.open) > 0.0005 || Math.abs(n.vel) > 0.001) {
        n.vel += ((n.target - n.open) * 150 - n.vel * 19) * dt;
        n.open += n.vel * dt;
        n.dirty = true;
      }
      if (n.spin) {
        n.spin = Math.abs(n.spin) < 0.002 ? 0 : n.spin * Math.exp(-dt * 4.2);
        n.dirty = true;
      }
      if (i === current) {
        n.drag += fling * dt;
        fling *= Math.exp(-dt * 3.2);
      } else if (n.drag) {
        // 閉じたら、いちばん近い向きから正面へ戻る
        n.drag = Math.abs(n.drag) < 0.002 ? 0 : n.drag * Math.exp(-dt * 6);
        n.dirty = true;
      }
      if (reduce) {
        if (n.dirty || i === current) draw(i);
        n.dirty = false;
        return;
      }
      const lively = i === current || n.dirty;
      // ふだんはゆっくり・軽く。だれかが開いているあいだ、うしろの箱庭は止めておく
      if (!lively && (!n.visible || !n.seen || current >= 0 || (tick + i) % 2)) return;
      n.t += (lively ? dt : dt * 2) * (0.45 + 0.55 * clamp(n.open));
      draw(i);
      n.dirty = false;
    });
  }
  raf = requestAnimationFrame(loop);

  return {
    layout(i, closed, wide) {
      const n = units[i];
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = Math.round(VIEW.w * wide.s);
      const h = Math.round(VIEW.h * wide.s);
      n.closed = closed;
      n.wide = wide;
      n.canvas.style.width = `${w}px`;
      n.canvas.style.height = `${h}px`;
      n.canvas.width = Math.round(w * dpr);
      n.canvas.height = Math.round(h * dpr);
      n.dirty = true;
    },
    setOpen(i) {
      if (i === current) return;
      if (units[current]) {
        const n = units[current];
        n.target = 0;
        n.drag = Math.atan2(Math.sin(n.drag), Math.cos(n.drag));
      }
      current = i;
      fling = 0;
      if (i < 0) return;
      look.x = look.y = 0;
      const n = units[i];
      n.target = 1;
      n.openedAt = n.t;
      if (!reduce) n.spin = TAU;
    },
    look(x, y) {
      look.tx = clamp(x, -1, 1);
      look.ty = clamp(y, -1, 1);
    },
    drag(dx) {
      const n = units[current];
      if (!n) return;
      n.drag += dx * 0.011;
      fling = clamp(dx * 0.35, -7, 7);
      n.dirty = true;
    },
    setVisible(i, on) {
      units[i].visible = on;
      if (on) units[i].seen = true;
    },
    destroy() {
      cancelAnimationFrame(raf);
    },
  };
}

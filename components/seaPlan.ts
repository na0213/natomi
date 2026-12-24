/* 「つくったもの」の海の並べ方。生きものをどこに浮かべ、作品の画面をどこに打ち上げるかを決める。
   単位は、模型の1目盛り。x は右、up は画面の上（水面が 0）。角度は blender/sea.py の CAM と同じ。 */

export type GroupId = 'web' | 'app' | 'play';
export type Beast = 'whale' | 'fish' | 'dolphin';
type Mode = 'wide' | 'tall';
type XY = [number, number];

export const BEAST: Record<GroupId, Beast> = { web: 'whale', app: 'fish', play: 'dolphin' };
export const GROUP_IDS = Object.keys(BEAST) as GroupId[];
const PITCH = (12.5 * Math.PI) / 180;                  // 見おろす角度
export const SIN = Math.sin(PITCH);
export const COS = Math.cos(PITCH);
export const HORIZON = 5.25;                           // 岸の高さ

/** 模型ひとつの広がり（自分の中心から）。blow は潮・あわの出るところ */
export const SHAPE: Record<GroupId, { left: number; right: number; top: number; blow: XY }> = {
  web: { left: -5.6, right: 4.2, top: 7.1, blow: [0.85, 2.72] },
  app: { left: -3.1, right: 4.6, top: 7.9, blow: [-0.66, 0.68] },
  play: { left: -3.6, right: 5.4, top: 7.7, blow: [-0.74, 2.4] },
};

/* at: 生きものの場所 / tag: 名前を出す場所 / units: 横幅 / sky: 上のあき(px) / top・foot: 水面から、いちばん上・下まで / shore: 岸の絵の横幅 */
const FRAME: Record<Mode, { at: Record<GroupId, XY>; tag: Record<GroupId, XY>; units: number; sky: number; top: number; foot: number; shore: number }> = {
  wide: {
    at: { web: [-9.6, 0], app: [0.3, -0.2], play: [9.6, 0] },
    tag: { web: [-9.4, -1.75], app: [0.5, -1.95], play: [9.9, -1.75] },
    units: 33.5, sky: 236, top: 7.6, foot: 3.5, shore: 44,
  },
  tall: {
    at: { web: [0.2, 0], app: [2.3, -8.2], play: [-2.9, -16.2] },
    tag: { web: [5.7, 3.7], app: [-4.7, -4.9], play: [3.4, -18.1] },
    units: 16, sky: 128, top: 7, foot: 19.6, shore: 33,
  },
};

/** 海の大きさ。u は1目盛りの px、(cx, cy) は x = 0・up = 0 の場所 */
export type Stage = { mode: Mode; w: number; h: number; u: number; cx: number; cy: number };

export function stageOf(w: number): Stage {
  const mode: Mode = w >= 700 ? 'wide' : 'tall';
  const f = FRAME[mode];
  const u = Math.min(w / f.units, mode === 'tall' ? 30 : Infinity);
  return { mode, w, u, h: Math.round(f.sky + (f.top + f.foot) * u), cx: w / 2, cy: f.sky + f.top * u };
}

export const project = (st: Stage, x: number, up: number) => ({ x: st.cx + x * st.u, y: st.cy - up * st.u });
export const unproject = (st: Stage, x: number, y: number): XY => [(x - st.cx) / st.u, (st.cy - y) / st.u];
export const placeOf = (st: Stage, g: GroupId) => FRAME[st.mode].at[g];
const TAG = { web: 50, app: 58, play: 96 };            // 名前の札の、幅の半分＋すこし
export const tagOf = (st: Stage, g: GroupId) => {
  const p = project(st, ...FRAME[st.mode].tag[g]);
  return { x: Math.min(Math.max(p.x, TAG[g]), st.w - TAG[g]), y: p.y };
};

export const shoreOf = (st: Stage) => FRAME[st.mode].shore * st.u;

/** その場所にいる生きもの */
export function hit(st: Stage, x: number, y: number): GroupId | null {
  const [px, up] = unproject(st, x, y);
  // 手前（下）にいるものから調べる
  const order = [...GROUP_IDS].sort((a, b) => placeOf(st, a)[1] - placeOf(st, b)[1]);
  return order.find((g) => {
    const [ax, ay] = placeOf(st, g);
    const s = SHAPE[g];
    // 上のほうは荷物だけなので、せまくする
    const half = up - ay > 5.4;
    return px > ax + (half ? -2.6 : s.left) && px < ax + (half ? 2.4 : s.right) && up > ay - 1.2 && up < ay + s.top;
  }) ?? null;
}

/* ---- 作品の画面 ---- */
export type Face = { id: string; w: number; h: number; phone?: boolean };      // 画面そのものの大きさ(px)
export type Place = { x: number; y: number; k: number; w: number; h: number; top: number; state: 'in' | 'out' | 'open' | 'dock' };

const LABEL = 34;                                      // 題名の札の高さ
export const OPEN = { w: 392, h: 452 };                // 層に分かれたときに使う広さ
const clamp = (v: number, a: number, b: number) => Math.min(Math.max(a, b), Math.max(a, v));

/** 飛び出したときの並び */
function seats(st: Stage, group: GroupId, list: Face[]) {
  const wide = st.mode === 'wide';
  const n = list.length;
  const [ax, ay] = placeOf(st, group);
  const room = wide ? Math.min(206, st.w * 0.165) : Math.min(190, (st.w - 16) / n);
  const small = wide ? clamp(st.w / 1248, 0.8, 1) : 1;
  const fit = (f: Face) => (f.phone ? (wide ? 0.62 * small : 0.6) : Math.min(wide ? 0.86 * small : 0.62, (room - 14) / f.w));
  const height = Math.max(...list.map((f) => f.h * fit(f) + LABEL));
  const edge = (room * n) / 2 + (wide ? 14 : 8);
  const cx = clamp(project(st, ax + (SHAPE[group].left + SHAPE[group].right) / 4, 0).x, edge, st.w - edge);
  const head = project(st, 0, ay + SHAPE[group].top).y;                         // 背中の荷物のてっぺん
  const cy = Math.max(height / 2 + (n > 1 ? 10 : 24), head - height / 2 - (n > 1 ? 40 : 6));
  return { cx, cy, height, room, fit, xs: list.map((_, j) => cx + (j - (n - 1) / 2) * room) };
}

/** 潮（あわ）が届く先：それぞれの画面の、下のまん中 */
export function landings(st: Stage, group: GroupId, list: Face[]): XY[] {
  const s = seats(st, group, list);
  return list.map((f, j) => unproject(st, s.xs[j], s.cy + (f.h * s.fit(f) + LABEL) / 2));
}

/** 分類 group の作品の置き場所。shown: 飛び出しているか / open: 層に分かれている作品 */
export function arrange(st: Stage, group: GroupId, list: Face[], shown: boolean, open: string | null): Record<string, Place> {
  const wide = st.mode === 'wide';
  const n = list.length;
  const s = seats(st, group, list);
  const o = list.findIndex((f) => f.id === open);
  const ow = Math.min(OPEN.w, st.w);
  const aside = wide ? 142 : 0;                        // よけた画面1つぶんの幅
  const ox = o < 0 ? 0 : clamp(s.xs[o], ow / 2 + o * aside, st.w - ow / 2 - (n - 1 - o) * aside);
  const oy = wide ? 0 : clamp(s.cy - s.height / 2 - 70, 0, st.h - OPEN.h - (n > 1 ? 50 : 4));
  const [ax, ay] = placeOf(st, group);
  const [bx, by] = SHAPE[group].blow;
  const from = project(st, ax + bx, ay + by);

  return Object.fromEntries(list.map((f, j): [string, Place] => {
    const k = s.fit(f);
    if (!shown) return [f.id, { x: from.x, y: from.y, k: 0.06, w: 20, h: 20, top: 10, state: 'in' }];
    if (j === o) return [f.id, { x: ox, y: oy + OPEN.h / 2, k: 1, w: ow, h: OPEN.h, top: 0, state: 'open' }];
    const box = (x: number, y: number, q: number, state: Place['state']): Place => ({ x, y, k: q, w: f.w * q + 18, h: f.h * q + LABEL + 8, top: LABEL + (f.h * q) / 2, state });
    if (o < 0) return [f.id, box(s.xs[j], s.cy, k, 'out')];
    if (wide) return [f.id, box(j < o ? ox - ow / 2 - (o - j - 0.5) * aside : ox + ow / 2 + (j - o - 0.5) * aside, s.cy, k * 0.7, 'dock')];
    const q = Math.min(0.42, 96 / f.w);                // せまい画面では、下のすみで待つ
    const left = n === 2 ? j < o : list.filter((_, i) => i !== o).indexOf(f) === 0;
    return [f.id, box(left ? f.w * q * 0.5 + 14 : st.w - f.w * q * 0.5 - 14, oy + OPEN.h + 4, q, 'dock')];
  }));
}

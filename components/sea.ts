/* 「つくったもの」の海を Three.js で描く。くじら・たい・いるかが、背中に箱庭をのせて浮かんでいる。
   形・色・光は Blender で作って焼きつけてある（blender/sea.py → public/hako/）。ここでは、動きと水だけをつける。
   くじらといるかは潮をふき、たいはあわで、作品の画面を打ち上げる。画面そのものは HTML（WorksSea.tsx）。 */
import {
  BufferAttribute, BufferGeometry, CanvasTexture, CatmullRomCurve3, Color, Group, InstancedMesh, LinearFilter, LinearMipmapLinearFilter, Matrix4, Mesh,
  MeshBasicMaterial, OrthographicCamera, PlaneGeometry, Quaternion, Scene, ShaderMaterial, SphereGeometry, SRGBColorSpace, Texture, TextureLoader, Vector3, WebGLRenderer,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { BEAST, COS, GROUP_IDS, HORIZON, landings, placeOf, SHAPE, SIN, type Face, type GroupId, type Stage } from './seaPlan';

export type Sea = {
  layout: (stage: Stage) => void;
  setVisible: (visible: boolean) => void;
  /** 呼ばれている分類（作品を打ち上げる） */
  setGroup: (group: GroupId | null) => void;
  /** 層に分かれている作品 */
  setWork: (id: string | null) => void;
  look: (x: number) => void;
  destroy: () => void;
};

const TAU = Math.PI * 2;
const DIST = 130;                                      // カメラまで。スマホでは、手前の段が近くにくる
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const rand = (i: number, k = 1) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };

/* 水面で切った、体の形（blender/sea.py の Beast と同じ数） */
const HULL: Record<GroupId, { x: number; l: number; taper: number; s: number; turn: number }> = {
  web: { x: 2.4, l: 3.25, taper: 0.4, s: 1.12, turn: 23 },
  app: { x: 1.9, l: 2.46, taper: 0.3, s: 1, turn: -13 },
  play: { x: 2.02, l: 3.08, taper: 0.46, s: 1.08, turn: -23 },
};

type Spring = { v: number; vel: number; to: number };
type Part = { name: string; g: Group; home: Vector3 };
type Beast = {
  id: GroupId; g: Group; parts: Part[]; fade: { value: number }; dim: number; t: number;
  up: Spring; hop: number; puff: number;
  shade: Mesh<PlaneGeometry, MeshBasicMaterial>; rings: Mesh<BufferGeometry, MeshBasicMaterial>[]; x: number; z: number; order: number;
};
type Jet = { mesh: Mesh<BufferGeometry, ShaderMaterial>; head: number; tail: number; end: [number, number]; dir: number };

/** 水ぎわの白い輪 */
function foam(id: GroupId, gap: number, width: number) {
  const { x, l, taper, s, turn } = HULL[id];
  const a = (turn * Math.PI) / 180;
  const n = 84;
  const pos: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= n; i++) {
    const q = (i / n) * TAU;
    const y = -Math.cos(q);
    const k = 1 - taper * Math.max(0, y) ** 2;
    const wob = width * (0.75 + 0.35 * Math.sin(q * 5 + 1) + 0.2 * Math.sin(q * 11));
    for (const e of [gap, gap + wob]) {
      const px = Math.sin(q) * (x * k + e);
      const py = y * (l + e);
      pos.push((px * Math.cos(a) - py * Math.sin(a)) * s, 0, -(px * Math.sin(a) + py * Math.cos(a)) * s);
    }
    if (i < n) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setIndex(index);
  return g;
}

/** 先へいくほど細くなる、水のすじ */
function stream(points: [number, number][], thick: number, thin: number) {
  const curve = new CatmullRomCurve3(points.map(([x, y]) => new Vector3(x, y, 0)), false, 'centripetal');
  const n = 64;
  const seg = 10;
  const pos: number[] = [];
  const nor: number[] = [];
  const along: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const p = curve.getPointAt(t);
    const d = curve.getTangentAt(t);
    const r = thick + (thin - thick) * Math.pow(t, 0.8);
    for (let j = 0; j < seg; j++) {
      const a = (j / seg) * TAU;
      const nx = -d.y * Math.cos(a);
      const ny = d.x * Math.cos(a);
      const nz = Math.sin(a);
      pos.push(p.x, p.y, 0);
      nor.push(nx * r, ny * r, nz * r);
      along.push(t, j / seg);
      if (i < n) {
        const b = i * seg + j;
        const c = i * seg + ((j + 1) % seg);
        index.push(b, c, b + seg, c, c + seg, b + seg);
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('away', new BufferAttribute(new Float32Array(nor), 3));
  g.setAttribute('along', new BufferAttribute(new Float32Array(along), 2));
  g.setIndex(index);
  return g;
}

const water = (time: { value: number }) => new ShaderMaterial({
  transparent: true,
  uniforms: { uTime: time, uHead: { value: 0 }, uTail: { value: 0 } },
  vertexShader: `
    attribute vec3 away; attribute vec2 along;
    uniform float uTime, uHead, uTail;
    varying vec2 vAlong; varying float vFace;
    void main() {
      float r = smoothstep(0., .08, uHead - along.x) * (uTail > 0. ? smoothstep(0., .06, along.x - uTail) : 1.);
      r *= 1. + .12 * sin(along.x * 26. - uTime * 13.);
      vAlong = along;
      vFace = normalize(away).z;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position + away * r, 1.);
    }`,
  fragmentShader: `
    uniform float uTime, uHead, uTail;
    varying vec2 vAlong; varying float vFace;
    void main() {
      if (vAlong.x > uHead || vAlong.x < uTail) discard;
      float flow = sin(vAlong.x * 38. - uTime * 15. + sin(vAlong.y * 12.6) * 1.4) * .5 + .5;
      vec3 c = mix(vec3(.60, .82, .91), vec3(.84, .95, .985), smoothstep(-.1, .75, vFace));
      c = mix(c, vec3(1.), smoothstep(.62, .95, flow) * .75);
      gl_FragColor = vec4(c, .93);
    }`,
});

function picture(size: number, paint: (x: CanvasRenderingContext2D, s: number) => void) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  paint(c.getContext('2d')!, size);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

/** 水面のぼんやりした影 */
const shadow = () => picture(128, (x, s) => {
  const g = x.createRadialGradient(s / 2, s / 2, s * 0.12, s / 2, s / 2, s / 2);
  g.addColorStop(0, 'rgb(44 118 138 / .5)');
  g.addColorStop(0.55, 'rgb(44 118 138 / .3)');
  g.addColorStop(1, 'rgb(44 118 138 / 0)');
  x.fillStyle = g;
  x.fillRect(0, 0, s, s);
});

const bubble = () => picture(256, (x, s) => {
  const r = s * 0.47;
  const g = x.createRadialGradient(s * 0.5, s * 0.52, r * 0.5, s / 2, s / 2, r);
  g.addColorStop(0, 'rgb(255 255 255 / .06)');
  g.addColorStop(0.72, 'rgb(214 240 250 / .22)');
  g.addColorStop(0.93, 'rgb(176 222 240 / .62)');
  g.addColorStop(1, 'rgb(255 255 255 / .95)');
  x.fillStyle = g;
  x.beginPath();
  x.arc(s / 2, s / 2, r, 0, TAU);
  x.fill();
  x.lineCap = 'round';
  x.strokeStyle = 'rgb(255 255 255 / .95)';
  x.lineWidth = s * 0.035;
  x.beginPath();
  x.arc(s / 2, s / 2, r * 0.8, Math.PI * 1.08, Math.PI * 1.36);
  x.stroke();
  x.beginPath();
  x.arc(s / 2, s / 2, r * 0.8, Math.PI * 1.45, Math.PI * 1.47);
  x.stroke();
});

/** さざ波の線 */
function ripple(w: number) {
  const n = 24;
  const pos: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const x = (t - 0.5) * w;
    const y = Math.sin(t * Math.PI * 2 + w) * 0.07;
    const h = 0.045 * Math.pow(Math.sin(t * Math.PI), 0.6);
    pos.push(x, y + h, 0, x, y - h, 0);
    if (i < n) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setIndex(index);
  return g;
}

export async function createSea({ canvas, reduce, faces }: { canvas: HTMLCanvasElement; reduce: boolean; faces: Record<GroupId, Face[]> }): Promise<Sea> {
  const gl = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
  gl.setClearColor(0xffffff, 0);
  const loader = new GLTFLoader();
  const images = new TextureLoader();
  const atlas = async (url: string): Promise<Texture> => {
    const t = await images.loadAsync(url);
    t.colorSpace = SRGBColorSpace;
    t.flipY = false;                                   // glTF の展開図は上下が逆
    t.minFilter = LinearMipmapLinearFilter;
    t.magFilter = LinearFilter;
    t.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy());
    return t;
  };

  let files: [GroupId, Awaited<ReturnType<typeof loader.loadAsync>>, Texture][];
  try {
    files = await Promise.all(GROUP_IDS.map(async (id) => {
      const [file, tex] = await Promise.all([loader.loadAsync(`/hako/${BEAST[id]}.glb`), atlas(`/hako/${BEAST[id]}.webp`)]);
      return [id, file, tex] as (typeof files)[number];
    }));
  } catch (e) {
    gl.dispose();
    throw e;
  }

  const scene = new Scene();
  const camera = new OrthographicCamera(-1, 1, 1, -1, 1, DIST * 3);
  camera.position.set(0, SIN * DIST, COS * DIST);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  // 画面と平行な板。ここに置くものは (x, up) がそのまま画面の場所になる
  const front = new Group();
  const behind = new Group();
  front.quaternion.copy(camera.quaternion);
  behind.quaternion.copy(camera.quaternion);
  front.position.set(0, SIN * 90, COS * 90);
  behind.position.set(0, -SIN * 90, -COS * 90);
  scene.add(front, behind);

  const time = { value: 0 };
  const tone = { value: new Color('#c4e2e8') };        // 遠ざけるときに近づける色
  const deep = { value: new Color('#a5d6e1') };        // 水の中の色
  const shade = shadow();
  const spring = (): Spring => ({ v: 0, vel: 0, to: 0 });

  const beasts: Beast[] = files.map(([id, file, map], i) => {
    const fade = { value: 0 };
    const paint = new MeshBasicMaterial({ map, transparent: true });
    paint.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { uFade: fade, uTone: tone, uDeep: deep });
      s.vertexShader = `varying float vWy;\n${s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vWy = (modelMatrix * vec4(transformed, 1.0)).y;')}`;
      s.fragmentShader = `uniform float uFade;\nuniform vec3 uTone, uDeep;\nvarying float vWy;\n${s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
        diffuseColor.rgb *= mix(.9, 1., smoothstep(0., .4, vWy));
        diffuseColor.rgb = mix(diffuseColor.rgb, uTone, uFade);
        if (vWy < 0.) {
          diffuseColor.rgb = mix(diffuseColor.rgb, uDeep, .45 + .5 * smoothstep(0., .9, -vWy));
          diffuseColor.a *= .7 * (1. - smoothstep(0., 1.25, -vWy));
        }`)}`;
    };
    const g = new Group();
    const parts: Part[] = [];
    for (const node of [...file.scene.children]) {
      if (!(node instanceof Mesh)) continue;
      const p = new Group();
      p.position.copy(node.position);
      node.position.set(0, 0, 0);
      node.material = paint;
      p.add(node);
      g.add(p);
      parts.push({ name: node.name.split('_')[1], g: p, home: p.position.clone() });
    }
    const flat = new Mesh(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new MeshBasicMaterial({ map: shade, transparent: true, depthWrite: false, opacity: 0 }));
    flat.renderOrder = -3;
    const rings = [foam(id, 0.03, 0.1), foam(id, 0.2, 0.06), foam(id, 0.2, 0.06)].map((geo) => {
      const m = new Mesh(geo, new MeshBasicMaterial({ color: '#ffffff', transparent: true, depthWrite: false, opacity: 0 }));
      m.renderOrder = -2;
      return m;
    });
    scene.add(g, flat, ...rings);
    return { id, g, parts, fade, dim: 0, t: i * 2.3, up: spring(), hop: 0, puff: 9, shade: flat, rings, x: 0, z: 0, order: i };
  });

  // さざ波
  const ripples = Array.from({ length: 18 }, (_, i) => {
    const m = new Mesh(ripple(1.5 + rand(i) * 2.2), new MeshBasicMaterial({ color: '#ffffff', transparent: true, depthWrite: false, opacity: 0 }));
    m.renderOrder = -4;
    behind.add(m);
    return m;
  });

  // 潮のしずくと、あわ
  const ball = new SphereGeometry(1, 12, 10);
  const wet = new MeshBasicMaterial({ color: '#dff3fa' });
  const DROPS = 26;
  const drops = new InstancedMesh(ball, wet, DROPS * 2);
  drops.frustumCulled = false;
  front.add(drops);
  const film = bubble();
  const bubbles = Array.from({ length: 15 }, () => {
    const m = new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ map: film, transparent: true, depthWrite: false }));
    front.add(m);
    return m;
  });
  const big = new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ map: film, transparent: true, depthWrite: false }));
  front.add(big);
  const swell = spring();                              // 大きなあわのふくらみ
  let blowing = 0;                                     // たいが、あわをはく強さ

  let stage: Stage | null = null;
  let group: GroupId | null = null;
  let work: string | null = null;
  let visible = false;
  let enter = reduce ? 99 : 0;                         // あらわれてからの秒数
  let dirty = true;
  let raf = 0;
  let last = 0;
  let tick = 0;
  let jets: Partial<Record<GroupId, Jet[]>> = {};
  let bubbleAt = { x: 0, up: 0, size: 1 };
  const look = { x: 0, tx: 0 };

  const step = (p: Spring, dt: number, k: number, c: number) => {
    if (reduce) { p.v = p.to; p.vel = 0; return; }
    p.vel += ((p.to - p.v) * k - p.vel * c) * dt;
    p.v += p.vel * dt;
  };

  /** 潮の通り道をつくる */
  function route(st: Stage) {
    Object.values(jets).flat().forEach((j) => { j.mesh.removeFromParent(); j.mesh.geometry.dispose(); j.mesh.material.dispose(); });
    jets = {};
    for (const id of ['web', 'play'] as const) {
      const [ax, ay] = placeOf(st, id);
      const [bx, by] = SHAPE[id].blow;
      const [sx, sy] = [ax + bx, ay + by + 0.42 * COS - 0.12];                    // 持ち上がったときの、噴気孔の場所
      const ends = landings(st, id, faces[id]);
      const mid = ends.reduce((a, e) => a + e[0], 0) / ends.length;
      jets[id] = ends.map(([x, up]) => {
        const middle = ends.length % 2 === 1 && Math.abs(x - mid) < 0.1;
        const dir = middle ? 0 : Math.sign(x - mid);
        const rise = up - sy;
        const pts: [number, number][] = middle
          ? [[sx, sy], [sx + (x - sx) * 0.15, sy + rise * 0.45], [x, up + 0.4]]
          : [[sx, sy], [sx + dir * 0.06, sy + rise * 0.4], [sx + (x - sx) * 0.2, sy + rise * 0.82], [sx + (x - sx) * 0.62, up + 0.16], [x + dir * 0.35, up + 0.05], [x + dir * 1.0, up - 0.62], [x + dir * 1.12, up - 1.25]];
        const mesh = new Mesh(stream(pts, 0.27, middle ? 0.2 : 0.12), water(time));
        mesh.frustumCulled = false;
        front.add(mesh);
        return { mesh, head: 0, tail: 0, end: middle ? [x, up] : pts.at(-1)!, dir };
      });
    }
    const [f] = faces.app;
    const [x, up] = landings(st, 'app', faces.app)[0];
    const h = (f.h * 0.62 + 34) / st.u;                 // 画面と札の高さ
    bubbleAt = { x, up: up + h * 0.5, size: h * 1.2 };
  }

  const m4 = new Matrix4();
  const at = new Vector3();
  const still = new Quaternion();
  const size = new Vector3();

  function draw(dt: number) {
    if (!stage) return;
    time.value += dt;
    const t = time.value;
    const calm = reduce ? 0 : 1;

    for (const b of beasts) {
      // 登場：海の中から、順に浮かんでくる
      const e = clamp((enter - 0.2 - b.order * 0.28) / 1.1);
      const rise = 1 - Math.pow(1 - e, 3);
      const wob = Math.sin(clamp((enter - 0.8 - b.order * 0.28) / 1.6) * TAU * 1.5) * (1 - clamp((enter - 0.8 - b.order * 0.28) / 1.6)) * 0.3;
      const on = clamp(b.up.v, 0, 1.2);
      const jump = b.hop > 0 && b.hop < 1 ? Math.sin(b.hop * Math.PI) : 0;
      const y = -9 * (1 - rise) + (wob * e + Math.sin(b.t * 1.25) * 0.07) * calm + b.up.v * 0.42 + jump * 0.5;
      b.g.position.set(b.x, y, b.z);
      b.g.rotation.set(Math.sin(b.t * 0.9) * 0.012 * calm - on * 0.03, 0, (Math.sin(b.t * 1.05 + 1) * (0.018 + on * 0.016)) * calm);
      b.fade.value = b.dim;
      const side = HULL[b.id].turn > 0 ? -1 : 1;
      for (const p of b.parts) {
        p.g.position.copy(p.home);
        p.g.rotation.set(0, 0, 0);
        p.g.scale.setScalar(1);
        if (!calm) continue;
        const s = b.t * (1.6 + on * 2.2);
        if (p.name === 'tail') {
          if (b.id === 'app') p.g.rotation.y = Math.sin(b.t * 2.4) * (0.16 + on * 0.16);
          else { p.g.rotation.z = Math.sin(b.t * 1.3) * (0.05 + on * 0.05) * side; p.g.rotation.x = Math.sin(b.t * 1.3 + 0.8) * 0.05 - jump * 0.2; }
        } else if (p.name === 'fin1' || p.name === 'fin2') {
          const k = p.name === 'fin1' ? -1 : 1;
          const flap = Math.sin(s + (k > 0 ? 0.5 : 0)) * (0.09 + on * 0.16) + on * 0.18 + jump * 0.4;
          p.g.rotation.z = flap * k;
          p.g.position.x -= k * Math.abs(flap) * 0.28;   // 付け根が体から浮かないように
        } else if (p.name === 'eyes') {
          const c = (b.t + b.order) % 4.4;               // まばたき
          if (c < 0.17) p.g.scale.y = 1 - Math.sin((c / 0.17) * Math.PI) * 0.92;
        } else if (p.name === 'cursor') {
          const c = b.t % 5.2;                           // ときどき、カチッとおす
          const press = c < 0.5 ? Math.sin((c / 0.5) * Math.PI) : 0;
          p.g.position.y += Math.sin(b.t * 1.3) * 0.1 - press * 0.26 + on * 0.16;
          p.g.position.x += Math.sin(b.t * 0.7) * 0.1;
          p.g.scale.setScalar(1 - press * 0.09);
        } else if (p.name === 'note') {
          p.g.position.y += Math.sin(b.t * 1.5) * 0.08 + on * 0.26;
          p.g.scale.setScalar(1 + on * 0.07);
        }
      }
      // 影と、水ぎわの輪
      const wet = smooth(0.35, 0.9, e) * (1 - b.dim * 0.45);
      const hull = HULL[b.id];
      b.shade.position.set(b.x + 0.7, 0.002, b.z - 0.2);
      b.shade.scale.set((hull.x * 2 + 5) * hull.s, 1, (hull.l * 2 + 5.5) * hull.s);
      b.shade.material.opacity = wet * (0.95 - on * 0.15);
      b.rings.forEach((r, i) => {
        r.position.set(b.x, 0.01 + i * 0.002, b.z);
        if (!i) {
          r.scale.setScalar(1 + Math.sin(b.t * 1.25) * 0.008 * calm - on * 0.02);
          r.material.opacity = wet * 0.95;
        } else {
          const p = calm ? (b.t * (0.24 + on * 0.05) + i * 0.5) % 1 : i === 1 ? 0.3 : 1;
          r.scale.setScalar(1 + p * 0.42);
          r.material.opacity = wet * smooth(0, 0.12, p) * Math.pow(1 - p, 1.4) * 0.75;
        }
      });
    }

    ripples.forEach((m, i) => {
      const p = calm ? (t * (0.07 + rand(i, 3) * 0.05) + rand(i, 5)) % 1 : 0.5;
      m.material.opacity = Math.sin(p * Math.PI) * 0.62 * smooth(0, 1.2, enter);
      m.position.x = m.userData.x + (p - 0.5) * 1.1;
    });

    // 潮
    let n = 0;
    const drop = (x: number, up: number, r: number) => {
      if (n >= DROPS * 2) return;
      m4.compose(at.set(x, up, 0.4), still, size.set(r, r * 1.12, r));
      drops.setMatrixAt(n++, m4);
    };
    for (const b of beasts) {
      const list = jets[b.id];
      const lift = b.up.v * 0.42 * COS;
      list?.forEach((j, k) => {
        j.mesh.visible = j.head > 0;
        j.mesh.material.uniforms.uHead.value = j.head * 1.08;
        j.mesh.material.uniforms.uTail.value = j.tail * 1.08;
        if (j.head < 0.95 || j.tail > 0 || !calm) return;
        for (let i = 0; i < 5; i++) {                    // 先から、ぽたぽた落ちる
          const p = (t * 1.25 + rand(i + k * 7)) % 1;
          drop(j.end[0] + (j.dir || (i % 2 ? 0.5 : -0.5)) * p * (0.25 + rand(i, 2) * 0.3), j.end[1] - 0.1 - p * p * 2.3, 0.13 * (1 - p * 0.55) * (0.7 + rand(i, 9) * 0.5));
        }
      });
      if (b.puff < 1 && list) {                          // ぷしゅっ、と小さくふく
        const [ax, ay] = placeOf(stage, b.id);
        const [bx, by] = SHAPE[b.id].blow;
        for (let i = 0; i < 9; i++) {
          const p = clamp(b.puff * 1.25 - i * 0.025);
          if (p <= 0 || p >= 1) continue;
          const a = (i - 4) * 0.34;
          drop(ax + bx + a * p * 1.5, ay + by + lift + (4.6 - Math.abs(i - 4) * 0.35) * p - 4.7 * p * p, 0.17 * Math.pow(1 - p, 0.5) * (0.75 + rand(i, 4) * 0.5));
        }
      }
    }
    drops.count = n;
    drops.instanceMatrix.needsUpdate = true;

    // あわ
    const tai = beasts.find((b) => b.id === 'app')!;
    const [ax, ay] = placeOf(stage, 'app');
    const [bx, by] = SHAPE.app.blow;
    const seen = smooth(1.6, 2.4, enter) * (1 - tai.dim);
    bubbles.forEach((m, i) => {
      const few = i < 3;                                 // ふだんも、ときどき3つだけ
      const p = (t * (few ? 0.2 : 0.34 + rand(i) * 0.14) + rand(i, 6)) % 1;
      const rate = few ? Math.max(blowing, 0.8) : blowing;
      const far = few && blowing < 0.5 ? 0.34 : 0.62 + rand(i, 8) * 0.5;
      const r = (few ? 0.34 : 0.3 + rand(i, 2) * 0.5) * smooth(0, 0.16, p) * (1 - smooth(0.88, 1, p)) * rate * seen;
      m.visible = calm > 0 && r > 0.01;
      m.scale.setScalar(Math.max(r, 0.001));
      const q = p * far;
      m.position.set(ax + bx - 0.35 * Math.sin(Math.min(1, p * 3) * Math.PI / 2) + Math.sin(p * 7 + i * 1.7) * (0.2 + p * 0.75) * (blowing > 0.5 ? 1 : 0.4) + (bubbleAt.x - ax - bx) * q, ay + by + (bubbleAt.up + bubbleAt.size * 0.35 - ay - by) * q, 0.6 + i * 0.01);
    });
    big.visible = swell.v > 0.02;
    big.position.set(bubbleAt.x, bubbleAt.up + Math.sin(t * 1.4) * 0.06 * calm, 0.2);
    big.scale.set(bubbleAt.size * swell.v * (1 + Math.sin(t * 2.3) * 0.012 * calm), bubbleAt.size * swell.v * (1 - Math.sin(t * 2.3) * 0.012 * calm), 1);
    big.material.opacity = clamp(swell.v * 1.4);

    scene.position.x = look.x * 0.12;
    gl.render(scene, camera);
  }

  function loop(now: number) {
    raf = requestAnimationFrame(loop);
    const real = Math.min(0.1, (now - last) / 1000 || 0);
    if (!visible) { last = now; return; }
    const busy = dirty || !!group || enter < 5 || beasts.some((b) => Math.abs(b.up.vel) + Math.abs(b.up.v - b.up.to) + b.dim > 0.01 || b.puff < 1);
    tick++;
    if (reduce ? !busy : !busy && tick % 2) return;    // ふだんは1コマおき
    last = now;
    const was = enter;
    enter += real;
    look.x += (look.tx - look.x) * Math.min(1, real * 4);
    for (let rest = real; rest > 0; rest -= 0.02) {
      const dt = Math.min(0.02, rest);
      for (const b of beasts) step(b.up, dt, 130, 11);
      step(swell, dt, 120, 11);
    }
    blowing += ((group === 'app' && !work ? 1 : 0) - blowing) * (reduce ? 1 : Math.min(1, real * 6));
    for (const b of beasts) {
      b.t += real * (reduce ? 0 : 1);
      const far = group && group !== b.id ? (work ? 0.62 : 0.42) : 0;
      b.dim += (far - b.dim) * (reduce ? 1 : Math.min(1, real * 7));
      if (b.hop > 0) b.hop = b.hop >= 1 ? 0 : b.hop + real / 0.62;
      if (b.puff < 1) b.puff += real / 1.25;
      // そろったら、順にぴょこんと跳ねて、さわれることを知らせる。あとは、思い出したように潮をふく
      const hello = 2.7 + b.order * 0.5;
      if (!reduce && !group && was < hello && enter >= hello) { b.hop = 0.01; b.puff = 0; }
      if (!reduce && !group && b.puff >= 1 && enter > 9 && Math.floor((enter + b.order * 3.1) / 8) !== Math.floor((was + b.order * 3.1) / 8)) b.puff = 0;
      jets[b.id]?.forEach((j, i) => {
        const on = group === b.id && !work;
        if (on) {
          if (j.tail > 0) j.head = j.tail = 0;
          j.head = reduce ? 1 : Math.min(1, j.head + real / (0.42 + i * 0.05));
        } else if (j.head > 0) {
          j.tail = reduce ? 1 : j.tail + real / 0.3;
          if (j.tail >= 1) j.head = j.tail = 0;
        }
      });
    }
    dirty = false;
    draw(real);
  }
  raf = requestAnimationFrame(loop);

  const aim = () => {
    for (const b of beasts) b.up.to = group === b.id ? 1 : 0;
    swell.to = group === 'app' && !work ? 1 : 0;
    dirty = true;
  };

  return {
    layout(st) {
      stage = st;
      gl.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
      gl.setSize(st.w, st.h, false);
      camera.left = -st.cx / st.u;
      camera.right = (st.w - st.cx) / st.u;
      camera.top = st.cy / st.u;
      camera.bottom = -(st.h - st.cy) / st.u;
      camera.updateProjectionMatrix();
      const line = [...beasts].sort((a, b) => placeOf(st, b.id)[1] - placeOf(st, a.id)[1] || placeOf(st, a.id)[0] - placeOf(st, b.id)[0]);
      for (const b of beasts) {
        const [x, up] = placeOf(st, b.id);
        b.x = x;
        b.z = -up / SIN;
        b.order = st.mode === 'wide' ? GROUP_IDS.indexOf(b.id) : line.indexOf(b);
      }
      const low = camera.bottom + 0.5;
      ripples.forEach((m, i) => {
        m.userData.x = camera.left + ((i * 0.618) % 1) * (camera.right - camera.left);
        m.position.set(m.userData.x, HORIZON - 0.9 - ((i + 0.5) / ripples.length) * (HORIZON - 0.9 - low), 0);
      });
      route(st);
      dirty = true;
      draw(0);
    },
    setVisible(v) { visible = v; dirty = true; },
    setGroup(g) {
      if (g && g !== group && !reduce) { const b = beasts.find((x) => x.id === g)!; b.puff = 0; }
      group = g;
      aim();
    },
    setWork(id) { work = id; aim(); },
    look(x) { look.tx = reduce ? 0 : clamp(x, -1, 1); },
    destroy() {
      cancelAnimationFrame(raf);
      scene.traverse((o) => {
        if (!(o instanceof Mesh)) return;
        o.geometry.dispose();
        const m = o.material as MeshBasicMaterial;
        m.map?.dispose();
        m.dispose();
      });
      gl.dispose();
      gl.forceContextLoss();
    },
  };
}

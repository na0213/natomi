"""「つくったもの」の海：くじら・たい・いるかが、背中に WEB・アプリ・インタラクティブ をのせて浮かぶ。

  Blender --background --factory-startup --python blender/sea.py -- layout out.png 1600    並べたところを見る
  Blender --background --factory-startup --python blender/sea.py -- bake whale DIR         1匹ずつ焼きつける
  Blender --background --factory-startup --python blender/sea.py -- back DIR               うしろの山・雲・太陽を描く

水面が z = 0。頭は -y（手前）を向けてつくり、最後に turn だけまわす。
置き場所は components/seaPlan.ts の LAYOUT と同じ。
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
import kit
from mathutils.bvhtree import BVHTree

CAM = dict(yaw=0, pitch=12.5)
LAYOUT = dict(whale=(-9.7, 0.0), fish=(0.5, -0.8), dolphin=(9.7, 0.0))
GRASS, SAND = '#A9D18A', '#EBD3A4'
GLASS = 4.0              # 背中の高さ（画面の空の色が変わるところを決めるのに使う）


def Z(deg):
    return Matrix.Rotation(math.radians(deg), 4, 'Z')


def At(*p):
    return Matrix.Translation(p)


HEART = [(0, -0.95), (0.98, 0.04), (0.94, 0.64), (0.5, 0.9), (0, 0.52), (-0.5, 0.9), (-0.94, 0.64), (-0.98, 0.04)]


def star_of(r, q=0.5, n=5):
    return [(math.cos(a / n * math.pi + math.pi / 2) * r * (1 if a % 2 == 0 else q), math.sin(a / n * math.pi + math.pi / 2) * r * (1 if a % 2 == 0 else q)) for a in range(n * 2)]


# ================= 背中にのせるもの =================
def laptop():
    k = count()
    slab(rrect(11, 7.8, 1.15), 0, 0.8, 'milk', r=0.26, seg=4, under=True)
    slab(rrect(9.9, 3.5, 0.45, cy=-1.95), 0.76, 0.83, 'sand', r=0.03, seg=1)
    color = {(0, 1): 'coral', (1, 4): 'yellow', (1, 0): 'mint', (0, 5): 'mint'}
    for row in range(3):
        y = -0.95 - row * 1.03
        cells = [(-4.1 + i * 1.64, 1.42) for i in range(6)] if row < 2 else [(-4.1, 1.42), (0, 6.3), (4.1, 1.42)]
        for i, (x, w) in enumerate(cells):
            box((w, 0.84, 0.46), 'coral' if row == 2 and i == 2 else color.get((row, i), 'white'), (x, y, 0.8), r=0.17, seg=3, mid=1, taper=0.08)
    j = count()
    box((11, 0.6, 7.6), 'milk', (0, 0, 0), r=0.29, seg=4)
    w, h = 10.1, 6.7

    def panel(outline, d0, d1, m, r=0.05, seg=2):
        slab(outline, d0, d1, m, r=r, seg=seg, rot=(90, 0, 0), loc=(0, -0.29, 0.45))
    panel(rrect(w, h, 0.42, cy=h / 2), 0, 0.05, mat('#E4F5F2', top='#7CC6E4', z=GLASS + 1.9, soft=1.2, rough=0.12, glow=0.12), r=0.02, seg=1)
    bar = [(x, y) for x, y in rrect(w, h, 0.42, cy=h / 2) if y > h - 0.5]
    panel([(-w / 2, h - 1.25), (w / 2, h - 1.25)] + bar, 0.05, 0.16, 'white', r=0.04)
    for i, c in enumerate(('coral', 'yellow', 'leaf')):
        panel(circle(0.27, 20, -4.35 + i * 0.75, h - 0.62), 0.16, 0.32, c, r=0.11, seg=3)
    panel(rrect(5.4, 0.62, 0.3, cx=1.1, cy=h - 0.62), 0.16, 0.24, 'mint', r=0.03)

    def hill(cx, r, z, m, d0, d1):
        pts = [(max(-w / 2 + 0.05, min(w / 2 - 0.05, cx + math.cos(a / 24 * math.pi) * r)), z + math.sin(a / 24 * math.pi) * r * 0.55) for a in range(25)]
        panel([(pts[-1][0], 0.02), (pts[0][0], 0.02)] + pts, d0, d1, m, r=0.05)
    hill(-2.4, 3.5, 0.5, 'mint', 0.05, 0.2)
    hill(3.0, 3.7, 0.2, 'leaf', 0.05, 0.36)
    panel(circle(0.75, 24, 2.7, 3.9), 0.05, 0.24, mat('yellow', glow=0.12), r=0.1, seg=3)
    slab([(x, y + 3.8) for x, y in smooth(HEART, 3)], 0.27, 0.5, 'coral', r=0.12, seg=4, rot=(90, 0, 180))
    move(since(j), At(0, 3.35, 0.6) @ Matrix.Rotation(math.radians(-10), 4, 'X'))
    tube([(-4.3, 3.35, 0.82), (4.3, 3.35, 0.82)], 0.3, 'sand', 12)
    move(since(k), At(-0.05, 0.05, 0.0) @ Matrix.Scale(0.385, 4))
    part('whale_cursor')
    arrow = [(0, 0), (0, -2.2), (0.52, -1.72), (0.9, -2.55), (1.3, -2.36), (0.93, -1.56), (1.6, -1.5)]
    back = [(-0.2, 0.48), (-0.2, -2.66), (0.45, -2.1), (0.8, -2.9), (1.62, -2.5), (1.25, -1.72), (2.12, -1.66)]
    k = count()
    slab(arrow[::-1], -0.24, 0.24, 'white', r=0.12, seg=4, rot=(90, 0, 0), under=True)
    slab(back[::-1], -0.15, 0.15, 'coral', r=0.1, seg=4, rot=(90, 0, 0), loc=(0, 0.05, 0), under=True)
    move(since(k), At(1.3, -1.5, 2.94) @ Z(38) @ Matrix.Rotation(math.radians(-10), 4, 'Y') @ Matrix.Scale(0.62, 4))


def phone():
    k = count()
    H, w = 5.0, 2.75
    slab(rrect(w, H, 0.52, 9, 0, H / 2), -0.24, 0.24, 'coral', r=0.13, seg=4, rot=(90, 0, 0), under=True)

    def on(outline, d0, d1, m, r=0.04, seg=2):
        slab(outline, 0.24 + d0, 0.24 + d1, m, r=r, seg=seg, rot=(90, 0, 0))
    on(rrect(w - 0.26, H - 0.26, 0.42, 9, 0, H / 2), 0, 0.03, 'white', r=0.02, seg=1)
    on(rrect(w - 0.42, H - 0.42, 0.36, 9, 0, H / 2), 0.03, 0.06, mat('#D6F0F2', top='#8FD0E6', z=GLASS + 3.0, soft=2.2, rough=0.12, glow=0.1), r=0.01, seg=1)
    on(rrect(0.86, 0.2, 0.1, 6, 0, H - 0.42), 0.06, 0.1, 'ink', r=0.02, seg=1)
    cols = ('coral', 'yellow', 'mint', 'lilac', 'white', 'pink', 'leaf', 'blue', 'butter')
    A = 0.6
    for i, c in enumerate(cols):
        x, y = (i % 3 - 1) * 0.74, H - 1.12 - (i // 3) * 0.78
        on(rrect(A, A, 0.18, 6, x, y), 0.05, 0.24, c, r=0.07, seg=3)
        if i == 0:
            on([(x + a * 0.19, y + b * 0.19) for a, b in smooth(HEART, 1)], 0.23, 0.29, 'white', r=0.02, seg=1)
        elif i == 5:
            on([(x + a, y + b) for a, b in star_of(0.22)], 0.23, 0.29, 'white', r=0.02, seg=1)
        elif i == 7:
            on(circle(0.15, 16, x, y), 0.23, 0.29, 'white', r=0.02, seg=1)
        elif i == 4:
            on(rrect(0.6, 0.18, 0.06, 4, x, y + 0.19), 0.22, 0.28, 'red', r=0.02, seg=1)
    on(rrect(w - 0.66, 0.86, 0.26, 7, 0, 0.8), 0.05, 0.1, 'white', r=0.02, seg=1)
    for i, c in enumerate(('teal', 'coral', 'yellow')):
        on(rrect(A - 0.04, A - 0.04, 0.18, 6, (i - 1) * 0.7, 0.8), 0.09, 0.27, c, r=0.07, seg=3)
    move(since(k), At(0, 0.5, 0.0) @ Matrix.Rotation(math.radians(-7), 4, 'X'))

    part('fish_note')
    k = count()
    box((2.5, 0.32, 0.98), 'white', (0, 0, -0.49), r=0.16, seg=4)
    slab(rrect(0.6, 0.6, 0.18, cx=-0.8), 0.14, 0.24, 'coral', r=0.04, seg=3, rot=(90, 0, 0))
    ball(0.14, 'white', (-0.8, -0.24, 0), (1, 0.5, 1))
    for z, a, b, m in ((0.15, -0.3, 0.9, 'slate'), (-0.15, -0.3, 0.5, 'stone')):
        tube([(a, -0.16, z), (b, -0.16, z)], 0.07, m, 8)
    move(since(k), At(1.35, -1.15, 1.77) @ Z(6))


def arcade():
    k = count()
    side = [(-1.0, 0), (1.05, 0), (1.05, 4.7), (-0.75, 4.7), (-0.9, 3.95), (-0.15, 3.7), (-0.42, 2.3), (-1.42, 2.05), (-1.42, 1.68), (-1.0, 1.4)]
    inner = [(-0.88, 0.05), (0.98, 0.05), (0.98, 4.6), (-0.68, 4.6), (-0.8, 4.0), (0.0, 3.76), (-0.3, 2.2), (-1.3, 1.95), (-1.3, 1.72), (-0.88, 1.42)]
    slab(inner, -1.15, 1.15, 'teal', r=0.03, seg=1, rot=(90, 0, 90), under=True)
    for x in (-1.3, 1.08):
        slab(side, x, x + 0.22, 'coral', r=0.06, seg=3, rot=(90, 0, 90), under=True)

    def face_at(y0, z0, y1, z1, build):
        """横から見た (y0,z0)→(y1,z1) の面の上に、(左右, 高さ, 手前へ) の座標で置く"""
        j = count()
        build(math.hypot(y1 - y0, z1 - z0))
        a = math.atan2(z1 - z0, y1 - y0)
        move(since(j), At(0, y0, z0) @ Matrix.Rotation(a, 4, 'X'))

    def screen(h):
        slab(rrect(2.0, h - 0.18, 0.16, 6, 0, h / 2), -0.02, 0.05, 'ink', r=0.02, seg=1)
        slab(rrect(1.8, h - 0.36, 0.12, 6, 0, h / 2), 0.05, 0.08, mat('night', glow=0.3), r=0.01, seg=1)
        for i in range(4):
            slab(rrect(0.3, 0.17, 0.05, 3, -0.6 + i * 0.4, h - 0.42), 0.08, 0.13, mat(('coral', 'yellow', 'mint', 'pink')[i], glow=0.4), r=0.02, seg=1)
        slab(rrect(0.6, 0.13, 0.05, 3, -0.2, 0.36), 0.08, 0.13, mat('white', glow=0.4), r=0.02, seg=1)
        slab(circle(0.1, 14, 0.2, 0.72), 0.08, 0.14, mat('butter', glow=0.5), r=0.02, seg=1)
    face_at(-0.3, 2.2, 0.0, 3.76, screen)

    def sign(h):
        slab(rrect(1.95, h - 0.1, 0.12, 6, 0, h / 2), -0.02, 0.07, mat('butter', glow=0.22), r=0.03, seg=2)
        for x, m in ((-0.55, 'coral'), (0, 'plum'), (0.55, 'coral')):
            slab([(x + a, h / 2 + b) for a, b in star_of(0.2 if x else 0.26)], 0.06, 0.13, m, r=0.02, seg=1)
    face_at(-0.8, 4.0, -0.68, 4.6, sign)

    def deck(d):
        lathe([(0.24, 0), (0.22, 0.07), (0, 0.09)], 'plum', (-0.62, d / 2, 0), seg=20)
        tube([(-0.62, d / 2, 0.05), (-0.62, d / 2 + 0.02, 0.46)], 0.05, 'white', 8)
        ball(0.18, 'red', (-0.62, d / 2 + 0.02, 0.56))
        for x, y, m in ((0.12, 0.42, 'yellow'), (0.5, 0.58, 'mint'), (0.86, 0.42, 'pink')):
            lathe([(0.15, 0), (0.15, 0.07), (0.09, 0.13), (0, 0.14)], m, (x, d * y, 0), seg=18, sharp=70)
    face_at(-1.3, 1.95, -0.3, 2.2, deck)
    slab(rrect(0.9, 0.7, 0.1, 5, 0, 0.72), 0.87, 0.93, 'plum', r=0.03, seg=2, rot=(90, 0, 0))
    for x in (-0.2, 0.2):
        slab(rrect(0.08, 0.3, 0.03, 3, x, 0.76), 0.92, 0.96, mat('butter', glow=0.3), r=0.01, seg=1, rot=(90, 0, 0))
    move(since(k), At(-0.05, 0.3, 0.0) @ Matrix.Scale(1.04, 4))


# ================= 生きもの =================
class Beast:
    """1匹ぶん。形は自分の向きでつくり、place() で大きさと向きをつける"""

    def __init__(self, name, s, turn, size, high, taper=0.4):
        self.name, self.s, self.turn, self.size, self.high, self.taper = name, s, turn, size, high, taper
        self.side = -1 if turn > 0 else 1               # しっぽを曲げる向き
        self.first = {k: len(v['objs']) for k, v in parts.items()}

    def part(self, what):
        part(f'{self.name}_{what}')

    def body(self, m):
        X, L, H = self.size
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=5, radius=1)
        for v in bm.verts:
            x, y, z = v.co
            k = 1 - self.taper * max(0, y) ** 2 + 0.05 * max(0, -y) * (1 + y)
            v.co = (x * X * k, y * L, z * H * k + self.high)
        ob = add(kit._mesh(bm), m)
        self.tree = BVHTree.FromPolygons([v.co.copy() for v in ob.data.vertices], [tuple(p.vertices) for p in ob.data.polygons])

    def on(self, az, z, out=0.0, y0=0.0):
        """頭の正面から az 度まわった、高さ z の、体の表面"""
        a = math.radians(az)
        d = Vector((math.sin(a), -math.cos(a), 0))
        p, n, _, _ = self.tree.ray_cast(Vector((0, y0, z)) + d * 12, -d)
        return p + n * out, n

    def above(self, x, y, out=0.0):
        p, n, _, _ = self.tree.ray_cast(Vector((x, y, 20)), Vector((0, 0, -1)))
        return p + n * out

    def stick(self, r, m, az, z, scale=(1, 1, 1), out=0.0, sub=3):
        """表面にぺたっとつける玉。scale は（よこ・たて・厚み）"""
        p, n = self.on(az, z, out)
        q = n.to_track_quat('Z', 'Y').to_matrix().to_4x4()
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=r)
        ob = add(kit._mesh(bm), m)
        ob.matrix_world = At(*p) @ q @ Matrix.Diagonal((*scale, 1))
        return ob

    def eyes(self, az, z, r=0.2, cheek='pink'):
        self.part('eyes')
        for q in (-1, 1):
            self.stick(r, 'ink', q * az, z, (0.92, 1.22, 0.5), -0.02)
            self.stick(r * 0.34, 'white', q * az - 2.6, z + r * 0.52, (1, 1, 0.5), r * 0.42)
        self.eye = z
        self.part('base')
        for q in (-1, 1):
            self.stick(r * 1.75, cheek, q * (az + 15), z - 0.46, (1.1, 0.68, 0.24), -0.02)

    def line(self, pts, r, m, out=0.0, taper=None):
        tube([self.on(a, z, out)[0] for a, z in pts], r, m, 7, taper=taper)

    def flipper(self, at, k, m, down=20, back=24, size=1.0):
        out = smooth([(-0.3, -0.42), (0.9, -0.62), (1.9, -0.3), (2.35, 0.2), (2.1, 0.52), (1.2, 0.52), (-0.3, 0.46)], 3)
        out = [(x * k * size, y * size) for x, y in out]
        slab(out if k > 0 else out[::-1], -0.17, 0.17, m, r=0.15, seg=4, under=True)
        move(since(-1), At(at[0] * k, at[1], at[2]) @ Z(back * k) @ Matrix.Rotation(math.radians(down * k), 4, 'Y'))

    def island(self, y, r=2.0):
        """背中にかぶさった、草の島"""
        top = self.above(0, y).z
        prof = [(0, 0.2), (1.25, 0.19), (1.62, 0.1), (1.9, -0.16), (2.06, -0.55), (2.1, -1.0), (1.7, -1.3)]
        k = r / 2.0
        lathe([(a * k * 1.05, b - 0.3) for a, b in prof], mat(SAND, rough=0.2), (0, y, top), seg=72, amp=0.12, freq=1.2, seed=r, scale=(1, 1.02, 1))
        lathe([(a * k * (1.03 if a > 1.8 else 1), b) for a, b in prof[:5]] + [(1.6 * k, -0.62)], mat(GRASS, rough=0.24), (0, y, top), seg=72, amp=0.12, freq=1.2, seed=r, scale=(1, 1.02, 1))
        self.top = Vector((0, y, top + 0.17))

    def tuft(self, x, y, m='#7DB56B'):
        for a, h in ((-26, 0.3), (0, 0.42), (24, 0.32)):
            tube([(x, y, self.top.z - 0.05), (x + math.sin(math.radians(a)) * h * 0.5, y, self.top.z + h * 0.6), (x + math.sin(math.radians(a)) * h * 1.15, y, self.top.z + h)], 0.055, m, 6, taper=lambda t: 1.1 - 0.7 * t)

    def place(self, load, scale, turn, sink=0.0):
        """大きさと向きをつけて、背中に荷物をのせる"""
        w = Z(self.turn) @ Matrix.Scale(self.s, 4)
        for k, v in parts.items():
            if k.startswith(self.name + '_'):
                move(v['objs'][self.first.get(k, 0):], w)
        top = w @ self.top
        had = {k: len(v['objs']) for k, v in parts.items()}
        self.part('base')
        load()
        for k, v in parts.items():
            if k.startswith(self.name + '_'):
                move(v['objs'][had.get(k, 0):], At(top.x, top.y, top.z - sink) @ Z(turn) @ Matrix.Scale(scale, 4))
        self.w = w

    def pivot(self, what, at, world=False):
        p = Vector(at) if world else self.w @ Vector(at)
        parts[f'{self.name}_{what}']['pivot'] = tuple(p)


def fluke(m, w=1.0):
    """正面から見た尾びれ（くじら・いるかは、左右に広がる）"""
    half = [(0.0, -0.95), (0.36, -0.62), (0.76, -0.08), (1.35, 0.42), (1.86, 1.02), (1.94, 1.36), (1.6, 1.3), (0.98, 0.98), (0.4, 0.78), (0.0, 0.5)]
    out = half + [(-x, y) for x, y in half[-2:0:-1]]
    slab([(x * w, y * w) for x, y in smooth(out, 3)], -0.17, 0.17, m, r=0.15, seg=4, rot=(90, 0, 0), under=True)


def tail_of(b, m, pts, thick, thin, up, w, lean=0):
    b.part('tail')
    pts = [(p[0] * b.side, p[1], p[2]) for p in pts]
    tube(smooth(pts, 3, False), thick, m, 20, taper=lambda t: 1 - (1 - thin / thick) * t ** 0.85)
    fluke(m, w)
    # 世界から見て、だいたい正面を向くように、体の向きを打ち消す
    move(since(-1), At(pts[-1][0], pts[-1][1], pts[-1][2] + up) @ Z(-b.turn * 0.8) @ Matrix.Rotation(math.radians(lean * b.side), 4, 'Y'))
    b.part('base')
    return pts[0]


def whale():
    b = Beast('whale', 1.12, 23, (2.62, 3.55, 2.3), 0.92)
    b.part('base')
    skin = mat('#FFFDF6', top='#8FBDDF', z=0.98, soft=0.05, wave=0.26, rough=0.2)
    b.body(skin)
    for az in (-44, -33, -22, -11, 0, 11, 22, 33, 44):          # のどのうね
        b.line([(az * (1 + 0.03 * i), 0.66 - i * 0.17) for i in range(6)], 0.03, '#C9DEE9')
    b.line([(a * 1.35, 1.12 - 0.2 * (1 - (a / 16) ** 2)) for a in range(-16, 17, 4)], 0.055, 'ink', 0.0, taper=lambda t: 0.6 + 0.4 * math.sin(t * math.pi))
    b.eyes(33, 1.62, 0.21)
    b.island(0.85, 2.04)
    h = b.above(0, -1.95)
    ball(0.3, '#6E9FC6', tuple(h), (1.25, 0.7, 0.22), (22, 0, 0))
    ball(0.17, 'slate', (h.x, h.y - 0.01, h.z + 0.045), (1.3, 0.6, 0.2), (22, 0, 0))
    z = b.top.z
    tree(-1.5, 1.9, z - 0.1, 0.62, '#8FC08A', trunk=0.75)
    ball(0.34, '#8FC08A', (-1.62, 0.55, z + 0.08), (1.1, 1, 0.8), amp=0.06, seed=4)
    flower(1.62, 0.2, z - 0.1, 'white', 0.2)
    flower(-1.3, -0.35, z - 0.12, 'butter', 0.18)
    b.tuft(1.45, 1.6)
    root = tail_of(b, '#8FBDDF', [(0, 2.3, 1.05), (0.25, 3.3, 1.05), (0.95, 4.2, 1.55), (1.5, 4.5, 2.5), (1.62, 4.45, 3.3)], 1.12, 0.42, 0.4, 1.12, 8)
    for i, k in enumerate((-1, 1)):
        b.part(f'fin{i + 1}')
        b.flipper((2.2, -0.75, 0.42), k, '#7FB0D6', 14, 20, 1.02)
    b.place(laptop, 0.94, 8)
    b.pivot('tail', root)
    b.pivot('fin1', (-2.2, -0.75, 0.42)); b.pivot('fin2', (2.2, -0.75, 0.42))
    b.pivot('eyes', (0, -2.4, b.eye))
    t = b.w @ b.top
    b.pivot('cursor', (t.x + 1.2, t.y - 1.4, t.z + 2.2), True)
    pins['whale-blow'] = tuple(b.w @ Vector(h))


def fish():
    b = Beast('fish', 1.0, -13, (2.12, 2.75, 2.28), 1.02, 0.3)
    fin, skin = '#E8857C', mat('#FFEDE6', top='#F6B7B0', z=0.46, soft=0.06, wave=0.26, rough=0.2)
    b.part('base')
    b.body(skin)
    b.eyes(30, 1.62, 0.2, '#F08E86')
    m, n = b.on(0, 1.24, -0.02)                                 # おちょぼ口
    q = n.to_track_quat('Z', 'Y').to_matrix()
    ball(0.13, '#B85A56', tuple(m), sub=2)
    tube([tuple(m + q @ Vector((math.cos(i / 20 * TAU) * 0.2, math.sin(i / 20 * TAU) * 0.16, 0.05))) for i in range(20)], 0.095, fin, 9, closed=True)
    for az, z in ((62, 1.0), (62, 1.75), (80, 1.38), (80, 0.62), (98, 1.0), (98, 1.75)):   # うろこ
        for k in (-1, 1):
            b.line([(k * (az + 7 * math.cos(i / 6 * math.pi - math.pi / 2)), z + 0.27 * math.sin(i / 6 * math.pi - math.pi / 2)) for i in range(7)], 0.045, '#EA8F88', 0.012, taper=lambda t: 0.6 + 0.4 * math.sin(t * math.pi))
    b.island(0.45, 1.74)
    z = b.top.z
    ball(0.36, '#8FC08A', (-1.16, 1.0, z + 0.06), (1.1, 1, 0.82), amp=0.06, seed=2)
    ball(0.25, '#9CCB95', (-1.36, 0.45, z + 0.0), (1.1, 1, 0.8), amp=0.05, seed=5)
    flower(-0.95, -0.55, z - 0.08, 'white', 0.18)
    flower(1.25, 0.2, z - 0.1, 'butter', 0.17)
    b.part('tail')
    s = b.side
    root = (0, 1.9, 1.05)
    tube(smooth([root, (0.75 * s, 2.55, 1.05), (1.7 * s, 2.75, 1.15), (2.45 * s, 2.6, 1.3)], 3, False), 1.0, skin, 18, taper=lambda t: 1 - 0.68 * t ** 0.8)
    out = [(-0.2, 0.3), (0.5, 0.95), (1.15, 1.6), (1.62, 1.72), (1.6, 1.2), (1.2, 0.35), (1.14, 0), (1.2, -0.35), (1.55, -1.05), (1.5, -1.45), (1.05, -1.35), (0.45, -0.85), (-0.2, -0.3)]
    out = [(x * s, y) for x, y in smooth(out, 2)]
    slab(out[::-1] if s > 0 else out, -0.14, 0.14, fin, r=0.12, seg=3, rot=(90, 0, 0), under=True)
    for a in (-40, -20, 0, 20, 40):
        r = math.radians(a)
        tube([(0.5 * s * math.cos(r), -0.15, 0.5 * math.sin(r)), (1.05 * s * math.cos(r) * 1.05, -0.15, 1.2 * math.sin(r))], 0.035, '#D2695F', 6)
    move(since(-6), At(2.62 * s, 2.55, 1.35) @ Z(-b.turn * 0.8))
    for i, k in enumerate((-1, 1)):                             # むなびれ
        b.part(f'fin{i + 1}')
        o = [(k * x, y) for x, y in smooth([(-0.1, 0.24), (0.55, 0.62), (1.15, 0.7), (1.42, 0.3), (1.38, -0.2), (1.0, -0.62), (0.45, -0.5), (-0.1, -0.22)], 2)]
        slab(o[::-1] if k > 0 else o, -0.1, 0.1, fin, r=0.09, seg=3, rot=(90, 0, 0), under=True)
        for a in (-24, 2, 28):
            r = math.radians(a)
            tube([(0.4 * k * math.cos(r), -0.11, 0.4 * math.sin(r)), (1.08 * k * math.cos(r), -0.11, 1.0 * math.sin(r))], 0.03, '#D2695F', 6)
        move(since(-4), At(k * 1.98, -0.62, 0.98) @ Z(k * 22) @ Matrix.Rotation(math.radians(k * 16), 4, 'Y'))
    b.place(phone, 0.86, -5)
    b.pivot('tail', root)
    b.pivot('fin1', (-1.98, -0.62, 0.98)); b.pivot('fin2', (1.98, -0.62, 0.98))
    b.pivot('eyes', (0, -2.0, b.eye))
    t = b.w @ b.top
    b.pivot('note', (t.x + 1.2, t.y - 1.0, t.z + 1.6), True)
    pins['fish-blow'] = tuple(b.w @ (m + n * 0.2))


def dolphin():
    b = Beast('dolphin', 1.08, -23, (2.2, 3.35, 2.08), 0.82, 0.46)
    b.part('base')
    skin = mat('#FFFDF6', top='#B5DDF0', z=0.74, soft=0.05, wave=0.22, rough=0.2)
    b.body(skin)
    # くちばし
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=5, radius=1)
    for v in bm.verts:
        x, y, z = v.co
        k = 1 - 0.3 * max(0, -y)
        v.co = (x * 0.86 * k, y * 1.25 - 3.1, z * 0.44 * k + 0.8)
    beak = add(kit._mesh(bm), skin)
    t = BVHTree.FromPolygons([v.co.copy() for v in beak.data.vertices], [tuple(p.vertices) for p in beak.data.polygons])
    pts = []
    for a in range(-80, 81, 10):                                # 口
        d = Vector((math.sin(math.radians(a)), -math.cos(math.radians(a)), 0))
        z = 0.7 + 0.16 * (abs(a) / 80) ** 2
        p = t.ray_cast(Vector((0, -3.1, z)) + d * 6, -d)[0]
        pts.append(p + d * 0.005)
    tube(pts, 0.042, 'ink', 7)
    b.eyes(35, 1.5, 0.19)
    b.island(0.6, 1.86)
    h = b.above(0, -1.75)
    ball(0.26, '#97C8E0', tuple(h), (1.2, 0.7, 0.22), (22, 0, 0))
    ball(0.14, 'slate', (h.x, h.y - 0.01, h.z + 0.04), (1.3, 0.6, 0.2), (22, 0, 0))
    z = b.top.z
    ball(0.38, '#8FC08A', (1.3, 1.35, z + 0.06), (1.1, 1, 0.82), amp=0.06, seed=7)
    ball(0.26, '#9CCB95', (1.55, 0.8, z - 0.02), (1.1, 1, 0.8), amp=0.05, seed=8)
    flower(-1.4, 0.1, z - 0.1, 'white', 0.19)
    flower(1.2, -0.45, z - 0.12, 'butter', 0.17)
    b.tuft(-1.35, 1.1)
    root = tail_of(b, '#B5DDF0', [(0, 2.2, 0.95), (0.25, 3.1, 0.95), (0.95, 3.95, 1.4), (1.5, 4.25, 2.3), (1.62, 4.2, 3.0)], 0.98, 0.38, 0.36, 1.02, 8)
    for i, k in enumerate((-1, 1)):
        b.part(f'fin{i + 1}')
        b.flipper((1.85, -0.75, 0.34), k, '#A2D0E8', 12, 24, 0.96)
    b.place(arcade, 0.84, -8)
    b.pivot('tail', root)
    b.pivot('fin1', (-1.85, -0.75, 0.34)); b.pivot('fin2', (1.85, -0.75, 0.34))
    b.pivot('eyes', (0, -2.2, b.eye))
    pins['dolphin-blow'] = tuple(b.w @ Vector(h))


BEASTS = dict(whale=whale, fish=fish, dolphin=dolphin)


def build(name, x=0, y=0):
    had = set(pins)
    BEASTS[name]()
    for k, v in parts.items():
        if k.startswith(name + '_'):
            move(v['objs'], At(x, y, 0))
            p = v['pivot']
            v['pivot'] = (p[0] + x, p[1] + y, p[2])
    for k in set(pins) - had:
        p = pins[k]
        print(k, [round(q, 3) for q in p])
        pins[k] = (p[0] + x, p[1] + y, p[2])


# ================= うしろの景色 =================
SHORE = 24.0             # 岸までの奥ゆき


def mountain(x, y, z, r, h, seed):
    lathe([(r, 0), (r * 0.72, h * 0.27), (r * 0.42, h * 0.58), (r * 0.17, h * 0.87), (r * 0.07, h * 0.975), (0, h)],
          mat('#BFD9E5', top='#FFFDF6', z=z + h * 0.7, soft=0.1, wave=h * 0.24, rough=0.2), (x, y, z), seg=64, amp=0.35, freq=0.32, seed=seed)


def hill(y, low, amp, seed, m, wide=40):
    pts = [(-wide + i * 1.25, low + amp * (noise.noise(Vector((i * 0.085, seed, 0))) + 0.5)) for i in range(int(wide * 1.6) + 1)]
    slab([(wide, -0.4), (-wide, -0.4)] + pts, 0, 1.4, m, r=0.25, seg=3, rot=(90, 0, 0), loc=(0, y, 0))


def shore():
    part('back')
    mountain(3.6, 42, -3.6, 9.6, 6.9, 1)
    mountain(12.6, 46, -4.0, 8.4, 6.0, 2)
    tube([(3.6, 42, 3.0), (3.6, 42, 4.6)], 0.075, 'brown', 8)
    slab([(0, 0), (1.15, -0.36), (0, -0.72)][::-1], 0, 0.12, 'coral', r=0.03, seg=2, rot=(90, 0, 0), loc=(3.65, 42, 4.57), under=True)
    hill(SHORE + 5, 0.5, 2.3, 3.1, '#CBE6C2')
    hill(SHORE + 2, 0.55, 1.2, 9.7, '#B7DCAE')
    slab([(40, 1.6)] + [(40 - i, -0.5 - 0.35 * noise.noise(Vector((i * 0.3, 2, 0)))) for i in range(81)] + [(-40, 1.6)], 0, 0.26, SAND, r=0.1, seg=3, loc=(0, SHORE + 0.9, 0))
    for x, r in ((-15.5, 0.95), (-13.7, 0.7), (-3.4, 0.8), (17.8, 0.95), (19.6, 0.72)):
        tree(x, SHORE + 1.7, 0.2, r, '#8FC08A', trunk=0.8)


def sun():
    part('back')
    ball(1.3, mat('butter', glow=0.3), (0, 0, 0), sub=5)
    for i in range(10):
        a = (i + 0.5) / 10 * TAU
        tube([(math.cos(a) * q, 0, math.sin(a) * q) for q in (1.75, 2.3)], 0.085, mat('butter', glow=0.2), 8)


if __name__ == '__main__':
    import finish
    finish.main(sys.argv[sys.argv.index('--') + 1:])

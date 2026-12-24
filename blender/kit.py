"""箱庭をつくるための道具箱（Blender 4.2 / 画面なしで動く）。

  Blender --background --factory-startup --python blender/web.py -- preview
  Blender --background --factory-startup --python blender/web.py -- bake

形は「部品(part)」ごとにまとめる。部品は Three.js 側で別々に動かせる。
色と光は1枚の絵に焼きつけるので、Web では光の計算をしない。
"""
import bpy, bmesh, math, os, sys, json
from mathutils import Vector, Matrix, noise

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "public", "hako")
TAU = math.pi * 2

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
parts = {}          # 名前 → {'objs': [...], 'pivot': (x, y, z)}
pins = {}           # 名前 → (x, y, z)
_now = ['base']


# ---------- 色 ----------
C = dict(
    fur='#F5E2BF', cream='#F6E6CB', milk='#FFF7EA', white='#FFFDF6', sand='#EBCF9F', wood='#C98F5C', bark='#8C5A3C',
    coral='#F08E78', red='#E06A5A', pink='#F6AFA6', rose='#F29C98', yellow='#F8C64A', butter='#FCE09A',
    leaf='#8DBB62', grass='#A8CF76', moss='#5FA05A', mint='#A9DDC9', teal='#78BFC4', sea='#3F9DB8', sky='#A9DCEE',
    pale='#D9F0F4', blue='#6FB6DC', lilac='#B9A6E0', plum='#8875BE', stone='#A9A4AE', slate='#6A6F86',
    ink='#33241F', brown='#A8795A', night='#33406E',
)


def lin(h):
    h = C.get(h, h).lstrip('#')
    v = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in v) + (1,)


_mats = {}


def mat(color, top=None, z=0.0, soft=0.4, wave=0.0, rough=0.3, spots=None, spot=0.56, scale=0.9, glow=0.0):
    """絵の具でぬったような粘土。
    top を渡すと、高さ z から上がその色になる（wave で境目が波うつ）。spots を渡すと、まだら模様になる。"""
    key = (color, top, z, soft, wave, rough, spots, spot, scale, glow)
    if key in _mats:
        return _mats[key]
    m = bpy.data.materials.new(f'{color}{len(_mats)}')
    m.use_nodes = True
    t = m.node_tree
    n, l = t.nodes, t.links
    n.clear()

    def node(kind, **kw):
        x = n.new(kind)
        for k, v in kw.items():
            setattr(x, k, v)
        return x

    def math_(op, a, b):
        x = node('ShaderNodeMath', operation=op)
        for i, v in enumerate((a, b)):
            if hasattr(v, 'links'):
                l.new(v, x.inputs[i])
            else:
                x.inputs[i].default_value = v
        return x.outputs[0]

    def mix(f, a, b, how='MIX'):
        x = node('ShaderNodeMix', data_type='RGBA', blend_type=how)
        for i, v in ((0, f), (6, a), (7, b)):
            if hasattr(v, 'links'):
                l.new(v, x.inputs[i])
            else:
                x.inputs[i].default_value = v
        return x.outputs[2]

    def noise_(sc, detail=3.0, warp=0.0):
        x = node('ShaderNodeTexNoise')
        x.inputs['Scale'].default_value = sc
        x.inputs['Detail'].default_value = detail
        x.inputs['Distortion'].default_value = warp
        l.new(geo.outputs['Position'], x.inputs['Vector'])
        return x.outputs['Fac']

    def ramp(v, a, b):
        x = node('ShaderNodeMapRange', interpolation_type='SMOOTHSTEP')
        l.new(v, x.inputs[0])
        x.inputs[1].default_value = a
        x.inputs[2].default_value = b
        return x.outputs[0]

    geo = node('ShaderNodeNewGeometry')
    col = lin(color)
    if top:
        sep = node('ShaderNodeSeparateXYZ')
        l.new(geo.outputs['Position'], sep.inputs[0])
        h = sep.outputs[2]
        if wave:
            h = math_('ADD', h, math_('MULTIPLY', math_('SUBTRACT', noise_(1.6, 2), 0.5), wave))
        col = mix(ramp(h, z - soft, z + soft), col, lin(top))
    if spots:
        col = mix(ramp(noise_(scale, 0.5), spot, spot + 0.02), col, lin(spots))
    # 筆のむら：大きなむらで明るく／暗く、細かいむらで筆あと
    big = ramp(noise_(0.55, 2, 0.6), 0.3, 0.7)
    fine = ramp(noise_(3.2, 4, 1.4), 0.32, 0.68)
    col = mix(math_('MULTIPLY', big, rough * 1.5), col, lin('#FFF1CF'), 'SOFT_LIGHT')
    col = mix(math_('MULTIPLY', fine, rough), col, (0.30, 0.17, 0.16, 1), 'SOFT_LIGHT')
    # 角は、こすれて明るい
    col = mix(math_('MULTIPLY', ramp(geo.outputs['Pointiness'], 0.52, 0.62), 0.0 if color == 'ink' else 0.32), col, lin('#FFF9EA'))
    bsdf = node('ShaderNodeBsdfDiffuse')
    l.new(col, bsdf.inputs['Color']) if hasattr(col, 'links') else None
    out = node('ShaderNodeOutputMaterial')
    if glow:
        em = node('ShaderNodeEmission')
        l.new(col, em.inputs['Color'])
        em.inputs['Strength'].default_value = glow
        add = node('ShaderNodeAddShader')
        l.new(bsdf.outputs[0], add.inputs[0])
        l.new(em.outputs[0], add.inputs[1])
        l.new(add.outputs[0], out.inputs[0])
    else:
        l.new(bsdf.outputs[0], out.inputs[0])
    _mats[key] = m
    return m


def glass(color, alpha):
    """水やガラス。焼きつけずに、Web 側で透けた色として描く"""
    m = bpy.data.materials.new(f'glass-{color}-{alpha}')
    m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    n.clear()
    a, b, mix_, out = n.new('ShaderNodeBsdfTransparent'), n.new('ShaderNodeEmission'), n.new('ShaderNodeMixShader'), n.new('ShaderNodeOutputMaterial')
    b.inputs[0].default_value = lin(color)
    mix_.inputs[0].default_value = alpha
    l.new(a.outputs[0], mix_.inputs[1])
    l.new(b.outputs[0], mix_.inputs[2])
    l.new(mix_.outputs[0], out.inputs[0])
    m['glass'] = [*lin(color)[:3], alpha]
    return m


def as_mat(m):
    return mat(m) if isinstance(m, str) else m


# ---------- 部品 ----------
def part(name, pivot=(0, 0, 0)):
    """ここから先につくる形は、この部品に入る"""
    parts.setdefault(name, {'objs': [], 'pivot': pivot})
    _now[0] = name


def pin(name, at):
    pins[name] = at


def add(me, m, loc=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1), sharp=48):
    ob = bpy.data.objects.new('o', me)
    scene.collection.objects.link(ob)
    if isinstance(scale, (int, float)):
        scale = (scale,) * 3
    ob.matrix_world = Matrix.LocRotScale(Vector(loc), Matrix.Identity(3) if not any(rot) else __euler(rot), Vector(scale))
    me.materials.clear()
    me.materials.append(as_mat(m))
    for p in me.polygons:
        p.use_smooth = True
    me.set_sharp_from_angle(angle=math.radians(sharp))
    parts.setdefault(_now[0], {'objs': [], 'pivot': (0, 0, 0)})['objs'].append(ob)
    return ob


def __euler(rot):
    from mathutils import Euler
    return Euler([math.radians(r) for r in rot]).to_matrix()


def move(objs, matrix):
    for o in objs:
        o.matrix_world = matrix @ o.matrix_world
    return objs


def since(k):
    """いまの部品の k 番めからあとの形"""
    return parts[_now[0]]['objs'][k:]


def count():
    return len(parts.get(_now[0], {'objs': []})['objs'])


def wobble(me, amp, freq=0.8, seed=0.0):
    if not amp:
        return me
    off = Vector((seed * 7.3, seed * 3.1, seed * 5.7))
    me.update()
    ns = [v.normal.copy() for v in me.vertices]
    for v, nn in zip(me.vertices, ns):
        v.co += nn * noise.noise(v.co * freq + off) * amp
    me.update()
    return me


def _mesh(bm, name='m'):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    return me


# ---------- 形 ----------
def box(size, m, loc=(0, 0, 0), rot=(0, 0, 0), r=0.15, seg=3, mid=2, amp=0.0, seed=0.0, taper=0.0):
    """角の丸い箱。loc は底の中心"""
    h = [s / 2 for s in size]
    r = min(r, *[x * 0.98 for x in h])
    axis = []
    for x in h:
        a = [-x + r * (1 - math.cos(i / seg * math.pi / 2)) for i in range(seg + 1)]
        c = [-x + r + (2 * x - 2 * r) * i / mid for i in range(1, mid)]
        axis.append(a + c + [-v for v in reversed(a)])
    bm = bmesh.new()
    seen = {}

    def vert(p):
        k = tuple(round(v, 5) for v in p)
        if k not in seen:
            q = Vector([max(-(x - r), min(x - r, v)) for v, x in zip(p, h)])
            d = Vector(p) - q
            # 立方体の表面から、角の丸い箱の表面へ
            t = [max(-1, min(1, dv / r)) for dv in d]
            s = Vector([math.sin(tv * math.pi / 2) if abs(abs(tv) - 1) > 1e-6 else tv for tv in t])
            s = s.normalized() * r if s.length > 1e-9 else Vector()
            co = q + s
            if taper:
                k2 = 1 - taper * (co.z / h[2] + 1) / 2
                co.x *= k2
                co.y *= k2
            seen[k] = bm.verts.new(co + Vector((0, 0, h[2])))
        return seen[k]

    for ax in range(3):
        u, v = [i for i in range(3) if i != ax]
        for side in (-1, 1):
            for i in range(len(axis[u]) - 1):
                for j in range(len(axis[v]) - 1):
                    q = []
                    for a, b in ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)):
                        p = [0, 0, 0]
                        p[ax], p[u], p[v] = side * h[ax], axis[u][a], axis[v][b]
                        q.append(vert(p))
                    q = list(dict.fromkeys(q))
                    if len(q) > 2:
                        try:
                            bm.faces.new(q)
                        except ValueError:
                            pass
    return add(wobble(_mesh(bm), amp, 0.7, seed), m, loc, rot)


def ball(r, m, loc=(0, 0, 0), scale=(1, 1, 1), rot=(0, 0, 0), amp=0.0, freq=1.4, seed=0.0, sub=3):
    """玉。amp で、もこもこになる"""
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=r)
    return add(wobble(_mesh(bm), amp, freq / max(r, 0.01), seed), m, loc, rot, scale)


def lathe(profile, m, loc=(0, 0, 0), rot=(0, 0, 0), seg=28, amp=0.0, freq=0.8, seed=0.0, scale=(1, 1, 1), sharp=48, ribs=0.0, nrib=7):
    """(半径, 高さ) をくるっと回した形"""
    bm = bmesh.new()
    rings = []
    for rad, z in profile:
        if rad < 1e-4:
            rings.append([bm.verts.new((0, 0, z))])
        else:
            ring = []
            for i in range(seg):
                a = i / seg * TAU
                q = rad * (1 + ribs * math.cos(a * nrib))
                ring.append(bm.verts.new((math.cos(a) * q, math.sin(a) * q, z)))
            rings.append(ring)
    for a, b in zip(rings, rings[1:]):
        for i in range(seg):
            j = (i + 1) % seg
            f = [a[i % len(a)], a[j % len(a)], b[j % len(b)], b[i % len(b)]]
            f = list(dict.fromkeys(f))
            if len(f) > 2:
                bm.faces.new(f)
    for ring in (rings[0], rings[-1]):
        if len(ring) > 2:
            bm.faces.new(ring)
    return add(wobble(_mesh(bm), amp, freq, seed), m, loc, rot, scale, sharp)


def tube(points, r, m, seg=8, closed=False, taper=None):
    """点をつないだ、丸い棒"""
    pts = [Vector(p) for p in points]
    bm = bmesh.new()
    rings = []
    k = len(pts)
    x = None
    for i, p in enumerate(pts):
        a = pts[(i - 1) % k] if closed or i else p
        b = pts[(i + 1) % k] if closed or i < k - 1 else p
        d = (b - a).normalized()
        # ひとつ前の向きを引きついで、ねじれないようにする
        x = d.orthogonal() if x is None else x - d * x.dot(d)
        x.normalize()
        y = x.cross(d)
        q = r * (taper(i / (k - 1)) if taper else 1)
        rings.append([bm.verts.new(p + (x * math.cos(s / seg * TAU) + y * math.sin(s / seg * TAU)) * q) for s in range(seg)])
    pairs = list(zip(rings, rings[1:])) + ([(rings[-1], rings[0])] if closed else [])
    for a, b in pairs:
        for s in range(seg):
            bm.faces.new([a[s], a[(s + 1) % seg], b[(s + 1) % seg], b[s]])
    if not closed:
        for ring, p, s in ((rings[0], pts[0], -1), (rings[-1], pts[-1], 1)):
            d = (pts[1] - pts[0]).normalized() * -1 if s < 0 else (pts[-1] - pts[-2]).normalized()
            q = r * (taper(0 if s < 0 else 1) if taper else 1)
            cap = [bm.verts.new(p + (v.co - p) * 0.72 + d * q * 0.68) for v in ring]
            tip = bm.verts.new(p + d * q)
            for i in range(seg):
                j = (i + 1) % seg
                bm.faces.new([ring[i], ring[j], cap[j], cap[i]])
                bm.faces.new([cap[i], cap[j], tip])
    return add(_mesh(bm), m, sharp=80)


def slab(outline, z0, z1, m, r=0.12, seg=3, loc=(0, 0, 0), rot=(0, 0, 0), under=False):
    """上から見た形 outline に厚みをつけて、上の角（under なら下も）を丸める"""
    bm = bmesh.new()
    vs = [bm.verts.new((x, y, z0)) for x, y in outline]
    face = bm.faces.new(vs)
    ext = bmesh.ops.extrude_face_region(bm, geom=[face])
    topv = [v for v in ext['geom'] if isinstance(v, bmesh.types.BMVert)]
    for v in topv:
        v.co.z = z1
    bm.normal_update()
    edges = [e for e in bm.edges if all(abs(v.co.z - z1) < 1e-6 for v in e.verts)]
    if under:
        edges += [e for e in bm.edges if all(abs(v.co.z - z0) < 1e-6 for v in e.verts)]
    if r:
        bmesh.ops.bevel(bm, geom=edges, offset=r, segments=seg, profile=0.5, affect='EDGES', clamp_overlap=True)
    big = [f for f in bm.faces if len(f.verts) > 4]
    bmesh.ops.triangulate(bm, faces=big)
    return add(_mesh(bm), m, loc, rot, sharp=60)


# ---------- 上から見た形 ----------
def rrect(w, d, r, seg=8, cx=0.0, cy=0.0):
    pts = []
    for k, (sx, sy) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))):
        for i in range(seg + 1):
            a = (k + i / seg) * math.pi / 2
            pts.append((cx + sx * (w / 2 - r) + math.cos(a) * r, cy + sy * (d / 2 - r) + math.sin(a) * r))
    return pts


def circle(r, seg=28, cx=0.0, cy=0.0, sx=1.0, sy=1.0):
    return [(cx + math.cos(i / seg * TAU) * r * sx, cy + math.sin(i / seg * TAU) * r * sy) for i in range(seg)]


def smooth(pts, times=2, closed=True):
    """角をけずって、なめらかな形にする"""
    for _ in range(times):
        out = []
        k = len(pts)
        for i in range(k if closed else k - 1):
            a, b = pts[i], pts[(i + 1) % k]
            out += [tuple(p * 0.75 + q * 0.25 for p, q in zip(a, b)), tuple(p * 0.25 + q * 0.75 for p, q in zip(a, b))]
        pts = out if closed else [pts[0]] + out + [pts[-1]]
    return pts


def upright(m=None):
    """上から見た形を、正面（-y）を向いて立たせる"""
    return (90, 0, 0)


# ---------- 顔と動物 ----------
def face(at, w, m='ink', tilt=0.0, eye=0.075, cheek='rose', mouth=True, size=1.0, bulge=1.0):
    """at を顔の中心として、-y を向いた顔。w は目と目のあいだの半分"""
    x, y, z = at
    s = size
    for k in (-1, 1):
        ball(eye * s, m, (x + k * w, y + abs(w) * 0.12 * bulge, z), (1, 0.6, 1.2), sub=2)
        if cheek:
            ball(eye * 1.55 * s, cheek, (x + k * w * 1.62, y + w * 0.36 * bulge, z - 0.17 * s), (1, 0.42, 0.68), sub=2)
    if mouth:
        q = 0.075 * s
        tube([(x + q * t, y - 0.02, z - 0.13 * s - 0.045 * s * (1 - t * t)) for t in (-1, -0.6, -0.2, 0.2, 0.6, 1)], 0.017 * s, m, 6)


def flower(x, y, z, m='white', r=0.16, core='yellow', h=0.0):
    if h:
        tube([(x, y, z), (x + 0.02, y, z + h)], 0.03, 'moss', 6)
    for i in range(5):
        a = i / 5 * TAU + x
        ball(r * 0.52, m, (x + math.cos(a) * r * 0.62, y + math.sin(a) * r * 0.62, z + h + 0.05), (1, 1, 0.45), sub=2)
    ball(r * 0.42, core, (x, y, z + h + 0.08), (1, 1, 0.6), sub=2)


def tree(x, y, z, r, m='yellow', trunk=1.0, amp=0.16, seed=1.0, squash=0.95):
    tube([(x, y, z - 0.05), (x + 0.03, y, z + trunk * 0.5), (x, y, z + trunk + r * 0.4)], 0.17 * r + 0.05, 'bark', 9, taper=lambda t: 1.35 - 0.6 * t)
    ball(r, m, (x, y, z + trunk + r * 0.8), (1, 1, squash), amp=amp * r, freq=1.9, seed=seed, sub=4)


def cloud(at, s, m='white'):
    x, y, z = at
    for dx, dz, r in ((-0.62, 0, 0.42), (-0.12, 0.2, 0.56), (0.45, 0.06, 0.46), (0.86, -0.08, 0.3)):
        ball(r * s, m, (x + dx * s, y, z + dz * s), (1, 0.72, 0.9), sub=3)


def ferret(at, turn=0, s=1.0):
    """サイトのフェレット。両手をあげて、上に浮かぶ画面を指さしている"""
    k = count()
    lathe([(0, 0), (0.4, 0.03), (0.52, 0.24), (0.47, 0.62), (0.4, 0.98), (0.3, 1.2), (0, 1.24)], 'fur', seg=26, scale=(1, 0.9, 1))
    ball(0.52, 'fur', (0, -0.04, 1.5), (1.06, 0.9, 0.86))
    ball(0.25, 'milk', (0, -0.38, 1.36), (1.25, 0.6, 0.8))
    ball(0.3, 'milk', (0, -0.27, 0.58), (0.95, 0.6, 1.35))
    ball(0.075, 'coral', (0, -0.55, 1.45), (1.35, 0.7, 0.85), sub=2)
    tube([(-0.1, -0.525, 1.335), (0, -0.55, 1.28), (0.1, -0.525, 1.335)], 0.018, 'brown', 6)
    for q in (-1, 1):
        ball(0.15, 'fur', (q * 0.36, 0.04, 1.87), (1, 0.6, 1))
        ball(0.09, 'rose', (q * 0.365, -0.035, 1.875), (1, 0.5, 1), sub=2)
        ball(0.105, 'ink', (q * 0.25, -0.445, 1.56), (1, 0.6, 1.12), sub=2)
        ball(0.036, 'white', (q * 0.25 - 0.03, -0.51, 1.605), (1, 0.6, 1), sub=2)
        tube([(q * 0.36, -0.02, 1.0), (q * 0.68, -0.06, 1.22), (q * 0.82, -0.08, 1.62), (q * 0.8, -0.08, 1.95)], 0.135, 'fur', 9, taper=lambda t: 1.1 - 0.35 * t)
        tube([(q * 0.8, -0.08, 1.95), (q * 0.78, -0.08, 2.2)], 0.055, 'rose', 7)
        ball(0.2, 'fur', (q * 0.27, -0.2, 0.12), (1, 1.35, 0.62))
    tube([(0, 0.35, 0.22), (0.35, 0.62, 0.24), (0.68, 0.6, 0.46), (0.86, 0.5, 0.82)], 0.18, 'fur', 10, taper=lambda t: 1 - 0.3 * t)
    return move(since(k), Matrix.Translation(at) @ Matrix.Rotation(math.radians(turn), 4, 'Z') @ Matrix.Scale(s, 4))


# ---------- 光とカメラ ----------
def lights(sun=2.35, sky=0.5):
    w = bpy.data.worlds.new('w')
    scene.world = w
    w.use_nodes = True
    bg = w.node_tree.nodes['Background']
    bg.inputs[0].default_value = lin('#E6F0FF')
    bg.inputs[1].default_value = sky
    # 左手前の上から、やわらかい日ざし
    d = bpy.data.lights.new('key', 'SUN')
    d.energy = sun
    d.angle = math.radians(24)
    d.color = lin('#FFEFD2')[:3]
    o = bpy.data.objects.new('key', d)
    scene.collection.objects.link(o)
    o.rotation_euler = Vector((0.62, 0.55, -1.15)).to_track_quat('-Z', 'Y').to_euler()


def ground(color='#F3EFE4'):
    me = bpy.data.meshes.new('ground')
    s = 40
    me.from_pydata([(-s, -s, 0), (s, -s, 0), (s, s, 0), (-s, s, 0)], [], [(0, 1, 2, 3)])
    o = bpy.data.objects.new('ground', me)
    scene.collection.objects.link(o)
    m = bpy.data.materials.new('ground')
    m.use_nodes = True
    n = m.node_tree.nodes
    n.clear()
    b, out = n.new('ShaderNodeBsdfDiffuse'), n.new('ShaderNodeOutputMaterial')
    b.inputs[0].default_value = lin(color)
    m.node_tree.links.new(b.outputs[0], out.inputs[0])
    me.materials.append(m)
    return o


def gpu():
    scene.render.engine = 'CYCLES'
    p = bpy.context.preferences.addons['cycles'].preferences
    try:
        p.compute_device_type = 'METAL'
        p.get_devices()
        for d in p.devices:
            d.use = True
        scene.cycles.device = 'GPU'
    except Exception as e:
        print('CPU で計算します', e)
    scene.view_settings.view_transform = 'Standard'
    scene.cycles.max_bounces = 5
    scene.cycles.diffuse_bounces = 4


def camera(yaw, pitch, target, width, size=(900, 800), fov=22):
    """Web と同じ向きのカメラ。yaw はまわりこむ角度、pitch は見おろす角度、width は画面に入る幅"""
    c = bpy.data.cameras.new('cam')
    o = bpy.data.objects.new('cam', c)
    scene.collection.objects.link(o)
    c.sensor_fit = 'HORIZONTAL'
    c.angle = math.radians(fov)
    dist = width / 2 / math.tan(math.radians(fov) / 2)
    y, p = math.radians(yaw), math.radians(pitch)
    d = Vector((math.sin(y) * math.cos(p), -math.cos(y) * math.cos(p), math.sin(p)))
    o.location = Vector(target) + d * dist
    o.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
    scene.camera = o
    scene.render.resolution_x, scene.render.resolution_y = size
    return o


def render(path, samples=48):
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    scene.render.filepath = path
    scene.render.image_settings.file_format = 'PNG'
    bpy.ops.render.render(write_still=True)

"""できた箱庭を、確認用に描く（preview）／Web 用に焼きつけて書き出す（bake）"""
import sys, os, math
import bpy, bmesh
import numpy as np
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
from kit import *


def ortho(center, width, size):
    """Web と同じ、遠近のないカメラ"""
    camera(sea.CAM['yaw'], sea.CAM['pitch'], center, 60, size, 22)
    c = scene.camera.data
    c.type = 'ORTHO'
    c.ortho_scale = width
    c.clip_end = 500


def up(z, y=0):
    """高さ z・奥ゆき y のものが、画面で上へどれだけ動くか"""
    p = math.radians(sea.CAM['pitch'])
    return z * math.cos(p) + y * math.sin(p)


def main(args):
    global sea
    sea = sys.modules['__main__']
    gpu()
    lights()
    if args[0] in ('layout', 'one'):                    # layout: 並べたところを見る / one: 1匹だけ見る
        names = sea.LAYOUT if args[0] == 'layout' else {args[1]: (0, 0)}
        for name, at in names.items():
            sea.build(name, *at)
        if args[0] == 'layout':
            sea.shore()
        water = ground('#BCE1E8')
        water.scale = (3, 3, 1)
        water.location.y = sea.SHORE + 1 - 120
        px = int(args[-1])
        width = 33.5 if args[0] == 'layout' else 13
        ortho((0, 0, 4.6 if args[0] == 'layout' else 3.6), width, (px, int(px * (0.53 if args[0] == 'layout' else 0.85))))
        scene.render.film_transparent = True
        render(args[-2], 48)
        print('三角形', sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for k, q in parts.items() if k != 'back' for o in q['objs']))
    elif args[0] == 'still':                            # 立体を出せないときに見せる絵（1匹ずつ）
        sea.build(args[1])
        water = ground('#BCE1E8')
        water.scale = (3, 3, 1)
        water.is_shadow_catcher = True
        scene.render.film_transparent = True
        ortho((0, 0, 3.4), 14, (980, 780))
        render(os.path.join(args[2], f'{args[1]}-still.png'), 96)
    elif args[0] == 'back':                             # うしろの景色を、部品ごとの絵にする
        scene.render.film_transparent = True
        for name in ('shore', 'sun', 'cloud'):
            for o in list(scene.collection.objects):
                if o.type != 'LIGHT':
                    bpy.data.objects.remove(o)
            if name == 'shore':
                sea.shore()
                low, high, width = up(0, sea.SHORE) + 0.12, up(4.9, 42), 44
                c = (low + high) / 2 / math.cos(math.radians(sea.CAM['pitch']))
                size = (2600, int(2600 * (high - low) / width))
                ortho((0, 0, c), width, size)
                print('shore', 'low', round(low, 3), 'high', round(high, 3), 'width', width)
            elif name == 'sun':
                sea.sun()
                ortho((0, 0, 0), 5, (400, 400))
            else:
                part('back')
                cloud((0, 0, 0), 1.5)
                ortho((0.2, 0, 0.12), 3.6, (480, 270))
            render(os.path.join(args[1], f'{name}.png'), 64)
    else:                                               # bake 名前 出力先 [大きさ] [回数]
        sea.build(args[1])
        water = ground('#BCE1E8')                       # 水にしずむところも明るくぬるために、水面を下げておく
        water.location.z = -1.6
        bake(args[1], water, dict(yaw=sea.CAM['yaw'], pitch=sea.CAM['pitch']), args[2], int(args[3]) if len(args) > 3 else 2048, int(args[4]) if len(args) > 4 else 64)


def join(name, spec):
    """部品の形をひとつにまとめる。原点は pivot"""
    bpy.ops.object.select_all(action='DESELECT')
    for o in spec['objs']:
        o.select_set(True)
        o.data.materials[0].use_backface_culling = False
    bpy.context.view_layer.objects.active = spec['objs'][0]
    if len(spec['objs']) > 1:
        bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    ob.data.transform(Matrix.Translation(-Vector(spec['pivot'])) @ ob.matrix_world)
    ob.matrix_world = Matrix.Translation(spec['pivot'])
    ob.name = ob.data.name = name
    return ob


def tree_of(obs):
    vs, fs = [], []
    for o in obs:
        k = len(vs)
        vs += [o.matrix_world @ v.co for v in o.data.vertices]
        fs += [[k + i for i in p.vertices] for p in o.data.polygons]
    return BVHTree.FromPolygons(vs, fs)


def cull(ob, tree):
    """どこから見おろしても見えない面を捨てる（めりこんだ部分・底）"""
    dirs = []
    for pitch, k in ((4, 16), (22, 14), (42, 12), (64, 8), (86, 3)):
        p = math.radians(pitch)
        dirs += [Vector((math.cos(a / k * TAU + pitch) * math.cos(p), math.sin(a / k * TAU + pitch) * math.cos(p), math.sin(p))) for a in range(k)]
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    mw = ob.matrix_world
    dead = []
    for f in bm.faces:
        n = f.normal
        c = f.calc_center_median()
        spots = [c] + [c.lerp(v.co, 0.9) for v in f.verts]
        # 大きな面は、一部だけ見えていることがあるので、こまかく調べる
        vs = [v.co for v in f.verts]
        for q in range(min(240, int(f.calc_area() * 60))):
            a, b_ = (q * 0.7548776662) % 1, (q * 0.5698402910) % 1
            if a + b_ > 1:
                a, b_ = 1 - a, 1 - b_
            t = 1 + q % (len(vs) - 2)
            spots.append(vs[0] + (vs[t] - vs[0]) * a + (vs[t + 1] - vs[0]) * b_)
        ok = False
        for d in dirs:
            if n.dot(d) < 0.01:
                continue
            for s in spots:
                if tree.ray_cast(mw @ s + n * 0.004 + d * 0.004, d)[0] is None:
                    ok = True
                    break
            if ok:
                break
        if not ok:
            dead.append(f)
    before = len(bm.faces)
    bmesh.ops.delete(bm, geom=dead, context='FACES')
    bm.to_mesh(ob.data)
    bm.free()
    return before, before - len(dead)


def pixels(img, size):
    px = np.empty(size * size * 4, dtype=np.float32)
    img.pixels.foreach_get(px)
    return px.reshape(size, size, 4)


def fill(px):
    """絵の空いているところを、まわりの色でうめる（つなぎ目に黒がにじまないように）"""
    known = px[..., 3] > 0.5
    col = px[..., :3] * known[..., None]
    for _ in range(6):                                  # ふちは、となりの色をそのままのばす
        acc, w = np.zeros_like(col), np.zeros(known.shape, np.float32)
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1):
                if dy or dx:
                    m = np.roll(known, (dy, dx), (0, 1)).astype(np.float32) * (1.0 if not (dy and dx) else 0.7)
                    acc += np.roll(col, (dy, dx), (0, 1)) * m[..., None]
                    w += m
        new = ~known & (w > 0)
        col[new] = acc[new] / w[new][:, None]
        known |= new
    levels = [(col, known.astype(np.float32))]          # 遠いところは、ぼかした色でうめる
    while levels[-1][1].shape[0] > 1:
        c, w = levels[-1]
        h = c.shape[0] // 2
        c2 = (c * w[..., None]).reshape(h, 2, h, 2, 3).sum((1, 3))
        w2 = w.reshape(h, 2, h, 2).sum((1, 3))
        levels.append((c2 / np.maximum(w2, 1e-6)[..., None], (w2 > 0).astype(np.float32)))
    c = levels[-1][0]
    for cc, w in reversed(levels[:-1]):
        up = c.repeat(2, 0).repeat(2, 1)
        c = cc * w[..., None] + up * (1 - w[..., None])
    return c


def denoise(col, size, tmp):
    """ノイズ取り（合成機能を使う）。うめたあとにかけるので、黒がにじまない"""
    src = bpy.data.images.new('noisy', size, size, alpha=False, float_buffer=True)
    src.colorspace_settings.name = 'Non-Color'
    src.pixels.foreach_set(np.concatenate([col, np.ones((size, size, 1), np.float32)], -1).ravel())
    src.update()
    sc = bpy.data.scenes.new('denoise')
    sc.render.resolution_x = sc.render.resolution_y = size
    sc.view_settings.view_transform = 'Raw'
    sc.use_nodes = True
    n, l = sc.node_tree.nodes, sc.node_tree.links
    n.clear()
    a, d, o = n.new('CompositorNodeImage'), n.new('CompositorNodeDenoise'), n.new('CompositorNodeOutputFile')
    a.image = src
    d.use_hdr = True
    o.base_path = tmp
    o.format.file_format = 'OPEN_EXR'
    o.format.color_depth = '32'
    o.file_slots[0].path = 'clean'
    l.new(a.outputs[0], d.inputs[0])
    l.new(d.outputs[0], o.inputs[0])
    c = bpy.data.objects.new('c', bpy.data.cameras.new('c'))
    sc.collection.objects.link(c)
    sc.camera = c
    sc.render.engine = 'BLENDER_WORKBENCH'
    bpy.ops.render.render(scene=sc.name)
    file = os.path.join(tmp, f'clean{sc.frame_current:04d}.exr')
    img = bpy.data.images.load(file)
    out = pixels(img, size)[..., :3].copy()
    os.remove(file)
    return out


# 絵の面積を多めにもらう部品（顔や小さなもの）
FINE = {'whale_eyes': 1.6, 'fish_eyes': 1.6, 'dolphin_eyes': 1.6, 'whale_base': 1.15, 'fish_base': 1.15, 'dolphin_base': 1.15}


def weigh(obs, view):
    """見えやすい面ほど、絵を大きくとる。裏がわの面は小さくする"""
    y, p = math.radians(view['yaw']), math.radians(view['pitch'])
    eye = Vector((math.sin(y) * math.cos(p), -math.cos(y) * math.cos(p), math.sin(p)))
    for o in obs:
        me = o.data
        uv = me.uv_layers[0].data
        root = list(range(len(me.polygons)))

        def find(i):
            while root[i] != i:
                root[i] = root[root[i]]
                i = root[i]
            return i
        seen = {}
        for f in me.polygons:
            for li in f.loop_indices:
                k = (me.loops[li].vertex_index, round(uv[li].uv[0], 5), round(uv[li].uv[1], 5))
                if k in seen:
                    root[find(f.index)] = find(seen[k])
                else:
                    seen[k] = f.index
        groups = {}
        for f in me.polygons:
            groups.setdefault(find(f.index), []).append(f)
        for fs in groups.values():
            area = sum(f.area for f in fs) or 1
            facing = sum(f.normal.dot(eye) * f.area for f in fs) / area
            k = FINE.get(o.name, 1) * (0.42 if facing < -0.25 else 0.7 if facing < 0.05 else 1)
            for f in fs:
                for li in f.loop_indices:
                    uv[li].uv = uv[li].uv * k


def bake(name, floor, view, tmp, final, samples):
    size = final * 2                                    # 倍の大きさで焼いて、最後に縮める
    os.makedirs(OUT, exist_ok=True)
    solid, clear = [], []
    for k, spec in parts.items():
        ob = join(k, spec)
        (clear if ob.data.materials[0].get('glass') else solid).append(ob)
    for o in clear:                                     # 水は光をさえぎらない
        o.hide_render = True
    bases = {o.name[:-5]: o for o in solid if o.name.endswith('_base')}
    for o in solid:
        base = bases[o.name.split('_')[0]]
        print(o.name, cull(o, tree_of([base] if o is base else [base, o])))
        # 動く部品の影は焼きつけない（動いたときに、付け根が黒く見えないように）
        if any(k in o.name for k in ('_fin', '_tail', '_eyes')):
            o.visible_shadow = o.visible_diffuse = False

    # 展開
    bpy.ops.object.select_all(action='DESELECT')
    for o in solid:
        while o.data.uv_layers:
            o.data.uv_layers.remove(o.data.uv_layers[0])
        o.data.uv_layers.new(name='uv')
        o.select_set(True)
    bpy.context.view_layer.objects.active = base
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(70), island_margin=0.0, area_weight=0.6, correct_aspect=True, scale_to_bounds=False)
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.average_islands_scale()
    bpy.ops.object.mode_set(mode='OBJECT')
    weigh(solid, view)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.pack_islands(rotate=True, margin_method='FRACTION', margin=12 / size, shape_method='CONCAVE')
    bpy.ops.object.mode_set(mode='OBJECT')

    def target(obs, img):
        for o in obs:
            for m in {s.material for s in o.material_slots if s.material}:
                n = m.node_tree.nodes
                t = n.get('bake') or n.new('ShaderNodeTexImage')
                t.name = 'bake'
                t.image = img
                n.active = t

    scene.cycles.samples = samples
    scene.cycles.use_denoising = False
    scene.cycles.use_adaptive_sampling = False
    b = scene.render.bake
    b.margin = 0
    b.margin_type = 'EXTEND'
    b.use_clear = True
    b.use_selected_to_active = False
    b.use_pass_direct = b.use_pass_indirect = b.use_pass_diffuse = b.use_pass_emit = b.use_pass_color = True
    b.use_pass_glossy = b.use_pass_transmission = False

    img = bpy.data.images.new('atlas', size, size, alpha=True, float_buffer=True)
    target(solid, img)
    bpy.ops.object.bake(type='COMBINED')
    col = denoise(fill(pixels(img, size)), size, tmp)
    col = np.clip(col, 0, 1).reshape(final, 2, final, 2, 3).mean((1, 3))
    col = np.where(col <= 0.0031308, col * 12.92, 1.055 * np.power(np.maximum(col, 1e-6), 1 / 2.4) - 0.055)
    done = bpy.data.images.new('done', final, final, alpha=False)
    done.pixels.foreach_set(np.concatenate([col, np.ones((final, final, 1))], -1).astype(np.float32).ravel())
    done.filepath_raw = os.path.join(tmp, f'{name}.png')
    done.file_format = 'PNG'
    done.save()

    # 書き出し：形だけ。色は絵のほうにある
    bpy.ops.object.select_all(action='DESELECT')
    for o in clear:
        o.hide_render = False
    for k, at in pins.items():
        e = bpy.data.objects.new(f'pin-{k}', None)
        e.location = at
        scene.collection.objects.link(e)
        e.select_set(True)
    for o in solid + clear:
        o.select_set(True)
        if o in clear:
            while o.data.uv_layers:
                o.data.uv_layers.remove(o.data.uv_layers[0])
        o.data.materials.clear()
        for p in o.data.polygons:                      # 面の境目で頂点をふやさない
            p.use_smooth = True
        o.data.set_sharp_from_angle(angle=math.pi)
    bpy.ops.export_scene.gltf(
        filepath=os.path.join(tmp, f'{name}.glb'), export_format='GLB', use_selection=True, export_yup=True,
        export_normals=False, export_tangents=False, export_materials='NONE', export_animations=False, export_apply=False, export_extras=False)
    print('面', {o.name: len(o.data.polygons) for o in solid + clear})

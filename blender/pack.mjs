// 焼きつけた箱庭を、Web 用に軽くして public/hako に置く。
//   node blender/pack.mjs <焼きつけ先のフォルダ>
// 形：位置を16ビット、展開図の座標も16ビットにする（KHR_mesh_quantization）。絵：WebP にする。
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const from = process.argv[2];
const out = path.join(import.meta.dirname, '..', 'public', 'hako');
await mkdir(out, { recursive: true });

function quantize(glb) {
  const jsonLen = glb.readUInt32LE(12);
  const doc = JSON.parse(glb.subarray(20, 20 + jsonLen).toString());
  const bin = glb.subarray(20 + jsonLen + 8);
  const read = (i) => {
    const a = doc.accessors[i];
    const v = doc.bufferViews[a.bufferView];
    const n = a.count * { SCALAR: 1, VEC2: 2, VEC3: 3 }[a.type];
    const size = { 5123: 2, 5125: 4, 5126: 4 }[a.componentType];
    const o = (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
    const get = { 5123: 'readUInt16LE', 5125: 'readUInt32LE', 5126: 'readFloatLE' }[a.componentType];
    return Array.from({ length: n }, (_, k) => bin[get](o + k * size));
  };
  const chunks = [];
  let length = 0;
  const views = [];
  const accessors = [];
  const push = (buf, view, accessor) => {
    const pad = (4 - (buf.length % 4)) % 4;
    views.push({ buffer: 0, byteOffset: length, byteLength: buf.length, ...view });
    chunks.push(buf, Buffer.alloc(pad));
    length += buf.length + pad;
    return accessors.push({ bufferView: views.length - 1, ...accessor }) - 1;
  };
  for (const node of doc.nodes) {
    if (node.mesh === undefined) continue;
    const prim = doc.meshes[node.mesh].primitives[0];
    const pos = read(prim.attributes.POSITION);
    const most = pos.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
    const count = pos.length / 3;
    const p = Buffer.alloc(count * 8);
    const min = [1, 1, 1];
    const max = [-1, -1, -1];
    for (let i = 0; i < count; i++) for (let k = 0; k < 3; k++) {
      const q = Math.round((pos[i * 3 + k] / most) * 32767);
      p.writeInt16LE(q, i * 8 + k * 2);
      min[k] = Math.min(min[k], q);
      max[k] = Math.max(max[k], q);
    }
    if (min.some((v, k) => v > max[k])) throw new Error('min/max');
    const attributes = { POSITION: push(p, { target: 34962, byteStride: 8 }, { componentType: 5122, normalized: true, count, type: 'VEC3', min, max }) };
    if (prim.attributes.TEXCOORD_0 !== undefined) {
      const uv = read(prim.attributes.TEXCOORD_0);
      const u = Buffer.alloc(count * 4);
      uv.forEach((v, i) => u.writeUInt16LE(Math.round(Math.min(1, Math.max(0, v)) * 65535), i * 2));
      attributes.TEXCOORD_0 = push(u, { target: 34962, byteStride: 4 }, { componentType: 5123, normalized: true, count, type: 'VEC2' });
    }
    const idx = read(prim.indices);
    const wide = count > 65535;
    const ib = Buffer.alloc(idx.length * (wide ? 4 : 2));
    idx.forEach((v, i) => (wide ? ib.writeUInt32LE(v, i * 4) : ib.writeUInt16LE(v, i * 2)));
    doc.meshes[node.mesh].primitives = [{ attributes, indices: push(ib, { target: 34963 }, { componentType: wide ? 5125 : 5123, count: idx.length, type: 'SCALAR' }) }];
    node.scale = [most, most, most];
  }
  doc.accessors = accessors;
  doc.bufferViews = views;
  doc.buffers = [{ byteLength: length }];
  doc.extensionsUsed = doc.extensionsRequired = ['KHR_mesh_quantization'];
  let json = Buffer.from(JSON.stringify(doc));
  json = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 0x20)]);
  const head = Buffer.alloc(20);
  head.write('glTF', 0);
  head.writeUInt32LE(2, 4);
  head.writeUInt32LE(20 + json.length + 8 + length, 8);
  head.writeUInt32LE(json.length, 12);
  head.write('JSON', 16);
  const mid = Buffer.alloc(8);
  mid.writeUInt32LE(length, 0);
  mid.write('BIN\0', 4);
  return Buffer.concat([head, json, mid, ...chunks]);
}

const kb = (b) => `${Math.round(b.length / 1024)}KB`;
for (const name of ['whale', 'fish', 'dolphin']) {
  const glb = quantize(await readFile(path.join(from, `${name}.glb`)));
  const atlas = await sharp(path.join(from, `${name}.png`)).webp({ quality: 86, effort: 6 }).toBuffer();
  const still = await sharp(path.join(from, `${name}-still.png`)).webp({ quality: 80, alphaQuality: 85, effort: 6 }).toBuffer();   // 立体を出せないときの絵
  await writeFile(path.join(out, `${name}.glb`), glb);
  await writeFile(path.join(out, `${name}.webp`), atlas);
  await writeFile(path.join(out, `${name}-still.webp`), still);
  console.log(name, '形', kb(glb), '絵', kb(atlas), '静止画', kb(still));
}
for (const name of ['shore', 'sun', 'cloud']) {
  const img = await sharp(path.join(from, `${name}.png`)).webp({ quality: 82, alphaQuality: 90, effort: 6 }).toBuffer();
  await writeFile(path.join(out, `${name}.webp`), img);
  console.log(name, kb(img));
}

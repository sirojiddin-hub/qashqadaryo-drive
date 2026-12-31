// Konvertor chiqargan GLB larni siqadi va Kenney GLB larini (tashqi tekstura bilan) bitta faylga jamlaydi.
// Ishlatish: npm run pack
import { readdir, mkdir, stat } from 'node:fs/promises';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, weld, resample, textureCompress, meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';
import { fileURLToPath } from 'node:url';

await MeshoptEncoder.ready;
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const P = (p) => fileURLToPath(new URL('../' + p, import.meta.url));

async function pack(src, out, tex = 1024) {
  const doc = await io.read(src);
  await doc.transform(dedup(), prune(), weld(), resample(),
    textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [tex, tex], quality: 85 }),
    meshopt({ encoder: MeshoptEncoder }));
  await mkdir(out.replace(/[^/]+$/, ''), { recursive: true });
  await io.write(out, doc);
  return (await stat(out)).size / 1024;
}

// 1) tools/convert.html natijalari (joyida siqiladi)
const ARG = process.argv[2];
for (const dir of (ARG === 'kenney' ? [] : ARG ? [ARG] : ['people', 'street', 'houses'])) {
  let total = 0, n = 0;
  for (const f of (await readdir(P('public/models/' + dir))).filter((f) => f.endsWith('.glb'))) {
    total += await pack(P(`public/models/${dir}/${f}`), P(`public/models/${dir}/${f}`)); n++;
  }
  console.log(`${dir.padEnd(8)} ${n} ta, jami ${(total / 1024).toFixed(1)} MB`);
}

// 2) Kenney — kerakli modellar
const KENNEY = {
  'kenney-roads': /^(construction-|dumpster|electricity-pole|light-|road-sign|sign-|tree-|bench|trash|fence)/,
  'kenney-commercial': /^(building-|low-detail-building-|detail-)/,
};
for (const [pack_, re] of Object.entries(ARG && ARG !== 'kenney' ? {} : KENNEY)) {
  const dir = P(`models-src/${pack_}/Models/GLB format/`);
  let total = 0, n = 0;
  for (const f of (await readdir(dir)).filter((f) => f.endsWith('.glb') && re.test(f))) {
    total += await pack(dir + f, P(`public/models/${pack_.replace('kenney-', 'kenney/')}/${f}`), 512); n++;
  }
  console.log(`${pack_.padEnd(18)} ${n} ta, jami ${(total / 1024).toFixed(1)} MB`);
}

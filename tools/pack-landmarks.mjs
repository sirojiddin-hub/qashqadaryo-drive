// Tarixiy binolar: tools/blender/landmarks.py chiqargan GLB → public/models/landmarks/ (webp, meshopt)
// Ishlatish: node tools/pack-landmarks.mjs models-src/landmarks/out
import { readdir, mkdir } from 'node:fs/promises';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, textureCompress, meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';

const src = process.argv[2];
const OUT = new URL('../public/models/landmarks/', import.meta.url).pathname;
await mkdir(OUT, { recursive: true });
await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
for (const f of (await readdir(src)).filter((f) => f.endsWith('.glb'))) {
  const doc = await io.read(`${src}/${f}`);
  await doc.transform(dedup(), prune(),
    textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [512, 512], quality: 88 }),
    meshopt({ encoder: MeshoptEncoder }));
  await io.write(`${OUT}${f}`, doc);
  console.log(f);
}

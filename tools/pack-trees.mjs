// Unity daraxtlari: tools/blender/unity_trees.py chiqargan GLB → public/models/nature/ (webp, meshopt)
// Ishlatish: node tools/pack-trees.mjs <kirish papkasi>
import { readdir } from 'node:fs/promises';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, textureCompress, meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';

const src = process.argv[2];
const OUT = new URL('../public/models/nature/', import.meta.url).pathname;
await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });

for (const f of (await readdir(src)).filter((f) => f.endsWith('.glb'))) {
  const doc = await io.read(`${src}/${f}`);
  for (const m of doc.getRoot().listMaterials()) {
    if (/barg/.test(m.getName())) m.setAlphaMode('MASK').setAlphaCutoff(0.35).setDoubleSided(true);
    else m.setAlphaMode('OPAQUE');
    m.setMetallicFactor(0).setRoughnessFactor(0.9);
  }
  const far = f.includes('-far');
  await doc.transform(dedup(), prune(),
    textureCompress({ encoder: sharp, targetFormat: 'webp', resize: far ? [512, 512] : [1024, 1024], quality: 85 }),
    meshopt({ encoder: MeshoptEncoder }));
  await io.write(`${OUT}${f}`, doc);
  console.log(f);
}

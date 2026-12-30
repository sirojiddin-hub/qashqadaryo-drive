// models-src/nature-zip/glTF/*.gltf → public/models/nature/<nom>.glb
// Ishlatish: npm run nature
import { mkdir, stat } from 'node:fs/promises';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, weld, simplify, textureCompress, meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';

const SRC = new URL('../models-src/nature-zip/glTF/', import.meta.url).pathname;
const OUT = new URL('../public/models/nature/', import.meta.url).pathname;
const PICK = {
  MapleTree_1: 2500, MapleTree_2: 2500, MapleTree_3: 2500, MapleTree_4: 2500,
  BirchTree_1: 2500, BirchTree_2: 2500, BirchTree_3: 2500,
  Bush: 800, Bush_Large: 800, Bush_Flowers: 800, Bush_Large_Flowers: 800,
  Flower_3_Clump: 300, Flower_4_Clump: 300, Grass_Large: 200,
};

await MeshoptEncoder.ready; await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
const tris = (doc) => doc.getRoot().listMeshes().flatMap((m) => m.listPrimitives()).reduce((a, p) => a + (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3, 0);
await mkdir(OUT, { recursive: true });

for (const [name, target] of Object.entries(PICK)) {
  const doc = await io.read(SRC + name + '.gltf');
  const before = tris(doc);
  await doc.transform(dedup(), prune(), weld());
  for (const error of [0.005, 0.01, 0.03]) {
    const t = tris(doc);
    if (t <= target) break;
    await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: target / t, error }));
  }
  await doc.transform(prune(), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [512, 512], quality: 85 }), meshopt({ encoder: MeshoptEncoder }));
  await io.write(OUT + name + '.glb', doc);
  console.log(name.padEnd(20), Math.round(before), '→', Math.round(tris(doc)), 'uchburchak', ((await stat(OUT + name + '.glb')).size / 1024).toFixed(0), 'KB');
}

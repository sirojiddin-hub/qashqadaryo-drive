// models-src/cars/*.glb → public/models/cars/<nom>.glb (mid) va <nom>-lo.glb (lo)
// Ishlatish: npm run models
import { readdir, mkdir, stat } from 'node:fs/promises';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, weld, simplify, textureCompress, meshopt, resample } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';

const SRC = new URL('../models-src/cars/', import.meta.url);
const OUT = new URL('../public/models/cars/', import.meta.url);

// Daraja → maksimal uchburchak va tekstura o'lchami
const LEVELS = {
  mid: { tris: 180000, tex: 2048 },
  lo: { tris: 25000, tex: 512 },
};

await MeshoptEncoder.ready;
await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });

function countTris(doc) {
  let n = 0;
  for (const mesh of doc.getRoot().listMeshes())
    for (const p of mesh.listPrimitives()) {
      const idx = p.getIndices(), pos = p.getAttribute('POSITION');
      n += Math.floor((idx ? idx.getCount() : pos ? pos.getCount() : 0) / 3);
    }
  return n;
}

// Salon ichki qismlari — lo darajada kerak emas
const INTERIOR = /(interior|seat|steering|dash|pedal|engine|salon|belt|mirror_in|gear|cabin|carpet|speaker)/i;

await mkdir(OUT, { recursive: true });
const files = (await readdir(SRC)).filter((f) => f.endsWith('.glb'));

for (const file of files) {
  const name = file.replace(/\.glb$/, '');
  for (const [level, cfg] of Object.entries(LEVELS)) {
    const doc = await io.read(new URL(file, SRC).pathname);
    const before = countTris(doc);

    if (level === 'lo') {
      for (const node of doc.getRoot().listNodes())
        if (INTERIOR.test(node.getName()) && node.getMesh()) node.setMesh(null);
    }

    await doc.transform(dedup(), prune(), weld(), resample());

    // Maqsadga yetguncha soddalashtirish kuchini oshiramiz
    let tris = countTris(doc);
    for (const error of [0.001, 0.003, 0.01, 0.02, 0.05]) {
      if (tris <= cfg.tris) break;
      await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: Math.min(1, cfg.tris / tris), error, lockBorder: false }));
      tris = countTris(doc);
    }

    await doc.transform(
      prune(),
      textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [cfg.tex, cfg.tex], quality: 80 }),
      meshopt({ encoder: MeshoptEncoder, level: 'medium' }),
    );

    const out = new URL(`${name}${level === 'lo' ? '-lo' : ''}.glb`, OUT).pathname;
    await io.write(out, doc);
    const mb = ((await stat(out)).size / 1e6).toFixed(2);
    console.log(`${name.padEnd(12)} ${level.padEnd(4)} ${before.toLocaleString().padStart(10)} → ${tris.toLocaleString().padStart(8)} uchburchak, ${mb} MB`);
  }
}

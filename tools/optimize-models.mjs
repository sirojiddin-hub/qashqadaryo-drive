// models-src/cars/*.glb → public/models/cars/<nom>.glb (mid) va <nom>-lo.glb (lo)
// Ishlatish: npm run models
import { readdir, mkdir, stat } from 'node:fs/promises';
import { NodeIO, getBounds } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, weld, simplify, textureCompress, meshopt, resample } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';

const SRC = new URL('../models-src/cars/', import.meta.url);
const OUT = new URL('../public/models/cars/', import.meta.url);

// Daraja → maksimal uchburchak va tekstura o'lchami
const LEVELS = {
  // Kompyuter uchun: o'yinchi mashinasi deyarli asl sifatda, trafik ham yaxshi ko'rinadigan darajada
  // Soddalashtirish kuzovda "pachoq" izlar qoldiradi, shuning uchun yaqindan ko'rinadigan darajalarda u o'chiq.
  mid: { tex: 2048, q: 92 },              // o'yinchi mashinasi — asl geometriya
  lo: { tex: 1024, q: 88 },               // trafik, yaqin (salon olib tashlanadi)
  far: { tris: 30000, tex: 512, q: 80, loose: true, maxErr: 0.004 },  // trafik/turgan mashina, uzoqda — mayda detallarsiz, shakli buzilmaydi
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
// Nomida "interior" material bo'lsa ham, tashqi qism (kuzov, bamper, oyna, chiroq, eshik) o'chirilmasin
const EXTERIOR = /(body|bumper|glass|faro|light|lamp|door|chapa|hood|trunk|fender)/i;

// Modelga xos tuzatishlar: tyuning qismlarini olib tashlash, rangini oddiy qilish
const FIX = {
  // Nexia 2: yukxona ustidagi katta qanot (spoyler) olib tashlanadi, bamperlardagi ko'k tyuning chiziqlari to'q kulrang
  nexia2: { drop: /^Object_(81|82|83)$/, cut: { node: /^Object_76$/, above: 0.73 }, recolor: { secondary: [0.1, 0.1, 0.11, 1] } },
};

await mkdir(OUT, { recursive: true });
// Sketchfab "Standard" litsenziyali modellar ochiq repoga kirmasin: ular alohida papkaga (gitignore) chiqadi
const STD_SRC = new URL('../models-src/cars-standard/', import.meta.url);
const STD_OUT = new URL('../public/models/cars-local/', import.meta.url);
await mkdir(STD_OUT, { recursive: true });
const jobs = [
  ...(await readdir(SRC)).filter((f) => f.endsWith('.glb')).map((f) => [SRC, OUT, f]),
  ...(await readdir(STD_SRC).catch(() => [])).filter((f) => f.endsWith('.glb')).map((f) => [STD_SRC, STD_OUT, f]),
];
const only = process.argv[2] && process.argv[2] !== '-' ? process.argv[2] : null; // npm run models -- nexia3  → faqat bittasi
const onlyLevel = process.argv[3]; // npm run models -- - far  → faqat far daraja

for (const [SRC, OUT, file] of jobs) {
  if (only && !file.startsWith(only)) continue;
  const name = file.replace(/\.glb$/, '');
  for (const [level, cfg] of Object.entries(LEVELS)) {
    if (onlyLevel && level !== onlyLevel) continue;
    const doc = await io.read(new URL(file, SRC).pathname);
    const before = countTris(doc);

    const fix = FIX[name];
    if (fix) {
      for (const node of doc.getRoot().listNodes()) if (fix.drop && fix.drop.test(node.getName()) && node.getMesh()) node.setMesh(null);
      // cut: mesh ichidan butun mashina balandligining `above` ulushidan yuqoridagi uchburchaklar o'chiriladi
      // (Nexia yukxona qopqog'i bilan bir meshda turgan qanot yon plastinkalari)
      if (fix.cut) {
        const sb = getBounds(doc.getRoot().listScenes()[0]);
        const yCut = sb.min[1] + (sb.max[1] - sb.min[1]) * fix.cut.above;
        for (const node of doc.getRoot().listNodes()) {
          if (!fix.cut.node.test(node.getName()) || !node.getMesh()) continue;
          const M = node.getWorldMatrix();
          for (const prim of node.getMesh().listPrimitives()) {
            const pos = prim.getAttribute('POSITION'), idx = prim.getIndices();
            if (!idx) continue;
            const v = [0, 0, 0], keep = [];
            const wy = (i) => { pos.getElement(i, v); return M[1] * v[0] + M[5] * v[1] + M[9] * v[2] + M[13]; };
            for (let t = 0; t < idx.getCount(); t += 3) {
              const a = idx.getScalar(t), b = idx.getScalar(t + 1), c = idx.getScalar(t + 2);
              if (wy(a) > yCut && wy(b) > yCut && wy(c) > yCut) continue;
              keep.push(a, b, c);
            }
            console.log(`  cut ${node.getName()}: ${idx.getCount() / 3} → ${keep.length / 3}`);
            const arr = new (idx.getArray().constructor)(keep);
            idx.setArray(arr);
          }
        }
      }
      for (const m of doc.getRoot().listMaterials()) if (fix.recolor?.[m.getName()]) m.setBaseColorFactor(fix.recolor[m.getName()]);
    }

    if (level !== 'mid') {
      for (const node of doc.getRoot().listNodes())
        if (INTERIOR.test(node.getName()) && !EXTERIOR.test(node.getName()) && node.getMesh()) node.setMesh(null);
    }

    // Uzoq daraja: juda mayda detallar (bolt, yozuv, salon mayda qismlari) olib tashlanadi — ular soddalashmaydi
    if (cfg.loose) {
      const sc = doc.getRoot().listScenes()[0], b = getBounds(sc);
      const L = Math.max(b.max[0] - b.min[0], b.max[1] - b.min[1], b.max[2] - b.min[2]);
      for (const node of doc.getRoot().listNodes()) {
        const mesh = node.getMesh();
        if (!mesh) continue;
        const nb = getBounds(node);
        const l = Math.max(nb.max[0] - nb.min[0], nb.max[1] - nb.min[1], nb.max[2] - nb.min[2]);
        const mats = mesh.listPrimitives().map((p) => p.getMaterial()?.getName() || '').join(' ');
        if (l < L * 0.04 || /(engine|turbo|2jz|kebul|cable|motor|exhaust_in|radiator)/i.test(node.getName() + ' ' + mats)) node.setMesh(null);
      }
    }
    await doc.transform(dedup(), prune(), resample());

    // Maqsadga yetguncha soddalashtirish kuchini oshiramiz
    let tris = countTris(doc);
    for (const error of cfg.maxErr ? [0.001, 0.002, cfg.maxErr] : [0.002, 0.005, 0.01, 0.02]) {
      if (!cfg.tris || tris <= cfg.tris) break;
      await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: Math.min(1, cfg.tris / tris), error, lockBorder: true }));
      tris = countTris(doc);
    }

    await doc.transform(
      prune(),
      textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [cfg.tex, cfg.tex], quality: cfg.q }),
      meshopt({ encoder: MeshoptEncoder, level: 'medium' }),
    );

    const out = new URL(`${name}${level === 'mid' ? '' : '-' + level}.glb`, OUT).pathname;
    await io.write(out, doc);
    const mb = ((await stat(out)).size / 1e6).toFixed(2);
    console.log(`${name.padEnd(12)} ${level.padEnd(4)} ${before.toLocaleString().padStart(10)} → ${tris.toLocaleString().padStart(8)} uchburchak, ${mb} MB`);
  }
}

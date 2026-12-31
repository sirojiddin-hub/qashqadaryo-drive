import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { bucket } from './city.js';

// Ko'cha jihozlari (Toshkent Drive'dagidek): trotuarda skameykalar (yonida axlat qutisi), alohida axlat qutilari,
// katta ko'chalardagi chiroq ustunlarida O'zbekiston bayroqchalari. Hammasi InstancedMesh — arzon.
// Joylari butun shahar bo'yicha bir marta hisoblanadi (nomzodlar), bino/devor ichiga tushmasligi esa katak qurilganda
// tekshiriladi va katak bo'yicha InstancedMesh yasaladi. benches — hozir qurilgan kataklardagi skameykalar
// (piyodalar moduli ularga o'tirgan odamlarni qo'yadi).
export async function addFurniture(scene, world, lampsByTile) {
  const { roadLines, onRoad, collide } = world;
  let seed = 77;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const benches = [], bins = [];

  for (const r of roadLines) {
    if (!r.sw || r.w < 7) continue;
    const off = r.w / 2 + 2.55; // trotuarning tashqi cheti (trotuar 3 m)
    for (const side of [-1, 1]) {
      let s = 20 + rnd() * 40, binS = 40 + rnd() * 60;
      for (let i = 0; i < r.pts.length - 1; i++) {
        const [x0, z0] = r.pts[i], [x1, z1] = r.pts[i + 1];
        const l = Math.hypot(x1 - x0, z1 - z0);
        if (l < 0.01) continue;
        const dx = (x1 - x0) / l, dz = (z1 - z0) / l, nx = -dz * side, nz = dx * side;
        // skameyka yo'lga qaraydi: old tomoni (-sinθ,-cosθ) = -n
        const th = Math.atan2(nx, nz);
        const ok = (x, z) => !onRoad(x, z, 1.2, r);
        for (; s < l; s += (r.major ? 55 : 80) + rnd() * 60) {
          const x = x0 + dx * s + nx * off, z = z0 + dz * s + nz * off;
          if (!ok(x, z) || !ok(x + dx * 1.6, z + dz * 1.6)) continue;
          const b = { x, z, th, dx, dz, nx, nz };
          benches.push(b);
          bins.push({ x: x + dx * 1.5, z: z + dz * 1.5, th, bench: b });
        }
        s -= l;
        for (; binS < l; binS += 90 + rnd() * 80) {
          const x = x0 + dx * binS + nx * (r.w / 2 + 0.55), z = z0 + dz * binS + nz * (r.w / 2 + 0.55);
          if (ok(x, z)) bins.push({ x, z, th, nx, nz });
        }
        binS -= l;
      }
    }
  }
  const free = (x, z, nx = 0, nz = 0) => !collide(x, z) && !collide(x + nx * 0.6, z + nz * 0.6);
  const byTile = (list) => bucket(list, (p) => [p.x, p.z]);
  const benchT = byTile(benches), binT = byTile(bins);

  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const base = `${import.meta.env.BASE_URL}models/props/`;
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1), v = new THREE.Vector3();
  const load = async (file) => {
    const g = await loader.loadAsync(base + file);
    g.scene.updateMatrixWorld(true);
    const parts = [];
    g.scene.traverse((o) => o.isMesh && parts.push(o));
    return parts;
  };
  const [benchM, binM, flagM] = await Promise.all([load('skameyka.glb'), load('urna.glb'), load('bayroqcha.glb')]);
  function place(group, parts, list, shadow = true) {
    if (!list.length) return;
    for (const o of parts) {
      const im = new THREE.InstancedMesh(o.geometry, o.material, list.length);
      list.forEach((p, i) => im.setMatrixAt(i, m4.compose(v.set(p.x, p.y || 0, p.z), q.setFromAxisAngle(up, p.th), one).multiply(o.matrixWorld)));
      im.castShadow = shadow;
      im.receiveShadow = true;
      im.computeBoundingSphere();
      group.add(im);
    }
  }
  const live = []; // hozir qurilgan skameykalar
  world.addLayer({
    name: 'jihozlar',
    build(t) {
      const bs = (benchT.get(t.key) || []).filter((b) => free(b.x, b.z, b.nx, b.nz) && free(b.x + b.dx * 1.6, b.z + b.dz * 1.6, b.nx, b.nz));
      const ok = new Set(bs);
      const bn = (binT.get(t.key) || []).filter((b) => (b.bench ? ok.has(b.bench) : free(b.x, b.z, b.nx, b.nz)));
      // bayroqchalar: katta ko'chalardagi har ikkinchi chiroq ustunida, 5,2 m balandlikda, yo'l tomonga
      const fl = (lampsByTile.get(t.key) || []).filter((l, i) => i % 2 === 0 && !collide(l[0], l[1])).map(([x, z, a]) => ({ x, z, th: a, y: 5.2 }));
      const g = new THREE.Group();
      place(g, benchM, bs); place(g, binM, bn); place(g, flagM, fl, false);
      scene.add(g);
      live.push(...bs);
      return { g, bs };
    },
    dispose(h) {
      scene.remove(h.g);
      h.g.traverse((o) => o.isInstancedMesh && o.dispose());
      const set = new Set(h.bs);
      for (let i = live.length - 1; i >= 0; i--) if (set.has(live[i])) live.splice(i, 1);
    },
  });
  console.log(`Skameyka nomzodlari: ${benches.length}, axlat qutisi: ${bins.length}`);
  return { benches: live };
}

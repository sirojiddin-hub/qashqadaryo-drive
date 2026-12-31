import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

const gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const base = import.meta.env.BASE_URL + 'models/';

// Model → InstancedMesh uchun tayyor qismlar (geometriya, material, normallashtiruvchi matritsa)
async function prep(url, height) {
  const root = (await gltf.loadAsync(url)).scene;
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const k = height / (box.max.y - box.min.y);
  const norm = new THREE.Matrix4().makeScale(k, k, k).multiply(new THREE.Matrix4().makeTranslation(0, -box.min.y, 0));
  const parts = [];
  root.traverse((o) => {
    if (!o.isMesh) return;
    for (const mat of [o.material].flat()) {
      if (mat.map && /leaves|leaf|bush|flower|grass/i.test(mat.name + (mat.map.name || ''))) {
        mat.alphaTest = 0.5; mat.transparent = false; mat.side = THREE.DoubleSide;
      }
      // Kuzgi barglarni yozgi yashil rangga o'tkazamiz (gullardan tashqari)
      if (mat.map && /leaves|leaf/i.test(mat.name) && !/flower/i.test(mat.name) && !mat.userData.tinted) {
        mat.userData.tinted = true;
        const tint = new THREE.Color().setHSL(0.27 + Math.random() * 0.04, 0.55, 0.42);
        mat.onBeforeCompile = (sh) => {
          sh.uniforms.leafTint = { value: tint };
          sh.fragmentShader = 'uniform vec3 leafTint;\n' + sh.fragmentShader.replace(
            '#include <map_fragment>',
            '#include <map_fragment>\nfloat lum = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));\ndiffuseColor.rgb = leafTint * (0.55 + lum * 1.2);',
          );
        };
      }
    }
    parts.push({ geometry: o.geometry, material: o.material, local: norm.clone().multiply(o.matrixWorld) });
  });
  return parts;
}

const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), v3 = new THREE.Vector3(), sc = new THREE.Vector3();
function instGroup(parts, items, shadow) {
  const g = new THREE.Group();
  for (const p of parts) {
    const im = new THREE.InstancedMesh(p.geometry, p.material, items.length);
    items.forEach(([x, z, s, rot], i) => {
      m4.compose(v3.set(x, 0, z), q.setFromAxisAngle(up, rot ?? x * 3.7 + z), sc.setScalar(s));
      im.setMatrixAt(i, m4.multiply(p.local));
    });
    im.castShadow = shadow; im.receiveShadow = true;
    im.matrixAutoUpdate = false; // joyidan qimirlamaydi — har kadrda matritsa hisoblanmaydi
    im.computeBoundingSphere();
    g.add(im);
  }
  g.matrixAutoUpdate = false;
  return g;
}
const disposeInst = (g) => g.traverse((o) => o.isInstancedMesh && o.dispose());

// Daraxtlar uchun LOD: har katak ichida 100 m lik bo'laklar, har birida yaqin (LOD0) va uzoq (LOD1) InstancedMesh.
// Kamera yaqinlashsa to'liq model, uzoqlashsa soddalashgani ko'rinadi.
const CELL = 100, LOD_DIST = 60, FOG_FAR = 900;

// Ro'yxatni bir nechta model turiga bo'lib beradi (joyga bog'liq — katak qayta qurilsa ham o'sha daraxt)
const split = (list, n) => {
  const out = Array.from({ length: n }, () => []);
  list.forEach((it) => out[Math.abs(Math.floor(it[0] * 13 + it[1] * 7)) % n].push(it));
  return out;
};

const inPoly = (x, z, p) => {
  let c = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++)
    if ((p[i][1] > z) !== (p[j][1] > z) && x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) c = !c;
  return c;
};
// Ko'pburchak ichida tasodifiy nuqtalar (park/maysazor uchun)
function scatter(greens, density, rnd) {
  const out = [];
  for (const g of greens) {
    const n = Math.min(400, Math.round(((g.x1 - g.x0) * (g.z1 - g.z0)) * density));
    for (let i = 0; i < n; i++) {
      const x = g.x0 + rnd() * (g.x1 - g.x0), z = g.z0 + rnd() * (g.z1 - g.z0);
      if (inPoly(x, z, g.pts)) out.push([x, z, 0.7 + rnd() * 0.6]);
    }
  }
  return out;
}

// Tabiat qatlami: ko'cha bo'yi daraxt/butalari (nomzodlar), parklardagi daraxt, buta, gul — katak bo'yicha.
// treesByTile / bushesByTile — city.js roadsideCandidates natijasi, kataklarga bo'lingan.
export async function createNature(scene, world, treesByTile, bushesByTile) {
  // Daraxtlar: chinor, jo'ka, qayin, archa (Unity loyihasidan; har birida LOD0 va LOD1 bor).
  // Ular litsenziyasi noma'lum bo'lgani uchun ochiq repoda yo'q — bo'lmasa Quaternius (CC0) daraxtlari ishlatiladi.
  const unity = await fetch(`${base}nature/ChinorA.glb`, { method: 'HEAD' }).then((r) => r.ok && !/html/.test(r.headers.get('content-type') || '')).catch(() => false);
  const T = unity ? ['ChinorA', 'ChinorB', 'ChinorA', 'JokaA', 'JokaB', 'QayinA', 'QayinB', 'ArchaA', 'ArchaB']
    : ['MapleTree_1', 'MapleTree_2', 'MapleTree_3', 'MapleTree_4', 'BirchTree_1', 'BirchTree_2', 'BirchTree_3', 'MapleTree_2', 'BirchTree_1'];
  const H = [13, 12, 14, 10, 11, 11, 12, 7, 8];
  const B = ['Bush', 'Bush_Large', 'Bush_Flowers', 'Bush_Large_Flowers'];
  const F = ['Flower_3_Clump', 'Flower_4_Clump', 'Grass_Large'];
  const [treeNear, treeFar, bushP, flowerP] = await Promise.all([
    Promise.all(T.map((n, i) => prep(`${base}nature/${n}.glb`, H[i]))),
    Promise.all(T.map((n, i) => prep(unity ? `${base}nature/${n}-far.glb` : `${base}nature/${n}.glb`, H[i]))),
    Promise.all(B.map((n) => prep(`${base}nature/${n}.glb`, 1.4))),
    Promise.all(F.map((n) => prep(`${base}nature/${n}.glb`, 0.5))),
  ]);
  const lodCells = new Set();

  const layer = {
    name: 'tabiat',
    build(t) {
      const seedBase = (t.i * 73856093) ^ (t.j * 19349663);
      let seed = (Math.abs(seedBase) % 2147483646) + 1;
      const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      const free = ([x, z]) => !world.collide(x, z) && !world.onRoad(x, z, 3.5);
      const d = t.data;
      const trees = [...(treesByTile.get(t.key) || []), ...d.trees.map(([x, z]) => [x, z, 0.8 + rnd() * 0.5]), ...scatter(d.greens, 1 / 250, rnd)].filter(free);
      const bushes = [...(bushesByTile.get(t.key) || []), ...scatter(d.greens, 1 / 120, rnd)].filter(free);
      const flowers = scatter(d.greens, 1 / 60, rnd).filter(([x, z]) => !world.onRoad(x, z, 3));
      const root = new THREE.Group();
      const handle = { root, cells: [] };
      // daraxtlar — 100 m bo'laklar bo'yicha yaqin/uzoq
      const groups = new Map();
      for (const it of trees) {
        const k = Math.floor(it[0] / CELL) + ',' + Math.floor(it[1] / CELL);
        if (!groups.has(k)) groups.set(k, []);
        groups.get(k).push(it);
      }
      for (const [k, items] of groups) {
        const [cx, cz] = k.split(',').map((n) => (+n + 0.5) * CELL);
        const c = { cx, cz, near: [], far: [] };
        split(items, T.length).forEach((list, i) => {
          if (!list.length) return;
          const n = instGroup(treeNear[i], list, true), f = instGroup(treeFar[i], list, false);
          c.near.push(n); c.far.push(f); root.add(n, f);
        });
        handle.cells.push(c);
        lodCells.add(c);
      }
      split(bushes, B.length).forEach((list, i) => list.length && root.add(instGroup(bushP[i], list, true)));
      split(flowers, F.length).forEach((list, i) => list.length && root.add(instGroup(flowerP[i], list, false)));
      root.matrixAutoUpdate = false;
      scene.add(root);
      updateCells(handle.cells);
      return handle;
    },
    dispose(h) {
      for (const c of h.cells) lodCells.delete(c);
      scene.remove(h.root);
      disposeInst(h.root);
    },
  };
  let lx = 0, lz = 0;
  function updateCells(cells) {
    for (const c of cells) {
      // bo'lak markazigacha masofa (yarim diagonali ~70 m hisobga olinadi)
      const d = Math.hypot(c.cx - lx, c.cz - lz);
      const close = d < LOD_DIST + CELL * 0.7;
      const seen = d < FOG_FAR + CELL * 0.7; // tuman ortidagilar umuman chizilmaydi
      for (const g of c.near) g.visible = close;
      for (const g of c.far) g.visible = !close && seen;
    }
  }
  world.addLayer(layer);
  return { update(x, z) { lx = x; lz = z; updateCells(lodCells); } };
}

// Bekatlarda turgan/o'tirgan odamlar (Quaternius, CC0)
export async function addPeople(scene, busStops, roadLines) {
  const files = ['Male_Standing', 'Female_Standing', 'Male_Standing_Hips', 'Woman_Standing_Waving', 'Male_Sitting', 'Female_Sitting'];
  const loader = new FBXLoader();
  const models = await Promise.all(files.map((f) => loader.loadAsync(`${base}people/${f}.fbx`).catch(() => null)));
  let seed = 3;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

  const roadDir = (x, z) => {
    let best = Infinity, ang = 0;
    for (const r of roadLines)
      for (let i = 0; i < r.pts.length - 1; i++) {
        const [ax, az] = r.pts[i], [bx, bz] = r.pts[i + 1];
        const d = (ax - x) ** 2 + (az - z) ** 2;
        if (d < best) { best = d; ang = Math.atan2(bx - ax, bz - az); }
      }
    return ang;
  };

  let count = 0;
  for (const [x, z] of busStops) {
    const a = roadDir(x, z);
    const n = 2 + Math.floor(rnd() * 3);
    for (let i = 0; i < n; i++) {
      const m = models[Math.floor(rnd() * models.length)];
      if (!m) continue;
      const p = m.clone(true);
      const box = new THREE.Box3().setFromObject(p);
      const sitting = /Sitting/.test(files[models.indexOf(m)]);
      p.scale.setScalar((sitting ? 1.2 : 1.72) / (box.max.y - box.min.y));
      const along = (i - n / 2) * 1.1;
      p.position.set(x + Math.sin(a) * along, 0, z + Math.cos(a) * along);
      p.rotation.y = a + Math.PI / 2 + (rnd() - 0.5) * 0.8;
      p.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      scene.add(p);
      count++;
    }
  }
  console.log(`Bekatlar: ${busStops.length}, odamlar: ${count}`);
}

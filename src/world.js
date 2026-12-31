import * as THREE from 'three';
import { TILE, tileKey } from './geo.js';
import { ROAD, LIMIT } from './roadTypes.js';
import { LANDMARKS, coveredByLandmark } from './landmarks.js';
import * as TX from './textures.js';

// Dunyo boshqaruvchisi: butun Qarshi shahri 400×400 m kataklarga bo'lingan (tools/build-world.mjs).
//  • Yo'llar, svetoforlar, bekatlar, nomli joylar — butun shahar bo'yicha bir marta yuklanadi (yengil).
//  • Kataklar (binolar, parklar, suv, daraxtlar) mashina atrofida yuklanadi:
//      DATA_R ichida — fayl o'qiladi, binolar to'qnashuvga qo'shiladi;
//      BUILD_R ichida — "qatlamlar" (shahar, devorlar, daraxtlar, jihozlar...) o'z meshlarini quradi;
//      uzoqlashsa — meshlar o'chiriladi (xotira bo'shaydi), undan ham uzoqlashsa ma'lumot ham.
//  Shahar qancha katta bo'lmasin, bir vaqtda faqat ~15–20 katak quriladi — tezlik bir xil qoladi.
const BASE = import.meta.env.BASE_URL + 'world/';
const BUILD_R = 780, DATA_R = BUILD_R + TILE * 1.5, KEEP = 160;
const BUDGET_MS = 10; // bir kadrda katak qurishga ketadigan eng ko'p vaqt

const getJSON = async (f) => {
  const r = await fetch(BASE + f);
  // Vite topilmagan fayl o'rniga index.html qaytaradi — buni ham xato deb hisoblaymiz
  if (!r.ok || /html/.test(r.headers.get('content-type') || '')) throw new Error(`${f} topilmadi — 'node tools/fetch-osm.mjs' va 'node tools/build-world.mjs' ni ishga tushiring`);
  return r.json();
};
const unflat = (a) => { const out = []; for (let i = 0; i < a.length; i += 2) out.push([a[i] / 10, a[i + 1] / 10]); return out; };

export async function createWorld(scene, onStatus) {
  const [meta, rj, pj] = await Promise.all([getJSON('meta.json'), getJSON('roads.json'), getJSON('places.json')]);

  // ---------- Yo'llar (butun shahar) ----------
  const roadLines = rj.roads.map(([type, name, oneway, maxspeed, flat]) => {
    const [w, sw] = ROAD[type];
    const pts = unflat(flat);
    const cum = [0];
    for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (const [x, z] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    return { pts, cum, bbox: [x0, z0, x1, z1], w, major: w >= 10, sw, oneway: !!oneway, type, name, limit: maxspeed || LIMIT[type] || 40 };
  });
  const signals = unflat(rj.signals), busStops = unflat(rj.bus);
  const places = pj.map(([name, kind, x, z]) => ({ name, kind, p: [x / 10, z / 10] }));
  const { onRoad, nearestRoad } = makeRoadIndex(roadLines);

  // Yo'l bo'laklari kataklar bo'yicha (bo'lak o'rtasi qaysi katakda bo'lsa) — yo'l meshlari katak bilan quriladi
  const segsByTile = new Map();
  roadLines.forEach((r) => {
    for (let i = 0; i < r.pts.length - 1; i++) {
      const mx = (r.pts[i][0] + r.pts[i + 1][0]) / 2, mz = (r.pts[i][1] + r.pts[i + 1][1]) / 2;
      const k = tileKey(Math.floor(mx / TILE), Math.floor(mz / TILE));
      if (!segsByTile.has(k)) segsByTile.set(k, []);
      segsByTile.get(k).push([r, i]);
    }
  });
  onStatus?.(`${roadLines.length} ko'cha, ${Object.values(meta.tiles).reduce((a, b) => a + b, 0)} bino`);

  // ---------- To'qnashuv (dinamik: katak yuklanganda qo'shiladi, o'chirilganda olib tashlanadi) ----------
  const CELL = 50, cgrid = new Map();
  const ownerCells = new Map(); // egasi (katak kaliti) → qaysi setka kataklariga yozilgan
  function addColliders(owner, polys) {
    const cells = ownerCells.get(owner) || new Set();
    for (const poly of polys) {
      let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
      for (const [x, z] of poly) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
      const item = { poly, owner, x0, x1, z0, z1 };
      for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++)
        for (let j = Math.floor(z0 / CELL); j <= Math.floor(z1 / CELL); j++) {
          const k = i + ',' + j;
          if (!cgrid.has(k)) cgrid.set(k, []);
          cgrid.get(k).push(item);
          cells.add(k);
        }
    }
    ownerCells.set(owner, cells);
  }
  function removeColliders(owner) {
    for (const k of ownerCells.get(owner) || []) {
      const a = cgrid.get(k).filter((it) => it.owner !== owner);
      if (a.length) cgrid.set(k, a); else cgrid.delete(k);
    }
    ownerCells.delete(owner);
  }
  const inside = (x, z, p) => {
    let c = false;
    for (let i = 0, j = p.length - 1; i < p.length; j = i++)
      if ((p[i][1] > z) !== (p[j][1] > z) && x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) c = !c;
    return c;
  };
  const collide = (x, z) => {
    for (const it of cgrid.get(Math.floor(x / CELL) + ',' + Math.floor(z / CELL)) || [])
      if (x >= it.x0 && x <= it.x1 && z >= it.z0 && z <= it.z1 && inside(x, z, it.poly)) return true;
    return false;
  };
  addColliders('landmarks', LANDMARKS.map((l) => l.poly));

  // Yuklangan kataklardagi parklar (devor va daraxt joylash uchun)
  const greensNear = (x, z) => {
    const t = tiles.get(tileKey(Math.floor(x / TILE), Math.floor(z / TILE)));
    return t?.data ? t.data.greens.some((g) => x > g.x0 && x < g.x1 && z > g.z0 && z < g.z1 && inside(x, z, g.pts)) : false;
  };

  // ---------- Kataklar ----------
  const tiles = new Map();
  const layers = []; // { name, build(tile) → handle, dispose(handle) }
  const tileDist = (t, x, z) => {
    const cx = Math.max(t.i * TILE, Math.min(x, (t.i + 1) * TILE)), cz = Math.max(t.j * TILE, Math.min(z, (t.j + 1) * TILE));
    return Math.hypot(cx - x, cz - z);
  };
  function getTile(i, j) {
    const key = tileKey(i, j);
    if (!tiles.has(key)) tiles.set(key, { key, i, j, data: null, loading: null, built: false, handles: [] });
    return tiles.get(key);
  }
  function loadData(t) {
    if (t.data || t.loading) return t.loading;
    const has = meta.tiles[t.key] !== undefined;
    t.loading = (has ? getJSON(`tiles/${t.key}.json`) : Promise.resolve({ b: [], g: [], w: [], wl: [], t: [] })).then((d) => {
      const buildings = [];
      for (const [id, type, lv, h, shop, flat, amenity = '', roofColour = ''] of d.b) {
        const pts = unflat(flat);
        if (coveredByLandmark(pts)) continue; // o'rnida tarixiy bino modeli turadi
        buildings.push({ id, type, lv, h, shop: !!shop, pts, amenity, roofColour });
      }
      const box = (pts) => {
        let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
        for (const [x, z] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
        return { pts, x0, x1, z0, z1 };
      };
      t.data = {
        buildings,
        greens: d.g.map((f) => box(unflat(f))),
        waters: d.w.map(unflat),
        waterLines: d.wl.map(([w, f]) => ({ w, pts: unflat(f) })),
        trees: unflat(d.t),
        segs: segsByTile.get(t.key) || [],
      };
      addColliders(t.key, buildings.map((b) => b.pts));
      t.loading = null;
    }).catch((e) => {
      // Fayl o'qilmadi (tarmoq, yoki kataklar shu payt qayta qurilayotgan bo'lsa) — yo'llar baribir chiziladi,
      // binolar esa birozdan keyin qayta so'raladi
      console.warn('Katak', t.key, e);
      t.loading = null;
      t.retry = performance.now() + 4000;
      t.data = { buildings: [], greens: [], waters: [], waterLines: [], trees: [], segs: segsByTile.get(t.key) || [] };
    });
    return t.loading;
  }
  // qurish uchun o'zi va 8 ta qo'shnisining ma'lumoti kerak (devor/daraxt chegarada to'g'ri tekshirilsin)
  const ready = (t) => {
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (!tiles.get(tileKey(t.i + a, t.j + b))?.data) return false;
    return true;
  };
  function build(t) {
    for (const l of layers) {
      try { t.handles.push([l, l.build(t)]); } catch (e) { console.warn('Qatlam', l.name, t.key, e); }
    }
    t.built = true;
  }
  function unbuild(t) {
    for (const [l, h] of t.handles) if (h) l.dispose(h);
    t.handles = [];
    t.built = false;
    removeColliders(t.key + ':build');
  }

  let lastX = Infinity, lastZ = Infinity;
  function update(x, z, budget = BUDGET_MS) {
    // o'qilmay qolgan kataklarni qayta so'rash
    const now = performance.now();
    for (const t of tiles.values()) if (t.retry && now > t.retry) { if (t.built) unbuild(t); removeColliders(t.key); tiles.delete(t.key); lastX = Infinity; }
    const moved = Math.hypot(x - lastX, z - lastZ) > 20;
    if (moved) {
      lastX = x; lastZ = z;
      const n = Math.ceil(DATA_R / TILE), ci = Math.floor(x / TILE), cj = Math.floor(z / TILE);
      for (let i = ci - n; i <= ci + n; i++) for (let j = cj - n; j <= cj + n; j++) {
        const t = getTile(i, j);
        if (tileDist(t, x, z) < DATA_R) loadData(t);
      }
      for (const t of tiles.values()) {
        const d = tileDist(t, x, z);
        if (t.built && d > BUILD_R + KEEP) unbuild(t);
        if (t.data && !t.built && d > DATA_R + KEEP) { removeColliders(t.key); tiles.delete(t.key); }
      }
    }
    // eng yaqin qurilmagan kataklar — vaqt chegarasi ichida
    const t0 = performance.now();
    const todo = [...tiles.values()].filter((t) => !t.built && t.data && tileDist(t, x, z) < BUILD_R).sort((a, b) => tileDist(a, x, z) - tileDist(b, x, z));
    for (const t of todo) {
      if (!ready(t)) continue;
      build(t);
      if (performance.now() - t0 > budget) break;
    }
    ground.position.set(Math.round(x / 50) * 50, 0, Math.round(z / 50) * 50);
  }
  // Boshlang'ich joy atrofidagi kataklar to'liq qurilguncha kutish (yuklash ekrani uchun)
  async function prepare(x, z) {
    lastX = Infinity;
    update(x, z, 0);
    for (let k = 0; k < 400; k++) {
      await Promise.all([...tiles.values()].map((t) => t.loading).filter(Boolean));
      update(x, z, 1e9);
      const left = [...tiles.values()].filter((t) => !t.built && tileDist(t, x, z) < BUILD_R).length;
      onStatus?.(`Shahar qurilmoqda… ${left ? left + ' katak qoldi' : ''}`);
      if (!left) return;
      await new Promise((r) => setTimeout(r, 0));
    }
  }

  // Yer (mashina bilan birga siljiydi — shahar qancha katta bo'lmasin)
  const gtex = TX.grass();
  gtex.repeat.set(250, 250); // 10 m da bir takrorlanadi — 50 m qadam bilan siljisa naqsh joyida qoladi
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(2500, 2500), new THREE.MeshStandardMaterial({ map: gtex, color: 0xc8c0a0 }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  // Boshlang'ich joy: Kurant (dunyo boshi) atrofidagi katta yo'l, yo'l bo'ylab
  let start = { x: 0, z: 0, heading: 0 }, best = Infinity;
  for (const r of roadLines) {
    if (!r.major) continue;
    for (let i = 0; i < r.pts.length - 1; i++) {
      const [x, z] = r.pts[i], d = Math.abs(Math.hypot(x, z) - 80);
      if (d < best) { best = d; const [x1, z1] = r.pts[i + 1]; start = { x, z, heading: Math.atan2(-(x1 - x), -(z1 - z)) }; }
    }
  }
  // kurantga qarab tursin
  { const dx = 0 - start.x, dz = 0 - start.z, fh = Math.atan2(-dx, -dz); if (Math.cos(fh - start.heading) < 0) start.heading += Math.PI; }

  return {
    meta, roadLines, signals, busStops, places, onRoad, nearestRoad, collide, greensNear, start, tiles,
    addColliders, removeColliders,
    addLayer(l) { layers.push(l); for (const t of tiles.values()) if (t.built) t.handles.push([l, l.build(t)]); },
    update, prepare,
    inTile: (t, x, z) => x >= t.i * TILE && x < (t.i + 1) * TILE && z >= t.j * TILE && z < (t.j + 1) * TILE,
  };
}

// Yo'llar indeksi: (x,z) nuqta biror yo'lning o'qidan (yarim kenglik + extra) masofadan yaqinmi.
// skip — shu yo'lning o'zini hisobga olmaslik (chiroq ustuni o'z yo'li chetida turadi).
export function makeRoadIndex(roadLines) {
  const cell = 25, grid = new Map();
  for (const r of roadLines)
    for (let i = 0; i < r.pts.length - 1; i++) {
      const [ax, az] = r.pts[i], [bx, bz] = r.pts[i + 1];
      const seg = { ax, az, bx, bz, hw: r.w / 2, r };
      const pad = r.w / 2 + 4;
      for (let gx = Math.floor((Math.min(ax, bx) - pad) / cell); gx <= Math.floor((Math.max(ax, bx) + pad) / cell); gx++)
        for (let gz = Math.floor((Math.min(az, bz) - pad) / cell); gz <= Math.floor((Math.max(az, bz) + pad) / cell); gz++) {
          const k = gx + ',' + gz;
          if (!grid.has(k)) grid.set(k, []);
          grid.get(k).push(seg);
        }
    }
  const dist = (g, x, z) => {
    const vx = g.bx - g.ax, vz = g.bz - g.az, L = vx * vx + vz * vz || 1;
    const t = Math.max(0, Math.min(1, ((x - g.ax) * vx + (z - g.az) * vz) / L));
    return Math.hypot(x - (g.ax + vx * t), z - (g.az + vz * t));
  };
  return {
    onRoad(x, z, extra = 0, skip = null) {
      for (const g of grid.get(Math.floor(x / cell) + ',' + Math.floor(z / cell)) || []) {
        if (g.r === skip) continue;
        if (dist(g, x, z) < g.hw + extra) return true;
      }
      return false;
    },
    // eng yaqin yo'l (yo'l chetidan hisoblaganda), topilmasa null
    nearestRoad(x, z) {
      let best = null, bd = Infinity;
      for (const g of grid.get(Math.floor(x / cell) + ',' + Math.floor(z / cell)) || []) {
        const d = dist(g, x, z) - g.hw;
        if (d < bd) { bd = d; best = g.r; }
      }
      return best;
    },
  };
}

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import * as TX from './textures.js';
import { TILE, tileKey } from './geo.js';
import { buildStreetWalls } from './streetWalls.js';

// Shahar qatlami: har bir katak (geo.js TILE) uchun yo'llar, binolar, parklar, suv va ko'cha devorlari meshlari.
// Ma'lumot world.js dan keladi (kataklar mashina atrofida yuklanadi/o'chiriladi).

// Asfalt sathi (m). Mashina ham shu balandlikda turadi (car.js).
export const ROAD_Y = 0.03;

// Chiziqdan lenta: uv.x = yo'l bo'ylab metr / uScale, uv.y = 0..1
function ribbon(pts, w, y, uScale = 1) {
  const pos = [], uv = [], idx = [];
  let len = 0;
  for (let i = 0; i < pts.length; i++) {
    if (i) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
    const nx = (-dz / l) * w / 2, nz = (dx / l) * w / 2;
    pos.push(pts[i][0] + nx, y, pts[i][1] + nz, pts[i][0] - nx, y, pts[i][1] - nz);
    uv.push(len / uScale, 0, len / uScale, 1);
    if (i) { const k = i * 2; idx.push(k - 2, k, k - 1, k - 1, k, k + 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g.toNonIndexed();
}

// Tekis ko'pburchak (park, suv, tom). uv = dunyo koordinatasi / uvScale
function flat(pts, y, uvScale = 1) {
  const shape = new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z)));
  const g = new THREE.ShapeGeometry(shape);
  g.rotateX(-Math.PI / 2);
  g.translate(0, y, 0);
  const p = g.attributes.position, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) { uv[i * 2] = p.getX(i) / uvScale; uv[i * 2 + 1] = p.getZ(i) / uvScale; }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g.index ? g.toNonIndexed() : g;
}

// Bino devorlari: uv.x = devor bo'ylab / 3 m, uv.y = balandlik / 3.2 m (qavat)
function walls(pts, h, color, y0 = 0) {
  const pos = [], uv = [], col = [];
  const c = new THREE.Color(color);
  let u = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, z0] = pts[i], [x1, z1] = pts[i + 1];
    const l = Math.hypot(x1 - x0, z1 - z0);
    if (l < 0.01) continue;
    const u0 = u / 3, u1 = (u + l) / 3, va = y0 / 3.2, v = h / 3.2;
    pos.push(x0, y0, z0, x1, y0, z1, x1, h, z1, x0, y0, z0, x1, h, z1, x0, h, z0);
    uv.push(u0, va, u1, va, u1, v, u0, va, u1, v, u0, v);
    for (let k = 0; k < 6; k++) col.push(c.r, c.g, c.b);
    u += l;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

// Ko'pburchakni tashqariga d metr suradi (poydevor tasmasi devordan biroz chiqib turishi uchun)
function offsetPoly(pts, d) {
  const n = pts.length - 1;
  let area = 0;
  for (let i = 0; i < n; i++) area += pts[i][0] * pts[i + 1][1] - pts[i + 1][0] * pts[i][1];
  const sgn = area > 0 ? -1 : 1;
  const nrm = [];
  for (let i = 0; i < n; i++) {
    const [x0, z0] = pts[i], [x1, z1] = pts[i + 1], l = Math.hypot(x1 - x0, z1 - z0) || 1;
    nrm.push([(sgn * (z1 - z0)) / l, (-sgn * (x1 - x0)) / l]);
  }
  const out = [];
  for (let i = 0; i < n; i++) {
    const a = nrm[(i - 1 + n) % n], b = nrm[i];
    out.push([pts[i][0] + ((a[0] + b[0]) / 2) * d, pts[i][1] + ((a[1] + b[1]) / 2) * d]);
  }
  out.push(out[0]);
  return out;
}

// To'rt nishabli (hip) tom. Bino deyarli to'rtburchak bo'lsa (eng kichik o'ralgan to'rtburchakni 80%+ to'ldirsa) —
// shu to'rtburchak ustiga tom, aks holda null (tekis tom qoladi).
function hipRoof(pts, h, color) {
  const n = pts.length - 1;
  let area = 0;
  for (let i = 0; i < n; i++) area += pts[i][0] * pts[i + 1][1] - pts[i + 1][0] * pts[i][1];
  area = Math.abs(area) / 2;
  let best = null;
  for (let i = 0; i < n; i++) {
    const [x0, z0] = pts[i], [x1, z1] = pts[i + 1], l = Math.hypot(x1 - x0, z1 - z0);
    if (l < 0.5) continue;
    const ux = (x1 - x0) / l, uz = (z1 - z0) / l;
    let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
    for (const [x, z] of pts) { const a = x * ux + z * uz, b = -x * uz + z * ux; a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b); }
    const ar = (a1 - a0) * (b1 - b0);
    if (!best || ar < best.ar) best = { ar, ux, uz, a0, a1, b0, b1 };
  }
  if (!best || area / best.ar < 0.8 || best.ar > 900) return null;
  let { ux, uz, a0, a1, b0, b1 } = best;
  const e = 0.35; a0 -= e; a1 += e; b0 -= e; b1 += e;
  // uzun tomon a bo'yicha bo'lsin
  let L = a1 - a0, W = b1 - b0;
  const P = (a, b) => [a * ux - b * uz, a * uz + b * ux]; // (a,b) → (x,z)
  let corners, ridge;
  const rise = Math.min(2.2, (Math.min(L, W) / 2) * 0.42), y = h - 0.05;
  if (L >= W) {
    const bm = (b0 + b1) / 2, r = W / 2;
    corners = [P(a0, b0), P(a1, b0), P(a1, b1), P(a0, b1)];
    ridge = [P(a0 + r, bm), P(a1 - r, bm)];
  } else {
    const am = (a0 + a1) / 2, r = L / 2;
    corners = [P(a0, b0), P(a1, b0), P(a1, b1), P(a0, b1)];
    ridge = [P(am, b0 + r), P(am, b1 - r)];
  }
  const c = new THREE.Color(color);
  const pos = [], uv = [], col = [];
  const V = (p, yy) => [p[0], yy, p[1]];
  // har bir yuza: eves chizig'i bo'yicha u, nishab bo'yicha v
  const face = (tri) => {
    const [A, B] = tri; // birinchi ikkitasi — eves
    const ex = B[0] - A[0], ez = B[2] - A[2], el = Math.hypot(ex, ez) || 1;
    for (const p of tri) {
      const du = ((p[0] - A[0]) * ex + (p[2] - A[2]) * ez) / el;
      const dv = Math.hypot(p[0] - (A[0] + (ex * du) / el), p[2] - (A[2] + (ez * du) / el)) + (p[1] - y);
      pos.push(...p); uv.push(du / 2, dv / 2); col.push(c.r, c.g, c.b);
    }
  };
  const [c0, c1, c2, c3] = corners.map((p) => V(p, y));
  const [r0, r1] = ridge.map((p) => V(p, y + rise));
  if (L >= W) {
    face([c0, c1, r1]); face([c0, r1, r0]);          // uzun yon (b0)
    face([c2, c3, r0]); face([c2, r0, r1]);          // uzun yon (b1)
    face([c1, c2, r1]); face([c3, c0, r0]);          // uchburchak uchlari
  } else {
    face([c1, c2, r1]); face([c1, r1, r0]);
    face([c3, c0, r0]); face([c3, r0, r1]);
    face([c0, c1, r0]); face([c2, c3, r1]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}


// Yo'l lentasining bir qismi (i0..i1 nuqtalar): normal va uv butun chiziq bo'yicha — katak chegarasida chok bo'lmaydi
function ribbonRange(r, i0, i1, w, y, uScale) {
  const pts = r.pts, pos = [], uv = [], idx = [];
  for (let i = i0; i <= i1; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
    const nx = (-dz / l) * w / 2, nz = (dx / l) * w / 2;
    pos.push(pts[i][0] + nx, y, pts[i][1] + nz, pts[i][0] - nx, y, pts[i][1] - nz);
    const u = r.cum[i] / uScale;
    uv.push(u, 0, u, 1);
    if (i > i0) { const k = (i - i0) * 2; idx.push(k - 2, k, k - 1, k - 1, k, k + 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g.toNonIndexed();
}

let MAT = null;
function materials() {
  if (MAT) return MAT;
  const mat = (opts) => new THREE.MeshStandardMaterial({ roughness: 0.9, side: THREE.DoubleSide, polygonOffset: true, ...opts });
  const wallMat = (map) => new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: 0.88, side: THREE.DoubleSide });
  MAT = {
    green: mat({ map: TX.grass(), color: 0xaacc88, polygonOffsetFactor: -1 }),
    water: mat({ map: TX.water(), roughness: 0.15, metalness: 0.3, polygonOffsetFactor: -1 }),
    sidewalk: mat({ map: TX.sidewalk(), polygonOffsetFactor: -2 }),
    asphalt: mat({ map: TX.asphalt(), polygonOffsetFactor: -4 }),
    dash: mat({ map: TX.dashLine(), transparent: true, alphaTest: 0.5, polygonOffsetFactor: -6 }),
    brick: wallMat(TX.houseBrick()), plaster: wallMat(TX.housePlaster()), panel: wallMat(TX.panel()), shop: wallMat(TX.shop()), plinth: wallMat(TX.plinth()),
    aptBrick: wallMat(TX.aptBrick()), tower: wallMat(TX.tower()), public: wallMat(TX.publicFacade()), industrial: wallMat(TX.industrial()),
    greenhouse: new THREE.MeshStandardMaterial({ map: TX.greenhouse(), vertexColors: true, roughness: 0.35, side: THREE.DoubleSide }),
    metalFlat: new THREE.MeshStandardMaterial({ map: TX.roofMetal(), color: 0xb8bcc0, roughness: 0.6, metalness: 0.3, side: THREE.DoubleSide }),
    hip: new THREE.MeshStandardMaterial({ map: TX.roofMetal(), vertexColors: true, roughness: 0.55, metalness: 0.35, side: THREE.DoubleSide }),
    roof: new THREE.MeshStandardMaterial({ map: TX.roof(), roughness: 0.95, side: THREE.DoubleSide }),
    yard: new THREE.MeshStandardMaterial({ map: TX.yardWall(), vertexColors: true, roughness: 0.9, side: THREE.DoubleSide }),
    gate: new THREE.MeshStandardMaterial({ map: TX.gate(), vertexColors: true, roughness: 0.5, metalness: 0.4, side: THREE.DoubleSide }),
  };
  return MAT;
}

const HOUSE_COL = [0xf6e6c4, 0xeedab2, 0xf8f0e2, 0xe9d0a4, 0xf3e0bc, 0xdfc79c, 0xf1e9dc];
const APT_COL = [0xf5f3ec, 0xe9e4d6, 0xdfe7ea, 0xf0e4d0];
const APT_BRICK_COL = [0xffffff, 0xd9967a, 0xc98a6a, 0xeed9b8]; // sariq, qizil, jigarrang, och g'isht
const TOWER_COL = [0xf4f1ea, 0xe8dcc6, 0xdde6ea, 0xefe0cf, 0xe2e2dc];
const PUBLIC_COL = { school: 0xf3e2b0, kindergarten: 0xf6d6b0, hospital: 0xffffff, clinic: 0xffffff, university: 0xeadcc4, college: 0xeee0bc, mosque: 0xf4ecdc };
const IND_COL = [0xdedede, 0xc9d4dc, 0xe4ddcc, 0xbfcab6, 0xd6d0c4];
const ROOF_COL = [0xa0402c, 0x7c8186, 0x9a9da0, 0x4f6f5a, 0x8a5a3c, 0xb04a32, 0x6f7f8f];
const NAMED = { red: 0xa63a28, green: 0x4f7a55, blue: 0x4a6a8f, grey: 0x8a8d90, gray: 0x8a8d90, brown: 0x7a4f34, white: 0xe8e8e4 };

// Bino turi → ko'rinish sinfi va odatiy qavat soni (OSM'da qavat yozilmagan bo'lsa)
const PUBLIC = { school: 3, kindergarten: 2, college: 3, university: 4, hospital: 3, clinic: 2, dormitory: 5, office: 3, public: 2, civic: 2, government: 3, mosque: 1, hotel: 4, train_station: 2, sports_hall: 2 };
const INDUSTRIAL = new Set(['industrial', 'warehouse', 'garages', 'garage', 'service', 'hangar', 'manufacture', 'construction', 'shed', 'farm_auxiliary', 'storage_tank']);
const SHOP = new Set(['retail', 'commercial', 'kiosk', 'supermarket']);
function classify(b) {
  const t = b.type, a = b.amenity;
  if (t === 'greenhouse') return 'greenhouse';
  if (t === 'roof' || t === 'carport') return 'canopy';
  if (INDUSTRIAL.has(t)) return 'industrial';
  if (t in PUBLIC || a in PUBLIC) return t === 'dormitory' ? 'apt' : 'public';
  const lv = b.lv || (t === 'apartments' ? 4 : 1);
  if (lv >= 6) return 'tower';
  if (lv >= 3 || t === 'apartments') return 'apt';
  if (b.shop || SHOP.has(t)) return 'shop';
  return 'house';
}

// Bitta bino geometriyasi (bo'laklari materiallar bo'yicha W ga qo'shiladi)
function addBuilding(b, W) {
  const { id, pts } = b;
  const cls = classify(b);
  const pick = (arr) => arr[id % arr.length];
  const tc = NAMED[b.roofColour] ?? (b.roofColour?.startsWith('#') ? new THREE.Color(b.roofColour).getHex() : null);
  const flatRoof = (h, mat = 'roof') => W[mat].push(flat(pts.slice(0, -1), h, 4));
  const parapet = (h) => W.plinth.push(walls(pts, h + 0.6, 0xffffff, h));
  const plinth = () => W.plinth.push(walls(offsetPoly(pts, 0.05), 0.55, 0xffffff));
  // Yuqori qavatlar (do'kon bo'lsa — birinchi qavati vitrina)
  const upper = (h, mat, color) => {
    if (b.shop) { W.shop.push(walls(pts, 3.6, 0xffffff)); W[mat].push(walls(pts, h, color, 3.6)); }
    else W[mat].push(walls(pts, h, color));
  };
  switch (cls) {
    case 'house': {
      const lv = b.lv || 1 + (id % 2), h = b.h || lv * 3.2 + 0.4;
      W[id % 3 === 0 ? 'plaster' : 'brick'].push(walls(pts, h, pick(HOUSE_COL)));
      plinth();
      const hr = lv <= 2 ? hipRoof(pts, h, tc ?? pick(ROOF_COL)) : null;
      if (hr) W.hip.push(hr);
      flatRoof(h);
      break;
    }
    case 'shop': {
      const lv = b.lv || 1, h = b.h || lv * 3.6 + 0.4;
      W.shop.push(walls(pts, Math.min(h, 3.6), 0xffffff));
      if (h > 3.6) W.plaster.push(walls(pts, h, pick(HOUSE_COL), 3.6));
      plinth(); parapet(h); flatRoof(h);
      break;
    }
    case 'apt': {
      const lv = b.lv || 4, h = b.h || lv * 3.0 + 0.6;
      // panel yoki g'ishtli — bino raqamiga qarab (har safar bir xil)
      if ((id >> 2) % 5 < 2) upper(h, 'aptBrick', pick(APT_BRICK_COL)); else upper(h, 'panel', pick(APT_COL));
      plinth(); parapet(h); flatRoof(h);
      break;
    }
    case 'tower': {
      const h = b.h || b.lv * 3.0 + 0.8;
      upper(h, 'tower', pick(TOWER_COL));
      plinth(); parapet(h); flatRoof(h);
      break;
    }
    case 'public': {
      const k = b.type in PUBLIC ? b.type : b.amenity;
      const lv = b.lv || PUBLIC[k] || 2, h = b.h || lv * 3.6 + 0.6;
      W.public.push(walls(pts, h, PUBLIC_COL[k] ?? pick(HOUSE_COL)));
      plinth(); parapet(h); flatRoof(h);
      break;
    }
    case 'industrial': {
      const garage = b.type === 'garages' || b.type === 'garage';
      const h = b.h || (garage ? 2.8 : Math.max((b.lv || 1) * 4.5, 5.5) + (id % 3));
      W.industrial.push(walls(pts, h, pick(IND_COL)));
      flatRoof(h, 'metalFlat');
      break;
    }
    case 'greenhouse': {
      const h = 2.2;
      W.greenhouse.push(walls(pts, h, 0xffffff));
      const hr = hipRoof(pts, h, 0xffffff);
      if (hr) W.greenhouseRoof.push(hr); else flatRoof(h);
      break;
    }
    case 'canopy': {
      // ayvon/shiypon: devorsiz, faqat tom va uning qirrasi
      const h = b.h || 3;
      W.plinth.push(walls(pts, h, 0xffffff, h - 0.25));
      flatRoof(h, 'metalFlat');
      break;
    }
  }
}

const disposeGroup = (scene, g) => {
  scene.remove(g);
  g.traverse((o) => o.geometry?.dispose());
};

// Shahar qatlami: yo'llar, binolar, parklar, suv
export function createCityLayer(scene) {
  const M = materials();
  return {
    name: 'shahar',
    build(t) {
      const d = t.data;
      const sidewalks = [], asphalt = [], dashes = [], greens = [], waters = [];
      const W = { brick: [], plaster: [], panel: [], shop: [], plinth: [], aptBrick: [], tower: [], public: [], industrial: [], greenhouse: [], greenhouseRoof: [], hip: [], roof: [], metalFlat: [] };
      // Yo'llar: shu katakdagi bo'laklar, har yo'l bo'yicha ketma-ket bo'laklar bitta lenta
      const byRoad = new Map();
      for (const [r, i] of d.segs) { if (!byRoad.has(r)) byRoad.set(r, []); byRoad.get(r).push(i); }
      for (const [r, ids] of byRoad) {
        ids.sort((a, b) => a - b);
        let s = 0;
        for (let k = 1; k <= ids.length; k++) {
          if (k < ids.length && ids[k] === ids[k - 1] + 1) continue;
          const i0 = ids[s], i1 = ids[k - 1] + 1;
          const y = ROAD_Y + r.w / 4000; // keng yo'l ustda — chorrahada tor yo'l bilan to'qnashmasin
          if (r.sw) sidewalks.push(ribbonRange(r, i0, i1, r.w + 6, ROAD_Y - 0.01, 2));
          asphalt.push(ribbonRange(r, i0, i1, r.w, y, 6));
          if (r.w >= 10) dashes.push(ribbonRange(r, i0, i1, 0.18, y + 0.004, 6));
          s = k;
        }
      }
      // Binolar: turi (hovli uy, do'kon, ko'p qavatli, baland uy, jamoat binosi, sanoat, issiqxona, shiypon) bo'yicha
      for (const b of d.buildings) addBuilding(b, W);
      for (const g of d.greens) greens.push(flat(g.pts.slice(0, -1), 0.02, 8));
      for (const w of d.waters) waters.push(flat(w.slice(0, -1), 0.03, 10));
      for (const w of d.waterLines) waters.push(ribbon(w.pts, w.w, 0.03, 10));

      const group = new THREE.Group();
      const add = (geos, m, shadow) => {
        if (!geos.length) return;
        const mesh = new THREE.Mesh(mergeGeometries(geos), m);
        geos.forEach((g) => g.dispose());
        mesh.receiveShadow = true;
        mesh.castShadow = !!shadow;
        mesh.matrixAutoUpdate = false;
        group.add(mesh);
      };
      add(greens, M.green); add(waters, M.water); add(sidewalks, M.sidewalk); add(asphalt, M.asphalt); add(dashes, M.dash);
      for (const k of ['brick', 'plaster', 'panel', 'shop', 'plinth', 'aptBrick', 'tower', 'public', 'industrial', 'greenhouse', 'hip', 'roof', 'metalFlat']) add(W[k], M[k], 1);
      add(W.greenhouseRoof, M.greenhouse, 1);
      group.matrixAutoUpdate = false;
      scene.add(group);
      return group;
    },
    dispose(g) { disposeGroup(scene, g); },
  };
}

// Ko'cha bo'yidagi hovli devorlari va darvozalar — katak qurilganda (orqasida uy bormi — to'qnashuvdan tekshiriladi)
export function createWallLayer(scene, world) {
  const M = materials();
  return {
    name: 'devorlar',
    build(t) {
      const roads = [...new Set(t.data.segs.map(([r]) => r))];
      if (!roads.length) return null;
      const sw = buildStreetWalls(roads, world.collide, world.onRoad, world.greensNear, (x, z) => world.inTile(t, x, z));
      if (!sw.colliders.length) return null;
      world.addColliders(t.key + ':build', sw.colliders);
      const group = new THREE.Group();
      for (const [g, m] of [[sw.walls, M.yard], [sw.gates, M.gate]]) {
        const mesh = new THREE.Mesh(g, m);
        mesh.castShadow = mesh.receiveShadow = true;
        mesh.matrixAutoUpdate = false;
        group.add(mesh);
      }
      group.matrixAutoUpdate = false;
      scene.add(group);
      return group;
    },
    dispose(g) { disposeGroup(scene, g); },
  };
}

// Ro'yxatni kataklarga bo'lish
export function bucket(list, xz = (it) => it) {
  const m = new Map();
  for (const it of list) {
    const [x, z] = xz(it);
    const k = tileKey(Math.floor(x / TILE), Math.floor(z / TILE));
    if (!m.has(k)) m.set(k, []);
    m.get(k).push(it);
  }
  return m;
}

// Ko'cha bo'yi nomzodlari (butun shahar, bir marta): daraxt, buta, chiroq ustuni.
// Bino ichiga tushmasligi katak qurilganda tekshiriladi (binolar faqat yuklangan kataklarda ma'lum).
export function roadsideCandidates(roadLines, onRoad) {
  const trees = [], lamps = [], bushes = [];
  let lampStep = 0;
  let seed = 1;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  // Daraxt trotuar orqasida (maysada), buta undan ham narida.
  for (const r of roadLines) {
    const tOff = r.w / 2 + 4.5, bOff = r.w / 2 + 6.5;
    let s = rnd() * 10;
    for (let i = 0; i < r.pts.length - 1; i++) {
      const [x0, z0] = r.pts[i], [x1, z1] = r.pts[i + 1];
      const l = Math.hypot(x1 - x0, z1 - z0);
      if (l < 1) { s -= l; continue; }
      const dx = (x1 - x0) / l, dz = (z1 - z0) / l, nx = -dz, nz = dx;
      for (; s < l; s += 11) {
        for (const side of [-1, 1]) {
          const px = x0 + dx * s, pz = z0 + dz * s;
          const x = px + nx * tOff * side, z = pz + nz * tOff * side;
          if (r.w >= 6 && rnd() < 0.55 && !onRoad(x, z, 3.5)) trees.push([x, z, 0.8 + rnd() * 0.5]);
          const bx = px + nx * bOff * side, bz = pz + nz * bOff * side;
          if (r.w >= 7 && rnd() < 0.35 && !onRoad(bx, bz, 3.5)) bushes.push([bx, bz, 0.7 + rnd() * 0.6]);
        }
        lampStep++;
        if (r.major && lampStep % 3 === 0) {
          const x = x0 + dx * s + nx * (r.w / 2 + 0.6), z = z0 + dz * s + nz * (r.w / 2 + 0.6);
          if (!onRoad(x, z, 0, r)) lamps.push([x, z, Math.atan2(nx, nz)]);
        }
      }
      s -= l;
    }
  }
  return { trees, bushes, lamps };
}

// Chiroq ustunlari — katak bo'yicha InstancedMesh
export function createLampLayer(scene, lampsByTile, collide) {
  const poleGeo = mergeGeometries([
    new THREE.CylinderGeometry(0.08, 0.12, 8, 6).translate(0, 4, 0),
    new THREE.BoxGeometry(0.1, 0.1, 1.6).translate(0, 7.9, -0.8),
  ]);
  const headGeo = new THREE.BoxGeometry(0.35, 0.12, 0.6).translate(0, 7.8, -1.5);
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x6b6f75, metalness: 0.6, roughness: 0.4 });
  const headMat = new THREE.MeshStandardMaterial({ color: 0xfff3c4, emissive: 0xffd27a, emissiveIntensity: 0.4 });
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1), v = new THREE.Vector3();
  return {
    name: 'chiroqlar',
    build(t) {
      const list = (lampsByTile.get(t.key) || []).filter(([x, z]) => !collide(x, z));
      if (!list.length) return null;
      const g = new THREE.Group();
      for (const [geo, mat] of [[poleGeo, poleMat], [headGeo, headMat]]) {
        const im = new THREE.InstancedMesh(geo, mat, list.length);
        list.forEach(([x, z, a], i) => im.setMatrixAt(i, m4.compose(v.set(x, 0, z), q.setFromAxisAngle(up, a), one)));
        im.castShadow = im.receiveShadow = true;
        im.computeBoundingSphere();
        g.add(im);
      }
      scene.add(g);
      return g;
    },
    dispose(g) { scene.remove(g); g.traverse((o) => o.isInstancedMesh && o.dispose()); },
  };
}

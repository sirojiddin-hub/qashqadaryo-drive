import * as THREE from 'three';
import { loadCar } from './carModel.js';
import { obbOverlap } from './traffic.js';

// Yo'l chetida turgan mashinalar. Shahar bo'ylab minglab "joy" (slot) hisoblanadi, lekin ekranda faqat
// o'yinchiga eng yaqin POOL tasi turadi — mashina yurgan sari ular yangi joylarga ko'chiriladi.
const MODELS = ['nexia2', 'cobalt', 'spark', 'gentra', 'matiz', 'damas', 'malibu2016', 'damas2'];
const TYPES = new Set(['residential', 'unclassified', 'tertiary', 'secondary', 'living_street']);
const POOL = 16, RANGE = 170;

// zarba yo'nalishi mashinaning mahalliy koordinatasida (kuzov ezilishi uchun): d = -n, lx = d·o'ng, lz = -d·old
const hitLocal = (p, nx, nz) => { const sh = Math.sin(p.heading), ch = Math.cos(p.heading); p.hitLocal = [-nx * ch + nz * sh, -nx * sh - nz * ch]; };
export async function createParked(scene, roadLines, onRoad, collide) {
  let seed = 23;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const slots = [];
  for (const r of roadLines) {
    if (!TYPES.has(r.type)) continue;
    const off = r.w / 2 + 0.3; // yo'l chetida, bir g'ildiragi bordyurda
    for (const side of [-1, 1]) {
      let s = 5 + rnd() * 30;
      for (let i = 0; i < r.pts.length - 1; i++) {
        const [x0, z0] = r.pts[i], [x1, z1] = r.pts[i + 1];
        const l = Math.hypot(x1 - x0, z1 - z0);
        if (l < 0.01) continue;
        const dx = (x1 - x0) / l, dz = (z1 - z0) / l, nx = -dz * side, nz = dx * side;
        for (; s < l; s += 9 + rnd() * 45) {
          if (s < 4 || s > l - 4) continue; // burilish joyiga yaqin emas
          const x = x0 + dx * s + nx * off, z = z0 + dz * s + nz * off;
          // chorrahadan uzoq, bino/devor ichida emas, oldi-orqasi ham bo'sh
          if (onRoad(x, z, 7, r)) continue;
          // o'ng tomonda harakat yo'nalishiga qarab, chap tomonda teskari
          const h = side > 0 ? Math.atan2(-dx, -dz) : Math.atan2(dx, dz);
          slots.push({ x, z, dx, dz, h: h + (rnd() - 0.5) * 0.06, v: null, ok: undefined });
        }
        s -= l;
      }
    }
  }

  const pool = [];
  for (let i = 0; i < POOL; i++) {
    const id = MODELS[i % MODELS.length];
    const near = await loadCar(id, 'lo').catch(() => null);
    if (!near) continue;
    const far = await loadCar(id, 'far').catch(() => null);
    const mesh = new THREE.Group();
    mesh.add(near);
    if (far) { far.visible = false; mesh.add(far); }
    mesh.visible = false;
    scene.add(mesh);
    const sz = new THREE.Box3().setFromObject(near).getSize(new THREE.Vector3());
    pool.push({ mesh, near, far, hw: sz.x / 2, hl: sz.z / 2, slot: null, touch: 0 });
  }

  // katak bo'yicha indeks — yaqin joylarni tez topish uchun
  const CELL = 100, grid = new Map();
  for (const s of slots) {
    const k = Math.floor(s.x / CELL) + ',' + Math.floor(s.z / CELL);
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k).push(s);
  }
  function nearest(px, pz) {
    const out = [];
    const gx = Math.floor(px / CELL), gz = Math.floor(pz / CELL), n = Math.ceil(RANGE / CELL);
    for (let i = gx - n; i <= gx + n; i++)
      for (let j = gz - n; j <= gz + n; j++)
        for (const s of grid.get(i + ',' + j) || []) {
          const d = Math.hypot(s.x - px, s.z - pz);
          if (d >= RANGE) continue;
          // bino/devor ichida emas, oldi-orqasi ham bo'sh (binolar katak yuklanganda ma'lum bo'ladi, shuning uchun shu yerda)
          s.ok ??= !collide(s.x, s.z) && !collide(s.x + s.dx * 2.3, s.z + s.dz * 2.3) && !collide(s.x - s.dx * 2.3, s.z - s.dz * 2.3);
          if (s.ok) out.push([d, s]);
        }
    out.sort((a, b) => a[0] - b[0]);
    return out.slice(0, pool.length).map((e) => e[1]);
  }

  let timer = 1;
  console.log(`To'xtab turgan mashina joylari: ${slots.length}`);
  return {
    slots,
    update(dt, player) {
      timer += dt;
      if (timer > 0.5) {
        timer = 0;
        const want = new Set(nearest(player.x, player.z));
        for (const v of pool) if (v.slot && !want.has(v.slot)) { v.slot.v = null; v.slot = null; v.mesh.visible = false; }
        for (const s of want) {
          if (s.v) continue;
          const v = pool.find((p) => !p.slot);
          if (!v) break;
          v.slot = s; s.v = v;
          v.mesh.position.set(s.x, 0, s.z);
          v.mesh.rotation.y = s.h;
          v.mesh.visible = true;
        }
      }
      for (const v of pool) {
        if (!v.slot) continue;
        const s = v.slot;
        const pd = Math.hypot(player.x - s.x, player.z - s.z);
        const far = !!v.far && pd > 30; // yaqin model og'ir — faqat 30 m ichida
        v.near.visible = !far;
        if (v.far) v.far.visible = far;
        if (v.touch > 0) v.touch -= dt;
        if (pd > 7) continue;
        const hit = obbOverlap(player.x, player.z, player.heading, player.halfW || 0.9, player.halfL || 2.2, s.x, s.z, s.h, v.hw, v.hl);
        if (!hit) continue;
        player.x += hit.nx * hit.depth;
        player.z += hit.nz * hit.depth;
        const fwd = Math.abs(hit.nx * -Math.sin(player.heading) + hit.nz * -Math.cos(player.heading));
        const fresh = !(v.touch > 0);
        v.touch = 0.6;
        const sp = Math.abs(player.speed);
        if (fresh && sp > 6) { player.hit = sp; hitLocal(player, hit.nx, hit.nz); player.speed *= fwd > 0.7 ? -0.15 : 0.7; player.recoil = 0.6; }
        else if (fwd > 0.7) player.speed *= 0.3;
        else player.speed *= 0.9;
      }
    },
  };
}

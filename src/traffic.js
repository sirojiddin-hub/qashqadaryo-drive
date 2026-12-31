import { spinWheel } from './car.js';
import * as THREE from 'three';
import { loadCar } from './carModel.js';
import { addCarLights } from './carLights.js';
import { ROAD_Y } from './city.js';
import { createSignals } from './signals.js';

// Ko'chadagi mashinalar: OSM yo'llaridan yo'naltirilgan graf, o'ng tomonlama harakat.
const MODELS = ['cobalt', 'gentra', 'nexia2', 'damas', 'damas2', 'malibu2023', 'malibu2016', 'spark', 'matiz'];
const COUNT = 28;
const SPAWN_MIN = 70, SPAWN_MAX = 260, DESPAWN = 320;

// zarba yo'nalishi mashinaning mahalliy koordinatasida (kuzov ezilishi uchun): d = -n, lx = d·o'ng, lz = -d·old
const hitLocal = (p, nx, nz) => { const sh = Math.sin(p.heading), ch = Math.cos(p.heading); p.hitLocal = [-nx * ch + nz * sh, -nx * sh - nz * ch]; };
export function buildRoadGraph(roadLines) {
  const nodes = new Map();
  const key = ([x, z]) => `${x.toFixed(1)},${z.toFixed(1)}`;
  const node = (p) => {
    const k = key(p);
    if (!nodes.has(k)) nodes.set(k, { k, x: p[0], z: p[1], out: [] });
    return nodes.get(k);
  };
  const edges = [];
  for (const r of roadLines) {
    if (r.w < 6) continue; // xizmat yo'llari va tor yo'laklarda mashina yurmaydi
    const speed = r.major ? 13 + Math.random() * 3 : 8 + Math.random() * 2; // m/s
    for (let i = 0; i < r.pts.length - 1; i++) {
      const a = node(r.pts[i]), b = node(r.pts[i + 1]);
      const add = (from, to) => {
        const dx = to.x - from.x, dz = to.z - from.z, len = Math.hypot(dx, dz);
        if (len < 0.5) return;
        const e = { from, to, len, r, dx: dx / len, dz: dz / len, lane: r.oneway ? 0 : Math.max(1.6, r.w / 4), speed };
        from.out.push(e);
        edges.push(e);
      };
      add(a, b);
      if (!r.oneway) add(b, a);
    }
  }
  return { nodes, edges };
}

const lerpAngle = (a, b, t) => {
  let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
};

// Ikki to'rtburchak kesishadimi (SAT). Kesishsa — A ni B dan itarish yo'nalishi va chuqurligi.
export function obbOverlap(ax, az, ah, aw, al, bx, bz, bh, bw, bl) {
  const af = [-Math.sin(ah), -Math.cos(ah)], ar = [Math.cos(ah), -Math.sin(ah)];
  const bf = [-Math.sin(bh), -Math.cos(bh)], br = [Math.cos(bh), -Math.sin(bh)];
  const dx = ax - bx, dz = az - bz;
  let best = null;
  for (const [x, z] of [af, ar, bf, br]) {
    const ea = al * Math.abs(af[0] * x + af[1] * z) + aw * Math.abs(ar[0] * x + ar[1] * z);
    const eb = bl * Math.abs(bf[0] * x + bf[1] * z) + bw * Math.abs(br[0] * x + br[1] * z);
    const d = dx * x + dz * z;
    const depth = ea + eb - Math.abs(d);
    if (depth <= 0) return null;
    if (!best || depth < best.depth) best = { depth, nx: Math.sign(d || 1) * x, nz: Math.sign(d || 1) * z };
  }
  return best;
}

export async function createTraffic(scene, roadLines, night = false, signalPts = []) {
  const graph = buildRoadGraph(roadLines);
  const signals = await createSignals(scene, graph, signalPts).catch((e) => (console.warn('Svetofor', e), null));
  const templates = (await Promise.all(MODELS.map((m) => loadCar(m, 'lo').then(() => m).catch(() => null)))).filter(Boolean);
  const vehicles = [];
  for (let i = 0; i < COUNT; i++) {
    // LOD: yaqinda — asl sifatli model, 45 m dan uzoqda — yengil nusxa
    const id = templates[i % templates.length];
    const near = await loadCar(id, 'lo');
    const far = await loadCar(id, 'far').catch(() => null);
    const mesh = new THREE.Group();
    mesh.add(near);
    if (far) { far.visible = false; mesh.add(far); }
    mesh.userData.wheels = near.userData.wheels;
    mesh.userData.id = near.userData.id;
    mesh.visible = false;
    scene.add(mesh);
    // To'qnashuv uchun haqiqiy o'lcham (yarim kenglik / yarim uzunlik)
    const sz = new THREE.Box3().setFromObject(near).getSize(new THREE.Vector3());
    const lights = addCarLights(mesh);
    vehicles.push({ mesh, near, far, lights, next: null, hw: sz.x / 2, hl: sz.z / 2, edge: null, t: 0, speed: 0, heading: 0, x: 0, z: 0, stun: 0 });
  }

  const heading = (e) => Math.atan2(-e.dx, -e.dz);
  const posOn = (e, t) => [e.from.x + e.dx * t + -e.dz * e.lane, e.from.z + e.dz * t + e.dx * e.lane];

  // qirralar 100 m lik setka bo'yicha — mashina atrofidan tez tanlash uchun (shahar katta)
  const ECELL = 100, egrid = new Map();
  for (const e of graph.edges) {
    const k = Math.floor((e.from.x + e.to.x) / 2 / ECELL) + ',' + Math.floor((e.from.z + e.to.z) / 2 / ECELL);
    if (!egrid.has(k)) egrid.set(k, []);
    egrid.get(k).push(e);
  }
  const nearEdge = (px, pz) => {
    const n = Math.ceil(SPAWN_MAX / ECELL);
    const c = egrid.get((Math.floor(px / ECELL) + Math.round((Math.random() * 2 - 1) * n)) + ',' + (Math.floor(pz / ECELL) + Math.round((Math.random() * 2 - 1) * n)));
    return c ? c[(Math.random() * c.length) | 0] : null;
  };
  function spawn(v, px, pz) {
    for (let tries = 0; tries < 40; tries++) {
      const e = nearEdge(px, pz);
      if (!e) continue;
      const t = Math.random() * e.len;
      const [x, z] = posOn(e, t);
      const d = Math.hypot(x - px, z - pz);
      if (d < SPAWN_MIN || d > SPAWN_MAX) continue;
      if (vehicles.some((o) => o !== v && o.edge && Math.hypot(o.x - x, o.z - z) < 12)) continue;
      Object.assign(v, { next: null, edge: e, t, speed: e.speed * 0.6, heading: heading(e), x, z, stun: 0 });
      v.mesh.visible = true;
      return;
    }
    v.edge = null;
    v.mesh.visible = false;
  }

  function nextEdge(e) {
    const opts = e.to.out.filter((n) => n.to !== e.from);
    if (!opts.length) return e.to.out[0] || null; // boshi berk ko'cha — orqaga qaytadi
    // To'g'riroq davom etadigan yo'lni afzal ko'ramiz
    const w = opts.map((n) => 0.4 + Math.max(0, n.dx * e.dx + n.dz * e.dz));
    let r = Math.random() * w.reduce((a, b) => a + b, 0);
    for (let i = 0; i < opts.length; i++) if ((r -= w[i]) <= 0) return opts[i];
    return opts[0];
  }

  return {
    vehicles,
    signals,
    update(dt, player) {
      signals?.update(dt, player);
      for (const v of vehicles) {
        if (!v.edge || Math.hypot(v.x - player.x, v.z - player.z) > DESPAWN) { spawn(v, player.x, player.z); continue; }

        // Oldinda mashina/o'yinchi bo'lsa sekinlashish
        const fx = -Math.sin(v.heading), fz = -Math.cos(v.heading);
        let gap = Infinity;
        const look = (ox, oz) => {
          const rx = ox - v.x, rz = oz - v.z, ahead = rx * fx + rz * fz, side = Math.abs(rx * fz - rz * fx);
          if (ahead > 0 && ahead < 18 && side < 2.6) gap = Math.min(gap, ahead);
        };
        for (const o of vehicles) if (o !== v && o.edge) look(o.x, o.z);
        look(player.x, player.z);

        // Burilish oldidan sekinlashish
        const toEnd = v.edge.len - v.t;
        let target = v.edge.speed;
        if (toEnd < 12) target = Math.min(target, 6 + toEnd * 0.5);
        // Svetofor: qizil/sariqda to'xtash chizig'ida to'xtaydi
        if (signals && v.edge.signal && toEnd < 45 && signals.mustStop(v.edge, toEnd)) {
          const d = toEnd - signals.STOP_BACK;
          target = Math.min(target, d < 0.5 ? 0 : Math.max(0, d * 0.55));
          if (d < 0.3) { v.speed = 0; }
        }
        if (gap < 18) target = Math.min(target, Math.max(0, (gap - 6) * 0.9));
        if (v.stun > 0) { v.stun -= dt; target = 0; }
        v.speed += Math.sign(target - v.speed) * Math.min(Math.abs(target - v.speed), (target < v.speed ? 9 : 3) * dt);

        v.t += v.speed * dt;
        // Keyingi yo'l oldindan tanlanadi — burilishdan oldin pavorot yoqish uchun
        if (!v.next) v.next = nextEdge(v.edge);
        while (v.t > v.edge.len) {
          v.t -= v.edge.len;
          const n = v.next || nextEdge(v.edge);
          v.next = null;
          if (!n) { v.edge = null; break; }
          v.edge = n;
        }
        if (!v.edge) continue;

        const [tx, tz] = posOn(v.edge, v.t);
        // Burilishlarda silliq: pozitsiya va yo'nalish asta yetib boradi
        const k = Math.min(1, dt * 6);
        v.x += (tx - v.x) * k;
        v.z += (tz - v.z) * k;
        v.heading = lerpAngle(v.heading, heading(v.edge), Math.min(1, dt * 5));

        // O'yinchi bilan to'qnashuv: ikkita buriluvchan to'rtburchak (OBB, SAT usuli)
        if (v.touch > 0) v.touch -= dt;
        const pd = Math.hypot(player.x - v.x, player.z - v.z);
        if (pd < 7) {
          const hit = obbOverlap(player.x, player.z, player.heading, player.halfW || 0.9, player.halfL || 2.2, v.x, v.z, v.heading, v.hw, v.hl);
          if (hit) {
            player.x += hit.nx * hit.depth;
            player.z += hit.nz * hit.depth;
            // Old/orqadan urilsa — qaytib ketadi, yon tomondan ishqalansa — faqat sekinlashadi
            const fwd = Math.abs(hit.nx * -Math.sin(player.heading) + hit.nz * -Math.cos(player.heading));
            // ovoz faqat sezilarli zarbada (bir-biriga tiralib turganda takrorlanmasin)
            const rel = Math.abs(player.speed - v.speed * Math.cos(player.heading - v.heading));
            const fresh = !(v.touch > 0);
            v.touch = 0.6;
            if (fresh) {
              if (rel > 3) { player.hit = Math.max(player.hit || 0, rel); hitLocal(player, hit.nx, hit.nz); }
              player.speed *= fwd > 0.7 ? (rel > 4 ? -0.25 : 0) : 0.85;
              v.stun = fwd > 0.7 ? 1.5 : 0.5;
              v.speed *= fwd > 0.7 ? 0 : 0.5;
            } else if (fwd > 0.7) {
              // tiralib turibdi — sakramaydi, faqat itarib bo'lmaydi
              player.speed *= 0.5;
            }
          }
        }
        // Chiroqlar: sekinlashsa tormoz, burilishga 25 m qolganda pavorot
        let turn = 0;
        if (v.next && v.edge.len - v.t < 25) {
          const a = v.edge, b = v.next, la = Math.hypot(a.dx, a.dz) || 1, lb = Math.hypot(b.dx, b.dz) || 1;
          const cross = (a.dx * b.dz - a.dz * b.dx) / (la * lb);
          turn = cross > 0.35 ? 1 : cross < -0.35 ? -1 : 0;
        }
        if (pd < 160) v.lights.update(dt, { head: night, brake: target < v.speed - 0.5 || (v.speed < 0.5 && target < 0.5), left: turn < 0, right: turn > 0 }, night);
        const lodFar = !!v.far && pd > 45;
        v.near.visible = !lodFar;
        if (v.far) v.far.visible = lodFar;

        v.mesh.position.set(v.x, ROAD_Y + 0.005, v.z);
        v.mesh.rotation.y = v.heading;
        if (!lodFar) for (const wh of v.mesh.userData.wheels) spinWheel(wh, v.speed, dt);
      }
    },
  };
}

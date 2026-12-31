import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { makeRoadIndex } from './world.js';

// Trotuarda yuradigan piyodalar (Mixamo: idle / walk animatsiyalari)
const COUNT = 50;
const SPAWN_MIN = 25, SPAWN_MAX = 150, DESPAWN = 200;

// Har bir trotuarli yo'lning ikki chetidan piyoda yo'lagi (polyline)
// Trotuar chizig'i chorrahada boshqa yo'l ustidan o'tib ketadi — o'sha joylarda chiziqni bo'lib tashlaymiz
// Binolar hali yuklanmagan bo'lishi mumkin — bino ichidan o'tgan joyda piyoda yurish paytida orqaga buriladi.
function sidewalkPaths(roadLines) {
  const carRoads = roadLines.filter((r) => r.w >= 5);
  const { onRoad } = makeRoadIndex(carRoads);
  const paths = [];
  const push = (pts) => {
    const cum = [0];
    for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    if (cum.at(-1) > 15) paths.push({ pts, cum, len: cum.at(-1) });
  };
  for (const r of roadLines) {
    if (!r.sw || r.pts.length < 2) continue;
    const off = r.w / 2 + 1.6;
    for (const side of [-1, 1]) {
      const pts = r.pts.map((p, i) => {
        const a = r.pts[Math.max(0, i - 1)], b = r.pts[Math.min(r.pts.length - 1, i + 1)];
        const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
        return [p[0] + (-dz / l) * off * side, p[1] + (dx / l) * off * side];
      });
      // Har 1 m da tekshiramiz: yo'l ustida yoki bino ichida bo'lsa — kesamiz
      let run = [];
      for (let i = 0; i < pts.length - 1; i++) {
        const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
        const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az)));
        for (let k = 0; k < n; k++) {
          const x = ax + ((bx - ax) * k) / n, z = az + ((bz - az) * k) / n;
          if (onRoad(x, z, 0.8)) { if (run.length > 1) push(run); run = []; }
          else run.push([x, z]);
        }
      }
      if (run.length > 1) push(run);
    }
  }
  return paths;
}

function pointAt(path, s) {
  let i = 1;
  while (i < path.cum.length - 1 && path.cum[i] < s) i++;
  const [ax, az] = path.pts[i - 1], [bx, bz] = path.pts[i];
  const seg = path.cum[i] - path.cum[i - 1] || 1, t = (s - path.cum[i - 1]) / seg;
  return [ax + (bx - ax) * t, az + (bz - az) * t, bx - ax, bz - az];
}

const PEOPLE = ['rb_Business_Female_01', 'rb_Business_Female_02', 'rb_Business_Female_04', 'rb_Business_Male_01', 'rb_Business_Male_02', 'rb_Business_Male_05',
  'rb_Business_Male_06', 'rb_Female_Adult_02', 'rb_Female_Adult_05', 'rb_Female_Adult_14', 'rb_Male_Adult_02', 'rb_Male_Adult_08', 'rb_Male_Adult_13',
  'rb_Reception_Female_02', 'rb_Security_Male_01', 'ch31'];
// o'tirgan odamning skameykaga nisbatan joyi (animatsiyada tos o'rindiq balandligida)
const SEAT_Y = 0.55, SEAT_FWD = -0.06;
const SHIRTS = [0x2f6fb0, 0xc0392b, 0x27ae60, 0xf1c40f, 0x8e44ad, 0xecf0f1, 0x34495e, 0xe67e22, 0x16a085, 0x7f8c8d];

export async function createPedestrians(scene, roadLines, collide, benches = []) {
  const paths = sidewalkPaths(roadLines);
  // yo'lak nuqtalari 100 m lik setka bo'yicha — mashina atrofidan tez tanlash uchun (shahar katta)
  const PCELL = 100, pgrid = new Map();
  for (const path of paths)
    for (let s = 0; s < path.len; s += 15) {
      const [x, z] = pointAt(path, s);
      const k = Math.floor(x / PCELL) + ',' + Math.floor(z / PCELL);
      if (!pgrid.has(k)) pgrid.set(k, []);
      pgrid.get(k).push([path, s]);
    }
  const nearPoint = (px, pz) => {
    const n = Math.ceil(SPAWN_MAX / PCELL);
    const i = Math.floor(px / PCELL) + Math.round((Math.random() * 2 - 1) * n), j = Math.floor(pz / PCELL) + Math.round((Math.random() * 2 - 1) * n);
    const c = pgrid.get(i + ',' + j);
    return c ? c[(Math.random() * c.length) | 0] : null;
  };
  // Rocketbox (MIT) personajlari + Ch31 (Mixamo); topilmasa — oddiy manekenga qaytamiz
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const url = (n) => `${import.meta.env.BASE_URL}models/people/${n}.glb`;
  let models = (await Promise.all(PEOPLE.map((n) => loader.loadAsync(url(n)).then((g) => ((g.userData.name = n), g)).catch(() => null)))).filter(Boolean);
  if (!models.length) models = [await loader.loadAsync(url('pedestrian'))];
  const peds = [];

  for (let i = 0; i < COUNT; i++) {
    const gltf = models[i % models.length];
    const clip = (n) => gltf.animations.find((a) => a.name === n) || gltf.animations[0];
    const m = SkeletonUtils.clone(gltf.scene);
    const color = new THREE.Color(SHIRTS[i % SHIRTS.length]);
    m.traverse((o) => {
      if (o.isMesh) {
        // Teksturasiz maneken bo'lsa — har xil rangga bo'yaymiz
        if (!o.material.map) { o.material = o.material.clone(); o.material.color.copy(color).multiplyScalar(0.8 + Math.random() * 0.4); }
        o.castShadow = true;
        o.frustumCulled = false; // skinned mesh chegaralari noto'g'ri hisoblanadi
      }
    });
    const mixer = new THREE.AnimationMixer(m);
    // Ikki xil yurish — har piyodaga tasodifan biri
    const walkName = gltf.animations.some((a) => a.name === 'walk2') && Math.random() < 0.5 ? 'walk2' : 'walk';
    const walk = mixer.clipAction(clip(walkName)), idle = mixer.clipAction(clip('idle'));
    walk.play();
    walk.time = Math.random() * walk.getClip().duration;
    m.visible = false;
    scene.add(m);
    peds.push({ m, mixer, walk, idle, path: null, s: 0, dir: 1, speed: 1.3, waiting: 0 });
  }

  function spawn(p, px, pz) {
    for (let tries = 0; tries < 30; tries++) {
      const pick = nearPoint(px, pz);
      if (!pick) continue;
      const [path, s0] = pick, s = Math.min(path.len, s0 + Math.random() * 15);
      const [x, z] = pointAt(path, s);
      const d = Math.hypot(x - px, z - pz);
      if (d < SPAWN_MIN || d > SPAWN_MAX || collide(x, z)) continue;
      Object.assign(p, { path, s, dir: Math.random() < 0.5 ? 1 : -1, speed: 1.1 + Math.random() * 0.5, waiting: 0 });
      p.m.visible = true;
      return;
    }
    p.path = null;
    p.m.visible = false;
  }

  const setWalking = (p, on) => {
    if (on === p.walk.isRunning()) return;
    (on ? p.idle : p.walk).fadeOut(0.3);
    (on ? p.walk : p.idle).reset().fadeIn(0.3).play();
  };

  // ---------- Skameykada o'tirgan odamlar (Rocketbox "sit_chair_idle" animatsiyasi) ----------
  const SIT = 12, SIT_RANGE = 90;
  const sitters = [];
  const animJson = await fetch(`${import.meta.env.BASE_URL}models/people/anims.json`).then((r) => r.json()).catch(() => null);
  const rb = models.filter((g) => /^rb_/.test(g.userData.name || ''));
  if (animJson && rb.length) {
    const clips = Object.fromEntries(Object.entries(animJson).map(([k, v]) => [k, THREE.AnimationClip.parse(v)]));
    for (let i = 0; i < SIT; i++) {
      const g = rb[(i * 7) % rb.length];
      const fem = /Female/.test(g.userData.name);
      const m = SkeletonUtils.clone(g.scene);
      m.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
      const mixer = new THREE.AnimationMixer(m);
      const a = mixer.clipAction(clips[fem ? 'sit_f' : 'sit_m']);
      a.play(); a.time = Math.random() * a.getClip().duration;
      m.visible = false;
      scene.add(m);
      sitters.push({ m, mixer, seat: null });
    }
    // har skameykaning 1–2 o'rni band (tasodifiy, lekin doim bir xil)
  }
  let sitT = 1;
  function updateSitters(dt, player) {
    if (!sitters.length) return;
    sitT += dt;
    if (sitT > 0.8) {
      sitT = 0;
      const want = [];
      for (const b of benches) {
        // har skameykaning 1–2 o'rni band (tasodifiy, lekin joyiga bog'liq — doim bir xil)
        if (!b.seats) { const h = ((Math.round(b.x * 10) * 2654435761) ^ Math.round(b.z * 10)) >>> 0; b.seats = h % 10 < 4 ? [-0.45] : h % 10 < 6 ? [-0.45, 0.45] : []; }
        if (!b.seats.length) continue;
        const d = Math.hypot(b.x - player.x, b.z - player.z);
        if (d < SIT_RANGE) for (const o of b.seats) want.push([d, b, o]);
      }
      want.sort((a, b) => a[0] - b[0]);
      const keys = new Set(want.slice(0, SIT).map(([, b, o]) => b.x + ':' + o));
      for (const s of sitters) if (s.seat && !keys.has(s.seat)) { s.seat = null; s.m.visible = false; }
      const taken = new Set(sitters.map((s) => s.seat));
      for (const [, b, o] of want.slice(0, SIT)) {
        const k = b.x + ':' + o;
        if (taken.has(k)) continue;
        const s = sitters.find((x) => !x.seat);
        if (!s) break;
        s.seat = k;
        // skameyka old tomoni (-sinθ,-cosθ); odam o'sha tomonga qaraydi (model +Z ga qaragan)
        const fx = -Math.sin(b.th), fz = -Math.cos(b.th);
        s.m.position.set(b.x + b.dx * o + fx * SEAT_FWD, SEAT_Y, b.z + b.dz * o + fz * SEAT_FWD);
        s.m.rotation.y = b.th + Math.PI;
        s.m.visible = true;
      }
    }
    for (const s of sitters) if (s.seat && Math.hypot(s.m.position.x - player.x, s.m.position.z - player.z) < 60) s.mixer.update(dt);
  }

  return {
    peds,
    sitters,
    update(dt, player) {
      updateSitters(dt, player);
      for (const p of peds) {
        if (!p.path || Math.hypot(p.m.position.x - player.x, p.m.position.z - player.z) > DESPAWN) { spawn(p, player.x, player.z); if (!p.path) continue; }

        // Mashina yaqin kelsa to'xtab turadi
        const near = Math.hypot(p.m.position.x - player.x, p.m.position.z - player.z) < 4;
        if (p.waiting > 0) p.waiting -= dt;
        else if (Math.random() < dt * 0.02) p.waiting = 2 + Math.random() * 4; // ba'zan to'xtab turadi
        const moving = !near && p.waiting <= 0;
        setWalking(p, moving);

        if (moving) {
          p.s += p.dir * p.speed * dt;
          if (p.s < 0 || p.s > p.path.len) { p.dir *= -1; p.s = Math.max(0, Math.min(p.path.len, p.s)); }
        }
        const [x, z, dx, dz] = pointAt(p.path, p.s);
        if (collide(x, z)) { p.dir *= -1; }
        p.m.position.set(x, 0.02, z);
        const want = Math.atan2(dx * p.dir, dz * p.dir);
        let d = ((want - p.m.rotation.y + Math.PI) % (Math.PI * 2)) - Math.PI;
        if (d < -Math.PI) d += Math.PI * 2;
        p.m.rotation.y += d * Math.min(1, dt * 6);
        p.mixer.update(dt);
      }
    },
  };
}

import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

// Svetoforlar. OSM'dagi highway=traffic_signals nuqtalari 40 m ichida guruhlanadi (bitta chorraha),
// shu guruh yonidagi yo'l tugunlari "boshqariladigan chorraha". Kirib keluvchi yo'llar ikki fazaga bo'linadi
// (asosiy o'q bo'yicha va unga ko'ndalang): A yashil → sariq → hammasi qizil → B yashil → sariq → ...
// Mashinalar qizil/sariqda to'xtash chizig'ida to'xtaydi; o'yinchi qizilda o'tsa — ogohlantirish.
const GREEN = 13, YELLOW = 3, ALLRED = 1.5;
const CYCLE = 2 * (GREEN + YELLOW + ALLRED);
const STOP_BACK = 7; // to'xtash chizig'i chorraha tugunidan necha metr oldin

function phaseState(t, group) {
  // group 0: [0, G) yashil, [G, G+Y) sariq, keyin qizil; group 1 yarim sikl siljigan
  const half = GREEN + YELLOW + ALLRED;
  let u = (t + (group ? half : 0)) % CYCLE;
  if (u < GREEN) return 'green';
  if (u < GREEN + YELLOW) return 'yellow';
  return 'red';
}

export async function createSignals(scene, graph, signalPts) {
  // 0) OSM'da Qarshi uchun svetofor deyarli belgilanmagan. Shuning uchun katta ko'chalar kesishgan joylarni o'zimiz
  // topamiz: kamida bitta 12 m+ (secondary va undan katta) yo'l bilan boshqa 10 m+ yo'l (tertiary+) ~45°+ burchak ostida kesishsa.
  const genPts = [];
  {
    const inc = new Map();
    for (const e of graph.edges) { if (!inc.has(e.to)) inc.set(e.to, []); inc.get(e.to).push(e); }
    for (const n of graph.nodes.values()) {
      const es = [...n.out, ...(inc.get(n) || [])].filter((e) => e.r && e.r.w >= 10);
      const big = es.filter((e) => e.r.w >= 12);
      if (!big.length) continue;
      const a = big[0];
      const cross = es.some((e) => e.r !== a.r && (e.r.name || e.r.type) !== (a.r.name || a.r.type) && Math.abs(e.dx * a.dx + e.dz * a.dz) < 0.7);
      if (cross) genPts.push([n.x, n.z]);
    }
  }
  signalPts = [...signalPts, ...genPts];

  // 1) signal nuqtalarini guruhlash
  const clusters = [];
  for (const [x, z] of signalPts) {
    let c = clusters.find((c) => Math.hypot(c.x - x, c.z - z) < 40);
    if (!c) { c = { x, z, n: 0, sx: 0, sz: 0, offset: Math.random() * CYCLE }; clusters.push(c); }
    c.sx += x; c.sz += z; c.n++; c.x = c.sx / c.n; c.z = c.sz / c.n;
  }
  // 2) boshqariladigan tugunlar: 3+ yo'nalishli chorraha, guruh markazidan 35 m ichida
  const incoming = new Map();
  for (const e of graph.edges) { if (!incoming.has(e.to)) incoming.set(e.to, []); incoming.get(e.to).push(e); }
  const neigh = (n) => new Set([...n.out.map((e) => e.to), ...(incoming.get(n) || []).map((e) => e.from)]).size;
  for (const n of graph.nodes.values()) {
    if (neigh(n) < 3) continue;
    let best = null, bd = 35;
    for (const c of clusters) { const d = Math.hypot(c.x - n.x, c.z - n.z); if (d < bd) { bd = d; best = c; } }
    if (best) n.signal = best;
  }
  // 3) kiruvchi yondashuvlar (boshqa boshqariladigan tugundan emas, tashqaridan keluvchi) va ularning fazasi
  const approaches = [];
  for (const c of clusters) c.axis = null;
  for (const [n, list] of incoming) {
    if (!n.signal) continue;
    for (const e of list) {
      if (e.from.signal === n.signal) continue; // chorraha ichidagi qisqa bo'lak
      if (e.len < 4) continue;
      const c = n.signal;
      if (!c.axis) c.axis = [e.dx, e.dz];
      const dot = Math.abs(e.dx * c.axis[0] + e.dz * c.axis[1]);
      e.signal = { c, group: dot > 0.7 ? 0 : 1 };
      approaches.push(e);
    }
  }
  const used = clusters.filter((c) => c.axis);

  // 4) ko'rinish: har yondashuvga ustun (o'ng tomonda, to'xtash chizig'ida, kelayotgan mashinaga qaragan)
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const gltf = await loader.loadAsync(`${import.meta.env.BASE_URL}models/props/svetofor.glb`);
  const parts = [];
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse((o) => { if (o.isMesh) parts.push(o); });
  const poses = [];
  for (const e of approaches) {
    const hw = (e.r?.w || 7) / 2;
    const back = Math.min(STOP_BACK, e.len * 0.6);
    const sx = e.to.x - e.dx * back, sz = e.to.z - e.dz * back;
    const rx = -e.dz, rz = e.dx; // harakat yo'nalishiga nisbatan o'ng tomon
    const off = e.r?.oneway ? hw + 0.8 : hw + 0.8;
    e.stop = { x: sx, z: sz };
    // svetofor kelayotgan haydovchiga qarasin: old tomoni (-sinθ,-cosθ) = -yo'nalish
    const th = Math.atan2(e.dx, e.dz);
    poses.push({ x: sx + rx * off, z: sz + rz * off, th, e });
  }
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
  for (const p of parts) {
    const im = new THREE.InstancedMesh(p.geometry, p.material, poses.length);
    poses.forEach((s, i) => im.setMatrixAt(i, m4.compose(new THREE.Vector3(s.x, 0, s.z), q.setFromAxisAngle(up, s.th), one).multiply(p.matrixWorld)));
    im.castShadow = true;
    scene.add(im);
  }
  // chiroqlar: har ustunda 3 ta disk, rangi instanceColor bilan
  const lampGeo = new THREE.CircleGeometry(0.115, 16);
  const lamps = new THREE.InstancedMesh(lampGeo, new THREE.MeshBasicMaterial({ toneMapped: false }), poses.length * 3);
  const local = [new THREE.Vector3(0, 3.34, -0.195), new THREE.Vector3(0, 3.0, -0.195), new THREE.Vector3(0, 2.66, -0.195)];
  const rotLamp = new THREE.Matrix4().makeRotationY(Math.PI); // disk normali -Z ga (oldinga)
  poses.forEach((s, i) => {
    const base = m4.compose(new THREE.Vector3(s.x, 0, s.z), q.setFromAxisAngle(up, s.th), one).clone();
    local.forEach((l, k) => lamps.setMatrixAt(i * 3 + k, base.clone().multiply(new THREE.Matrix4().makeTranslation(l.x, l.y, l.z)).multiply(rotLamp)));
  });
  const ON = { red: new THREE.Color(3, 0.15, 0.1), yellow: new THREE.Color(3, 1.9, 0.1), green: new THREE.Color(0.2, 3, 0.8) };
  const OFF = [new THREE.Color(0.14, 0.03, 0.03), new THREE.Color(0.14, 0.11, 0.02), new THREE.Color(0.03, 0.12, 0.05)];
  scene.add(lamps);

  let t = 0, last = '';
  const state = (e) => phaseState(t + e.signal.c.offset, e.signal.group);
  function paint() {
    poses.forEach((s, i) => {
      const st = state(s.e);
      lamps.setColorAt(i * 3, st === 'red' ? ON.red : OFF[0]);
      lamps.setColorAt(i * 3 + 1, st === 'yellow' ? ON.yellow : OFF[1]);
      lamps.setColorAt(i * 3 + 2, st === 'green' ? ON.green : OFF[2]);
    });
    lamps.instanceColor.needsUpdate = true;
  }
  paint();

  // o'yinchi qizilda o'tdimi: to'xtash chizig'ini kesib o'tishni kuzatamiz
  let prev = null, warnT = 0;
  const toast = document.getElementById('toast');
  console.log(`Svetofor: ${used.length} chorraha, ${poses.length} ustun`);
  return {
    approaches,
    state,
    // mashina uchun: shu yo'l bo'lagida to'xtash kerakmi (qizil yoki o'tishga ulgurmaydigan sariq)
    mustStop(e, toEnd) {
      if (!e.signal) return false;
      const st = state(e);
      if (st === 'green') return false;
      if (st === 'yellow') return toEnd - STOP_BACK > 10;
      return toEnd > STOP_BACK - 2.5;
    },
    STOP_BACK,
    update(dt, player) {
      t += dt;
      // ranglarni har 0,2 s da yangilash yetarli
      const key = Math.floor(t * 5);
      if (key !== last) { last = key; paint(); }
      if (warnT > 0) { warnT -= dt; if (warnT <= 0) toast.hidden = true; }
      // o'yinchining qizil chiroqda o'tishi
      const fx = -Math.sin(player.heading), fz = -Math.cos(player.heading);
      for (const e of approaches) {
        const dx = player.x - e.stop.x, dz = player.z - e.stop.z;
        if (Math.abs(dx) > 30 || Math.abs(dz) > 30) continue;
        const along = dx * e.dx + dz * e.dz, side = Math.abs(dx * -e.dz + dz * e.dx);
        if (side > (e.r?.w || 7) / 2 + 1 || fx * e.dx + fz * e.dz < 0.5) continue;
        const k = e;
        if (prev && prev.e === k && prev.along < 0 && along >= 0 && state(e) === 'red' && Math.abs(player.speed) > 2) {
          toast.textContent = "Qizil chiroqda o'tdingiz!";
          toast.hidden = false; warnT = 2.5;
          player.redRuns = (player.redRuns || 0) + 1;
        }
        prev = { e: k, along };
      }
    },
  };
}

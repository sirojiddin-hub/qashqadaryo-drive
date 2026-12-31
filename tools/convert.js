// FBX → GLB konvertor. Dev serverda oching: http://localhost:<port>/tools/convert.html
// Natijalar vite.config.js dagi /__save orqali public/models/ ga yoziladi.
import * as THREE from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';

const log = (s) => (document.getElementById('log').textContent += s + '\n');
const fbx = new FBXLoader();
const exporter = new GLTFExporter();

async function save(file, object, animations = []) {
  const glb = await exporter.parseAsync(object, { binary: true, animations, onlyVisible: true });
  const r = await fetch('/__save?file=' + encodeURIComponent(file), { method: 'POST', body: glb });
  if (!r.ok) throw new Error(await r.text());
  log(`✓ ${file}  ${(glb.byteLength / 1024).toFixed(0)} KB`);
}

// FBX santimetrda bo'lsa metrga o'tkazamiz va pastini y=0 ga qo'yamiz
function normalize(obj, targetHeight) {
  const wrap = new THREE.Group();
  wrap.add(obj);
  wrap.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(obj);
  const h = box.max.y - box.min.y;
  if (targetHeight) obj.scale.multiplyScalar(targetHeight / h);
  else if (h > 50) obj.scale.multiplyScalar(0.01);
  wrap.updateMatrixWorld(true);
  const b2 = new THREE.Box3().setFromObject(obj);
  obj.position.y -= b2.min.y;
  return wrap;
}

// Phong → Standard (glTF uchun to'g'ri material)
function toStandard(obj) {
  obj.traverse((o) => {
    if (!o.isMesh) return;
    const conv = (m) => {
      // Soch, kiprik, ko'zoynak — shaffof qismlar (alpha test bilan)
      const cut = m.map && /opacity|hair|lash|glass|alpha/i.test(m.name);
      return new THREE.MeshStandardMaterial({ name: m.name, color: m.map ? 0xffffff : m.color, map: m.map, normalMap: m.normalMap, transparent: false, opacity: 1, alphaTest: cut ? 0.5 : 0, side: cut ? THREE.DoubleSide : THREE.FrontSide, roughness: 0.8, metalness: 0 });
    };
    // Blender FBX eksporti ko'pincha opacity=0 yozadi — shuning uchun doim to'liq ko'rinadigan qilamiz
    o.material = Array.isArray(o.material) ? o.material.map(conv) : conv(o.material);
  });
}

const STREET = ['Sign_NoParking', 'Sign_Stop', 'Sign_Triangle', 'Streetlight_Double', 'Streetlight_Single', 'Streetlight_Triple', 'TrafficLight', 'TrafficLight_2'];
const HOUSES = ['1Story_GableRoof', '1Story', '1Story_RoundRoof', '1Story_Sign', '2Story_2', '2Story_Balcony', '2Story_Center', '2Story_Columns', '2Story_Double', '2Story_GableRoof', '2Story', '2Story_RoundRoof', '2Story_Sidehouse', '2Story_Sign', '2Story_Slim', '2Story_Stairs', '2Story_Wide_2Doors', '2Story_Wide', '3Story_Balcony', '3Story_Slim', '3Story_Small', '4Story_Center', '4Story', '4Story_Wide_2Doors', '4Story_Wide_2Doors_Roof', '6Story_Stack'];

// ---------- Retarget: Mixamo animatsiyasi → boshqa skelet (Rocketbox Bip01) ----------
// Har bir suyak uchun: dunyo burilishining dam holatdan farqi (delta) manbadan olinib, nishonning dam holatiga qo'llanadi.
const BIP = {
  Bip01_Pelvis: 'Hips', Bip01_Spine: 'Spine', Bip01_Spine1: 'Spine1', Bip01_Spine2: 'Spine2', Bip01_Neck: 'Neck', Bip01_Head: 'Head',
  Bip01_L_Clavicle: 'LeftShoulder', Bip01_L_UpperArm: 'LeftArm', Bip01_L_Forearm: 'LeftForeArm', Bip01_L_Hand: 'LeftHand',
  Bip01_R_Clavicle: 'RightShoulder', Bip01_R_UpperArm: 'RightArm', Bip01_R_Forearm: 'RightForeArm', Bip01_R_Hand: 'RightHand',
  Bip01_L_Thigh: 'LeftUpLeg', Bip01_L_Calf: 'LeftLeg', Bip01_L_Foot: 'LeftFoot', Bip01_L_Toe0: 'LeftToeBase',
  Bip01_R_Thigh: 'RightUpLeg', Bip01_R_Calf: 'RightLeg', Bip01_R_Foot: 'RightFoot', Bip01_R_Toe0: 'RightToeBase',
};
const skelOf = (o) => { let s = null; o.traverse((c) => { if (c.isSkinnedMesh && !s) s = c.skeleton; }); return s; };

function retarget(target, source, clip, name, fps = 30) {
  const ts = skelOf(target), ss = skelOf(source);
  const sb = (n) => ss.bones.find((b) => b.name === 'mixamorig' + n || b.name.endsWith(':' + n) || b.name === n);
  const pairs = ts.bones.filter((b) => BIP[b.name] && sb(BIP[b.name])).map((b) => ({ t: b, s: sb(BIP[b.name]) }));
  // Ota-ona tartibida (ierarxiya bo'yicha) ishlash uchun
  const depth = (b) => { let d = 0; for (let p = b.parent; p; p = p.parent) d++; return d; };
  pairs.sort((a, b) => depth(a.t) - depth(b.t));

  const wq = (o) => o.getWorldQuaternion(new THREE.Quaternion());
  // Dam holat = yuklangandagi holat (skeleton.pose() Z-up modellarda burilishni ikki marta qo'llaydi)
  const saveT = ts.bones.map((b) => [b, b.quaternion.clone(), b.position.clone()]);
  const saveS = ss.bones.map((b) => [b, b.quaternion.clone(), b.position.clone()]);
  source.updateMatrixWorld(true);
  target.updateMatrixWorld(true);
  for (const p of pairs) { p.sRest = wq(p.s); p.tRest = wq(p.t); p.tLocalPos = p.t.position.clone(); }
  const hip = pairs.find((p) => p.t.name === 'Bip01_Pelvis');
  const sHip0 = hip.s.getWorldPosition(new THREE.Vector3()), tHip0 = hip.t.getWorldPosition(new THREE.Vector3());
  const ratio = tHip0.y / (sHip0.y || 1);

  const mixer = new THREE.AnimationMixer(source);
  mixer.clipAction(clip).play();
  const n = Math.max(2, Math.round(clip.duration * fps));
  const times = [], qv = pairs.map(() => []), hipPos = [];
  for (let i = 0; i < n; i++) {
    const t = (i / (n - 1)) * clip.duration;
    mixer.setTime(t);
    source.updateMatrixWorld(true);
    times.push(t);
    pairs.forEach((p, k) => {
      const delta = wq(p.s).multiply(p.sRest.clone().invert());
      const want = delta.multiply(p.tRest);
      const parentW = p.t.parent ? wq(p.t.parent) : new THREE.Quaternion();
      p.t.quaternion.copy(parentW.invert().multiply(want));
      p.t.updateMatrixWorld(true);
      qv[k].push(...p.t.quaternion.toArray());
    });
    // Tos suyagining vertikal tebranishi (yurishdagi bob)
    const dy = (hip.s.getWorldPosition(new THREE.Vector3()).y - sHip0.y) * ratio;
    const w = tHip0.clone(); w.y += dy;
    const local = hip.t.parent ? hip.t.parent.worldToLocal(w) : w;
    hipPos.push(local.x, local.y, local.z);
  }
  mixer.stopAllAction();
  mixer.uncacheRoot(source);
  for (const [b, q, p] of saveT) { b.quaternion.copy(q); b.position.copy(p); }
  for (const [b, q, p] of saveS) { b.quaternion.copy(q); b.position.copy(p); }
  const tracks = pairs.map((p, k) => new THREE.QuaternionKeyframeTrack(`${p.t.name}.quaternion`, times, qv[k]));
  tracks.push(new THREE.VectorKeyframeTrack(`${hip.t.name}.position`, times, hipPos));
  return new THREE.AnimationClip(name, clip.duration, tracks);
}

// Mixamo: root motion (oldinga siljish) ni o'chirish — o'yin o'zi suradi
function stripRootMotion(clip) {
  for (const t of clip.tracks)
    if (/Hips\.position$/.test(t.name))
      for (let i = 0; i < t.values.length; i += 3) { t.values[i] = t.values[0]; t.values[i + 2] = t.values[2]; }
  return clip;
}

const ODAMLAR = ['Business_Female_01', 'Business_Female_02', 'Business_Female_04', 'Business_Male_01', 'Business_Male_02', 'Business_Male_05', 'Business_Male_06', 'Female_Adult_02', 'Female_Adult_05', 'Female_Adult_14', 'Male_Adult_02', 'Male_Adult_08', 'Male_Adult_13', 'Reception_Female_02', 'Security_Male_01'];

// Teksturalarni tayyorlash: FBX ichidagilar yuklanishini kutamiz, Rocketbox'da material nomi bo'yicha papkadan olamiz
const texLoader = new THREE.TextureLoader();
async function fixTextures(o, folder) {
  const jobs = [];
  o.traverse((c) => {
    if (!c.isMesh) return;
    for (const m of Array.isArray(c.material) ? c.material : [c.material]) {
      for (const [slot, suffix, srgb] of [['map', '_color.png', true], ['normalMap', '_normal.png', false]]) {
        const t = m[slot];
        if (!t) continue;
        const img = t.image;
        const ok = img && (img.complete === undefined || img.complete) && img.width > 0;
        if (ok) continue;
        jobs.push(
          (img && img.complete === false ? new Promise((r) => { img.onload = r; img.onerror = r; setTimeout(r, 8000); }) : Promise.resolve())
            .then(() => {
              if (t.image && t.image.width > 0) return;
              return texLoader.loadAsync(`${folder}/${m.name}${suffix}`).then((nt) => {
                if (srgb) nt.colorSpace = THREE.SRGBColorSpace;
                nt.flipY = t.flipY; nt.wrapS = t.wrapS; nt.wrapT = t.wrapT;
                m[slot] = nt;
              }, () => { m[slot] = null; });
            }),
        );
      }
    }
  });
  await Promise.all(jobs);
}

async function convertPeople() {
  const base = '/models-src/mixamo/';
  const idleSrc = await fbx.loadAsync(base + 'idle.fbx');
  const walkSrc = await fbx.loadAsync(base + 'walk.fbx');
  const idleClip = stripRootMotion(idleSrc.animations[0]);
  const walkClip = stripRootMotion(walkSrc.animations[0]);
  const walk2Clip = stripRootMotion((await fbx.loadAsync(base + 'walk_left.fbx')).animations[0]);
  // Manba skelet sifatida idle faylidagi personaj (walk klipi ham shu skeletga qo'yiladi)
  for (const n of ODAMLAR) {
    try {
      const o = await fbx.loadAsync(`/models-src/odamlar/${n}/${n}.fbx`);
      await fixTextures(o, `/models-src/odamlar/${n}`);
      toStandard(o);
      const clips = [retarget(o, idleSrc, idleClip, 'idle'), retarget(o, idleSrc, walkClip, 'walk'), retarget(o, idleSrc, walk2Clip, 'walk2')];
      await save(`people/rb_${n}.glb`, o, clips);
    } catch (e) { log(`✗ ${n}: ${e.message}`); }
  }
  // Ch31 — Mixamo skeleti, animatsiyalar to'g'ridan-to'g'ri mos keladi
  try {
    const o = await fbx.loadAsync('/models-src/odamlar/Ch31/Ch31.fbx');
    await new Promise((r) => setTimeout(r, 3000));
    await fixTextures(o, '/models-src/odamlar/Ch31');
    toStandard(o);
    o.scale.multiplyScalar(0.01);
    // Trek nomlarini Ch31 suyaklariga moslash (mixamorigHips → Ch31 dagi ...Hips)
    const bones = skelOf(o).bones.map((b) => b.name);
    const rename = (clip, name) => {
      const c = clip.clone(); c.name = name;
      c.tracks = c.tracks.filter((t) => {
        const [bone, prop] = t.name.split('.');
        const suf = bone.replace(/^mixamorig\d*:?/, '');
        const hit = bones.find((b) => b.replace(/^mixamorig\d*:?/, '') === suf);
        if (!hit) return false;
        t.name = hit + '.' + prop;
        return true;
      });
      return c;
    };
    log('Ch31 suyaklari: ' + bones.slice(0, 3).join(', '));
    await save('people/ch31.glb', o, [rename(idleClip, 'idle'), rename(walkClip, 'walk'), rename(walk2Clip, 'walk2')]);
  } catch (e) { log('✗ Ch31: ' + e.message); }
}

// Rocketbox animatsiyalari (o'tirish, telefonda gaplashish...) — skelet bir xil (Bip01), retarget kerak emas.
// Kliplar JSON ga yoziladi (THREE.AnimationClip.toJSON), o'yinda AnimationClip.parse bilan o'qiladi.
async function convertAnims() {
  const NAMES = { sit_m: 'm_sit_chair_idle_neutral_01', sit_f: 'f_sit_chair_idle_neutral_01', phone_m: 'm_cell_phone_talk_01', phone_f: 'f_cell_phone_talk_01',
    talk_m: 'm_gestic_talk_neutral_01', listen_f: 'f_gestic_listen_neutral_01', look_m: 'm_idle_look_around_01', look_f: 'f_idle_look_around_01' };
  const out = {};
  for (const [key, file] of Object.entries(NAMES)) {
    try {
      const o = await fbx.loadAsync(`/models-src/harakatlar/Harakatlar/${file}.fbx`);
      const c = o.animations[0].clone();
      c.name = key;
      // faqat Bip01 suyaklari; pozitsiya faqat tos (Pelvis) uchun, X/Z siljish o'chiriladi
      c.tracks = c.tracks.filter((t) => /^Bip01/.test(t.name) && (/quaternion$/.test(t.name) || /Bip01_Pelvis\.position$/.test(t.name)));
      for (const t of c.tracks) if (/position$/.test(t.name)) for (let i = 0; i < t.values.length; i += 3) { t.values[i] = t.values[0]; t.values[i + 2] = t.values[2]; }
      c.optimize();
      out[key] = THREE.AnimationClip.toJSON(c);
      log(`✓ ${key}: ${c.tracks.length} trek, ${c.duration.toFixed(1)} s`);
    } catch (e) { log(`✗ ${key}: ${e.message}`); }
  }
  const body = JSON.stringify(out);
  const r = await fetch('/__save?file=' + encodeURIComponent('people/anims.json'), { method: 'POST', body });
  log(r.ok ? `✓ people/anims.json ${(body.length / 1024).toFixed(0)} KB` : '✗ ' + (await r.text()));
}

async function run() {
  const job = new URLSearchParams(location.search).get('job');
  if (job === 'people') { await convertPeople(); log('TAYYOR'); return; }
  if (job === 'anims') { await convertAnims(); log('TAYYOR'); return; }
  // 1) Mixamo piyoda: personaj + idle/walk/walk_left animatsiyalari bitta GLB da
  try {
    const base = '/models-src/mixamo/';
    const idle = await fbx.loadAsync(base + 'idle.fbx');
    const walk = await fbx.loadAsync(base + 'walk.fbx');
    const left = await fbx.loadAsync(base + 'walk_left.fbx');
    const clips = [
      Object.assign(idle.animations[0].clone(), { name: 'idle' }),
      Object.assign(walk.animations[0].clone(), { name: 'walk' }),
      Object.assign(left.animations[0].clone(), { name: 'walk_left' }),
    ];
    // Yurish animatsiyasi personajni oldinga suradi (root motion) — o'yinda o'zimiz suramiz, shuning uchun Hips X/Z ni o'chiramiz
    for (const c of clips)
      for (const t of c.tracks)
        if (/Hips\.position$/.test(t.name))
          for (let i = 0; i < t.values.length; i += 3) { t.values[i] = t.values[0]; t.values[i + 2] = t.values[2]; }
    toStandard(idle);
    idle.scale.setScalar(0.01); // Mixamo: santimetr
    await save('people/pedestrian.glb', idle, clips);
  } catch (e) { log('✗ Mixamo: ' + e.message); }

  // 2) Quaternius Street Pack: belgilar, chiroqlar, svetoforlar
  for (const n of STREET) {
    try {
      const o = await fbx.loadAsync(`/models-src/street-zip/FBX/${n}.fbx`);
      toStandard(o);
      await save(`street/${n}.glb`, normalize(o));
    } catch (e) { log(`✗ ${n}: ${e.message}`); }
  }

  // 3) Quaternius Buildings: tayyor uylar
  for (const n of HOUSES) {
    try {
      const o = await fbx.loadAsync(`/models-src/houses-zip/Models with Materials/FBX/${n}_Mat.fbx`);
      toStandard(o);
      await save(`houses/${n}.glb`, normalize(o));
    } catch (e) { log(`✗ ${n}: ${e.message}`); }
  }
  log('TAYYOR');
}
run();

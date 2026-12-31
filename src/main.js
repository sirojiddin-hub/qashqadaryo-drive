import * as THREE from 'three';
import { createWorld } from './world.js';
import { createCityLayer, createWallLayer, createLampLayer, roadsideCandidates, bucket } from './city.js';
import { createCarMesh, CarPhysics } from './car.js';
import { createInput } from './input.js';
import { createSkid } from './skid.js';
import { createSound } from './sound.js';
import { addCarLights } from './carLights.js';
import { createSky } from './textures.js';
import { loadCar, CARS } from './carModel.js';
import { createNature, addPeople } from './nature.js';
import { addLandmarks } from './landmarks.js';
import { createHud } from './hud.js';
import { createTraffic } from './traffic.js';
import { createPedestrians } from './pedestrians.js';
import { createParked } from './parked.js';
import { addFurniture } from './furniture.js';
import { createDeformer } from './deform.js';
import { createNav } from './nav.js';
import { EXRLoader } from 'three/examples/jsm/loaders/EXRLoader.js';

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const sky = createSky();
scene.add(sky);
// HDR osmon: fon + mashina bo'yog'idagi aks (environment)
// ?sky=night | evening — kechki/tungi osmonni sinash uchun
const SKY_NAME = new URLSearchParams(location.search).get('sky') || 'day';
const NIGHT = SKY_NAME === 'night' || SKY_NAME === 'evening';
const SKY = { day: 'sky.exr', evening: 'sky-evening.exr', night: 'sky-night.exr' }[new URLSearchParams(location.search).get('sky')] || 'sky.exr';
new EXRLoader().load(import.meta.env.BASE_URL + 'textures/' + SKY, (t) => {
  t.mapping = THREE.EquirectangularReflectionMapping;
  scene.background = t;
  scene.environment = t;
  scene.backgroundIntensity = 1;
  scene.environmentIntensity = 0.6;
  sky.visible = false;
});
scene.fog = new THREE.Fog(0xdcebf5, 180, 900);

const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.5, 3200);
scene.add(new THREE.HemisphereLight(0xcfe6ff, 0x8a7a5a, 1.1));
const sun = new THREE.DirectionalLight(0xfff0d0, 2.6);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.0005;
sun.shadow.normalBias = 0.05;
Object.assign(sun.shadow.camera, { left: -80, right: 80, top: 80, bottom: -80, far: 400 });
scene.add(sun, sun.target);

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

const $ = (id) => document.getElementById(id);

$('creditList').innerHTML = Object.values(CARS)
  .map((c) => `<li>${c.name} — <a href="${c.url}" target="_blank">${c.author}</a></li>`)
  .join('');
$('creditsBtn').onclick = () => ($('credits').hidden = false);
$('creditsClose').onclick = () => ($('credits').hidden = true);

try {
  const status = (t) => ($('loadText').textContent = t);
  // Butun Qarshi: yo'llar bir marta, binolar/daraxtlar/jihozlar 400 m lik kataklar bilan mashina atrofida (world.js)
  const city = await createWorld(scene, status);
  const cand = roadsideCandidates(city.roadLines, city.onRoad);
  const lampsByTile = bucket(cand.lamps);
  city.addLayer(createCityLayer(scene));
  city.addLayer(createWallLayer(scene, city));
  city.addLayer(createLampLayer(scene, lampsByTile, city.collide));
  status('Daraxtlar va odamlar…');
  let nature = null;
  await Promise.all([
    createNature(scene, city, bucket(cand.trees), bucket(cand.bushes)).then((n) => (nature = n)),
    addLandmarks(scene),
    addPeople(scene, city.busStops, city.roadLines),
  ]).catch((e) => console.warn('Tabiat yuklanmadi', e));
  const furniture = await addFurniture(scene, city, lampsByTile).catch((e) => (console.warn('Jihozlar', e), { benches: [] }));
  status('Shahar qurilmoqda…');
  await city.prepare(city.start.x, city.start.z);
  $('loadText').textContent = 'Mashina yuklanmoqda…';
  const carMesh = await loadCar(new URLSearchParams(location.search).get('car') || 'cobalt').catch((e) => (console.warn(e), createCarMesh()));
  scene.add(carMesh);
  const car = new CarPhysics(city.start.x, city.start.z, city.start.heading);
  { const s = new THREE.Box3().setFromObject(carMesh).getSize(new THREE.Vector3()); car.halfW = s.x / 2; car.halfL = s.z / 2; }
  const input = createInput();
  const lights = addCarLights(carMesh, { player: true });
  const deformer = createDeformer(carMesh);
  car.onRepair = () => deformer.repair();
  const skid = createSkid(scene);
  const sound = createSound();
  let steerHold = 0; // pavorot rul qaytgach o'zi o'chadi
  $('loadText').textContent = "Ko'chadagi mashinalar va piyodalar…";
  const traffic = await createTraffic(scene, city.roadLines, NIGHT, city.signals).catch((e) => (console.warn('Traffic', e), null));
  const peds = await createPedestrians(scene, city.roadLines, city.collide, furniture.benches).catch((e) => (console.warn('Piyodalar', e), null));
  const parked = await createParked(scene, city.roadLines, city.onRoad, city.collide).catch((e) => (console.warn('Parked', e), null));
  if (import.meta.env.DEV) Object.assign(window, { car, city, carMesh, deformer, traffic, peds, camera, renderer, scene, THREE, input, sound, skid, nature, parked });

  $('loading').remove();
  $('hud').hidden = false;
  if (matchMedia('(pointer: coarse)').matches) $('touch').hidden = false;

  const restart = () => (car.onRepair?.(), Object.assign(car, { damage: 0, x: city.start.x, z: city.start.z, heading: city.start.heading, velHeading: city.start.heading, slip: 0, drift: 0, grip: 1, speed: 0, steer: 0, r: 0, vx: 0, vz: 0, gear: 1 }));
  const hud = createHud(city.roadLines, restart);
  // Kamera mashinaga yaqinroq (mashina ekranda kattaroq ko'rinadi)
  const CAM_DIST = 6.3, CAM_H = 2.0;
  let camHeading = car.heading;
  // Sichqoncha bilan kamerani aylantirish: chap tugmani bosib suring (yon/tepa), g'ildirak — yaqin/uzoq.
  // Qo'yib yuborilgach 1,5 s dan keyin kamera asta mashina orqasiga qaytadi.
  const orbit = { yaw: 0, pitch: 0, zoom: 1, drag: false, idle: 9, lx: 0, ly: 0 };
  const cv = renderer.domElement;
  cv.addEventListener('pointerdown', (e) => { if (e.button !== 0 && e.button !== 2) return; orbit.drag = true; orbit.lx = e.clientX; orbit.ly = e.clientY; cv.setPointerCapture(e.pointerId); });
  cv.addEventListener('pointermove', (e) => {
    if (!orbit.drag) return;
    orbit.yaw -= (e.clientX - orbit.lx) * 0.006;
    orbit.pitch = Math.max(-0.25, Math.min(1.1, orbit.pitch + (e.clientY - orbit.ly) * 0.004));
    orbit.lx = e.clientX; orbit.ly = e.clientY; orbit.idle = 0;
  });
  const endDrag = () => { orbit.drag = false; orbit.idle = 0; };
  cv.addEventListener('pointerup', endDrag);
  cv.addEventListener('pointercancel', endDrag);
  cv.addEventListener('contextmenu', (e) => e.preventDefault());
  cv.addEventListener('wheel', (e) => { e.preventDefault(); orbit.zoom = Math.max(0.6, Math.min(2.2, orbit.zoom * (e.deltaY > 0 ? 1.08 : 0.93))); }, { passive: false });
  camera.position.set(car.x + Math.sin(car.heading) * CAM_DIST, CAM_H, car.z + Math.cos(car.heading) * CAM_DIST);
  camera.lookAt(car.x, 1.5, car.z);
  const nav = createNav({ scene, roadLines: city.roadLines, places: city.places, camera });
  hud.nav = nav;
  if (import.meta.env.DEV) window.nav = nav;
  nav.onToggle = () => { for (const k of ['gas', 'brake', 'left', 'right', 'handbrake']) input[k] = false; };
  const clock = new THREE.Clock();

  renderer.setAnimationLoop(() => {
    const dt = Math.min(clock.getDelta(), 0.05);
    if (hud.paused || nav.open) { renderer.render(scene, camera); return; }
    car.update(dt, input, city.collide);
    traffic?.update(dt, car);
    parked?.update(dt, car);
    peds?.update(dt, car);
    car.apply(carMesh, dt);
    skid.update(dt, car);
    // Shikast: har sezilarli zarba foiz qo'shadi; kuchli zarbadan keyin avariya chiroqlari o'zi yonadi (Toshkent Drive'dagidek)
    if (car.hit > 0) {
      const add = Math.max(0, car.hit - 4) * 1.1;
      if (add > 0) { car.damage = Math.min(100, (car.damage || 0) + add); hud.showDamage(car.damage); const [lx, lz] = car.hitLocal || [0, -1]; deformer.hit(lx, lz, car.hit); }
      if (car.hit > 10) input.hazard = true;
    }
    sound.update(dt, car, input);
    // Pavorot: rul o'sha tomonga burilib, keyin qaytsa — o'zi o'chadi (haqiqiy mashinadagidek)
    if ((input.blinkL && input.left) || (input.blinkR && input.right)) steerHold = 0.4;
    else if (steerHold > 0 && !input.left && !input.right) { steerHold -= dt; if (steerHold <= 0) input.blinkL = input.blinkR = false; }
    lights.update(dt, {
      head: input.head ?? NIGHT,
      brake: (input.brake && car.speed > 0.5) || (input.handbrake && Math.abs(car.speed) > 0.3),
      reverse: car.speed < -0.3,
      left: input.blinkL || input.hazard,
      right: input.blinkR || input.hazard,
    }, NIGHT);

    // Orqadan kuzatuvchi kamera: masofa DOIM bir xil, faqat burilishda yo'nalish silliq yetib boradi.
    // Driftda kamera harakat yo'nalishiga qaraydi — mashinaning yon tomoni ko'rinadi.
    // Tezlik hissi faqat FOV orqali; tasodifiy titrash olib tashlandi (tezlikda ko'zni charchatardi).
    const camTarget = car.velHeading + car.slip * 0.35;
    let dh = camTarget - camHeading;
    dh = Math.atan2(Math.sin(dh), Math.cos(dh));
    camHeading += dh * Math.min(1, dt * 4);
    const kmh = Math.abs(car.speed) * 3.6;
    if (!orbit.drag) {
      orbit.idle += dt;
      if (orbit.idle > 1.5 || kmh > 40) { const k = Math.min(1, dt * 2.5); orbit.yaw -= Math.atan2(Math.sin(orbit.yaw), Math.cos(orbit.yaw)) * k; orbit.pitch -= orbit.pitch * k; }
    }
    const ch = camHeading + orbit.yaw, cd = CAM_DIST * orbit.zoom * Math.cos(orbit.pitch * 0.8);
    const cy = CAM_H * orbit.zoom + Math.sin(orbit.pitch) * CAM_DIST * orbit.zoom;
    // Juda yengil, silliq (shovqinsiz) tebranish — faqat 100 km/soatdan keyin, maksimal 1,5 sm
    const amp = Math.min(0.015, Math.max(0, kmh - 100) * 0.0003), tt = clock.elapsedTime;
    camera.position.set(
      carMesh.position.x + Math.sin(ch) * cd + Math.sin(tt * 7.3) * amp,
      cy + Math.sin(tt * 9.1) * amp,
      carMesh.position.z + Math.cos(ch) * cd,
    );
    const la = 3 * (1 - Math.min(1, Math.abs(Math.atan2(Math.sin(orbit.yaw), Math.cos(orbit.yaw))) * 2));
    camera.lookAt(carMesh.position.x - Math.sin(camHeading) * la, 1.1, carMesh.position.z - Math.cos(camHeading) * la);
    const fov = 50 + Math.min(10, kmh * 0.07);
    if (Math.abs(camera.fov - fov) > 0.05) { camera.fov += (fov - camera.fov) * Math.min(1, dt * 1.5); camera.updateProjectionMatrix(); }

    city.update(car.x, car.z);
    nature?.update(camera.position.x, camera.position.z);
    sky.position.copy(camera.position);
    sun.position.set(car.x + 60, 120, car.z + 40);
    sun.target.position.set(car.x, 0, car.z);

    nav.update(dt, car);
    hud.update(car, dt);
    renderer.render(scene, camera);
  });
} catch (e) {
  console.error(e);
  $('loadText').textContent = 'Xarita yuklanmadi: ' + e.message;
}

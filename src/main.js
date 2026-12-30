import * as THREE from 'three';
import { buildCity } from './city.js';
import { createCarMesh, CarPhysics } from './car.js';
import { createInput } from './input.js';
import { createSky } from './textures.js';
import { loadCar, CARS } from './carModel.js';
import { addNature, addPeople } from './nature.js';
import { createHud } from './hud.js';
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
new EXRLoader().load(import.meta.env.BASE_URL + 'textures/sky.exr', (t) => {
  t.mapping = THREE.EquirectangularReflectionMapping;
  scene.background = t;
  scene.environment = t;
  scene.backgroundIntensity = 1;
  scene.environmentIntensity = 0.6;
  sky.visible = false;
});
scene.fog = new THREE.Fog(0xdcebf5, 180, 900);

const camera = new THREE.PerspectiveCamera(65, innerWidth / innerHeight, 0.5, 3200);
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
  const city = await buildCity(scene, (s) => ($('loadText').textContent = s));
  $('loadText').textContent = 'Daraxtlar va odamlar…';
  await Promise.all([
    addNature(scene, city.props, city.collide),
    addPeople(scene, city.props.busStops, city.roadLines),
  ]).catch((e) => console.warn('Tabiat yuklanmadi', e));
  $('loadText').textContent = 'Mashina yuklanmoqda…';
  const carMesh = await loadCar(new URLSearchParams(location.search).get('car') || 'cobalt').catch((e) => (console.warn(e), createCarMesh()));
  scene.add(carMesh);
  const car = new CarPhysics(city.start.x, city.start.z, city.start.heading);
  const input = createInput();
  if (import.meta.env.DEV) Object.assign(window, { car, city, carMesh, camera, renderer, scene, THREE });

  $('loading').remove();
  $('hud').hidden = false;
  if (matchMedia('(pointer: coarse)').matches) $('touch').hidden = false;

  const restart = () => Object.assign(car, { x: city.start.x, z: city.start.z, heading: city.start.heading, speed: 0, steer: 0 });
  const hud = createHud(city.roadLines, restart);
  const camPos = new THREE.Vector3(car.x + Math.sin(car.heading) * 10, 4.5, car.z + Math.cos(car.heading) * 10);
  camera.position.copy(camPos);
  camera.lookAt(car.x, 1.5, car.z);
  const clock = new THREE.Clock();

  renderer.setAnimationLoop(() => {
    const dt = Math.min(clock.getDelta(), 0.05);
    if (hud.paused) { renderer.render(scene, camera); return; }
    car.update(dt, input, city.collide);
    car.apply(carMesh, dt);

    // Orqadan kuzatuvchi kamera
    const back = new THREE.Vector3(Math.sin(car.heading), 0, Math.cos(car.heading));
    const want = carMesh.position.clone().addScaledVector(back, 10 + Math.abs(car.speed) * 0.08).setY(4.5);
    camPos.lerp(want, Math.min(1, dt * 4));
    camera.position.copy(camPos);
    camera.lookAt(carMesh.position.x, 1.5, carMesh.position.z);

    sky.position.copy(camera.position);
    sun.position.set(car.x + 60, 120, car.z + 40);
    sun.target.position.set(car.x, 0, car.z);

    hud.update(car, dt);
    renderer.render(scene, camera);
  });
} catch (e) {
  console.error(e);
  $('loadText').textContent = 'Xarita yuklanmadi: ' + e.message;
}

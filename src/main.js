import * as THREE from 'three';
import { buildCity } from './city.js';
import { createCarMesh, CarPhysics } from './car.js';
import { createInput } from './input.js';

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xa9d4f5);
scene.fog = new THREE.Fog(0xa9d4f5, 150, 700);

const camera = new THREE.PerspectiveCamera(65, innerWidth / innerHeight, 0.5, 2000);
scene.add(new THREE.HemisphereLight(0xffffff, 0x6b7a4a, 1.2));
const sun = new THREE.DirectionalLight(0xfff2d6, 2.2);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -80, right: 80, top: 80, bottom: -80, far: 400 });
scene.add(sun, sun.target);

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

const $ = (id) => document.getElementById(id);

try {
  const city = await buildCity(scene, (s) => ($('loadText').textContent = s));
  const carMesh = createCarMesh();
  scene.add(carMesh);
  const car = new CarPhysics(city.start[0], city.start[1]);
  const input = createInput();
  if (import.meta.env.DEV) Object.assign(window, { car, city });

  $('loading').remove();
  $('hud').hidden = false;
  if (matchMedia('(pointer: coarse)').matches) $('touch').hidden = false;

  const camPos = new THREE.Vector3(car.x, 6, car.z + 12);
  const clock = new THREE.Clock();

  renderer.setAnimationLoop(() => {
    const dt = Math.min(clock.getDelta(), 0.05);
    car.update(dt, input, city.collide);
    car.apply(carMesh, dt);

    // Orqadan kuzatuvchi kamera
    const back = new THREE.Vector3(Math.sin(car.heading), 0, Math.cos(car.heading));
    const want = carMesh.position.clone().addScaledVector(back, 10 + Math.abs(car.speed) * 0.08).setY(4.5);
    camPos.lerp(want, Math.min(1, dt * 4));
    camera.position.copy(camPos);
    camera.lookAt(carMesh.position.x, 1.5, carMesh.position.z);

    sun.position.set(car.x + 60, 120, car.z + 40);
    sun.target.position.set(car.x, 0, car.z);

    $('kmh').textContent = Math.round(Math.abs(car.speed) * 3.6);
    $('dist').textContent = (car.odometer / 1000).toFixed(2).replace('.', ',') + ' km';
    renderer.render(scene, camera);
  });
} catch (e) {
  console.error(e);
  $('loadText').textContent = 'Xarita yuklanmadi: ' + e.message;
}

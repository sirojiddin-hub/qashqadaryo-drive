import * as THREE from 'three';
import { ROAD_Y } from './city.js';

// Oddiy oq "Nexia uslubidagi" sedan — keyinchalik GLB model bilan almashtiriladi
export function createCarMesh(color = 0xf2f2f2) {
  const car = new THREE.Group();
  const body = new THREE.MeshStandardMaterial({ color, metalness: 0.4, roughness: 0.4 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x223344, metalness: 0.8, roughness: 0.1 });
  const tire = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.9 });

  const base = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.6, 4.3), body);
  base.position.y = 0.6;
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.55, 2.2), glass);
  cabin.position.set(0, 1.15, -0.2);
  car.add(base, cabin);

  const lights = new THREE.MeshBasicMaterial({ color: 0xffffcc });
  const rear = new THREE.MeshBasicMaterial({ color: 0xff2222 });
  for (const s of [-0.6, 0.6]) {
    const f = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.15, 0.05), lights); f.position.set(s, 0.7, -2.16); car.add(f);
    const r = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.15, 0.05), rear); r.position.set(s, 0.7, 2.16); car.add(r);
  }

  car.userData.wheels = [];
  const wg = new THREE.CylinderGeometry(0.33, 0.33, 0.25, 16);
  wg.rotateZ(Math.PI / 2);
  for (const [x, z] of [[-0.8, -1.35], [0.8, -1.35], [-0.8, 1.35], [0.8, 1.35]]) {
    const pivot = new THREE.Group();
    pivot.position.set(x, 0.33, z);
    const w = new THREE.Mesh(wg, tire);
    w.castShadow = true;
    pivot.add(w);
    car.add(pivot);
    car.userData.wheels.push({ pivot, w, front: z < 0 });
  }
  car.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return car;
}

// Arkada uslubidagi mashina fizikasi (velosiped modeli + sirpanish)
export class CarPhysics {
  constructor(x, z, heading = 0) {
    this.x = x; this.z = z; this.heading = heading;
    this.speed = 0; this.steer = 0; this.odometer = 0;
    this.maxSpeed = 45; this.accel = 9; this.brake = 22; this.drag = 0.25;
    this.wheelBase = 2.7;
  }

  update(dt, input, collide) {
    // Gaz / tormoz / orqaga
    if (input.handbrake) {
      // Qo'l tormozi: kuchli sekinlashish, 0 dan o'tib orqaga ketmaydi
      const d = 14 * dt; // ~1,4 g — 70 km/soatdan ~1,5 soniyada to'xtaydi
      this.speed = Math.abs(this.speed) <= d ? 0 : this.speed - Math.sign(this.speed) * d;
    } else if (input.gas) this.speed += this.accel * dt * (1 - this.speed / this.maxSpeed);
    else if (input.brake) this.speed -= (this.speed > 0 ? this.brake : this.accel * 0.6) * dt;
    else this.speed -= Math.sign(this.speed) * Math.min(Math.abs(this.speed), (2 + this.drag * Math.abs(this.speed)) * dt);
    this.speed = Math.max(-8, Math.min(this.maxSpeed, this.speed));

    // Rul: tezlik oshgani sari burilish burchagi kamayadi
    const target = (input.left ? 1 : 0) - (input.right ? 1 : 0);
    const maxSteer = 0.6 / (1 + Math.abs(this.speed) / 15);
    this.steer += (target * maxSteer - this.steer) * Math.min(1, dt * 6);

    this.heading += (this.speed / this.wheelBase) * Math.tan(this.steer) * dt;
    const nx = this.x - Math.sin(this.heading) * this.speed * dt;
    const nz = this.z - Math.cos(this.heading) * this.speed * dt;

    // To'qnashuv: mashinaning old va orqa nuqtalarini tekshiramiz
    const fx = Math.sin(this.heading) * 2.1, fz = Math.cos(this.heading) * 2.1;
    if (collide(nx - fx, nz - fz) || collide(nx + fx, nz + fz)) {
      this.speed *= -0.3;
    } else {
      this.odometer += Math.hypot(nx - this.x, nz - this.z);
      this.x = nx; this.z = nz;
    }
  }

  apply(mesh, dt) {
    mesh.position.set(this.x, ROAD_Y + 0.005, this.z);
    mesh.rotation.y = this.heading;
    for (const wh of mesh.userData.wheels) {
      wh.w.rotation.x -= (this.speed / (wh.radius || 0.33)) * dt;
      if (wh.front) wh.pivot.rotation.y = this.steer;
    }
  }
}

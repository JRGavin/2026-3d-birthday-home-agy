import * as THREE from 'three';

interface ParticleEntry {
  mesh: THREE.Mesh;
  velocity: THREE.Vector3;
  age: number;
  maxAge: number;
  gravity: number;
  spin: number;
}

/** 轻量粒子特效管理器，复用共享几何体并控制数量上限，防止 GPU buffer 持续增长 */
export class CozyParticleSystem {
  public readonly group = new THREE.Group();
  private readonly items: ParticleEntry[] = [];
  private readonly maxParticles = 64;
  private readonly sparkleGeom = new THREE.OctahedronGeometry(0.032, 0);
  private readonly smokeGeom = new THREE.SphereGeometry(0.03, 6, 6);
  private readonly confettiGeom = new THREE.BoxGeometry(0.045, 0.015, 0.045);
  private readonly steamGeom = new THREE.SphereGeometry(0.025, 6, 6);
  private readonly offsetScratch = new THREE.Vector3();

  private coffeeSteamOrigin: THREE.Vector3 | null = null;
  private coffeeSteamTimeLeft = 0;
  private steamCooldown = 0;

  constructor() {
    this.group.name = 'cozy-particles';
  }

  /** 开启咖啡杯上方飘升蒸汽（持续约 20 秒后自动淡停，节省空闲开销） */
  public setCoffeeSteam(origin: THREE.Vector3 | null): void {
    this.coffeeSteamOrigin = origin ? origin.clone() : null;
    this.coffeeSteamTimeLeft = origin ? 20 : 0;
  }

  /** 在指定世界坐标处爆发金色星光（拆开礼物盒时触发） */
  public spawnGiftSparkles(origin: THREE.Vector3): void {
    for (let i = 0; i < 20; i += 1) {
      if (this.items.length >= this.maxParticles) break;
      const mat = new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? '#ffd77a' : '#ff9f87', transparent: true, opacity: 0.95 });
      const mesh = new THREE.Mesh(this.sparkleGeom, mat);
      this.offsetScratch.set((Math.random() - 0.5) * 0.25, 0.1, (Math.random() - 0.5) * 0.25);
      mesh.position.copy(origin).add(this.offsetScratch);
      const angle = Math.random() * Math.PI * 2;
      const speed = 0.6 + Math.random() * 1.1;
      this.items.push({
        mesh,
        velocity: new THREE.Vector3(Math.cos(angle) * speed, 1.3 + Math.random() * 1.1, Math.sin(angle) * speed),
        age: 0,
        maxAge: 1.1 + Math.random() * 0.45,
        gravity: 1.8,
        spin: (Math.random() - 0.5) * 8
      });
      this.group.add(mesh);
    }
  }

  /** 吹灭蜡烛时生成细腻白色轻烟 */
  public spawnCandleSmoke(origin: THREE.Vector3): void {
    for (let i = 0; i < 14; i += 1) {
      if (this.items.length >= this.maxParticles) break;
      const mat = new THREE.MeshBasicMaterial({ color: '#f3efe9', transparent: true, opacity: 0.55 });
      const mesh = new THREE.Mesh(this.smokeGeom, mat);
      this.offsetScratch.set((Math.random() - 0.5) * 0.18, 0.44, (Math.random() - 0.5) * 0.18);
      mesh.position.copy(origin).add(this.offsetScratch);
      this.items.push({
        mesh,
        velocity: new THREE.Vector3((Math.random() - 0.5) * 0.22, 0.55 + Math.random() * 0.35, (Math.random() - 0.5) * 0.22),
        age: 0,
        maxAge: 1.35,
        gravity: -0.1,
        spin: 1
      });
      this.group.add(mesh);
    }
  }

  /** 生日终章撒花彩屑特效 */
  public spawnCelebrationConfetti(origin: THREE.Vector3): void {
    const colors = ['#ffd470', '#f48b7b', '#8bc4aa', '#9cc2f5', '#f5b3d1'];
    for (let i = 0; i < 36; i += 1) {
      if (this.items.length >= this.maxParticles) break;
      const mat = new THREE.MeshBasicMaterial({ color: colors[i % colors.length], transparent: true, opacity: 0.96 });
      const mesh = new THREE.Mesh(this.confettiGeom, mat);
      this.offsetScratch.set((Math.random() - 0.5) * 0.3, 0.5, (Math.random() - 0.5) * 0.3);
      mesh.position.copy(origin).add(this.offsetScratch);
      const angle = Math.random() * Math.PI * 2;
      const spd = 0.8 + Math.random() * 2.0;
      this.items.push({
        mesh,
        velocity: new THREE.Vector3(Math.cos(angle) * spd, 2.0 + Math.random() * 1.5, Math.sin(angle) * spd),
        age: 0,
        maxAge: 2.0 + Math.random() * 0.7,
        gravity: 2.6,
        spin: (Math.random() - 0.5) * 10
      });
      this.group.add(mesh);
    }
  }

  /** 每帧更新粒子位移、缩放与透明度衰减 */
  public update(dt: number): void {
    if (this.coffeeSteamOrigin && this.coffeeSteamTimeLeft > 0) {
      this.coffeeSteamTimeLeft -= dt;
      this.steamCooldown -= dt;
      if (this.steamCooldown <= 0 && this.items.length < this.maxParticles) {
        this.steamCooldown = 0.38;
        const mat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.38 });
        const puff = new THREE.Mesh(this.steamGeom, mat);
        this.offsetScratch.set((Math.random() - 0.5) * 0.04, 0, (Math.random() - 0.5) * 0.04);
        puff.position.copy(this.coffeeSteamOrigin).add(this.offsetScratch);
        this.items.push({
          mesh: puff,
          velocity: new THREE.Vector3((Math.random() - 0.5) * 0.06, 0.32, (Math.random() - 0.5) * 0.06),
          age: 0,
          maxAge: 1.35,
          gravity: -0.04,
          spin: 0.5
        });
        this.group.add(puff);
      }
    }

    for (let i = this.items.length - 1; i >= 0; i -= 1) {
      const p = this.items[i];
      p.age += dt;
      if (p.age >= p.maxAge) {
        this.group.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        this.items.splice(i, 1);
        continue;
      }
      p.velocity.y -= p.gravity * dt;
      p.mesh.position.addScaledVector(p.velocity, dt);
      p.mesh.rotation.x += p.spin * dt;
      p.mesh.rotation.y += p.spin * dt;
      const ratio = 1 - p.age / p.maxAge;
      const mat = p.mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = Math.max(0, ratio * 0.9);
      p.mesh.scale.setScalar(0.6 + ratio * 0.6);
    }
  }
}

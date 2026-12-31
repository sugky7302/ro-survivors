import * as THREE from 'three';

const BURST_MS = 650;
const PARTICLES = 36;

/** 建立柔光或四象限準星。直接產生像素，避免依賴瀏覽器畫布。 */
function goldTexture(kind: 'spark' | 'aura'): THREE.DataTexture {
  const size = kind === 'spark' ? 48 : 256;
  const pixels = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    const x = i % size + 0.5 - size / 2;
    const y = Math.floor(i / size) + 0.5 - size / 2;
    const r = Math.hypot(x, y);
    const glow = Math.max(0, 1 - r / (size / 2));
    const outer = Math.max(0, Math.min(1, 3 - Math.abs(r - 108)));
    const inner = Math.min(Math.abs(x), Math.abs(y)) > 22 ? Math.max(0, Math.min(1, 2.5 - Math.abs(r - 88))) : 0;
    const halo = Math.max(0, 1 - Math.abs(r - 98) / (r > 98 ? 18 : 48));
    const spark = kind === 'spark';
    pixels[i * 4] = 255;
    pixels[i * 4 + 1] = spark ? 180 + 75 * glow : 208 + 35 * inner;
    pixels[i * 4 + 2] = spark ? 215 * glow * glow : 68 + 104 * inner;
    pixels[i * 4 + 3] = 255 * (spark ? glow * glow : Math.max(outer * 0.9, inner, halo * 0.22));
  }
  const texture = new THREE.DataTexture(pixels, size, size);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

/** 心神凝聚共用一組粒子、偵測波和準星。爆發由施放驅動，光環只跟隨實際增益。 */
export class ConcentrationVisuals {
  private readonly group = new THREE.Group();
  private readonly spark = goldTexture('spark');
  private readonly reticle = goldTexture('aura');
  private readonly particles = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial({
      map: this.spark, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
    }), PARTICLES,
  );
  private readonly wave = new THREE.Mesh(
    new THREE.RingGeometry(0.75, 1, 64).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      color: 0xfff3b0, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
    }),
  );
  private readonly aura = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2, 10, 10).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: this.reticle, transparent: true, depthWrite: false, toneMapped: false }),
  );
  private readonly position = new THREE.Vector3();
  private readonly size = new THREE.Vector3();
  private readonly transform = new THREE.Matrix4();
  private age = BURST_MS;
  private elapsed = 0;
  private fade = 0;

  /** 將特效掛到場景。地面取樣沿用角色高度來源，擁有者離場時須呼叫 dispose。 */
  constructor(parent: THREE.Group, private readonly camera: THREE.Camera,
    private readonly ground: (x: number, y: number) => number) {
    this.group.name = 'concentration';
    this.group.visible = false;
    this.particles.name = 'concentration-sparks';
    this.wave.name = 'concentration-wave';
    this.aura.name = 'concentration-aura';
    this.particles.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.particles.frustumCulled = false;
    this.group.add(this.particles, this.wave, this.aura);
    parent.add(this.group);
  }

  /** 成功重施時僅重啟爆發，不中斷仍有效的準星。 */
  cast(): void {
    this.age = 0;
  }

  /** 倒帶、死亡或進入劇情時立即隱藏，避免舊光環殘留。 */
  clear(): void {
    this.group.visible = false;
    this.age = BURST_MS;
    this.elapsed = this.fade = 0;
  }

  /** 依戰鬥時間推進。暫停傳入零，恢復存檔時只呈現現有增益。 */
  update(x: number, z: number, tile: number, active: boolean, dtMs: number,
    opacity: number, reduced: boolean, low: boolean): void {
    if (!active && !this.fade && this.age === BURST_MS) return;
    this.age = Math.min(BURST_MS, this.age + dtMs);
    this.elapsed += dtMs / 1000;
    this.fade += ((active ? 1 : 0) - this.fade) * (1 - Math.exp(-dtMs / 125));
    if (!active && this.fade < 0.01) this.fade = 0;
    this.group.visible = opacity > 0 && (this.fade > 0 || this.age < BURST_MS);
    if (!this.group.visible) return;
    this.group.position.set(x, this.ground(x, z), z);
    this.aura.visible = this.fade > 0;
    this.aura.material.opacity = this.fade * opacity * 0.65;
    this.aura.rotation.y = reduced ? 0 : this.elapsed * 0.8;
    const pulse = reduced ? 1 : 1 + Math.sin(this.elapsed * 3.5) * 0.04;
    if (this.aura.visible) this.placeRing(this.aura, tile * 0.72 * pulse);
    const progress = this.age / BURST_MS;
    this.wave.visible = progress < 1;
    this.particles.visible = this.wave.visible && !reduced;
    if (!this.wave.visible) return;
    this.wave.material.opacity = (1 - progress) * (reduced ? 0.32 : 0.85) * opacity;
    const radius = reduced ? 1.5 : 1.5 - 1.3 * (1 - progress) ** 3;
    this.placeRing(this.wave, tile * radius);
    if (!this.particles.visible) return;
    this.particles.count = low ? 12 : PARTICLES;
    this.particles.material.opacity = Math.sin(progress * Math.PI) * opacity;
    // 固定散布讓重播一致，也避免消耗遊戲亂數。低畫質仍涵蓋整圈。
    for (let i = 0; i < this.particles.count; i++) {
      const delay = (i * 0.37 % 1) * 0.15;
      const t = Math.max(0, (progress - delay) / (1 - delay));
      const angle = i * 2.39996 + t * 2.2;
      const r = ((1.2 + (i * 0.71 % 1) * 0.6) * (1 - t ** 0.7) + 0.15) * tile;
      this.position.set(Math.cos(angle) * r, t * (1.2 + (i * 0.53 % 1) * 1.5) * tile, Math.sin(angle) * r);
      this.size.setScalar(tile * 0.28);
      this.particles.setMatrixAt(i, this.transform.compose(this.position, this.camera.quaternion, this.size));
    }
    this.particles.instanceMatrix.needsUpdate = true;
  }

  /** 將圓環頂點貼合坡面，保留深度測試使牆體能遮住特效。 */
  private placeRing(mesh: THREE.Mesh, radius: number): void {
    mesh.scale.set(radius, 1, radius);
    const { x, y, z } = this.group.position;
    const cos = Math.cos(mesh.rotation.y) * radius, sin = Math.sin(mesh.rotation.y) * radius;
    const positions = mesh.geometry.getAttribute('position');
    for (let i = 0; i < positions.count; i++) {
      const u = positions.getX(i), v = positions.getZ(i);
      const height = this.ground(x + cos * u + sin * v, z + cos * v - sin * u);
      positions.setY(i, height - y + 0.7);
    }
    positions.needsUpdate = true;
  }

  /** 移除場景節點，並釋放共用過的貼圖、實例緩衝、幾何與材質。 */
  dispose(): void {
    this.group.removeFromParent();
    this.particles.dispose();
    for (const mesh of [this.particles, this.wave, this.aura]) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    this.spark.dispose();
    this.reticle.dispose();
  }
}

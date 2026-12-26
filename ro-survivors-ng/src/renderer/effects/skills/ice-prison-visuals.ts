import {
  BufferGeometry, CylinderGeometry, Float32BufferAttribute, FrontSide, type Group,
  InstancedMesh, Object3D, ShaderMaterial, type Texture,
} from 'three';
import { impactGroundMark, type ImpactGround } from './impact-vfx';
import type { IcePrisonModel } from './ice-prison-model';
import type { WizardEffectMotion } from './wizard-talent-geometry';

export const ICE_PRISON_FRACTURE_MS = 308;
export const ICE_PRISON_DISPLAY_MS = 1_080;
const COLUMN_COUNT = 6;
const SHARD_COUNT = 21;
const FRACTURE = ICE_PRISON_FRACTURE_MS / ICE_PRISON_DISPLAY_MS;

const VERTEX = `
  varying vec2 surfaceUv;
  varying vec3 normalAt;
  varying vec3 eye;
  varying float height;
  void main() {
    surfaceUv=uv;
    height=position.y;
    vec4 at=instanceMatrix*vec4(position,1.);
    // 以矩陣未使用的分量傳地形根深。只拉長底部，不改晶尖。
    at.y-=instanceMatrix[0].w*(1.-smoothstep(.0,.15,height));
    at.w=1.;
    vec4 view=modelViewMatrix*at;
    eye=-view.xyz;
    normalAt=normalize(normalMatrix*mat3(instanceMatrix)*normal);
    gl_Position=projectionMatrix*view;
  }
`;

const FRAGMENT = `
  uniform sampler2D atlas;
  uniform bool baked;
  uniform float alpha;
  uniform float flash;
  varying vec2 surfaceUv;
  varying vec3 normalAt;
  varying vec3 eye;
  varying float height;
  void main() {
    float light=dot(normalize(normalAt),normalize(vec3(-.48,.7,.48)))*.5+.5;
    float rim=pow(1.-max(0.,dot(normalize(normalAt),normalize(eye))),2.6);
    float grain=.5+.5*sin(surfaceUv.x*28.+surfaceUv.y*19.)*sin(surfaceUv.y*41.);
    vec3 fallback=mix(vec3(.33,.42,.65),vec3(.88,.92,.98),light*.8+grain*.2);
    vec4 pigment=baked?texture2D(atlas,surfaceUv):vec4(fallback,.94);
    vec3 ice=pigment.rgb*(.86+.14*light);
    ice=mix(ice,vec3(.84,.96,1.),rim*.19+flash*.54);
    gl_FragColor=vec4(ice,alpha*pigment.a);
  }
`;

/** 在模型還在下載或失敗時保留可讀的藍紫冰柱剪影。 */
function makeshiftIce(shard: boolean): BufferGeometry {
  const geometry = new CylinderGeometry(.02, .72, 1, 6, 3);
  if (!shard) geometry.translate(0, .5, 0);
  const positions = geometry.getAttribute('position');
  const changed = new Float32Array(positions.count * 3);
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i), y = positions.getY(i), z = positions.getZ(i);
    changed.set([x + y * .24, y, z * .84], i * 3);
  }
  geometry.setAttribute('position', new Float32BufferAttribute(changed, 3));
  geometry.computeVertexNormals();
  return geometry;
}

/** 批次使用一份幾何與材質，圖層過期時只回收本次持有的實例。 */
function iceBatch(group: Group, count: number, name: string, geometry?: BufferGeometry,
  atlas?: Texture): InstancedMesh<BufferGeometry, ShaderMaterial> {
  const batch = new InstancedMesh(geometry ?? makeshiftIce(name === 'ice-prison-chip'), new ShaderMaterial({
    vertexShader: VERTEX, fragmentShader: FRAGMENT, side: FrontSide, transparent: true, depthWrite: false,
    uniforms: { alpha: { value: 1 }, atlas: { value: atlas ?? null }, baked: { value: Boolean(atlas) }, flash: { value: 0 } },
  }), count);
  batch.name = name;
  batch.userData['borrowedGeometry'] = Boolean(geometry);
  batch.userData['wizardAlpha'] = 1;
  batch.frustumCulled = false;
  batch.renderOrder = .82;
  group.add(batch);
  return batch;
}

/** 規劃各柱腳的坡度與補土深度。快速位移期間也各自重新取樣。 */
export function iceRootSupport(ground: ImpactGround, x: number, y: number, radius: number) {
  const step = Math.max(4, radius * .76);
  const origin = ground(x, y);
  const slopeX = (ground(x + step, y) - ground(x - step, y)) / (step * 2);
  const slopeY = (ground(x, y + step) - ground(x, y - step)) / (step * 2);
  let low = 0, high = 0;
  for (const dx of [-step, 0, step]) {
    for (const dz of [-step, 0, step]) {
      const residual = ground(x + dx, y + dz) - (origin + dx * slopeX + dz * slopeY);
      low = Math.min(low, residual);
      high = Math.max(high, residual);
    }
  }
  return { y: origin + high + 2, slopeX, slopeY, skirt: high - low + 9 };
}

/** 逐根對坡面傾斜根部，晶柱上方依然保持垂直。只有延長的根部穿過地表。 */
function columnMatrix(pose: Object3D, ground: ImpactGround, x: number, y: number,
  width: number, height: number, angle: number, tilt: number): void {
  const foot = iceRootSupport(ground, x, y, width);
  pose.position.set(x, foot.y, y);
  pose.rotation.set(Math.sin(angle) * tilt, -angle, Math.cos(angle) * tilt);
  pose.scale.set(width, height, width);
  pose.updateMatrix();
  const matrix = pose.matrix.elements;
  matrix[1] += foot.slopeX * matrix[0]! + foot.slopeY * matrix[2]!;
  matrix[9] += foot.slopeX * matrix[8]! + foot.slopeY * matrix[10]!;
  matrix[3] = foot.skirt;
}

/** 依真實作用半徑依序升柱、合攏並保留完整停頓，碎冰與霜痕各自退場。 */
export function addIcePrisonVisual(
  group: Group, ground: ImpactGround, x: number, y: number, radius: number, closing: boolean,
  player: { readonly x: number; readonly y: number } | undefined,
  model: IcePrisonModel | undefined, lowQuality: boolean,
): WizardEffectMotion {
  const mark = impactGroundMark(group, ground, x, y, radius, 'frost');
  mark.name = 'ice-prison-seal';
  const columns = iceBatch(group, COLUMN_COUNT, 'ice-prison-pillar', model?.pillar, model?.atlas);
  const chips = closing ? undefined : iceBatch(group, lowQuality ? 10 : SHARD_COUNT, 'ice-prison-chip', model?.shard, model?.atlas);
  const pose = new Object3D();
  // 讓冰柱之間的空隙面向玩家，片體不會越過命中的圓形邊界。
  const gap = player ? Math.atan2(player.y - y, player.x - x) - Math.PI / 6 : Math.PI / 6;
  return (progress, reduced) => {
    const split = closing || reduced ? 0 : Math.max(0, (progress - FRACTURE) / .26);
    const close = Math.max(0, (progress - .50) / .50);
    const reach = radius * (closing && !reduced ? .81 - .16 * close * close : .65);
    const light = closing ? 0 : Math.max(0, 1 - progress * 18) * (reduced ? .34 : .81);
    const elapsed = progress * ICE_PRISON_DISPLAY_MS;
    mark.material.uniforms['time']!.value = closing ? -.12 : elapsed / 940;
    mark.material.uniforms['alpha']!.value = closing ? .76 :
      Math.min(1, (1 - progress) * 3.8) * (reduced ? .66 : 1);
    mark.material.uniforms['iceDetail']!.value = lowQuality ? 0 : 1;
    columns.material.uniforms['flash']!.value = light;
    columns.visible = split < 1;
    if (columns.visible) {
      for (let i = 0; i < columns.count; i++) {
        const angle = gap + i * Math.PI / 3;
        const px = x + Math.cos(angle) * reach, py = y + Math.sin(angle) * reach;
        const sequence = Math.min(1, Math.max(0, progress * 3.6 - i * .25));
        const rise = closing && !reduced ? .045 + .955 * (1 - (1 - sequence) ** 2) : 1;
        // 後方高塔、前方低牆，保留怪物及傷害數字的中央窗。
        const rear = .5 - .5 * Math.sin(angle);
        const height = radius * (.56 + .65 * rear + .13 * (i % 2)) * rise * (1 - split * .82);
        const width = radius * (.155 + .031 * (i % 3)) * (1 - split * .68);
        columnMatrix(pose, ground, px, py, width, height, angle, split * .63);
        columns.setMatrixAt(i, pose.matrix);
      }
      columns.instanceMatrix.needsUpdate = true;
    }
    if (chips) animateShards(chips, pose, ground, x, y, radius, (elapsed - ICE_PRISON_FRACTURE_MS) / 580, gap, reduced);
  };
}

/** 大塊碎冰拋起、落地、滑減速，在同一批次中保留原模型的貼圖。 */
function animateShards(chips: InstancedMesh<BufferGeometry, ShaderMaterial>, pose: Object3D, ground: ImpactGround,
  x: number, y: number, radius: number, flight: number, gap: number, reduced: boolean): void {
  chips.visible = flight >= 0 && flight < 1.25;
  if (!chips.visible) return;
  const t = reduced ? .91 : Math.min(1.08, flight);
  chips.material.uniforms['flash']!.value = reduced ? 0 : Math.max(0, 1 - t * 3) * .31;
  chips.userData['wizardAlpha'] = (reduced ? .74 : 1) * Math.min(1, (1.25 - flight) * 3.6);
  for (let i = 0; i < chips.count; i++) {
    const band = i % COLUMN_COUNT, seed = ((i * 41 + 23) % 89) / 89;
    const angle = gap + band * Math.PI / 3 + (seed - .5) * .55;
    const land = .54 + seed * .16;
    const landed = Math.max(0, (t - land) / (1 - land));
    const jump = Math.min(t, land);
    const range = radius * (.56 + jump * (.63 + .36 * seed) + .125 * (1 - Math.max(0, 1 - landed) ** 2));
    const px = x + range * Math.cos(angle), py = y + range * Math.sin(angle);
    const lift = Math.max(0, 470 * t * (land - t));
    const flip = Math.min(1, t / land);
    const height = 25 + seed * 30;
    pose.position.set(px, ground(px, py) + lift + (height * .42) * (1 - flip) + 7, py);
    pose.rotation.set(angle * .22 + flip * 1.2, -angle + flip * 6, flip * (1.4 + seed));
    pose.scale.set(8 + seed * 10, height, 7 + seed * 9);
    pose.updateMatrix();
    chips.setMatrixAt(i, pose.matrix);
  }
  chips.instanceMatrix.needsUpdate = true;
}

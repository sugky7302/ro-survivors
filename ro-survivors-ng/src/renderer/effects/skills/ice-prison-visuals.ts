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
const SHARD_COUNT = 32;

/** 單塊碎冰的出射與落地資料。同一施放內固定，畫面更新不再抽樣。 */
interface IceShard {
  readonly angle: number;
  readonly origin: number;
  readonly reach: number;
  readonly lift: number;
  readonly arc: number;
  readonly airMs: number;
  readonly lifeMs: number;
  readonly width: number;
  readonly height: number;
  readonly depth: number;
  readonly spin: number;
  readonly tilt: number;
  readonly dust: boolean;
}

const VERTEX = `
  varying vec2 surfaceUv;
  varying vec3 normalAt;
  varying vec3 eye;
  varying float height;
  varying vec2 fragmentStyle;
  void main() {
    surfaceUv=uv;
    height=position.y;
    vec4 at=instanceMatrix*vec4(position,1.);
    // 以矩陣未使用的分量傳地形根深。只拉長底部，不改晶尖。
    at.y-=instanceMatrix[0].w*(1.-smoothstep(.0,.15,height));
    at.w=1.;
    fragmentStyle=vec2(instanceMatrix[1].w,instanceMatrix[2].w);
    vec4 view=modelViewMatrix*at;
    eye=-view.xyz;
    mat3 basis=mat3(instanceMatrix);
    vec3 squared=vec3(dot(basis[0],basis[0]),dot(basis[1],basis[1]),dot(basis[2],basis[2]));
    normalAt=normalize(normalMatrix*basis*(normal/max(vec3(.0001),squared)));
    gl_Position=projectionMatrix*view;
  }
`;

const FRAGMENT = `
  uniform sampler2D atlas;
  uniform bool baked;
  uniform float alpha;
  uniform float flash;
  uniform float crack;
  uniform bool shards;
  varying vec2 surfaceUv;
  varying vec3 normalAt;
  varying vec3 eye;
  varying float height;
  varying vec2 fragmentStyle;
  void main() {
    vec3 n=normalize(normalAt);
    vec3 key=normalize(vec3(-.48,.7,.48));
    float light=dot(n,key)*.5+.5;
    float rim=pow(1.-max(0.,dot(n,normalize(eye))),2.6);
    float grain=.5+.5*sin(surfaceUv.x*28.+surfaceUv.y*19.)*sin(surfaceUv.y*41.);
    if(shards) {
      float spec=pow(max(0.,dot(n,normalize(key+normalize(eye)))),11.);
      float edge=pow(rim,.62);
      vec3 body=mix(vec3(.29,.37,.58),vec3(.78,.89,.98),smoothstep(.25,.84,light));
      body*=.85+.15*grain;
      vec3 reflected=mix(body,vec3(.91,.98,1.),clamp(spec*.60+edge*.21+fragmentStyle.y,0.,.93));
      gl_FragColor=vec4(reflected,alpha*fragmentStyle.x);
      return;
    }
    vec3 fallback=mix(vec3(.33,.42,.65),vec3(.88,.92,.98),light*.8+grain*.2);
    vec4 pigment=baked?texture2D(atlas,surfaceUv):vec4(fallback,.94);
    vec3 ice=pigment.rgb*(.86+.14*light);
    float vein=abs(sin(height*16.+surfaceUv.x*28.+sin(surfaceUv.y*30.)*.57));
    ice=mix(ice,vec3(.90,.97,1.),crack*(1.-smoothstep(.018,.16,vein))*.77);
    ice=mix(ice,vec3(.84,.96,1.),rim*.19+flash*.54);
    gl_FragColor=vec4(ice,alpha*pigment.a);
  }
`;

/** 在模型還在下載或失敗時保留可讀的藍紫冰柱剪影。 */
function makeshiftIce(): BufferGeometry {
  const geometry = new CylinderGeometry(.02, .72, 1, 6, 3).translate(0, .5, 0);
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

/** 繪製八個方向不同的平面，讓碎冰轉身時保留尖角與明暗切面。 */
function angularIceFragment(): BufferGeometry {
  const positions: number[] = [], uvs: number[] = [];
  const ridge = [[-.57, -.06, -.24], [.22, .04, -.44], [.51, .11, .17], [-.19, -.12, .43]];
  const tip = [.11, .65, -.12], base = [-.23, -.50, .11];
  for (let i = 0; i < ridge.length; i++) {
    const from = ridge[i]!, to = ridge[(i + 1) % ridge.length]!;
    positions.push(...from, ...tip, ...to, ...from, ...to, ...base);
    uvs.push(0, .4, .48, 1, 1, .5, 0, .4, 1, .5, .36, 0);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  geometry.computeVertexNormals();
  return geometry;
}

/** 批次使用一份幾何與材質，圖層過期時只回收本次持有的實例。 */
export function iceBatch(group: Group, count: number, name: string, geometry?: BufferGeometry,
  atlas?: Texture): InstancedMesh<BufferGeometry, ShaderMaterial> {
  const shards = name === 'ice-prison-chip';
  const batch = new InstancedMesh(geometry ?? (shards ? angularIceFragment() : makeshiftIce()), new ShaderMaterial({
    vertexShader: VERTEX, fragmentShader: FRAGMENT, side: FrontSide, transparent: true, depthWrite: false,
    uniforms: { alpha: { value: 1 }, atlas: { value: atlas ?? null }, baked: { value: Boolean(atlas) },
      flash: { value: 0 }, crack: { value: 0 }, shards: { value: shards } },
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
export function columnMatrix(pose: Object3D, ground: ImpactGround, x: number, y: number,
  width: number, height: number, angle: number, tilt: number): void {
  const foot = iceRootSupport(ground, x, y, width);
  pose.position.set(x, foot.y, y);
  pose.rotation.set(Math.sin(angle) * tilt, -angle, -Math.cos(angle) * tilt);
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
  const chips = closing ? undefined : iceBatch(group, lowQuality ? 10 : SHARD_COUNT, 'ice-prison-chip');
  const pose = new Object3D();
  // 讓冰柱之間的空隙面向玩家，片體不會越過命中的圓形邊界。
  const gap = player ? Math.atan2(player.y - y, player.x - x) - Math.PI / 6 : Math.PI / 6;
  const shards = chips ? planIceShards(chips.count, gap, radius) : [];
  return (progress, reduced) => {
    const elapsed = progress * ICE_PRISON_DISPLAY_MS;
    const fractureAge = elapsed - ICE_PRISON_FRACTURE_MS;
    const split = closing || reduced ? 0 : Math.max(0, fractureAge / 164);
    const burst = closing || fractureAge < 0 ? 0 : Math.max(0, 1 - fractureAge / 107) ** 1.55;
    const close = Math.max(0, (progress - .45) / .55);
    const reach = radius * (closing && !reduced ? .754 - .148 * close * close : .606 + Math.min(1, split) * .065);
    const light = closing ? 0 : Math.max(0, 1 - progress * 20) * .68 + burst;
    mark.material.uniforms['time']!.value = closing ? -.12 : elapsed / 940;
    mark.material.uniforms['alpha']!.value = closing ? .76 :
      Math.min(1, (1 - progress) * 3.8) * (reduced ? .66 : 1);
    mark.material.uniforms['iceDetail']!.value = lowQuality ? 0 : 1;
    columns.material.uniforms['flash']!.value = light * (reduced ? .37 : 1);
    columns.material.uniforms['crack']!.value = (reduced ? .35 : 1) * burst;
    columns.visible = split < 1;
    if (columns.visible) {
      for (let i = 0; i < columns.count; i++) {
        const angle = gap + i * Math.PI / 3;
        const px = x + Math.cos(angle) * reach, py = y + Math.sin(angle) * reach;
        const sequence = Math.min(1, Math.max(0, progress * 3.6 - i * .25));
        const rise = closing && !reduced ? .045 + .955 * (1 - (1 - sequence) ** 2) : 1;
        // 後方高塔、前方低牆，保留怪物及傷害數字的中央窗。
        const rear = .5 - .5 * Math.sin(angle);
        const height = radius * (.56 + .65 * rear + .13 * (i % 2)) * rise * (1 - split * .78);
        // 預備位置最靠外。用剩餘的半徑限制柱寬，保持判定邊界。
        const width = Math.min(radius * (.246 + .029 * (i % 3)), radius * .99 - reach) * (1 - split * .58);
        columnMatrix(pose, ground, px, py, width, height, angle, split * .36);
        columns.setMatrixAt(i, pose.matrix);
      }
      columns.instanceMatrix.needsUpdate = true;
    }
    if (chips) animateIceShards(chips, pose, ground, x, y, shards, fractureAge, reduced);
  };
}

/** 以固定亂數序列分散出射角、尺寸與飛行時間。大塊保留到落地，冰屑只閃過一次。 */
export function planIceShards(count: number, facing: number, radius: number): readonly IceShard[] {
  let seed = 173;
  /** 在本次取樣序列內產生固定的小數。 */
  const sample = (): number => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 0x100000000;
  };
  return Array.from({ length: count }, (_, i) => {
    const dust = i >= 22;
    const size = i < 6 ? 21 + sample() * 15 : i < 14 ? 11 + sample() * 11 :
      dust ? 2.5 + sample() * 3.5 : 6 + sample() * 6;
    const angle = facing + (i % COLUMN_COUNT) * Math.PI / 3 + (sample() - .5) * 1.06;
    return {
      angle, dust, origin: radius * (.40 + .29 * sample()), reach: radius * (.26 + .68 * sample()),
      lift: 24 + 79 * sample(), arc: 29 + 94 * sample(), airMs: 275 + 202 * sample(),
      lifeMs: dust ? 118 + 142 * sample() : 472 + 230 * sample(),
      width: size, height: size * (1.02 + sample() * .83), depth: size * (.56 + sample() * .61),
      spin: (sample() - .5) * 13, tilt: (sample() - .5) * 7,
    };
  });
}

/** 在同一個實例批次更新翻滾與滑動，保留地形高度與各片各自的消散時間。 */
export function animateIceShards(chips: InstancedMesh<BufferGeometry, ShaderMaterial>, pose: Object3D, ground: ImpactGround,
  x: number, y: number, shards: readonly IceShard[], age: number, reduced: boolean): void {
  chips.visible = age >= 0 && age < 702;
  if (!chips.visible) return;
  chips.userData['wizardAlpha'] = reduced ? .62 : 1;
  for (let i = 0; i < chips.count; i++) {
    const shard = shards[i]!;
    const step = reduced ? 1 : Math.min(1, age / shard.airMs);
    const skid = reduced ? 0 : 1 - Math.max(0, 1 - Math.max(0, age - shard.airMs) / 140) ** 2;
    const range = shard.origin + shard.reach * (reduced ? .23 : step * (1.27 - .27 * step) + .17 * skid);
    const px = x + range * Math.cos(shard.angle), py = y + range * Math.sin(shard.angle);
    const lift = (1 - step) * (shard.lift + 4 * shard.arc * step);
    pose.position.set(px, ground(px, py) + lift + shard.width * .43 + 3, py);
    pose.rotation.set(shard.angle * .7 + shard.tilt * step, -shard.angle + shard.spin * step,
      .53 + shard.tilt * step * .65);
    pose.scale.set(shard.width, shard.height, shard.depth);
    pose.updateMatrix();
    // 以一般仿射矩陣不使用的分量傳透明度和短亮光，維持兩個冰體繪製批次。
    pose.matrix.elements[7] = shard.dust && reduced ? 0 :
      Math.max(0, Math.min(1, (shard.lifeMs - age) / (shard.dust ? 76 : 154)));
    pose.matrix.elements[11] = reduced ? 0 :
      Math.max(0, 1 - age / 156) * (shard.dust ? .93 : .32);
    chips.setMatrixAt(i, pose.matrix);
  }
  chips.instanceMatrix.needsUpdate = true;
}

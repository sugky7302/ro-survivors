import {
  BufferGeometry, type Camera, DoubleSide, Float32BufferAttribute, type Group, Mesh, Object3D, ShaderMaterial, Vector3,
} from 'three';
import { animateIceShards, columnMatrix, iceBatch, planIceShards } from './ice-prison-visuals';
import type { IcePrisonModel } from './ice-prison-model';
import { impactGroundMark } from './impact-vfx';
import type { WizardEffectMotion, WizardGround } from './wizard-talent-geometry';

export const NEEDLE_BOLT_MS = 175;
const NEEDLE_MS = 710;

/** 雷光由同一批次繪製。細支線只參與表現，落點一律由模擬事件提供。 */
interface ArcStroke {
  readonly path: readonly Vector3[];
  readonly width: number;
}

const ARC_VERT = `
  varying vec2 page;
  void main() {
    page=uv;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  }
`;
const ARC_FRAG = `
  varying vec2 page;
  uniform float alpha;
  uniform float pulse;
  void main() {
    float edge=abs(page.y*2.-1.);
    float filament=1.-smoothstep(.13,.53,edge);
    float halo=1.-smoothstep(.39,1.,edge);
    vec3 struck=mix(vec3(.48,.31,.82),vec3(.94,.91,1.),filament);
    gl_FragColor=vec4(struck,alpha*(filament*.87+halo*.29)*(.66+pulse*.34));
  }
`;

/** 沿折線建立帶連續接縫的雷光帶。斜向相機可讀，同一批次合併主幹與支線。 */
function arcMesh(group: Group, strokes: readonly ArcStroke[], camera?: Camera): Mesh<BufferGeometry, ShaderMaterial> {
  const vertices: number[] = [], uv: number[] = [];
  const indices: number[] = [];
  const view = camera?.getWorldDirection(new Vector3()) ?? new Vector3(.1, -.7, -.7);
  const tangent = new Vector3(), lateral = new Vector3();
  for (const { path, width } of strokes) {
    for (let i = 0; i < path.length; i++) {
      const point = path[i]!;
      tangent.subVectors(path[Math.min(i + 1, path.length - 1)]!, path[Math.max(0, i - 1)]!);
      lateral.crossVectors(tangent, view).normalize().multiplyScalar(width * (1 - .28 * i / path.length));
      const base = vertices.length / 3;
      vertices.push(point.x + lateral.x, point.y + lateral.y, point.z + lateral.z,
        point.x - lateral.x, point.y - lateral.y, point.z - lateral.z);
      uv.push(i / path.length, 0, i / path.length, 1);
      if (i) indices.push(base - 2, base - 1, base, base - 1, base + 1, base);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  const mesh = new Mesh(geometry, new ShaderMaterial({
    vertexShader: ARC_VERT, fragmentShader: ARC_FRAG, side: DoubleSide, forceSinglePass: true,
    depthWrite: false, transparent: true, uniforms: { alpha: { value: 0 }, pulse: { value: 0 } },
  }));
  mesh.name = 'thunder-needle-trunk';
  mesh.renderOrder = .78;
  group.add(mesh);
  return mesh;
}

/** 主幹在命中點閉合。額外折點只改變雷光輪廓。 */
function chainPath(hits: readonly Vector3[], ground: WizardGround): Vector3[] {
  const points = [hits[0]!];
  for (let i = 1; i < hits.length; i++) {
    const from = hits[i - 1]!, to = hits[i]!;
    const dx = to.x - from.x, dz = to.z - from.z;
    const distance = Math.hypot(dx, dz);
    const count = Math.max(1, Math.ceil(distance / 33));
    for (let j = 1; j < count; j++) {
      const phase = j / count, jiggle = Math.min(17, distance * .24) * (j % 2 ? 1 : -1);
      const x = from.x + dx * phase - dz * jiggle / distance;
      const z = from.z + dz * phase + dx * jiggle / distance;
      points.push(new Vector3(x, ground(x, z) + 60 + (j % 2 ? 15 : 0), z));
    }
    points.push(to);
  }
  return points;
}

/** 以實際敵人座標畫落雷、沿線引電與冰屑。冰針使用冰牢的共用貼圖和逐柱地形支撐。 */
export function addThunderIceNeedleVisual(
  group: Group, ground: WizardGround, x: number, y: number,
  targets: readonly { readonly x: number; readonly y: number }[], model?: IcePrisonModel, camera?: Camera, low = false,
): WizardEffectMotion {
  const hits = (targets.length ? targets : [{ x, y }]).map(p => new Vector3(p.x, ground(p.x, p.y) + 46, p.y));
  const center = hits[0]!;
  const vertical = [new Vector3(x - 52, center.y + 207, y - 31), new Vector3(x - 10, center.y + 174, y + 9),
    new Vector3(x - 36, center.y + 131, y - 9), new Vector3(x + 21, center.y + 89, y - 24),
    new Vector3(x - 13, center.y + 47, y + 10), center];
  const strokes: ArcStroke[] = [{ path: vertical, width: 17 }];
  const path = chainPath(hits, ground);
  if (path.length > 1) strokes.push({ path, width: 12 });
  for (const side of low ? [1] : [-1, 1]) {
    const fork = vertical[side < 0 ? 2 : 3]!;
    strokes.push({ width: 7, path: [fork, new Vector3(x + side * 62, center.y + 71, y - 16),
      new Vector3(x + side * 83, ground(x + side * 83, y + 12) + 23, y + 12)] });
  }
  const bolt = arcMesh(group, strokes, camera);
  const bridge = path.slice(1, -1).filter((p, i) => i % 2 === 0 && !hits.includes(p));
  const needles = [...hits, ...bridge];
  const pins = iceBatch(group, needles.length, bridge.length ? 'thunder-bridge-needle' : 'thunder-ice-needle',
    model?.pillar, model?.atlas);
  const marks = hits.map(point => {
    const mesh = impactGroundMark(group, ground, point.x, point.z, 46, 'frost');
    mesh.name = 'thunder-needle-hit';
    return mesh;
  });
  const shards = iceBatch(group, low ? 8 : 24, 'ice-prison-chip');
  const scatter = planIceShards(shards.count, .64, 72);
  const pose = new Object3D();
  return (progress, reduced) => {
    const elapsed = progress * NEEDLE_MS;
    const strike = elapsed - NEEDLE_BOLT_MS;
    const rise = reduced ? 1 : Math.min(1, .33 + elapsed / 93);
    const flash = strike >= 0 ? Math.max(0, 1 - strike / 142) : 0;
    const warning = strike < 0 ? Math.max(0, 1 - Math.abs(elapsed - 125) / 83) : 0;
    needles.forEach((point, index) => {
      const core = index < hits.length;
      columnMatrix(pose, ground, point.x, point.z, core ? 26 : 14, (core ? 115 : 77) * rise,
        index * 1.37, 0);
      pins.setMatrixAt(index, pose.matrix);
    });
    pins.instanceMatrix.needsUpdate = true;
    pins.material.uniforms['flash']!.value = flash * (reduced ? .35 : .92) + warning * .37;
    pins.userData['wizardAlpha'] = Math.min(1, (1 - progress) * 3.5);
    bolt.visible = strike >= 0 && strike < 435;
    bolt.material.uniforms['alpha']!.value = strike < 0 ? 0 :
      (Math.max(0, 1 - Math.max(0, strike - 49) / 380) ** 1.42) * (reduced ? .52 : 1);
    bolt.material.uniforms['pulse']!.value = flash;
    for (const mark of marks) {
      mark.material.uniforms['time']!.value = strike < 0 ? -.05 : strike / 530;
      mark.material.uniforms['alpha']!.value = strike < 0 ? .19 + warning * .65 : Math.max(0, 1 - strike / 505);
    }
    animateIceShards(shards, pose, ground, x, y, scatter, strike, reduced);
  };
}

import {
  BufferGeometry, type Camera, DoubleSide, Float32BufferAttribute, type Group, Mesh, Object3D, PlaneGeometry,
  ShaderMaterial, Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { animateIceShards, columnMatrix, iceBatch, planIceShards } from './ice-prison-visuals';
import type { IcePrisonModel } from './ice-prison-model';
import type { WizardEffectMotion, WizardGround } from './wizard-talent-geometry';

export const NEEDLE_BOLT_MS = 0;
const NEEDLE_MS = 710;

/** 雷光由同一批次繪製。細支線只參與表現，落點一律由模擬事件提供。 */
interface ArcStroke {
  readonly path: readonly Vector3[];
  readonly width: number;
  readonly chain?: boolean;
}

const ARC_VERT = `
  varying vec2 page;
  varying float mode;
  attribute float chain;
  void main() {
    page=uv;
    mode=chain;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  }
`;
const ARC_FRAG = `
  varying vec2 page;
  varying float mode;
  uniform float alpha;
  uniform float age;
  uniform bool reduced;
  void main() {
    float edge=abs(page.y*2.-1.);
    float hot=1.-smoothstep(.24,.48,edge);
    float shell=1.-smoothstep(.53,.79,edge);
    float halo=1.-smoothstep(.69,1.,edge);
    float head=1.-smoothstep(.160,.42,age);
    float tail=smoothstep(.025,.12,age)*(1.-smoothstep(.32,.55,age));
    float travel=reduced? .75 : .52+.48*sin(page.x*17.-age*68.);
    float intensity=mix(head,tail*travel,mode);
    vec3 cobalt=mix(vec3(.27,.40,1.),vec3(.59,.34,1.),halo*.72);
    vec3 pigment=mix(cobalt,vec3(.99,.98,1.),hot);
    gl_FragColor=vec4(pigment,min(1.,alpha*intensity*(hot*.86+shell*.57+halo*.32)));
  }
`;

const GROUND_FLASH = `
  varying vec2 page;
  uniform float time;
  uniform float alpha;
  void main() {
    vec2 at=(page-.5)*2.;
    if(dot(at,at)>=1.) discard;
    float r=length(at), angle=atan(at.y,at.x);
    float fall=1.-smoothstep(.02,.96,r);
    float split=pow(abs(sin(angle*5.+r*3.+.4*sin(angle*13.))),12.);
    float shine=(1.-smoothstep(.05,.77,r))*(1.-smoothstep(.022,.18,time));
    float corona=fall*(.52+.48*split)*(1.-smoothstep(.06,.42,time));
    vec3 light=mix(vec3(.42,.43,1.),vec3(.94,.96,1.),clamp(shine*1.5+split*.33,0.,1.));
    gl_FragColor=vec4(light,alpha*min(.94,shine*.91+corona*.56));
  }
`;

/** 所有貼地落雷光斑使用同一個材質與繪製批次。每塊網格在建立時貼合地形。 */
function groundFlash(group: Group, hits: readonly Vector3[], ground: WizardGround): Mesh<BufferGeometry, ShaderMaterial> {
  const patches = hits.map((point, index) => {
    const radius = index === 0 ? 132 : 56;
    const segments = index === 0 ? 12 : 8;
    const patch = new PlaneGeometry(radius * 2, radius * 2, segments, segments).rotateX(-Math.PI / 2);
    const vertices = patch.getAttribute('position');
    for (let i = 0; i < vertices.count; i++) {
      const x = point.x + vertices.getX(i), z = point.z + vertices.getZ(i);
      vertices.setXYZ(i, x, ground(x, z) + 4, z);
    }
    return patch;
  });
  const geometry = mergeGeometries(patches)!;
  for (const patch of patches) patch.dispose();
  const flash = new Mesh(geometry, new ShaderMaterial({
    vertexShader: `
      varying vec2 page;
      void main() { page=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }
    `,
    fragmentShader: GROUND_FLASH,
    side: DoubleSide, forceSinglePass: true, transparent: true, depthTest: false, depthWrite: false,
    uniforms: { time: { value: 0 }, alpha: { value: 1 } },
  }));
  flash.name = 'thunder-needle-hit';
  flash.renderOrder = .04;
  group.add(flash);
  return flash;
}

/** 沿折線建立帶連續接縫的雷光帶。斜向相機可讀，同一批次合併主幹與支線。 */
function arcMesh(group: Group, strokes: readonly ArcStroke[], camera?: Camera): Mesh<BufferGeometry, ShaderMaterial> {
  const vertices: number[] = [], uv: number[] = [];
  const indices: number[] = [], modes: number[] = [];
  const view = camera?.getWorldDirection(new Vector3()) ?? new Vector3(.1, -.7, -.7);
  const tangent = new Vector3(), lateral = new Vector3();
  for (const { path, width, chain } of strokes) {
    for (let i = 0; i < path.length; i++) {
      const point = path[i]!;
      tangent.subVectors(path[Math.min(i + 1, path.length - 1)]!, path[Math.max(0, i - 1)]!);
      lateral.crossVectors(tangent, view).normalize().multiplyScalar(width * (1 - .28 * i / path.length));
      const base = vertices.length / 3;
      vertices.push(point.x + lateral.x, point.y + lateral.y, point.z + lateral.z,
        point.x - lateral.x, point.y - lateral.y, point.z - lateral.z);
      uv.push(i / path.length, 0, i / path.length, 1);
      modes.push(chain ? 1 : 0, chain ? 1 : 0);
      if (i) indices.push(base - 2, base - 1, base, base - 1, base + 1, base);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geometry.setAttribute('chain', new Float32BufferAttribute(modes, 1));
  geometry.setIndex(indices);
  const mesh = new Mesh(geometry, new ShaderMaterial({
    vertexShader: ARC_VERT, fragmentShader: ARC_FRAG, side: DoubleSide, forceSinglePass: true,
    depthWrite: false, transparent: true, uniforms: { alpha: { value: 0 }, age: { value: 0 }, reduced: { value: false } },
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
      points.push(new Vector3(x, ground(x, z) + 85 + (j % 2 ? 21 : 0), z));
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
  const hits = (targets.length ? targets : [{ x, y }]).map(p => new Vector3(p.x, ground(p.x, p.y) + 35, p.y));
  const center = hits[0]!;
  const vertical = [new Vector3(x - 37, center.y + 452, y - 18), new Vector3(x + 17, center.y + 364, y - 27),
    new Vector3(x - 37, center.y + 297, y - 13), new Vector3(x + 19, center.y + 227, y - 17),
    new Vector3(x - 24, center.y + 157, y - 6), new Vector3(x + 21, center.y + 90, y - 24), center];
  const strokes: ArcStroke[] = [{ path: vertical, width: 34 }];
  const path = chainPath(hits, ground);
  if (path.length > 1) strokes.push({ path, width: 14, chain: true });
  for (const side of low ? [1] : [-1, 1]) {
    const fork = vertical[side < 0 ? 2 : 3]!;
    strokes.push({ width: 13, path: [fork, new Vector3(x + side * 83, center.y + 224, y - 31),
      new Vector3(x + side * 71, center.y + 164, y + 4),
      new Vector3(x + side * 113, center.y + 91, y + 14)] });
    strokes.push({ width: 7, chain: true, path: [vertical[5]!, new Vector3(x + side * 69, center.y + 58, y - 3),
      new Vector3(x + side * 90, center.y + 27, y + 39)] });
  }
  const bolt = arcMesh(group, strokes, camera);
  const bridge = path.slice(1, -1).filter((p, i) => i % 2 === 0 && !hits.includes(p));
  const needles = [...hits, ...bridge];
  const pins = iceBatch(group, needles.length, bridge.length ? 'thunder-bridge-needle' : 'thunder-ice-needle',
    model?.pillar, model?.atlas);
  const mark = groundFlash(group, hits, ground);
  const shards = iceBatch(group, low ? 8 : 24, 'ice-prison-chip');
  const scatter = planIceShards(shards.count, .64, 72);
  const pose = new Object3D();
  needles.forEach((point, index) => {
    const core = index < hits.length;
    columnMatrix(pose, ground, point.x, point.z, core ? 34 : 16, core ? 158 : 92, index * 1.37, 0);
    pins.setMatrixAt(index, pose.matrix);
  });
  pins.instanceMatrix.needsUpdate = true;
  return (progress, reduced) => {
    const elapsed = progress * NEEDLE_MS;
    const strike = elapsed - NEEDLE_BOLT_MS;
    pins.visible = strike < 405;
    pins.material.uniforms['flash']!.value = Math.max(0, 1 - strike / 134) * (reduced ? .35 : .82);
    pins.userData['wizardAlpha'] = Math.max(0, Math.min(1, (405 - strike) / 215));
    bolt.visible = strike < 550;
    bolt.material.uniforms['alpha']!.value = reduced ? .65 : 1.13;
    bolt.material.uniforms['age']!.value = strike / 1000;
    bolt.material.uniforms['reduced']!.value = reduced;
    mark.visible = strike < 420;
    mark.material.uniforms['time']!.value = strike / 1000;
    mark.material.uniforms['alpha']!.value = reduced ? .6 : 1;
    animateIceShards(shards, pose, ground, x, y, scatter, strike - 46, reduced);
  };
}

import {
  Box3, BoxGeometry, BufferGeometry, type Camera, Color, DoubleSide, Float32BufferAttribute, Group,
  InstancedBufferAttribute, InstancedMesh, Mesh, MeshBasicMaterial, Object3D, PlaneGeometry, Quaternion, ShaderMaterial, Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { DoublePageModel } from './double-page-book-model';
import { wizardMesh, type WizardEffectMotion, type WizardGround } from './wizard-talent-geometry';

export const PAGE_CAST_MS = 105;
const PAGE_TOTAL_MS = 730;
const PAGE_CONTACT_MS = 300;

/** 取渲染地表矩形內的最高點。矩形退化成一點時用於貼地陰影。 */
export type WizardCeiling = (minX: number, minZ: number, maxX: number, maxZ: number) => number;

const SHADOW_VERT = `
  varying vec2 page;
  void main() { page=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }
`;
const SHADOW_FRAG = `
  varying vec2 page;
  uniform float alpha;
  uniform float glow;
  void main() {
    float r=length(page);
    float light=(1.-smoothstep(.10,.98,r))*glow;
    float shade=(1.-smoothstep(.06,.73,r))*alpha;
    if(light+shade<.012) discard;
    gl_FragColor=vec4(mix(vec3(.14,.12,.17),vec3(1.,.58,.23),smoothstep(0.,.62,light)),
      min(.66,shade+light*.61));
  }
`;

/** 陰影與暖光共用一個貼地網格，從書本下方照亮地面。 */
function bookShadow(parent: Group) {
  const mesh = new Mesh(new PlaneGeometry(155, 100, 8, 6).rotateX(-Math.PI / 2), new ShaderMaterial({
    vertexShader: SHADOW_VERT, fragmentShader: SHADOW_FRAG, transparent: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2,
    uniforms: { alpha: { value: 0 }, glow: { value: 0 } },
  }));
  mesh.renderOrder = .17;
  parent.add(mesh);
  return mesh;
}

/** 建立書脊和兩側翻頁。模型已預載時借用幾何，等待下載則保留有色封面。 */
function bookLeaves(book: Group, model?: DoublePageModel): Group[] {
  const halves = [new Group(), new Group(), new Group()];
  book.add(...halves);
  if (model) {
    for (const { pose, geometry, atlas } of model.parts) {
      // GLTFLoader 已將基色色圖標為 sRGB，讓紙頁明暗只做一次顏色轉換。
      const material = new MeshBasicMaterial({ map: atlas, color: new Color().setRGB(.81, .75, .66),
        depthTest: true, depthWrite: true, toneMapped: false });
      const page = new Mesh(geometry, material);
      page.renderOrder = .72;
      page.userData['borrowedGeometry'] = true;
      page.userData['wizardAlpha'] = 1;
      halves[pose]!.add(page);
    }
  } else {
    for (const side of [-1, 1]) {
      const pivot = halves[side < 0 ? 0 : 1]!;
      const cover = wizardMesh(pivot, new BoxGeometry(1.14, .12, 1.65), 0x5e342b);
      const paper = wizardMesh(pivot, new BoxGeometry(1.04, .051, 1.50), 0xe0ca9e);
      cover.position.x = paper.position.x = side * .60;
      paper.position.y = .11;
      for (const mesh of [cover, paper]) {
        const material = mesh.material as MeshBasicMaterial;
        material.depthTest = true;
        material.depthWrite = true;
        material.transparent = false;
      }
    }
  }
  return halves;
}

/** 放在角色側邊，按傾斜後模型的完整包圍範圍計算離地。兩頁只向上翻。 */
function stageBook(group: Group, ground: WizardGround, ceiling: WizardCeiling, x: number, y: number,
  model: DoublePageModel | undefined, camera?: Camera) {
  const right = camera ? new Vector3().setFromMatrixColumn(camera.matrixWorld, 0) : new Vector3(1, 0, 0);
  right.y = 0;
  right.normalize();
  const book = new Group();
  book.name = 'wizard-double-page-book';
  const parts = bookLeaves(book, model);
  const scale = 51;
  book.scale.setScalar(scale);
  book.rotateY(-Math.atan2(right.z, right.x));
  book.quaternion.premultiply(new Quaternion().setFromAxisAngle(right, 13 * Math.PI / 180));
  book.updateMatrix();
  const bounds = (model?.bounds.clone() ?? new Box3(new Vector3(-1.24, 0, -.83), new Vector3(1.24, .21, .83)))
    .applyMatrix4(book.matrix);
  // 翻起的頁面經過傾斜後也會在 XZ 投影出小段位移。
  bounds.expandByVector(new Vector3(18, 0, 18));
  const bx = x + right.x * 118, bz = y + right.z * 118;
  const bottom = Math.max(ground(bx, bz), ceiling(bx + bounds.min.x, bz + bounds.min.z, bx + bounds.max.x, bz + bounds.max.z));
  const height = bottom - bounds.min.y + 31;
  book.position.set(bx, height, bz);
  group.add(book);

  const shadow = bookShadow(group);
  const attribute = shadow.geometry.getAttribute('position');
  for (let i = 0; i < attribute.count; i++) {
    const px = bx + attribute.getX(i), pz = bz + attribute.getZ(i);
    attribute.setXYZ(i, px, ceiling(px, pz, px, pz) + .32, pz);
  }
  shadow.geometry.computeBoundingSphere();
  return { book, parts, shadow, height };
}

const MAGIC_VERT = `
  attribute vec3 pageStyle;
  varying vec2 page;
  varying vec3 style;
  void main() {
    page=uv*2.-1.;
    style=pageStyle;
    gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
  }
`;
const MAGIC_FRAG = `
  varying vec2 page;
  varying vec3 style;
  uniform float alpha;
  void main() {
    float r=length(page);
    if(r>=1. || style.z<=.001) discard;
    float t=style.x;
    float strength=style.z*alpha;
    vec3 tint=mix(vec3(1.,.56,.16),vec3(1.,.28,.10),style.y);
    vec3 white=vec3(1.,.97,.83);
    float core=0.;
    float glow=0.;
    if(t<.5) {
      core=(1.-smoothstep(.08,.59,r))*.95;
      glow=(1.-smoothstep(.23,1.,r))*.64;
    } else if(t<1.5) {
      float a=atan(page.y,page.x);
      float rings=(1.-smoothstep(.024,.082,abs(r-.67)))+
        (1.-smoothstep(.010,.052,abs(r-.51)))*.68;
      float facet=abs(abs(page.x)+abs(page.y)-.42);
      float letter=(1.-smoothstep(.014,.060,facet))*(1.-smoothstep(.30,.52,r));
      float notches=smoothstep(.72,.96,cos(a*12.))*(1.-smoothstep(.019,.052,abs(r-.74)));
      core=min(1.,rings*.86+letter*.92+notches*.77);
      glow=(1.-smoothstep(.08,.98,r))*.52;
    } else if(t<2.5) {
      float a=atan(page.y,page.x);
      float plume=.75+.12*sin(a*3.+r*5.)+.09*sin(a*7.-r*3.);
      core=1.-smoothstep(.27,.52,r);
      glow=(1.-smoothstep(.44,plume+.19,r))*.98;
    } else if(t<3.5) {
      float diamond=abs(page.x)+abs(page.y);
      core=1.-smoothstep(.18,.62,diamond);
      glow=(1.-smoothstep(.10,.92,r))*.44;
    } else if(t<4.5) {
      float a=atan(page.y,page.x);
      core=(1.-smoothstep(.027,.086,abs(r-.69)))*(.56+.44*abs(sin(a*5.)));
      glow=(1.-smoothstep(.10,.95,r))*.29;
    } else {
      float a=atan(page.y,page.x);
      float arms=pow(abs(cos(a*3.+style.y)),9.);
      core=(1.-smoothstep(.10,.59,r))*.9+(1.-smoothstep(.25,.94,r))*arms*.63;
      glow=(1.-smoothstep(.25,1.,r))*.65;
    }
    vec3 light=mix(tint,white,clamp(core*1.19,0.,1.));
    gl_FragColor=vec4(light,min(.99,strength*(core+glow)));
  }
`;

const SpriteKind = {
  Page: 0, Seal: 1, Orb: 2, Spark: 3, Fold: 4, Hit: 5,
} as const;

const FIRE_STEPS = 7;

/** 書頁、法陣、法術彈與光屑共用同一個實例材質。 */
function magicBatch(group: Group, count: number) {
  const geometry = new PlaneGeometry(1, 1);
  const styles = new InstancedBufferAttribute(new Float32Array(count * 3), 3);
  geometry.setAttribute('pageStyle', styles);
  const mesh = new InstancedMesh(geometry, new ShaderMaterial({
    vertexShader: MAGIC_VERT, fragmentShader: MAGIC_FRAG, transparent: true,
    depthWrite: false, depthTest: true, side: DoubleSide, forceSinglePass: true,
    uniforms: { alpha: { value: 1 } },
  }), count);
  mesh.frustumCulled = false;
  mesh.renderOrder = .87;
  mesh.userData['wizardAlpha'] = 1;
  group.add(mesh);
  return { mesh, styles };
}

const TRAIL_VERT = `
  attribute float tone;
  varying vec2 trailUv;
  varying float hue;
  void main() {
    trailUv=uv;
    hue=tone;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  }
`;
const TRAIL_FRAG = `
  varying vec2 trailUv;
  varying float hue;
  uniform float alpha;
  void main() {
    float u=trailUv.x;
    float v=abs(trailUv.y-.5)*2.;
    float widen=.20+.65*u;
    float fire=1.-smoothstep(widen*.55,widen,v);
    float core=(1.-smoothstep(widen*.17,widen*.47,v))*smoothstep(.20,.90,u);
    float ash=smoothstep(.14,.85,u);
    vec3 outer=mix(vec3(.98,.45,.09),vec3(.95,.23,.06),hue);
    gl_FragColor=vec4(mix(outer,vec3(1.,.96,.81),core),alpha*min(.96,fire*.76+core*.42)*ash);
  }
`;

/** 兩頁的拖尾共用一片動態索引網格，色彩由每條拖尾的頂點區分。 */
function bookTrails(group: Group): Mesh<BufferGeometry, ShaderMaterial> {
  const geometry = new BufferGeometry();
  const stride = (FIRE_STEPS + 1) * 2;
  const uv: number[] = [], triangles: number[] = [], tones: number[] = [];
  for (let page = 0; page < 2; page++) {
    for (let i = 0; i <= FIRE_STEPS; i++) {
      uv.push(i / FIRE_STEPS, 0, i / FIRE_STEPS, 1);
      tones.push(page, page);
      const n = i * 2 + stride * page;
      if (i) triangles.push(n - 2, n - 1, n, n, n - 1, n + 1);
    }
  }
  geometry.setAttribute('position', new Float32BufferAttribute(new Float32Array(stride * 6), 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geometry.setAttribute('tone', new Float32BufferAttribute(tones, 1));
  geometry.setIndex(triangles);
  const trail = new Mesh(geometry, new ShaderMaterial({
    vertexShader: TRAIL_VERT, fragmentShader: TRAIL_FRAG, depthWrite: false, depthTest: true,
    side: DoubleSide, forceSinglePass: true, transparent: true, uniforms: { alpha: { value: 1 } },
  }));
  trail.name = 'wizard-page-arrow';
  trail.frustumCulled = false;
  trail.renderOrder = .86;
  group.add(trail);
  return trail;
}

/** 以世界座標登記一枚火彈的射出位置與可校正的落點。 */
interface PagePath {
  readonly launch: Vector3;
  readonly end: Vector3;
}

/** 沿拋物線取樣。兩頁使用不同弧高，畫面清楚區分兩顆火彈。 */
function samplePagePath(out: Vector3, path: PagePath, fraction: number, index: number): Vector3 {
  const t = Math.max(0, Math.min(1, fraction));
  out.copy(path.launch).lerp(path.end, t);
  out.y += Math.sin(t * Math.PI) * (index ? 78 : 45);
  return out;
}

/** 畫面依可見戰鬥時間更新，命中事件可提供模擬最後解析的座標。 */
export interface DoublePageChantVisual {
  readonly update: WizardEffectMotion;
  readonly land: (targets: readonly { readonly x: number; readonly y: number }[]) => void;
}

/** 依翻頁、升印、施放與合書的次序呈現雙頁詠唱。 */
export function addDoublePageChantVisual(
  group: Group, ground: WizardGround, x: number, y: number,
  targets: readonly { readonly x: number; readonly y: number }[], camera?: Camera,
  model?: DoublePageModel, ceiling: WizardCeiling = (px, pz) => ground(px, pz), low = false,
): DoublePageChantVisual {
  const { book, parts, shadow, height } = stageBook(group, ground, ceiling, x, y, model, camera);
  const spriteCount = low ? 8 : 14;
  const { mesh, styles } = magicBatch(group, 7 + spriteCount);
  mesh.name = 'wizard-page-magic';
  const trails = bookTrails(group);
  const positions = trails.geometry.getAttribute('position');
  const view = camera?.getWorldDirection(new Vector3()) ?? new Vector3(0, -.6, -.8);
  const facing = camera?.quaternion.clone() ?? new Quaternion();
  const pageFacing = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2);
  const pose = new Object3D(), head = new Vector3(), previous = new Vector3(), side = new Vector3();
  const paths = [-1, 1].map((sign, i): PagePath => {
    const launch = book.localToWorld(new Vector3(sign * .57, .71, 0));
    const target = targets[i] ?? targets[0];
    const end = target ? new Vector3(target.x, ground(target.x, target.y) + 31, target.y) : launch.clone();
    return { launch, end };
  });
  let contact = 0;

  /** 寫入一個實例及其形狀、火屬性色階與強度。 */
  const stamp = (i: number, mode: number, tone: number, intensity: number): void => {
    pose.updateMatrix();
    mesh.setMatrixAt(i, pose.matrix);
    styles.setXYZ(i, mode, tone, intensity);
  };

  return {
    /** 最後一格把火彈放在實際受擊點，與接觸事件和火花一同繪製。 */
    land(points): void {
      paths.forEach((path, i) => {
        const hit = points[i] ?? points[0];
        if (hit) path.end.set(hit.x, ground(hit.x, hit.y) + 30, hit.y);
      });
      contact = 1;
    },

    /** 用同一時間線更新原書模型、雙頁光、雙火彈及閉合光圈。 */
    update(progress, reduced): void {
      const elapsed = progress * PAGE_TOTAL_MS;
      const opening = reduced ? 0 : Math.max(0, 1 - elapsed / 78) ** 1.5 * 1.25;
      const closing = Math.min(1, Math.max(0, (elapsed - 437) / 211));
      const angle = opening + closing * closing * 1.4;
      parts[0]!.rotation.z = -angle;
      parts[1]!.rotation.z = angle;
      book.visible = elapsed < 681;
      book.scale.setScalar(51 * (1 - .68 * Math.max(0, (closing - .68) / .32)));
      book.position.y = height + (reduced ? 0 : 4 * (1 - Math.cos(elapsed * Math.PI / 590)) + closing * 29);
      book.updateMatrixWorld(true);

      const call = Math.max(0, 1 - Math.abs(elapsed - PAGE_CAST_MS) / 156);
      const fade = 1 - closing * closing;
      const fold = Math.max(0, 1 - Math.abs(elapsed - 625) / 86);
      shadow.visible = elapsed < 703;
      shadow.material.uniforms['alpha']!.value = .23 * fade;
      shadow.material.uniforms['glow']!.value = (.45 * call + .49) * Math.min(1, elapsed / 75) * fade + fold * .46;
      const power = reduced ? .73 : 1;
      paths.forEach((_, i) => {
        const page = parts[i]!;
        const px = i === 0 ? -.57 : .57;
        const lit = Math.min(1, Math.max(0, (elapsed - i * 28) / 52));
        if (lit === 0 || fade === 0) {
          styles.setZ(i, 0);
          styles.setZ(i + 2, 0);
          return;
        }
        pose.position.set(px, .23, 0);
        page.localToWorld(pose.position);
        page.getWorldQuaternion(pose.quaternion);
        pose.quaternion.multiply(pageFacing);
        pose.scale.set(61, 73, 1);
        stamp(i, SpriteKind.Page, i, lit * fade * (.84 + .61 * call) * power);
        pose.position.set(px, .62 + .81 * Math.min(1, elapsed / 155), -.13);
        page.localToWorld(pose.position);
        page.getWorldQuaternion(pose.quaternion);
        pose.quaternion.multiply(pageFacing);
        pose.rotateX(-.69);
        pose.rotateZ(reduced ? .25 : (i === 0 ? 1 : -1) * elapsed * .00175);
        pose.scale.set(66, 68, 1);
        stamp(i + 2, SpriteKind.Seal, i, lit * fade * (1.13 + .50 * call) * power);
      });

      pose.position.copy(book.position);
      pose.quaternion.copy(book.quaternion).multiply(pageFacing);
      pose.scale.set(138 - closing * 90, 113 - closing * 74, 1);
      stamp(4, SpriteKind.Fold, .39, fold * 1.74 * power);
      for (let i = 0; i < spriteCount; i++) {
        const seed = ((i * 17 + 11) % 29) / 29;
        const warmth = i % 2;
        const rise = reduced ? seed : (seed + elapsed / 465) % 1;
        const sway = reduced ? i * .9 : i * 2.4 + elapsed * .004;
        pose.position.set(book.position.x + (warmth ? 17 : -17) + Math.cos(sway) * (12 + seed * 14),
          book.position.y + 20 + rise * 85, book.position.z + Math.sin(sway) * 16);
        pose.quaternion.copy(facing);
        pose.rotateZ(sway * .36);
        pose.scale.setScalar(11 + seed * 10);
        const glow = Math.min(1, elapsed / 66) * (.92 + call * .36) * (1 - rise * .60);
        stamp(7 + i, SpriteKind.Spark, warmth, (glow * fade + fold * .60) * power);
      }

      const launched = elapsed >= PAGE_CAST_MS && elapsed <= PAGE_CONTACT_MS + 45;
      const flight = Math.min(.94, Math.max(.045, (elapsed - PAGE_CAST_MS) / (PAGE_CONTACT_MS - PAGE_CAST_MS)));
      trails.visible = contact === 1 || (contact === 0 && launched);
      for (let i = 0; i < paths.length; i++) {
        const path = paths[i]!;
        if (!trails.visible) {
          styles.setZ(i + 5, 0);
          continue;
        }
        const t = contact === 1 ? 1 : reduced ? Math.max(.21, flight) : flight;
        samplePagePath(pose.position, path, t, i);
        pose.quaternion.copy(facing);
        pose.scale.set(i ? 55 : 48, i ? 52 : 45, 1);
        stamp(i + 5, SpriteKind.Orb, i, 1.34 * power);
        for (let j = 0; j <= FIRE_STEPS; j++) {
          const p = t - .52 * (1 - j / FIRE_STEPS);
          samplePagePath(head, path, p, i);
          samplePagePath(previous, path, p - .032, i);
          side.subVectors(head, previous).cross(view).normalize().multiplyScalar(i ? 16 : 14);
          const n = ((FIRE_STEPS + 1) * i + j) * 2;
          positions.setXYZ(n, head.x + side.x, head.y + side.y, head.z + side.z);
          positions.setXYZ(n + 1, head.x - side.x, head.y - side.y, head.z - side.z);
        }
      }
      if (trails.visible) {
        positions.needsUpdate = true;
        trails.material.uniforms['alpha']!.value = power;
      }
      if (contact === 1) contact = 2;
      mesh.visible = elapsed < 710;
      mesh.instanceMatrix.needsUpdate = true;
      styles.needsUpdate = true;
    },
  };
}

const LAND_FRAG = `
  varying vec2 page;
  uniform float alpha;
  void main() {
    float r=length(page);
    if(r>=1.) discard;
    float inner=1.-smoothstep(.04,.62,r);
    float halo=1.-smoothstep(.22,.98,r);
    gl_FragColor=vec4(mix(vec3(.99,.36,.11),vec3(1.,.91,.66),inner),alpha*(inner*.69+halo*.29));
  }
`;

/** 依據實際命中點合批繪製接觸亮閃、餘火及貼地光。合擊只照亮一次。 */
export function addDoublePageContactVisual(
  group: Group, ground: WizardGround, targets: readonly { readonly x: number; readonly y: number }[],
  camera?: Camera, ceiling: WizardCeiling = (x, z) => ground(x, z), low = false,
): WizardEffectMotion {
  const impacts = targets.filter((point, i) => i === 0 ||
    Math.hypot(point.x - targets[0]!.x, point.y - targets[0]!.y) > 10);
  const terrainPieces = impacts.map(({ x, y }) => {
    const plane = new PlaneGeometry(114, 103, 8, 8).rotateX(-Math.PI / 2);
    const points = plane.getAttribute('position');
    for (let i = 0; i < points.count; i++) {
      const px = x + points.getX(i), pz = y + points.getZ(i);
      points.setXYZ(i, px, ceiling(px, pz, px, pz) + .38, pz);
    }
    return plane;
  });
  const terrain = mergeGeometries(terrainPieces);
  for (const part of terrainPieces) part.dispose();
  const glow = new Mesh(terrain, new ShaderMaterial({
    vertexShader: SHADOW_VERT, fragmentShader: LAND_FRAG, transparent: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2, uniforms: { alpha: { value: 1 } },
  }));
  glow.renderOrder = .18;
  group.add(glow);

  const count = low ? 5 : 9;
  const { mesh, styles } = magicBatch(group, impacts.length * (count + 1));
  mesh.name = 'wizard-page-contact';
  const facing = camera?.quaternion.clone() ?? new Quaternion();
  const pose = new Object3D();
  const heights = impacts.map(({ x, y }) => ground(x, y));
  return (progress, reduced) => {
    const flash = Math.max(0, 1 - progress * 3.8);
    const strength = reduced ? .68 : 1;
    glow.visible = progress < .62;
    glow.material.uniforms['alpha']!.value = strength * Math.max(0, 1 - progress * 1.6) ** 2;
    mesh.visible = progress < .70;
    if (!mesh.visible) return;
    impacts.forEach(({ x, y }, i) => {
      const base = i * (count + 1);
      const groundY = heights[i]!;
      pose.position.set(x, groundY + 30, y);
      pose.quaternion.copy(facing);
      pose.scale.set(76 + progress * 93, 69 + progress * 75, 1);
      pose.updateMatrix();
      mesh.setMatrixAt(base, pose.matrix);
      styles.setXYZ(base, SpriteKind.Hit, i, flash * strength * 1.58);
      for (let j = 0; j < count; j++) {
        const seed = ((j * 17 + i * 7 + 11) % 23) / 23;
        const angle = j * 2.4 + i;
        const distance = (12 + seed * 48) * (reduced ? .53 : .22 + progress * 2.4);
        pose.position.set(x + Math.cos(angle) * distance, groundY + 23 + seed * 23 +
          (reduced ? 0 : 38 * Math.sin(progress * Math.PI)), y + Math.sin(angle) * distance);
        pose.quaternion.copy(facing);
        pose.rotateZ(angle);
        pose.scale.set(8 + seed * 11, 6 + seed * 7, 1);
        pose.updateMatrix();
        mesh.setMatrixAt(base + j + 1, pose.matrix);
        styles.setXYZ(base + j + 1, SpriteKind.Spark, i, strength * Math.max(0, 1 - progress * (1.5 + seed)));
      }
    });
    mesh.instanceMatrix.needsUpdate = true;
    styles.needsUpdate = true;
  };
}

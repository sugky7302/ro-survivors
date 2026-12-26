import {
  Box3, BoxGeometry, BufferGeometry, type Camera, Color, DoubleSide, Float32BufferAttribute, Group,
  InstancedMesh, Mesh, MeshBasicMaterial, Object3D, PlaneGeometry, Quaternion, ShaderMaterial, Vector3,
} from 'three';
import type { DoublePageModel } from './double-page-book-model';
import { impactGroundMark } from './impact-vfx';
import { wizardMesh, type WizardEffectMotion, type WizardGround } from './wizard-talent-geometry';

export const PAGE_CAST_MS = 105;
const PAGE_TOTAL_MS = 730;

/** 取渲染地表矩形內的最高點。矩形退化成一點時用於貼地陰影。 */
export type WizardCeiling = (minX: number, minZ: number, maxX: number, maxZ: number) => number;

const INK_VERT = `
  varying vec2 page;
  void main() {
    page=uv*2.-1.;
    vec4 p=vec4(position,1.);
    #ifdef USE_INSTANCING
      p=instanceMatrix*p;
    #endif
    gl_Position=projectionMatrix*modelViewMatrix*p;
  }
`;
const INK_FRAG = `
  varying vec2 page;
  uniform vec3 tint;
  uniform float alpha;
  uniform float stage;
  uniform bool shadow;
  void main() {
    float distance=length(page);
    float veil=1.-smoothstep(.17,.97,distance);
    float angle=atan(page.y,page.x);
    float seal=(1.-smoothstep(.015,.058,abs(distance-.56)))*(.46+.54*step(.28,abs(cos(angle*4.))));
    float diamond=abs(abs(page.x)+abs(page.y)-.40);
    float ink=1.-smoothstep(.016,.072,diamond);
    float sigil=ink*(.48+.52*smoothstep(.24,.29,abs(page.x-page.y)));
    float core=veil*(.11+.28*stage);
    vec3 light=mix(tint,vec3(1.,.94,.75),clamp(sigil*.72+seal*.54+stage*.24,0.,.91));
    float glow=veil*stage;
    if(shadow) {
      gl_FragColor=vec4(mix(tint,vec3(.96,.57,.22),glow*.81),alpha*veil+glow*.19);
    } else {
      gl_FragColor=vec4(light,min(.95,alpha*(core+seal*.70+sigil*.95)));
    }
  }
`;

/** 建立沒有矩形邊緣的地面陰影或單頁發光印記。 */
function inkMark(parent: Group, width: number, depth: number, tint: number, shadow: boolean) {
  const mesh = new Mesh(new PlaneGeometry(width, depth, shadow ? 8 : 1, shadow ? 6 : 1).rotateX(-Math.PI / 2),
    new ShaderMaterial({
      vertexShader: INK_VERT, fragmentShader: INK_FRAG, transparent: true, depthWrite: false, depthTest: true,
      side: DoubleSide, forceSinglePass: true, polygonOffset: shadow, polygonOffsetFactor: -2,
      uniforms: { tint: { value: new Color(tint) }, alpha: { value: 0 }, stage: { value: 0 }, shadow: { value: shadow } },
    }));
  mesh.renderOrder = shadow ? .17 : .86;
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

  const shadow = inkMark(group, 103, 64, 0x2a263a, true);
  const attribute = shadow.geometry.getAttribute('position');
  for (let i = 0; i < attribute.count; i++) {
    const px = bx + attribute.getX(i), pz = bz + attribute.getZ(i);
    attribute.setXYZ(i, px, ceiling(px, pz, px, pz) + .32, pz);
  }
  shadow.geometry.computeBoundingSphere();
  const runes = [-1, 1].map((side, index) => {
    const tint = side < 0 ? 0xfbb755 : 0xe76236;
    const leaf = parts[index]!;
    const rune = inkMark(leaf, 1.03, 1.31, tint, false);
    rune.position.set(side * .56, .47, 0);
    return rune;
  });
  return { book, parts, runes, shadow, height };
}

const FIRE_STEPS = 7;
const FIRE_VERT = `
  varying vec2 page;
  void main() { page=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }
`;
const FIRE_FRAG = `
  varying vec2 page;
  uniform float alpha;
  uniform float age;
  uniform vec3 tint;
  void main() {
    float u=page.x;
    float v=abs(page.y-.5)*2.;
    float roundHead=sqrt(max(0.,1.-pow(max(0.,u-.78)/.22,2.)));
    float swish=.09*sin(u*25.-age*32.)+.05*sin(u*50.+age*66.);
    float body=(.13+.76*pow(u,.83)+swish)*roundHead;
    float aura=1.-smoothstep(body*.53,body+.13,v);
    float core=1.-smoothstep(body*.22,body*.57,v);
    float glimmer=.72+.28*sin(u*41.+age*34.-page.y*7.);
    vec3 flame=mix(tint,vec3(1.,.96,.81),core*(.54+.41*u));
    gl_FragColor=vec4(flame,alpha*min(.98,aura*.78+core*.42)*smoothstep(0.,.44,u)*glimmer);
  }
`;

/** 以單一連續曲面呈現一頁的火團與拖尾，尾端慢慢收細。 */
function bookArrow(parent: Group, index: number): Mesh<BufferGeometry, ShaderMaterial> {
  const geometry = new BufferGeometry();
  const uv: number[] = [], triangles: number[] = [];
  for (let i = 0; i <= FIRE_STEPS; i++) {
    uv.push(i / FIRE_STEPS, 0, i / FIRE_STEPS, 1);
    const n = i * 2;
    if (i) triangles.push(n - 2, n - 1, n, n, n - 1, n + 1);
  }
  geometry.setAttribute('position', new Float32BufferAttribute(new Float32Array((FIRE_STEPS + 1) * 6), 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geometry.setIndex(triangles);
  const missile = new Mesh(geometry, new ShaderMaterial({
    vertexShader: FIRE_VERT, fragmentShader: FIRE_FRAG, side: DoubleSide, forceSinglePass: true, transparent: true, depthWrite: false,
    uniforms: { alpha: { value: 1 }, age: { value: 0 }, tint: { value: new Color(index ? 0xff663e : 0xffbb55) } },
  }));
  missile.name = 'wizard-page-arrow';
  missile.frustumCulled = false;
  missile.renderOrder = .87;
  parent.add(missile);
  return missile;
}

/** 讓同一批次的小光屑沿書邊上升，低特效保留少量固定位置。 */
function bookEmbers(group: Group, low: boolean): InstancedMesh<PlaneGeometry, ShaderMaterial> {
  const embers = new InstancedMesh(new PlaneGeometry(1, 1), new ShaderMaterial({
    vertexShader: INK_VERT,
    fragmentShader: `
      varying vec2 page;
      uniform float alpha;
      void main() {
        float glow=1.-smoothstep(.03,1.,length(page));
        gl_FragColor=vec4(mix(vec3(.92,.39,.16),vec3(1.,.96,.71),glow),alpha*glow);
      }
    `,
    transparent: true, depthWrite: false, uniforms: { alpha: { value: 0 } },
  }), low ? 6 : 12);
  embers.frustumCulled = false;
  embers.renderOrder = .86;
  group.add(embers);
  return embers;
}

const PAGE_IMPACT = `
  varying vec2 page;
  uniform float alpha;
  uniform float time;
  void main() {
    vec2 at=(page-.5)*2.;
    float r=length(at);
    float hot=(1.-smoothstep(.04,.63,r))*(1.-smoothstep(.01,.30,time));
    float rim=(1.-smoothstep(.035,.16,abs(r- .24-time*.68)))*(1.-smoothstep(.09,.53,time));
    float grain=.73+.27*sin(atan(at.y,at.x)*7.+r*18.);
    gl_FragColor=vec4(mix(vec3(.72,.25,.10),vec3(1.,.95,.69),clamp(hot*1.35+rim*.41,0.,1.)),
      alpha*min(.89,hot*.89+rim*.60)*grain);
  }
`;

/** 依出現、翻頁、雙印、施放、熄滅的順序呈現核准的書本。 */
export function addDoublePageChantVisual(
  group: Group, ground: WizardGround, x: number, y: number,
  targets: readonly { readonly x: number; readonly y: number }[], camera?: Camera,
  model?: DoublePageModel, ceiling: WizardCeiling = (px, pz) => ground(px, pz), low = false,
): WizardEffectMotion {
  const { book, parts, runes, shadow, height } = stageBook(group, ground, ceiling, x, y, model, camera);
  const inks = runes.map((rune, index) => {
    const start = book.localToWorld(new Vector3(rune.position.x, .75, 0));
    const target = targets[index];
    const end = target ? new Vector3(target.x, ground(target.x, target.y) + 32, target.y) : start;
    return { start, end, missile: bookArrow(group, index) };
  });
  const embers = bookEmbers(group, low);
  const head = new Vector3(), previous = new Vector3(), side = new Vector3();
  const view = camera?.getWorldDirection(new Vector3()) ?? new Vector3(0, -.6, -.8);
  const pose = new Object3D();
  return (progress, reduced) => {
    const elapsed = progress * PAGE_TOTAL_MS;
    const opening = reduced ? 0 : Math.max(0, 1 - elapsed / 78) ** 1.5 * 1.25;
    const closing = Math.min(1, Math.max(0, (elapsed - 437) / 211));
    const angle = opening + closing * closing * 1.4;
    parts[0]!.rotation.z = -angle;
    parts[1]!.rotation.z = angle;
    book.visible = elapsed < 681;
    book.scale.setScalar(51 * (1 - .68 * Math.max(0, (closing - .68) / .32)));
    book.position.y = height + (reduced ? 0 : 4 * (1 - Math.cos(elapsed * Math.PI / 590)) + closing * 29);
    const magic = Math.max(0, 1 - Math.abs(elapsed - PAGE_CAST_MS) / 230);
    shadow.material.uniforms['alpha']!.value = .34 * (1 - closing);
    shadow.material.uniforms['stage']!.value = magic;
    runes.forEach((rune, i) => {
      const lit = Math.min(1, Math.max(0, elapsed - 18 - i * 33) / 47);
      const lifting = Math.min(1, Math.max(0, (elapsed - 55) / 133));
      rune.position.y = .53 + lifting * (reduced ? .50 : 1.02);
      rune.rotation.x = -.14 - lifting * .48;
      rune.material.uniforms['alpha']!.value = lit * Math.max(0, 1 - Math.max(0, elapsed - 245) / 196) * (low ? .78 : 1.28);
      rune.material.uniforms['stage']!.value = magic;
    });
    const rise = reduced ? .49 : elapsed / PAGE_TOTAL_MS;
    embers.material.uniforms['alpha']!.value = Math.min(1, elapsed / 100) *
      Math.max(magic * .72, Math.sin(closing * Math.PI) * .86);
    for (let i = 0; i < embers.count; i++) {
      const seed = ((i * 17 + 11) % 29) / 29;
      const angle = i * 2.4 + rise * .65;
      pose.position.set(book.position.x + Math.cos(angle) * (26 + seed * 32),
        height + 31 + ((seed + rise * 1.4) % 1) * 88, book.position.z + Math.sin(angle) * (18 + seed * 23));
      if (camera) pose.quaternion.copy(camera.quaternion);
      pose.scale.setScalar(4 + seed * 9);
      pose.updateMatrix();
      embers.setMatrixAt(i, pose.matrix);
    }
    embers.instanceMatrix.needsUpdate = true;
    inks.forEach(({ start, end, missile }, index) => {
      const flight = (elapsed - PAGE_CAST_MS) / 195;
      missile.visible = flight >= 0 && flight <= 1;
      if (!missile.visible) return;
      /** 在弧形飛行路徑上取相鄰兩點，使拖尾沿移動方向展開。 */
      const sample = (out: Vector3, fraction: number) => {
        const t = Math.max(0, Math.min(1, fraction));
        out.copy(start).lerp(end, t);
        out.y += (index ? 77 : 48) * Math.sin(t * Math.PI);
      };
      const t = reduced ? .70 : Math.max(.105, flight);
      const attr = missile.geometry.getAttribute('position');
      for (let i = 0; i <= FIRE_STEPS; i++) {
        const position = t - .54 * (1 - i / FIRE_STEPS);
        sample(head, position);
        sample(previous, position + .043);
        side.subVectors(previous, head).cross(view).normalize().multiplyScalar(index ? 19 : 16);
        attr.setXYZ(i * 2, head.x + side.x, head.y + side.y, head.z + side.z);
        attr.setXYZ(i * 2 + 1, head.x - side.x, head.y - side.y, head.z - side.z);
      }
      attr.needsUpdate = true;
      missile.material.uniforms['age']!.value = reduced ? .15 : elapsed / 1000;
      missile.material.uniforms['alpha']!.value = reduced ? .66 : 1;
    });
  };
}

/** 只在模擬命中的座標出現暖色落點，合擊時共用同一地面痕跡。 */
export function addDoublePageContactVisual(
  group: Group, ground: WizardGround, targets: readonly { readonly x: number; readonly y: number }[],
): WizardEffectMotion {
  const impacts = targets.filter((point, index) => index === 0 ||
    Math.hypot(point.x - targets[0]!.x, point.y - targets[0]!.y) > 10).map(({ x, y }) => {
    const hit = impactGroundMark(group, ground, x, y, 77, 'ember');
    hit.material.fragmentShader = PAGE_IMPACT;
    hit.name = 'wizard-page-contact';
    return hit;
  });
  return (progress, reduced) => {
    for (const hit of impacts) {
      hit.material.uniforms['time']!.value = progress;
      hit.material.uniforms['alpha']!.value = (1 - progress) * (reduced ? .63 : 1);
    }
  };
}

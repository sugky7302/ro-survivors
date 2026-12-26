import {
  Box3, BoxGeometry, type Camera, Color, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial,
  OctahedronGeometry, PlaneGeometry, Quaternion, ShaderMaterial, TorusGeometry, Vector3,
} from 'three';
import type { DoublePageModel } from './double-page-book-model';
import { impactGroundMark } from './impact-vfx';
import { placeWizardSegment, wizardMesh, type WizardEffectMotion, type WizardGround } from './wizard-talent-geometry';

export const PAGE_CAST_MS = 105;
const PAGE_TOTAL_MS = 730;

/** 取渲染地表矩形內的最高點。矩形退化成一點時用於貼地陰影。 */
export type WizardCeiling = (minX: number, minZ: number, maxX: number, maxZ: number) => number;

const INK_VERT = `
  varying vec2 page;
  void main() { page=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }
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
    float core=veil*(.08+.24*stage);
    gl_FragColor=vec4(mix(tint,vec3(1.,.94,.76),sigil*stage*.74),
      alpha*(shadow?veil:min(.88,core+seal*.52+sigil*.77)));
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
      const material = new MeshBasicMaterial({ map: atlas, transparent: true, depthTest: true,
        depthWrite: true, toneMapped: false });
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
  const scale = 66;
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
    const tint = side < 0 ? 0xe2a747 : 0xde693d;
    const leaf = parts[index]!;
    const rune = inkMark(leaf, .94, 1.13, tint, false);
    rune.position.set(side * .56, .47, 0);
    const stroke = wizardMesh(leaf, new TorusGeometry(.32, .012, 4, 20, 5.45).rotateX(-Math.PI / 2),
      side < 0 ? 0xf3ad38 : 0xe86a34, .69);
    (stroke.material as MeshBasicMaterial).depthTest = true;
    stroke.position.copy(rune.position);
    stroke.position.y += .008;
    stroke.rotateY(side * .81);
    stroke.renderOrder = .87;
    return { rune, stroke };
  });
  return { book, parts, runes, shadow, height };
}

/** 一條弧形飛彈保留實際登記的敵人方向，真實連擊由接觸事件交付。 */
function bookArrow(parent: Group, index: number) {
  const spark = wizardMesh(parent, new OctahedronGeometry(12), index ? 0xffd89e : 0xfff4ca, 1);
  spark.name = 'wizard-page-arrow';
  const core = wizardMesh(parent, new CylinderGeometry(7, 2, 1, 5), 0xffbc65, .98);
  const trail = wizardMesh(parent, new CylinderGeometry(12, 2, 1, 6), index ? 0xca4b34 : 0xf47834, .80);
  return { spark, core, trail };
}

/** 依出現、翻頁、雙印、施放、熄滅的順序呈現核准的書本。 */
export function addDoublePageChantVisual(
  group: Group, ground: WizardGround, x: number, y: number,
  targets: readonly { readonly x: number; readonly y: number }[], camera?: Camera,
  model?: DoublePageModel, ceiling: WizardCeiling = (px, pz) => ground(px, pz), low = false,
): WizardEffectMotion {
  const { book, parts, runes, shadow, height } = stageBook(group, ground, ceiling, x, y, model, camera);
  const inks = runes.map(({ rune }, index) => {
    const start = book.localToWorld(new Vector3(rune.position.x, .5, 0));
    const target = targets[index];
    const end = target ? new Vector3(target.x, ground(target.x, target.y) + 32, target.y) : start;
    return { start, end, ...bookArrow(group, index) };
  });
  const head = new Vector3(), mid = new Vector3(), tail = new Vector3();
  return (progress, reduced) => {
    const elapsed = progress * PAGE_TOTAL_MS;
    const opening = reduced ? 0 : Math.max(0, 1 - elapsed / 88) ** 1.5 * 1.25;
    parts[0]!.rotation.z = -opening;
    parts[1]!.rotation.z = opening;
    book.position.y = height + (reduced ? 0 : 4 * (1 - Math.cos(elapsed * Math.PI / 590)));
    shadow.material.uniforms['alpha']!.value = Math.min(.36, (1 - progress) * .9);
    runes.forEach(({ rune, stroke }, i) => {
      const lit = Math.min(1, Math.max(0, elapsed - 28 - i * 29) / 38);
      rune.material.uniforms['alpha']!.value = lit * Math.max(0, 1 - Math.max(0, elapsed - 270) / 350) * (low ? .68 : 1);
      rune.material.uniforms['stage']!.value = Math.max(0, 1 - Math.abs(elapsed - PAGE_CAST_MS) / 150);
      stroke.userData['wizardAlpha'] = .65 * rune.material.uniforms['alpha']!.value;
    });
    inks.forEach(({ start, end, spark, core, trail }, index) => {
      const flight = (elapsed - PAGE_CAST_MS) / 195;
      spark.visible = trail.visible = core.visible = flight >= 0 && flight <= 1;
      if (!spark.visible) return;
      /** 依同一弧線取箭頭及尾跡，兩頁的曲線朝向不同。 */
      const sample = (out: Vector3, fraction: number) => {
        const t = Math.max(0, Math.min(1, fraction));
        out.copy(start).lerp(end, t);
        out.y += (index ? 77 : 48) * Math.sin(t * Math.PI);
      };
      const t = reduced ? .66 : flight;
      sample(head, t);
      sample(mid, t - .14);
      sample(tail, t - .40);
      spark.position.copy(head);
      placeWizardSegment(core, mid, head);
      placeWizardSegment(trail, tail, mid);
    });
  };
}

/** 只在模擬命中的座標出現暖色落點，合擊時共用同一地面痕跡。 */
export function addDoublePageContactVisual(
  group: Group, ground: WizardGround, targets: readonly { readonly x: number; readonly y: number }[],
): WizardEffectMotion {
  const impacts = targets.filter((point, index) => index === 0 ||
    Math.hypot(point.x - targets[0]!.x, point.y - targets[0]!.y) > 10).map(({ x, y }) => {
    const hit = impactGroundMark(group, ground, x, y, 42, 'ember');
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

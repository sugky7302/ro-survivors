import {
  BoxGeometry, type Camera, CylinderGeometry, Group, Mesh, OctahedronGeometry, TorusGeometry, Vector3,
} from 'three';
import { placeWizardSegment, wizardMesh, type WizardEffectMotion, type WizardGround } from './wizard-talent-geometry';

/** 從角色兩側建立固定出手點，書和火箭共用同一份世界座標。 */
function wizardBookOrigin(ground: WizardGround, x: number, y: number, side: number, camera?: Camera): Vector3 {
  const right = camera ? new Vector3().setFromMatrixColumn(camera.matrixWorld, 0) : new Vector3(1, 0, 0);
  right.y = 0;
  right.normalize();
  const start = new Vector3(x + right.x * side * 101, 0, y + right.z * side * 101);
  start.y = ground(start.x, start.z) + 69;
  return start;
}

/** 用厚封面和書頁做兩本各自翻開的法典。相機只決定書頁的可讀角度。 */
function openGrimoire(group: Group, side: number, start: Vector3, camera?: Camera): Group[] {
  const book = new Group();
  book.position.copy(start);
  if (camera) book.quaternion.copy(camera.quaternion);
  book.rotateX(-0.29);
  book.rotateY(side * 0.31);
  book.name = 'wizard-double-page-book';
  const halo = wizardMesh(book, new TorusGeometry(45, 2.3, 5, 32), 0xffad51, 0.62);
  halo.position.z = -9;
  group.add(book);
  return [-1, 1].map(leafSide => {
    const leaf = new Group();
    const width = 39;
    book.add(leaf);
    const cover = wizardMesh(leaf, new BoxGeometry(width, 65, 8), side < 0 ? 0x6e273a : 0x823129, 0.98);
    cover.position.set(leafSide * 18, 0, -2);
    const edge = wizardMesh(leaf, new BoxGeometry(width - 7, 54, 5), 0xffb65d, 0.99);
    edge.position.set(leafSide * 17, 0, 2);
    const paper = wizardMesh(leaf, new BoxGeometry(width - 10, 50, 2), 0xffe9ae, 0.98);
    paper.position.set(leafSide * 17, 0, 5);
    const ink = side < 0 ? 0x82423f : 0xbd532e;
    for (const row of [-13, -6, 2, 9]) {
      const line = wizardMesh(leaf, new BoxGeometry(row === 2 ? 19 : 24, 2.6, 1.1), ink, 0.92);
      line.renderOrder = 0.9;
      line.position.set(leafSide * 17, row, 7);
    }
    const rune = wizardMesh(leaf, new OctahedronGeometry(5.8), 0xffda5b, 0.94);
    rune.renderOrder = 0.93;
    rune.position.set(leafSide * 17, 19, 8);
    return leaf;
  });
}

/** 構成一發可讀的彎曲火箭，尖端由出手點向目標推進。 */
function launchGrimoireArrow(group: Group): { spark: Mesh; flare: Mesh; tail: Mesh } {
  const spark = wizardMesh(group, new OctahedronGeometry(10), 0xffeaae, 1);
  spark.name = 'wizard-page-arrow';
  const flare = wizardMesh(group, new CylinderGeometry(6, 11, 1, 5), 0xffca65, 0.96);
  const tail = wizardMesh(group, new CylinderGeometry(11, 4, 1, 5), 0xfa6632, 0.82);
  tail.name = 'wizard-page-trail';
  return { spark, flare, tail };
}

/** 兩本書各自朝攻擊登記時的敵人射出火箭。實際命中由落點事件交付。 */
export function addDoublePageChantVisual(
  group: Group, ground: WizardGround, x: number, y: number,
  targets: readonly { readonly x: number; readonly y: number }[], camera?: Camera,
): WizardEffectMotion {
  const books = [-1, 1].map((side, index) => {
    const start = wizardBookOrigin(ground, x, y, side, camera);
    const leaves = openGrimoire(group, side, start, camera);
    const target = targets[index];
    const end = target ? new Vector3(target.x, ground(target.x, target.y) + 31, target.y) : start;
    return { start, end, side, leaves, ...launchGrimoireArrow(group) };
  });
  return (progress, reduced) => {
    const unfold = reduced ? 0 : Math.max(0, 1 - progress * 7);
    const flight = reduced ? 0.68 : Math.max(0, Math.min(1, (progress - 0.09) * 3.05));
    for (const { start, end, side, leaves, spark, flare, tail } of books) {
      leaves[0]!.rotation.y = -0.36 - unfold * 1.18;
      leaves[1]!.rotation.y = 0.36 + unfold * 1.18;
      const flying = !start.equals(end) && (reduced || (progress >= 0.09 && progress < 0.415));
      spark.visible = flare.visible = tail.visible = flying;
      if (!flying) continue;
      /** 短弧沿飛行向前取樣。拖尾停在箭頭後方，並在命中前收齊。 */
      const sample = (fraction: number): Vector3 => {
        const point = start.clone().lerp(end, fraction);
        point.y += 40 * Math.sin(fraction * Math.PI);
        point.z += side * 12 * Math.sin(fraction * Math.PI);
        return point;
      };
      const head = sample(flight);
      const middle = sample(Math.max(0, flight - 0.14));
      spark.position.copy(head);
      placeWizardSegment(flare, middle, head);
      placeWizardSegment(tail, sample(Math.max(0, flight - 0.39)), middle);
    }
  };
}

/** 兩個實際落點各自留下焦橘收束。合擊時使用同一個放大的命中形狀。 */
export function addDoublePageContactVisual(
  group: Group, ground: WizardGround, targets: readonly { readonly x: number; readonly y: number }[],
): WizardEffectMotion {
  const impacts = targets.filter((point, index) => index === 0 ||
    Math.hypot(point.x - targets[0]!.x, point.y - targets[0]!.y) > 10).map(({ x, y }) => {
    const hit = wizardMesh(group, new OctahedronGeometry(1), 0xff8d3a, 0.9);
    hit.name = 'wizard-page-contact';
    hit.position.set(x, ground(x, y) + 34, y);
    hit.scale.set(23, 37, 23);
    return hit;
  });
  return (progress, reduced) => {
    for (const hit of impacts) {
      const expand = reduced ? 1 : 0.78 + Math.min(progress * 6, 1) * 0.29;
      hit.scale.set(23 * expand, 37 * expand, 23 * expand);
    }
  };
}

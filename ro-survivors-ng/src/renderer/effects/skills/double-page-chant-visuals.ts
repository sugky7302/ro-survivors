import {
  type Camera, CylinderGeometry, Group, OctahedronGeometry, PlaneGeometry, Vector3,
} from 'three';
import { placeWizardSegment, wizardMesh, type WizardEffectMotion, type WizardGround } from './wizard-talent-geometry';

/** 書頁固定出現在角色的螢幕側上方。箭跡共用同一個出手位置。 */
function wizardPageOrigin(ground: WizardGround, x: number, y: number, camera?: Camera): Vector3 {
  const right = camera ? new Vector3().setFromMatrixColumn(camera.matrixWorld, 0) : new Vector3(1, 0, 0);
  right.y = 0;
  right.normalize();
  const start = new Vector3(x + right.x * 56, 0, y + right.z * 56);
  start.y = ground(start.x, start.z) + 59;
  return start;
}

/** 書頁在詠唱完成時翻開，留在側上方直到短火箭命中。 */
export function addDoublePageChantVisual(
  group: Group, ground: WizardGround, x: number, y: number, camera?: Camera,
): WizardEffectMotion {
  const start = wizardPageOrigin(ground, x, y, camera);
  const book = new Group();
  book.position.copy(start);
  if (camera) book.quaternion.copy(camera.quaternion);
  book.name = 'wizard-double-page-book';
  group.add(book);
  const pages = [-1, 1].map(side => {
    const page = new Group();
    page.position.x = side * 17;
    book.add(page);
    wizardMesh(page, new PlaneGeometry(35, 46), 0xaa4828, 0.98);
    const paper = wizardMesh(page, new PlaneGeometry(29, 39), 0xffdf9c, 0.98);
    paper.position.z = 1;
    for (const y of [-9, -2, 5]) {
      const line = wizardMesh(page, new PlaneGeometry(17, 2.2), 0x81462e, 0.93);
      line.position.set(0, y, 2);
      line.renderOrder = 0.78;
    }
    return page;
  });
  return (progress, reduced) => {
    const turn = reduced ? 0 : 1.1 * (1 - Math.min(1, progress * 3)) ** 2;
    pages[0]!.rotation.y = -0.28 - turn;
    pages[1]!.rotation.y = 0.28 + turn;
  };
}

/** 用結算當下的活敵位置繪製箭跡，讓換目標時的光尾與傷害落點相同。 */
export function addDoublePageContactVisual(
  group: Group, ground: WizardGround, x: number, y: number, originX: number, originY: number,
  combined: boolean, camera?: Camera,
): void {
  const start = wizardPageOrigin(ground, originX, originY, camera);
  const contact = new Vector3(x, ground(x, y) + 34, y);
  const arrow = wizardMesh(group, new OctahedronGeometry(1), 0xffbd61, 0.96);
  arrow.name = 'wizard-page-arrow';
  arrow.position.copy(contact);
  arrow.scale.set(12, 18, 12);
  const spark = wizardMesh(group, new OctahedronGeometry(1), 0xff9637, 0.8);
  spark.name = 'wizard-page-contact';
  spark.position.copy(contact);
  spark.scale.set(18, 25, 18);
  const rails = combined ? [-8, 8] : [0];
  for (const offset of rails) {
    const origin = start.clone().add(new Vector3(0, offset, 0));
    const middle = origin.clone().lerp(contact, 0.58);
    middle.y += 14;
    const tail = wizardMesh(group, new CylinderGeometry(7, 3, 1, 6), 0xff6724, 0.87);
    const tip = wizardMesh(group, new CylinderGeometry(2, 7, 1, 6), 0xffb445, 0.93);
    placeWizardSegment(tail, origin, middle);
    placeWizardSegment(tip, middle, contact);
  }
}

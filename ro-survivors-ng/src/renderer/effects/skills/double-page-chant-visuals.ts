import {
  type Camera, CylinderGeometry, Group, OctahedronGeometry, PlaneGeometry, Vector3,
} from 'three';
import { placeWizardSegment, wizardMesh, type WizardEffectMotion, type WizardGround } from './wizard-talent-geometry';

/** 書頁保持在角色的螢幕側上方。近身合擊時火箭仍有可辨認的飛行路徑。 */
export function addDoublePageChantVisual(
  group: Group, ground: WizardGround, x: number, y: number, targetX: number, targetY: number, combined: boolean,
  camera?: Camera,
): WizardEffectMotion {
  const right = camera ? new Vector3().setFromMatrixColumn(camera.matrixWorld, 0) : new Vector3(1, 0, 0);
  right.y = 0;
  right.normalize();
  const start = new Vector3(x + right.x * 56, 0, y + right.z * 56);
  start.y = ground(start.x, start.z) + 59;
  const end = new Vector3(targetX, ground(targetX, targetY) + 25, targetY);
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
  const ember = wizardMesh(group, new OctahedronGeometry(combined ? 11 : 8), 0xffaf56, 0.91);
  ember.name = 'wizard-page-arrow';
  const trail = wizardMesh(group, new CylinderGeometry(4.1, 9.2, 1, 6), 0xff6724, 0.82);
  return (progress, reduced) => {
    const flight = Math.min(1, progress * 2.45);
    const t = reduced ? 0.74 : flight;
    const from = start.clone().lerp(end, Math.max(0, t - 0.23));
    const to = start.clone().lerp(end, t);
    to.y += 26 * Math.sin(t * Math.PI);
    ember.position.copy(to);
    placeWizardSegment(trail, from, to);
    pages[0]!.rotation.y = reduced ? -0.28 : -0.28 - 1.1 * (1 - flight) ** 2;
    pages[1]!.rotation.y = reduced ? 0.28 : 0.28 + 1.1 * (1 - flight) ** 2;
  };
}

/** 接觸火花用實際活敵位置重建方向，包含飛行後改打的備援目標。 */
export function addDoublePageContactVisual(
  group: Group, ground: WizardGround, x: number, y: number, originX: number, originY: number,
): void {
  const contact = new Vector3(x, ground(x, y) + 34, y);
  const direction = new Vector3(x - originX, 0, y - originY).normalize();
  const spark = wizardMesh(group, new OctahedronGeometry(1), 0xff9748, 0.93);
  spark.name = 'wizard-page-contact';
  spark.position.copy(contact);
  spark.scale.set(18, 25, 18);
  for (const angle of [-0.64, 0, 0.64]) {
    const ray = wizardMesh(group, new CylinderGeometry(3.4, 6.6, 1, 5), 0xffe6a5, 0.97);
    const dx = direction.x * Math.cos(angle) - direction.z * Math.sin(angle);
    const dy = direction.x * Math.sin(angle) + direction.z * Math.cos(angle);
    const end = new Vector3(x + dx * 31, contact.y + 20, y + dy * 31);
    placeWizardSegment(ray, contact, end);
  }
}

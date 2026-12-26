import { CylinderGeometry, Group, TorusGeometry, Vector3 } from 'three';
import { placeWizardSegment, wizardCrystal, wizardMesh, type WizardEffectMotion, type WizardGround } from './wizard-talent-geometry';

/** 以讀取順序描出發光雷徑。外層供剪影，內層標出雷光實際前進的方向。 */
function needleArc(group: Group, path: readonly Vector3[], width: number): Group[] {
  return path.slice(1).map((to, index) => {
    const segment = new Group();
    const glow = wizardMesh(segment, new CylinderGeometry(width, width, 1, 5), 0x5545ff, 0.8);
    const core = wizardMesh(segment, new CylinderGeometry(width * 0.48, width * 0.48, 1, 5), 0xdbffff, 0.98);
    glow.name = 'thunder-needle-trunk';
    core.renderOrder = 0.79;
    placeWizardSegment(glow, path[index]!, to);
    placeWizardSegment(core, path[index]!, to);
    group.add(segment);
    return segment;
  });
}

/** 將兩端之間的冰針與雷光鎖在同一條路徑。縮短時不額外外推傷害方向。 */
function needleBridge(ground: WizardGround, start: Vector3, end: Vector3): Vector3[] {
  const length = Math.hypot(end.x - start.x, end.z - start.z);
  const count = Math.max(2, Math.ceil(length / 37));
  const axisX = -(end.z - start.z) / Math.max(length, 1);
  const axisZ = (end.x - start.x) / Math.max(length, 1);
  return Array.from({ length: count + 1 }, (_, index) => {
    const point = start.clone().lerp(end, index / count);
    if (index !== 0 && index !== count) {
      const zig = (index % 2 ? 1 : -1) * Math.min(14, length * 0.16);
      point.x += axisX * zig;
      point.z += axisZ * zig;
    }
    point.y = ground(point.x, point.z) + 72;
    return point;
  });
}

/** 沿真正受擊的敵人架起冰針，近身時改用高空落雷與地面冠狀衝擊。 */
export function addThunderIceNeedleVisual(
  group: Group, ground: WizardGround, x: number, y: number,
  targets: readonly { readonly x: number; readonly y: number }[],
): WizardEffectMotion {
  const anchor = new Vector3(x, ground(x, y) + 72, y);
  const hits = targets.length > 0 ? targets.map(point => new Vector3(point.x, ground(point.x, point.y) + 72, point.y)) : [anchor];
  const tail = hits.at(-1)!;
  const vertical = hits.length === 1 || Math.hypot(tail.x - x, tail.z - y) < 85;
  const branches: Vector3[][] = [];
  let path: Vector3[];
  if (vertical) {
    path = [
      new Vector3(x - 51, anchor.y + 204, y - 37),
      new Vector3(x - 16, anchor.y + 166, y + 16),
      new Vector3(x - 42, anchor.y + 117, y + 4),
      new Vector3(x + 31, anchor.y + 77, y - 17),
      new Vector3(x - 22, anchor.y + 35, y + 14),
      anchor,
    ];
    branches.push([path[3]!, new Vector3(x + 73, anchor.y + 44, y - 5),
      new Vector3(x + 102, ground(x + 102, y + 34) + 13, y + 34)]);
    branches.push([path[2]!, new Vector3(x - 82, anchor.y + 63, y - 21),
      new Vector3(x - 99, ground(x - 99, y - 43) + 13, y - 43)]);
  } else {
    path = hits.slice(1).flatMap((target, index) => needleBridge(ground, hits[index]!, target).slice(index ? 1 : 0));
  }
  const bridgePins = vertical ? [] : path.filter((_, index) => index % 2 === 1);
  const pins = [...hits, ...bridgePins].map((point, index) => {
    const primary = index < hits.length;
    const pin = wizardCrystal(group, primary ? 24 : 17, primary ? 119 : 92, 0.92);
    pin.name = primary ? 'thunder-ice-needle' : 'thunder-bridge-needle';
    pin.position.set(point.x, ground(point.x, point.z) + 2, point.z);
    pin.rotation.y = index * 1.16;
    return { pin, primary };
  });
  if (vertical) {
    const ring = wizardMesh(group, new TorusGeometry(88, 4.4, 5, 44).rotateX(-Math.PI / 2), 0x9a76ff, 0.77);
    ring.position.set(x, ground(x, y) + 9, y);
    ring.name = 'thunder-needle-impact-crown';
  }
  const main = needleArc(group, path, vertical ? 16 : 13);
  const groundRail = vertical ? [] : needleArc(group, path.map(point =>
    new Vector3(point.x, ground(point.x, point.z) + 13, point.z)), 9);
  const forks = branches.flatMap(points => needleArc(group, points, 7));
  if (vertical && hits.length > 1) {
    forks.push(...needleArc(group, hits, 11));
  }
  const halos = hits.map(point => {
    const halo = wizardMesh(group, new TorusGeometry(29, 4.6, 5, 22).rotateX(-Math.PI / 2), 0xb6f6ff, 0.9);
    halo.position.set(point.x, ground(point.x, point.z) + 13, point.z);
    halo.name = 'thunder-needle-hit';
    return halo;
  });
  return (progress, reduced) => {
    const head = reduced ? main.length : Math.max(1, Math.ceil(progress * main.length * 5.5));
    main.forEach((segment, index) => { segment.visible = index < head; });
    groundRail.forEach((segment, index) => { segment.visible = index < head; });
    for (const segment of forks) segment.visible = reduced || progress > 0.115;
    for (const { pin, primary } of pins) pin.scale.y = reduced ? 1 : Math.min(1, (primary ? 0.68 : 0.44) + progress * 4);
    for (const halo of halos) {
      halo.scale.x = halo.scale.z = reduced ? 1 : 0.84 + Math.min(progress * 3, 1) * 0.36;
    }
  };
}

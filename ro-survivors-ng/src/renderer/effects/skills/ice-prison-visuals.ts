import { CylinderGeometry, Group, OctahedronGeometry, TorusGeometry } from 'three';
import { wizardMesh, type WizardEffectMotion, type WizardGround } from './wizard-talent-geometry';

const DIRECTIONS = [[1, 0], [0, 1], [-1, 0], [0, -1]] as const;

/** 四座冰柱以實際夾擊點為中心。每座柱子單獨取樣地面，靠近中心收攏。 */
export function addIcePrisonVisual(
  group: Group, ground: WizardGround, x: number, y: number, radius: number, closing: boolean,
): WizardEffectMotion {
  const pillars = DIRECTIONS.map(([dx, dy]) => {
    const pillar = new Group();
    const body = wizardMesh(pillar, new CylinderGeometry(11, 17, 54, 5), 0x1488c8, 0.9);
    const tip = wizardMesh(pillar, new CylinderGeometry(0, 11, 31, 5), 0xc4f8ff, 0.98);
    const shard = wizardMesh(pillar, new OctahedronGeometry(13), 0x5adfff, 0.87);
    body.position.y = 27;
    tip.position.y = 68;
    shard.position.set(dx * 15, 20, dy * 15);
    shard.scale.set(0.8, 1.9, 0.8);
    pillar.name = 'ice-prison-pillar';
    group.add(pillar);
    return { pillar, dx, dy };
  });
  if (!closing) {
    const seal = wizardMesh(group, new TorusGeometry(radius * 0.63, 2.8, 5, 36).rotateX(-Math.PI / 2), 0x7bdcff, 0.70);
    seal.name = 'ice-prison-seal';
    const origin = ground(x, y);
    seal.position.set(x, origin + 10, y);
    const points = seal.geometry.attributes['position']!;
    for (let i = 0; i < points.count; i++) {
      const px = points.getX(i);
      const py = points.getZ(i);
      points.setY(i, points.getY(i) + ground(x + px, y + py) - origin);
    }
    points.needsUpdate = true;
  }
  return (progress, reduced) => {
    const distance = radius * (closing && !reduced ? 0.63 + 0.55 * (1 - progress) ** 2 : 0.63);
    for (const { pillar, dx, dy } of pillars) {
      const px = x + dx * distance;
      const py = y + dy * distance;
      pillar.position.set(px, ground(px, py) + 3, py);
      if (closing && !reduced) pillar.scale.y = 0.50 + 0.50 * progress;
    }
  };
}

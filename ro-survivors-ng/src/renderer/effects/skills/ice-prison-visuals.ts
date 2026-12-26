import { Group, TorusGeometry } from 'three';
import { wizardCrystal, wizardMesh, type WizardEffectMotion, type WizardGround } from './wizard-talent-geometry';

const DIRECTIONS = [0.25, 0.75, 1.25, 1.75].map(fraction => Math.PI * fraction);

/** 四組立體冰塔從敵群外緣升起、夾合。接觸後保持輪廓再崩碎。 */
export function addIcePrisonVisual(
  group: Group, ground: WizardGround, x: number, y: number, radius: number, closing: boolean,
): WizardEffectMotion {
  const pillars = DIRECTIONS.map((angle, index) => {
    const pillar = new Group();
    const body = wizardCrystal(pillar, 34, 147 - index % 2 * 20, 0.93);
    const outer = wizardCrystal(pillar, 20, 82, 0.86);
    body.rotation.y = angle + 0.15;
    outer.position.set(27 * Math.cos(angle), 0, 27 * Math.sin(angle));
    outer.rotation.y = angle + 0.8;
    pillar.name = 'ice-prison-pillar';
    group.add(pillar);
    return { pillar, angle };
  });
  const chips = closing ? [] : Array.from({ length: 18 }, (_, index) => {
    const angle = Math.PI * 2 * index / 18;
    const chip = wizardCrystal(group, 5 + index % 3 * 2, 19 + index % 4 * 5, 0.92);
    chip.name = 'ice-prison-chip';
    chip.visible = false;
    return { chip, angle, index };
  });
  if (!closing) {
    const rim = wizardMesh(group, new TorusGeometry(radius * 0.77, 3.5, 5, 56).rotateX(-Math.PI / 2), 0x74eaff, 0.78);
    rim.name = 'ice-prison-seal';
    const origin = ground(x, y);
    rim.position.set(x, origin + 8, y);
    const points = rim.geometry.attributes['position']!;
    for (let i = 0; i < points.count; i++) {
      const px = points.getX(i);
      const py = points.getZ(i);
      points.setY(i, points.getY(i) + ground(x + px, y + py) - origin);
    }
    points.needsUpdate = true;
  }
  return (progress, reduced) => {
    const rise = Math.min(1, progress * 1.9);
    const brittle = closing || reduced ? 0 : Math.max(0, (progress - 0.58) / 0.42);
    const reach = radius * (closing && !reduced ? 0.66 + 0.40 * (1 - progress) ** 2 : 0.66);
    for (const { pillar, angle } of pillars) {
      const px = x + Math.cos(angle) * reach;
      const py = y + Math.sin(angle) * reach;
      pillar.position.set(px, ground(px, py) + 2 - 20 * brittle, py);
      pillar.scale.y = closing && !reduced ? 0.10 + 0.9 * (1 - (1 - rise) ** 2) : 1 - 0.71 * brittle;
      pillar.rotation.z = 0.42 * brittle * Math.cos(angle);
      pillar.rotation.x = -0.42 * brittle * Math.sin(angle);
    }
    for (const { chip, angle, index } of chips) {
      chip.visible = brittle > 0;
      const distance = reach * (0.6 + index % 3 * 0.21) + brittle * (50 + index % 5 * 9);
      const px = x + Math.cos(angle) * distance;
      const py = y + Math.sin(angle) * distance;
      chip.position.set(px, ground(px, py) + 20 + 90 * Math.sin(Math.PI * brittle), py);
      chip.rotation.set(brittle * (3 + index % 5), angle, angle + brittle * 4);
    }
  };
}

/** 定身落點長出包裹敵人的半透明冰殼。碎片只從確實受到定身的位置噴開。 */
export function addIcePrisonEnemyVisual(
  group: Group, ground: WizardGround, x: number, y: number, radius: number,
): WizardEffectMotion {
  const width = Math.min(43, Math.max(radius + 8, 25));
  const shell = wizardCrystal(group, width, 110, 0.56);
  shell.name = 'ice-prison-enemy-shell';
  shell.position.set(x, ground(x, y), y);
  const ribs = [-1, 1].map(side => {
    const rib = wizardCrystal(group, 11, 54, 0.85);
    rib.position.copy(shell.position);
    rib.position.x += side * width * 0.72;
    return rib;
  });
  return (progress, reduced) => {
    shell.scale.y = reduced ? 1 : Math.min(1, 0.56 + progress * 3.5);
    const release = reduced ? 0 : Math.max(0, (progress - 0.62) / 0.38);
    shell.scale.x = shell.scale.z = 1 + release * 0.32;
    ribs.forEach((rib, index) => {
      const side = index === 0 ? -1 : 1;
      rib.position.x = x + side * width * (0.72 + release * 1.3);
      rib.position.y = shell.position.y + 38 * Math.sin(Math.PI * release);
      rib.rotation.z = side * release * 2.1;
    });
  };
}

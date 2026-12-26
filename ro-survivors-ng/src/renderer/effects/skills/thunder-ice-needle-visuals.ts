import { CylinderGeometry, Group, OctahedronGeometry, Vector3 } from 'three';
import { placeWizardSegment, wizardMesh, type WizardGround } from './wizard-talent-geometry';

/** 每個受擊位置各有一道短接點。主雷光維持單一可讀的方向。 */
export function addThunderIceNeedleVisual(
  group: Group, ground: WizardGround, x: number, y: number, targetX: number | undefined, targetY: number | undefined,
  contactOnly: boolean,
): void {
  const pin = wizardMesh(group, new OctahedronGeometry(contactOnly ? 9 : 14), 0x2789ed, 0.96);
  pin.name = contactOnly ? 'thunder-needle-contact' : 'thunder-ice-needle';
  pin.position.set(x, ground(x, y) + (contactOnly ? 26 : 38), y);
  pin.scale.y = contactOnly ? 3 : 3.7;
  const tip = wizardMesh(group, new OctahedronGeometry(contactOnly ? 6 : 9), 0xbefbff, 0.98);
  tip.position.set(x, pin.position.y + (contactOnly ? 12 : 23), y);
  tip.scale.y = 2.2;
  if (contactOnly) return;

  const alongGround = targetX !== undefined && targetY !== undefined;
  const dx = (targetX ?? x) - x;
  const dy = (targetY ?? y) - y;
  const magnitude = Math.max(1, Math.hypot(dx, dy));
  const offsets = [0, -8, 11, -12, 7, 0];
  const points = offsets.map((offset, i) => {
    const t = i / (offsets.length - 1);
    const px = x + dx * t - (alongGround ? dy / magnitude * offset : offset);
    const py = y + dy * t + (alongGround ? dx / magnitude * offset : offset * 0.35);
    return new Vector3(px, ground(px, py) + (alongGround ? 45 : 154 - 107 * t), py);
  });
  for (let i = 1; i < points.length; i++) {
    const from = points[i - 1]!;
    const to = points[i]!;
    const glow = wizardMesh(group, new CylinderGeometry(11, 11, 1, 6), 0x258dff, 0.72);
    const core = wizardMesh(group, new CylinderGeometry(4.8, 4.8, 1, 6), 0xdcffff, 0.98);
    glow.name = 'thunder-needle-trunk';
    core.renderOrder = 0.76;
    placeWizardSegment(glow, from, to);
    placeWizardSegment(core, from, to);
  }
}

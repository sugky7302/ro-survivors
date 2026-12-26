import {
  type Camera, type Group, Object3D, Vector3,
} from 'three';
import { addNeedleStr, type NeedleStrAtlas } from './thunder-needle-str';
import { animateIceShards, columnMatrix, iceBatch, planIceShards } from './ice-prison-visuals';
import type { IcePrisonModel } from './ice-prison-model';
import type { WizardEffectMotion, WizardGround } from './wizard-talent-geometry';

export const NEEDLE_BOLT_MS = 0;
const NEEDLE_MS = 710;

/** 保留冰針群之間既有的冰晶位置。接觸座標來自模擬。 */
function chainPath(hits: readonly Vector3[], ground: WizardGround): Vector3[] {
  const points = [hits[0]!];
  for (let i = 1; i < hits.length; i++) {
    const from = hits[i - 1]!, to = hits[i]!;
    const dx = to.x - from.x, dz = to.z - from.z;
    const distance = Math.hypot(dx, dz);
    const count = Math.max(1, Math.ceil(distance / 33));
    for (let j = 1; j < count; j++) {
      const phase = j / count, jiggle = Math.min(17, distance * .24) * (j % 2 ? 1 : -1);
      const x = from.x + dx * phase - dz * jiggle / distance;
      const z = from.z + dz * phase + dx * jiggle / distance;
      points.push(new Vector3(x, ground(x, z) + 85 + (j % 2 ? 21 : 0), z));
    }
    points.push(to);
  }
  return points;
}

/** 以實際敵人座標畫落雷、沿線引電與冰屑。冰針使用冰牢的共用貼圖和逐柱地形支撐。 */
export function addThunderIceNeedleVisual(
  group: Group, ground: WizardGround, x: number, y: number,
  targets: readonly { readonly x: number; readonly y: number }[], model?: IcePrisonModel, camera?: Camera, low = false,
  resolveAtlas: NeedleStrAtlas['prepare'] = () => undefined,
): WizardEffectMotion {
  const hits = (targets.length ? targets : [{ x, y }]).map(p => new Vector3(p.x, ground(p.x, p.y) + 35, p.y));
  const path = chainPath(hits, ground);
  const lightning = addNeedleStr(group, ground, hits, camera, resolveAtlas);
  const bridge = path.slice(1, -1).filter((p, i) => i % 2 === 0 && !hits.includes(p));
  const needles = [...hits, ...bridge];
  const pins = iceBatch(group, needles.length, bridge.length ? 'thunder-bridge-needle' : 'thunder-ice-needle',
    model?.pillar, model?.atlas);
  const shards = iceBatch(group, low ? 8 : 24, 'ice-prison-chip');
  const scatter = planIceShards(shards.count, .64, 72);
  const pose = new Object3D();
  needles.forEach((point, index) => {
    const core = index < hits.length;
    columnMatrix(pose, ground, point.x, point.z, core ? 34 : 16, core ? 158 : 92, index * 1.37, 0);
    pins.setMatrixAt(index, pose.matrix);
  });
  pins.instanceMatrix.needsUpdate = true;
  return (progress, reduced) => {
    const elapsed = progress * NEEDLE_MS;
    const strike = elapsed - NEEDLE_BOLT_MS;
    pins.visible = strike < 405;
    pins.material.uniforms['flash']!.value = Math.max(0, 1 - strike / 134) * (reduced ? .35 : .82);
    pins.userData['wizardAlpha'] = Math.max(0, Math.min(1, (405 - strike) / 215));
    lightning(strike, reduced);
    animateIceShards(shards, pose, ground, x, y, scatter, strike - 46, reduced);
  };
}

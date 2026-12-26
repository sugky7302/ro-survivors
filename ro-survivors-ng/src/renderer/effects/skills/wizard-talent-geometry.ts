import {
  BufferGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, Quaternion, Vector3,
} from 'three';

/** 借用戰場地形高度，以世界座標建立可一次釋放的特效。 */
export type WizardGround = (x: number, y: number) => number;

/** 由各天賦使用的可選動作。減少動態時直接呈現完整形狀。 */
export type WizardEffectMotion = (progress: number, reduced: boolean) => void;

/** 覆蓋地形但繪在頭目警示與演員之前的半透明特效網格。 */
export function wizardMesh(group: Group, geometry: BufferGeometry, color: number, alpha = 1): Mesh {
  const material = new MeshBasicMaterial({
    color, transparent: true, opacity: alpha, depthWrite: false, depthTest: false,
    side: DoubleSide, forceSinglePass: true, toneMapped: false,
  });
  const mesh = new Mesh(geometry, material);
  mesh.userData['wizardAlpha'] = alpha;
  mesh.renderOrder = 0.7;
  group.add(mesh);
  return mesh;
}

/** 以旋轉後的實體條連接端點，即使從斜角觀看也保有厚度。 */
export function placeWizardSegment(mesh: Mesh, from: Vector3, to: Vector3): void {
  const direction = new Vector3().subVectors(to, from);
  mesh.position.copy(from).lerp(to, 0.5);
  mesh.quaternion.copy(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), direction.clone().normalize()));
  mesh.scale.y = direction.length();
}

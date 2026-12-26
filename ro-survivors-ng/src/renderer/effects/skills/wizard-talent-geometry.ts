import {
  BufferGeometry, Color, DoubleSide, Float32BufferAttribute, FrontSide, Group, Mesh, MeshBasicMaterial, Quaternion, Vector3,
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

/** 產生底部在地面、帶長稜面的冰晶。各面獨立著色，避免平光下失去體積。 */
export function wizardCrystal(group: Group, radius: number, height: number, alpha = 1): Mesh {
  const vertices: number[] = [];
  const colors: number[] = [];
  const palette = [0x69edff, 0x1788d6, 0xc4f7ff, 0x2167b0, 0x4bbdeb, 0x473e93];
  /** 以固定面色分開晶體向光面與陰影面，尖端額外提亮。 */
  const triangle = (a: number[], b: number[], c: number[], color: number, tip = false): void => {
    vertices.push(...a, ...c, ...b);
    const body = new Color(color);
    const top = tip ? body.clone().lerp(new Color(0xeaffff), 0.72) : body;
    colors.push(body.r, body.g, body.b, top.r, top.g, top.b, body.r, body.g, body.b);
  };
  for (let i = 0; i < 6; i++) {
    const a = Math.PI * i / 3;
    const b = Math.PI * (i + 1) / 3;
    const baseA = [Math.cos(a) * radius * 0.68, 0, Math.sin(a) * radius * 0.68];
    const baseB = [Math.cos(b) * radius * 0.68, 0, Math.sin(b) * radius * 0.68];
    const rimA = [Math.cos(a) * radius, height * 0.62, Math.sin(a) * radius];
    const rimB = [Math.cos(b) * radius, height * 0.62, Math.sin(b) * radius];
    const color = palette[i]!;
    triangle(baseA, baseB, rimA, color);
    triangle(baseB, rimB, rimA, color);
    triangle(rimA, rimB, [radius * 0.16, height, -radius * 0.13], color, true);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  const crystal = wizardMesh(group, geometry, 0xffffff, alpha);
  const material = crystal.material as MeshBasicMaterial;
  material.vertexColors = true;
  material.side = FrontSide;
  return crystal;
}

import {
  AdditiveBlending, BufferGeometry, type Camera, CanvasTexture, DoubleSide, Float32BufferAttribute,
  type Group, Mesh, ShaderMaterial, SRGBColorSpace, Vector3,
} from 'three';
import type { StrAnimationAsset } from '../../resources/str.types';
import type { WizardGround } from './wizard-talent-geometry';

const TRUNK_CONTACTS = [[55, 188], [35, 238], [77, 236], [62, 239]] as const;
const BOLT_HEIGHT = 395;
const STRIKE_DURATION = 418;

/** 保存原作貼圖在同一張場景圖集的位置。原點以貼圖左下角為準。 */
interface ArtCell {
  readonly u: number;
  readonly v: number;
  readonly du: number;
  readonly dv: number;
  readonly width: number;
  readonly height: number;
}

/** 原作雷擊主幹、雷暴雷團、地面電光及接觸亮閃一起交付。 */
interface NeedleAtlas {
  readonly texture: CanvasTexture;
  readonly trunk: readonly ArtCell[];
  readonly field: readonly ArtCell[];
  readonly links: readonly ArtCell[];
  readonly bursts: readonly ArtCell[];
}

/** 兩組素材都解碼後才合圖。圖集由戰鬥場景持有，單次施放借用。 */
export class NeedleStrAtlas {
  private atlas?: NeedleAtlas;

  /** 已建立時重用 GPU 圖集。初次解碼未完成時可在下一格再取。 */
  prepare(sources?: readonly [StrAnimationAsset, StrAnimationAsset]): NeedleAtlas | undefined {
    if (this.atlas || !sources) return this.atlas;
    const [lightning, storm] = sources;
    const trunk = lightning.images[1]!.slice(0, 4);
    const field = storm.images[1]!.slice(0, 4);
    const links = storm.images[2]!.slice(1, 3);
    const bursts = lightning.images[4]!.slice(0, 2);
    const images = [...trunk, ...field, ...links, ...bursts];
    const columns = 4, slotWidth = 132, slotHeight = 260;
    const canvas = document.createElement('canvas');
    canvas.width = slotWidth * columns;
    canvas.height = slotHeight * Math.ceil(images.length / columns);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const cells = images.map((image, i): ArtCell => {
      const x = (i % columns) * slotWidth + 2, y = Math.floor(i / columns) * slotHeight + 2;
      const width = image.naturalWidth, height = image.naturalHeight;
      ctx.drawImage(image, x, y);
      return { u: x / canvas.width, v: 1 - (y + height) / canvas.height,
        du: width / canvas.width, dv: height / canvas.height, width, height };
    });
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    texture.generateMipmaps = false;
    this.atlas = { texture, trunk: cells.slice(0, 4), field: cells.slice(4, 8),
      links: cells.slice(8, 10), bursts: cells.slice(10, 12) };
    return this.atlas;
  }

  /** 場景離開後釋放合圖。原作解碼圖像仍由共用載入器管理。 */
  dispose(): void {
    this.atlas?.texture.dispose();
    this.atlas = undefined;
  }
}

/** 同一批次的一塊貼圖面，貼地面以較密的格點跟隨坡度。 */
interface ArtPatch {
  readonly head: number;
  readonly segments: number;
}

/** 用實際接觸座標擺放原作雷擊與雷暴貼圖。所有貼圖面以單次加亮混合繪製。 */
export function addNeedleStr(
  parent: Group, ground: WizardGround, hits: readonly Vector3[], camera: Camera | undefined,
  resolve: () => NeedleAtlas | undefined,
): (age: number, reduced: boolean) => void {
  const indices: number[] = [];
  let vertexCount = 0;

  /** 配置連續的頂點區間，其他圖層可一併出現在同一個繪製批次。 */
  const patch = (segments = 1): ArtPatch => {
    const head = vertexCount, stride = segments + 1;
    vertexCount += stride ** 2;
    for (let y = 0; y < segments; y++) {
      for (let x = 0; x < segments; x++) {
        const n = head + y * stride + x;
        indices.push(n, n + 1, n + stride, n + 1, n + stride + 1, n + stride);
      }
    }
    return { head, segments };
  };

  const trunk = patch(), burst = patch();
  const nodes = hits.map(() => ({ cloud: patch(), floor: patch(6) }));
  const links = hits.slice(1).map(() => patch());
  const positions = new Float32BufferAttribute(new Float32Array(vertexCount * 3), 3);
  const uv = new Float32BufferAttribute(new Float32Array(vertexCount * 2), 2);
  const power = new Float32BufferAttribute(new Float32Array(vertexCount), 1);
  const geometry = new BufferGeometry();
  geometry.setIndex(indices);
  geometry.setAttribute('position', positions);
  geometry.setAttribute('uv', uv);
  geometry.setAttribute('power', power);
  const bolt = new Mesh(geometry, new ShaderMaterial({
    vertexShader: `
      attribute float power;
      varying vec2 artUv;
      varying float intensity;
      void main() {
        artUv=uv;
        intensity=power;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }
    `,
    fragmentShader: `
      varying vec2 artUv;
      varying float intensity;
      uniform sampler2D atlas;
      uniform float alpha;
      void main() {
        if(intensity<.002) discard;
        vec4 light=texture2D(atlas,artUv);
        gl_FragColor=vec4(light.rgb,light.a*intensity*alpha);
        #include <colorspace_fragment>
      }
    `,
    side: DoubleSide, forceSinglePass: true, transparent: true,
    blending: AdditiveBlending, depthWrite: false,
    uniforms: { atlas: { value: null }, alpha: { value: 1 } },
  }));
  bolt.name = 'thunder-needle-trunk';
  bolt.renderOrder = .78;
  bolt.frustumCulled = false;
  bolt.userData['wizardAlpha'] = 1;
  parent.add(bolt);

  const right = camera ? new Vector3().setFromMatrixColumn(camera.matrixWorld, 0).normalize() : new Vector3(1, 0, 0);
  const up = camera ? new Vector3().setFromMatrixColumn(camera.matrixWorld, 1).normalize() : new Vector3(0, 1, 0);
  const view = camera ? camera.getWorldDirection(new Vector3()) : new Vector3(0, -.7, -.7);
  const start = new Vector3(), across = new Vector3(), rise = new Vector3(), scratch = new Vector3();
  const anchor = hits[0]!.clone().add(new Vector3(0, 40, 0)).addScaledVector(view, -14);

  /** 開場時放好不隨動畫移動的貼圖面。 */
  const place = ({ head, segments }: ArtPatch, origin: Vector3, u: Vector3, v: Vector3, terrain = false): void => {
    let n = head;
    for (let j = 0; j <= segments; j++) {
      for (let i = 0; i <= segments; i++, n++) {
        scratch.copy(origin).addScaledVector(u, i / segments).addScaledVector(v, j / segments);
        if (terrain) scratch.y = ground(scratch.x, scratch.z) + 3.5;
        positions.setXYZ(n, scratch.x, scratch.y, scratch.z);
      }
    }
  };

  /** 為貼圖面設定裁切區域及亮度。畫布中的間隔像素避免相鄰格滲色。 */
  const color = ({ head, segments }: ArtPatch, art: ArtCell, opacity: number): void => {
    let n = head;
    for (let j = 0; j <= segments; j++) {
      for (let i = 0; i <= segments; i++, n++) {
        uv.setXY(n, art.u + art.du * i / segments, art.v + art.dv * j / segments);
        power.setX(n, opacity);
      }
    }
  };

  across.copy(right).multiplyScalar(180);
  rise.copy(up).multiplyScalar(103);
  start.copy(hits[0]!).addScaledVector(right, -90).addScaledVector(up, -23).addScaledVector(view, -16);
  place(burst, start, across, rise);
  nodes.forEach(({ cloud, floor }, i) => {
    const hit = hits[i]!;
    const radius = i === 0 ? 93 : 48;
    start.set(hit.x - radius, hit.y, hit.z + radius);
    place(floor, start, across.set(radius * 2, 0, 0), rise.set(0, 0, -radius * 2), true);
    const size = i === 0 ? 104 : 67;
    start.copy(hit).addScaledVector(right, -size / 2).addScaledVector(up, -size * .12).addScaledVector(view, -5);
    place(cloud, start, across.copy(right).multiplyScalar(size), rise.copy(up).multiplyScalar(size));
  });
  links.forEach((link, i) => {
    const from = hits[i]!, to = hits[i + 1]!;
    across.subVectors(to, from);
    rise.crossVectors(across, view).normalize().multiplyScalar(Math.min(100, 38 + across.length() * .27));
    start.copy(from).addScaledVector(rise, -.5).addScaledVector(view, -12);
    start.y += 28;
    place(link, start, across, rise);
  });

  let atlas: NeedleAtlas | undefined;
  let previousFrame = -1;
  return (age, reduced) => {
    if (!atlas) atlas = resolve();
    bolt.visible = Boolean(atlas) && age < STRIKE_DURATION;
    if (!atlas || !bolt.visible) return;
    const art = atlas;
    bolt.material.uniforms['atlas']!.value = art.texture;
    const frame = reduced ? 1 : Math.floor(age / 50) % 4;
    const light = art.trunk[frame]!;
    if (frame !== previousFrame) {
      const [cx, cy] = TRUNK_CONTACTS[frame]!;
      const sx = BOLT_HEIGHT / light.height * 1.36, sy = BOLT_HEIGHT / light.height;
      start.copy(anchor).addScaledVector(right, -cx * sx).addScaledVector(up, -(light.height - cy) * sy);
      place(trunk, start, across.copy(right).multiplyScalar(light.width * sx), rise.copy(up).multiplyScalar(BOLT_HEIGHT));
      positions.needsUpdate = true;
      previousFrame = frame;
    }
    const decay = 1 - Math.min(1, age / STRIKE_DURATION) ** 2;
    const main = (1 - Math.min(1, age / STRIKE_DURATION)) ** 1.25;
    const gain = reduced ? .7 : 1;
    color(trunk, light, main * gain * (reduced ? 1.1 : [1.8, 1.42, 1.60, 1.35][frame]!));
    color(burst, art.bursts[frame % 2]!, Math.max(0, 1 - age / 255) ** 2 * gain * 1.35);
    nodes.forEach(({ cloud, floor }, i) => {
      const elapsed = age - (reduced ? 0 : Math.min(i * 24, 100));
      const arrive = i === 0 ? 1 : Math.min(1, Math.max(0, elapsed / 32));
      const field = art.field[(frame + i) % 4]!;
      color(floor, art.links[(frame + i) % 2]!, gain * decay * arrive * (i === 0 ? .78 : .57));
      color(cloud, field, gain * decay * arrive * (i === 0 ? .48 : .69));
    });
    links.forEach((link, i) => {
      const arrive = reduced ? 1 : Math.min(1, Math.max(0, (age - 18 - Math.min(i * 24, 100)) / 35));
      color(link, art.links[(frame + i) % 2]!, gain * arrive * decay * .84);
    });
    uv.needsUpdate = true;
    power.needsUpdate = true;
  };
}

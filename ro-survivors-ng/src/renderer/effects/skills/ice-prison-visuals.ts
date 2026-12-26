import { BufferGeometry, Float32BufferAttribute, FrontSide, Group, Mesh, ShaderMaterial, type Camera } from 'three';
import { impactGroundMark, ImpactParticles, IMPACT_GRAIN } from './impact-vfx';
import type { WizardEffectMotion, WizardGround } from './wizard-talent-geometry';

const DIRECTIONS = [0.19, 0.72, 1.23, 1.77].map(fraction => Math.PI * fraction);

const ICE_VERTEX = `
  attribute vec3 edge;
  attribute float facet;
  varying vec3 cell;
  varying vec3 boundary;
  varying float light;
  void main() {
    cell=position;
    light=facet;
    boundary=edge;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  }
`;
const ICE_FRAGMENT = `
  uniform float alpha;
  uniform float shock;
  varying vec3 cell;
  varying vec3 boundary;
  varying float light;
  ${IMPACT_GRAIN}
  void main() {
    float h=cell.y;
    vec2 p=vec2(cell.x+cell.z*.71,h)*vec2(5.,4.1);
    float fog=gritNoise(p*2.6+vec2(cell.z*5.,0.));
    float speck=gritNoise(p*17.);
    float shard=fractures(p+vec2(fog,gritNoise(p+11.))*.5);
    float thread=(1.-smoothstep(.02,.11,shard))*smoothstep(.22,.71,speck+.28*fog);
    float flake=pow(gritNoise(p*9.+fog),12.)*.9;
    float edge=1.-smoothstep(.001,.052,min(min(boundary.x,boundary.y),boundary.z));
    float core=clamp(.90-abs(cell.x-cell.z*.46)*1.22-h*.14,0.,1.)*(.45+fog*.48);
    float reflected=clamp(light*.69+core*.38+h*.18+thread*.36+flake,0.,1.);
    vec3 deep=mix(vec3(.048,.19,.37),vec3(.20,.19,.43),fog*.68);
    vec3 blue=mix(vec3(.14,.66,.86),vec3(.82,.98,1.),core*.55+edge*.34);
    vec3 lightIce=mix(deep,blue,reflected);
    lightIce=mix(lightIce,vec3(.89,.99,1.),clamp(edge*.44+thread*.60+shock*.58,0.,.95));
    gl_FragColor=vec4(lightIce,alpha*(.51+.28*light+.20*edge+.13*fog));
  }
`;

/** 建造不等高晶面。邊緣、內部折光、裂紋與顆粒共用同一透明材質。 */
function glacialSpire(group: Group, width: number, height: number, seed: number, alpha: number): Mesh<BufferGeometry, ShaderMaterial> {
  const vertices: number[] = [];
  const facets: number[] = [];
  const edges: number[] = [];
  const shape = [1, .68, .95, .79, 1.03, .74];
  const base = shape.map((width, i) => {
    const a = i * Math.PI / 3;
    return [Math.cos(a) * width * .48, 0, Math.sin(a) * width * .54];
  });
  const shoulder = shape.map((width, i) => {
    const a = (i + .11) * Math.PI / 3;
    return [Math.cos(a) * width + .18, .39 + ((i * 3 + seed) % 7) * .057, Math.sin(a) * width - .11];
  });
  const apex = [.38 - seed % 3 * .14, 1, -.21 + seed % 5 * .087];
  /** 編入各晶面的照度與邊緣距離。面用反向順序時會被正常剔除。 */
  const triangle = (a: number[], b: number[], c: number[], brightness: number): void => {
    vertices.push(...a, ...c, ...b);
    edges.push(1, 0, 0, 0, 1, 0, 0, 0, 1);
    facets.push(brightness, brightness, brightness);
  };
  for (let i = 0; i < shape.length; i++) {
    const next = (i + 1) % shape.length;
    const light = [.72, .91, .56, .21, .33, .67][i]!;
    triangle(base[i]!, base[next]!, shoulder[i]!, light);
    triangle(base[next]!, shoulder[next]!, shoulder[i]!, light * .84);
    triangle(shoulder[i]!, shoulder[next]!, apex, Math.min(1, light + .18));
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('edge', new Float32BufferAttribute(edges, 3));
  geometry.setAttribute('facet', new Float32BufferAttribute(facets, 1));
  const mesh = new Mesh(geometry, new ShaderMaterial({
    vertexShader: ICE_VERTEX, fragmentShader: ICE_FRAGMENT, side: FrontSide,
    transparent: true, depthWrite: false, depthTest: false, forceSinglePass: true,
    uniforms: { alpha: { value: alpha }, shock: { value: 0 } },
  }));
  mesh.scale.set(width, height, width);
  mesh.userData['wizardAlpha'] = alpha;
  mesh.renderOrder = .48;
  group.add(mesh);
  return mesh;
}

/** 四組晶簇依預備事件向內合攏。只有實際接觸事件會亮起裂面與碎冰。 */
export function addIcePrisonVisual(
  group: Group, ground: WizardGround, x: number, y: number, radius: number, closing: boolean, camera?: Camera,
): WizardEffectMotion {
  const mark = impactGroundMark(group, ground, x, y, radius * 1.06, 'frost');
  mark.name = 'ice-prison-seal';
  const pillars = DIRECTIONS.map((angle, index) => {
    const pillar = new Group();
    const height = [146, 130, 113, 163][index]!;
    const body = glacialSpire(pillar, 37, height, index, .96);
    const side = glacialSpire(pillar, 24, height * .69, index + 4, .86);
    side.position.set(Math.cos(angle + .54) * 32, 0, Math.sin(angle + .54) * 32);
    side.rotation.z = Math.cos(angle) * .26;
    body.rotation.y = angle + .49;
    pillar.name = 'ice-prison-pillar';
    group.add(pillar);
    return { pillar, angle, body, side };
  });
  const particles = closing ? undefined : new ImpactParticles(group, 'frost', camera);
  if (particles) particles.debris.name = 'ice-prison-chip';
  return (progress, reduced) => {
    const rise = reduced ? .82 : Math.min(1, Math.max(0, (progress - .15) * 2.35));
    const broken = closing || reduced ? 0 : Math.max(0, (progress - .53) / .47);
    const reach = radius * (closing && !reduced ? .70 + .27 * (1 - progress) ** 2 : .70);
    const crackFlash = !closing ? Math.max(0, 1 - progress * 13) * (reduced ? .39 : .85) : 0;
    mark.material.uniforms['time']!.value = closing ? .68 : progress;
    mark.material.uniforms['alpha']!.value = closing ? .18 + rise * .39 : Math.min(1, (1 - progress) * 3);
    for (const { pillar, angle, body, side } of pillars) {
      const px = x + Math.cos(angle) * (reach + 25 * broken);
      const py = y + Math.sin(angle) * (reach + 25 * broken);
      pillar.position.set(px, ground(px, py) + 2 - 26 * broken * broken, py);
      pillar.scale.set(1 - broken * .77, closing ? .11 + rise * .89 : 1 - broken * .93, 1 - broken * .77);
      pillar.rotation.z = (closing ? Math.cos(angle) * rise * .13 : 0) + .56 * broken * Math.cos(angle);
      pillar.rotation.x = -(.13 + .52 * broken) * Math.sin(angle);
      body.material.uniforms['shock']!.value = crackFlash + broken * .33;
      side.material.uniforms['shock']!.value = crackFlash;
    }
    particles?.update(x, y, ground, radius, (progress - .44) / .56, progress, 1, reduced);
  };
}

/** 以低透明晶面包覆確實定身的敵人。角色與傷害數字仍畫在這層之前。 */
export function addIcePrisonEnemyVisual(
  group: Group, ground: WizardGround, x: number, y: number, radius: number,
): WizardEffectMotion {
  const width = Math.min(43, Math.max(radius + 8, 25));
  const shell = glacialSpire(group, width, 101, 2, .52);
  shell.name = 'ice-prison-enemy-shell';
  shell.position.set(x, ground(x, y), y);
  return (progress, reduced) => {
    shell.scale.y = (reduced ? 1 : Math.min(1, .44 + progress * 5)) * 101;
    shell.material.uniforms['shock']!.value = Math.max(0, 1 - progress * 12) * .38;
  };
}

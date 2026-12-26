import { BufferGeometry, Float32BufferAttribute, FrontSide, Group, InstancedMesh, Mesh, Object3D, ShaderMaterial, type Camera, type Texture } from 'three';
import { impactGroundMark, ImpactParticles, IMPACT_GRAIN, type ImpactGround } from './impact-vfx';
import type { WizardEffectMotion, WizardGround } from './wizard-talent-geometry';

const DIRECTIONS = [0.19, 0.72, 1.23, 1.77].map(fraction => Math.PI * fraction);

// 階梯亮度及菲涅爾稜光改寫自 00GameDevs 的 runtime/icePillar.js。授權見專案 MIT 聲明。
const ICE_VERTEX = `
  attribute vec3 edge;
  attribute float facet;
  varying vec3 cell;
  varying vec3 boundary;
  varying float light;
  varying vec3 n;
  varying vec3 eye;
  void main() {
    cell=position;
    light=facet;
    boundary=edge;
    vec4 point=vec4(position,1.);
    vec3 face=normal;
    #ifdef USE_INSTANCING
      point=instanceMatrix*point;
      face=mat3(instanceMatrix)*face;
    #endif
    vec4 view=modelViewMatrix*point;
    n=normalize(normalMatrix*face);
    eye=-view.xyz;
    gl_Position=projectionMatrix*view;
  }
`;
const ICE_FRAGMENT = `
  uniform float alpha;
  uniform float shock;
  uniform bool hasIceArt;
  uniform sampler2D iceArt;
  varying vec3 cell;
  varying vec3 boundary;
  varying float light;
  varying vec3 n;
  varying vec3 eye;
  ${IMPACT_GRAIN}
  void main() {
    vec3 face=normalize(n);
    float spec=dot(face,normalize(vec3(-.6,.73,.53)))*.5+.5;
    float ramp=clamp(spec*.72+light*.28+cell.y*.1,0.,1.);
    float low=smoothstep(.35,.68,ramp);
    float high=smoothstep(.66,.93,ramp);
    vec2 p=vec2(cell.x+cell.z*.71,cell.y)*vec2(4.3,4.75);
    float cloud=gritNoise(p*2.6+vec2(cell.z*5.,0.));
    vec2 brush=vec2(.52+(cell.x+cell.z*.64)*.22, .096+cell.y*.79) + vec2(cloud-.5)*.09;
    // 原作 tex_ice 的雲紋連續穿過晶面，保留天然混濁斑帶。
    vec3 paper=hasIceArt?texture2D(iceArt,clamp(brush,.03,.97)).rgb:vec3(.48+cloud*.40);
    float grain=dot(paper,vec3(.32,.53,.15));
    float fog=mix(cloud, grain, .67);
    float thread=(1.-smoothstep(.025,.12,fractures(p+vec2(fog,gritNoise(p+11.))*.5)));
    float outline=min(min(boundary.x,boundary.y),boundary.z);
    float seam=1.-smoothstep(.009,.041,outline);
    float fresnel=1.-max(dot(face,normalize(eye)),0.);
    float edge=smoothstep(.62,.74,fresnel);
    float core=pow(max(0.,1.-abs(p.x-.8)*.43),2.)*smoothstep(.17,.36,cell.y)*(.46+fog*.54);
    vec3 shadow=vec3(.075,.102,.153)+vec3(.12,.13,.15)*fog;
    vec3 ice=mix(shadow,vec3(.28,.39,.47),low);
    ice=mix(ice,vec3(.65,.75,.79),high*.91);
    ice+=vec3(.17,.23,.24)*core*(.25+.75*low);
    ice=mix(ice,vec3(.64,.78,.85),thread*(.25+shock*.42));
    // 銳邊只保留在迎光與最外緣。較暗的裂紋接續不同晶面。
    ice+=vec3(.13,.17,.20)*(grain-.52);
    float hairline=seam * smoothstep(.59,.91,ramp)*grain*.33;
    ice=mix(ice,vec3(.88,.96,.97),clamp(hairline+edge*.48+shock*.42,0.,1.));
    ice=mix(ice,vec3(.088,.12,.18),smoothstep(.93,1.,fresnel)*.57);
    gl_FragColor=vec4(ice,alpha);
  }
`;

/** 建造不等高晶面。外殼接近不透明，折光只加在晶面內部。 */
function glacialSpire(group: Group, width: number, height: number, seed: number, alpha: number, art?: Texture | null): Mesh<BufferGeometry, ShaderMaterial> {
  const vertices: number[] = [];
  const facets: number[] = [];
  const edges: number[] = [];
  const shape = [1, .68, .95, .79, 1.03, .74];
  const base = shape.map((width, i) => {
    const a = (i + ((seed * 3 + i * 11) % 7 - 3) * .062) * Math.PI / 3;
    return [Math.cos(a) * width * .48, 0, Math.sin(a) * width * .54];
  });
  const shoulder = shape.map((width, i) => {
    const a = (i + ((seed * 5 + i * 7) % 8 - 2) * .055) * Math.PI / 3;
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
  geometry.computeVertexNormals();
  const mesh = new Mesh(geometry, new ShaderMaterial({
    vertexShader: ICE_VERTEX, fragmentShader: ICE_FRAGMENT, side: FrontSide,
    transparent: true, depthWrite: false, depthTest: false, forceSinglePass: true,
    uniforms: { alpha: { value: alpha }, shock: { value: 0 }, iceArt: { value: art ?? null }, hasIceArt: { value: Boolean(art) } },
  }));
  mesh.scale.set(width, height, width);
  mesh.userData['wizardAlpha'] = alpha;
  mesh.renderOrder = .72;
  group.add(mesh);
  return mesh;
}

/** 建造一個有體積的碎片批次。所有碎片共用晶面材質和一個繪製呼叫。 */
function glacialDebris(group: Group, art?: Texture | null): InstancedMesh<BufferGeometry, ShaderMaterial> {
  const template = glacialSpire(group, 1, 1, 2, .96, art);
  template.removeFromParent();
  const chips = new InstancedMesh(template.geometry, template.material, 15);
  chips.userData['wizardAlpha'] = .96;
  chips.name = 'ice-prison-chip';
  chips.renderOrder = .73;
  chips.frustumCulled = false;
  chips.visible = false;
  group.add(chips);
  return chips;
}

/** 碎片先拋起，落到各自的坡面後沿原方向減速滑行。 */
function scatterGlacialDebris(chips: ReturnType<typeof glacialDebris>, pose: Object3D,
  ground: ImpactGround, x: number, y: number, radius: number, age: number, reduced: boolean): void {
  chips.visible = age > 0;
  if (!chips.visible) return;
  const t = reduced ? .86 : age;
  for (let i = 0; i < chips.count; i++) {
    const angle = i * 2.39996;
    const seed = ((i * 41 + 23) % 89) / 89;
    const touchdown = .43 + seed * .17;
    const slide = Math.max(0, (t - touchdown) / (1 - touchdown));
    const range = radius * (.12 + t * (.74 + seed * .49) - slide * slide * .11);
    const px = x + range * Math.cos(angle), py = y + range * Math.sin(angle);
    const lift = Math.max(0, 521 * (seed * .26 + .74) * t * (touchdown - t));
    const height = 30 + seed * 37;
    pose.position.set(px, ground(px, py) + (t < touchdown ? height * .55 : 7) + lift, py);
    pose.rotation.set(Math.min(t / touchdown, 1) * (Math.PI * .48 + seed * .38), angle + Math.min(t, touchdown) * 6,
      Math.sin(angle) * Math.min(1, t / touchdown) * 1.16);
    pose.scale.set(11 + seed * 11, height, 10 + seed * 10);
    pose.updateMatrix();
    chips.setMatrixAt(i, pose.matrix);
  }
  chips.instanceMatrix.needsUpdate = true;
}

/** 晶柱在預備後段加速夾合，接觸停住後炸成落地滑行的冰片。 */
export function addIcePrisonVisual(
  group: Group, ground: WizardGround, x: number, y: number, radius: number, closing: boolean, camera?: Camera,
  player?: { readonly x: number; readonly y: number }, iceArt?: Texture | null,
): WizardEffectMotion {
  const mark = impactGroundMark(group, ground, x, y, radius * 1.33, 'frost');
  mark.name = 'ice-prison-seal';
  const pillars = DIRECTIONS.map((angle, index) => {
    const pillar = new Group();
    const height = [196, 186, 178, 213][index]!;
    const body = glacialSpire(pillar, 51, height, index, 1, iceArt);
    const side = glacialSpire(pillar, 29, height * .63, index + 4, 1, iceArt);
    side.position.set(Math.cos(angle + .54) * 39, 0, Math.sin(angle + .54) * 39);
    side.rotation.z = Math.cos(angle) * .26;
    body.rotation.y = angle + .49;
    pillar.name = 'ice-prison-pillar';
    group.add(pillar);
    return { pillar, angle, body, side };
  });
  const particles = closing ? undefined : new ImpactParticles(group, 'frost', camera);
  const chips = closing ? undefined : glacialDebris(group, iceArt);
  const shardPose = new Object3D();
  return (progress, reduced) => {
    const rise = reduced ? 1 : Math.min(1, progress * 2.25);
    // 前段先竄高，剩下約 100 ms 才明顯往內移動；撞擊後保留約 280 ms 完整剪影。
    const approach = Math.max(0, (progress - .43) / .57) ** 1.42;
    const broken = closing || reduced ? 0 : Math.max(0, (progress - .38) / .62);
    const reach = radius * (closing && !reduced ? 1.46 - .63 * approach : .83);
    const crackFlash = !closing ? Math.max(0, 1 - progress * 15) * (reduced ? .25 : .65) : 0;
    mark.material.uniforms['time']!.value = closing ? -.1 : progress;
    mark.material.uniforms['alpha']!.value = closing ? .25 + rise * .29 : Math.min(1, (1 - progress) * 3);
    for (const { pillar, angle, body, side } of pillars) {
      let px = x + Math.cos(angle) * (reach + 20 * broken);
      const py = y + Math.sin(angle) * (reach + 20 * broken);
      if (player && Math.abs(py - player.y) < 102) {
        const side = Math.sign(px - x);
        const clearance = 73 * (1 - Math.abs(py - player.y) / 102);
        if (Math.abs(px - player.x) < clearance) px = player.x + clearance * side;
      }
      pillar.position.set(px, ground(px, py) + 2 - 90 * broken * broken, py);
      pillar.scale.set(1 - broken * .96, closing ? .10 + rise * .90 : 1 - broken * .92, 1 - broken * .96);
      pillar.rotation.z = (closing ? Math.cos(angle) * approach * .18 : 0) + .90 * broken * Math.cos(angle);
      pillar.rotation.x = -(.12 + .81 * broken) * Math.sin(angle);
      pillar.visible = broken < .53;
      body.material.uniforms['shock']!.value = crackFlash + broken * .30;
      side.material.uniforms['shock']!.value = crackFlash;
    }
    particles?.update(x, y, ground, radius, -1, progress, 1, reduced);
    if (chips) scatterGlacialDebris(chips, shardPose, ground, x, y, radius, (progress - .39) / .61, reduced);
  };
}

/** 以低透明晶面包覆確實定身的敵人。角色與傷害數字仍畫在這層之前。 */
export function addIcePrisonEnemyVisual(
  group: Group, ground: WizardGround, x: number, y: number, radius: number, iceArt?: Texture | null,
): WizardEffectMotion {
  const width = Math.min(43, Math.max(radius + 8, 25));
  const shell = glacialSpire(group, width, 101, 2, .52, iceArt);
  shell.name = 'ice-prison-enemy-shell';
  shell.position.set(x, ground(x, y), y);
  return (progress, reduced) => {
    shell.scale.y = (reduced ? 1 : Math.min(1, .44 + progress * 5)) * 101;
    shell.material.uniforms['shock']!.value = Math.max(0, 1 - progress * 12) * .38;
  };
}

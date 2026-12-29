import {
  BufferGeometry, Color, DoubleSide, DynamicDrawUsage, Float32BufferAttribute, Group, InstancedMesh, Mesh,
  Object3D, PlaneGeometry, ShaderMaterial, type Camera,
} from 'three';

/** 供地表痕跡與粒子查詢戰場的表面高度。 */
export type ImpactGround = (x: number, y: number) => number;

const IMPACT_SURFACES = ['frost', 'ember', 'steel'] as const;

/** 地面痕跡共用取樣，各自指定材質色與碎屑行為。 */
type ImpactSurface = typeof IMPACT_SURFACES[number];

const UV_VERTEX = `
  varying vec2 page;
  void main() {
    page = uv;
    vec4 pos = vec4(position, 1.);
    #ifdef USE_INSTANCING
      pos = instanceMatrix * pos;
    #endif
    gl_Position = projectionMatrix * modelViewMatrix * pos;
  }
`;

/** 取樣低頻翹曲與高頻顆粒。可用在 UV、地面或晶體局部座標。 */
export const IMPACT_GRAIN = `
  float gritHash(vec2 p) {
    return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);
  }
  float gritNoise(vec2 p) {
    vec2 i=floor(p), f=fract(p);
    f=f*f*(3.-2.*f);
    return mix(mix(gritHash(i),gritHash(i+vec2(1,0)),f.x),
               mix(gritHash(i+vec2(0,1)),gritHash(i+1.),f.x),f.y);
  }
  float fractures(vec2 p) {
    vec2 b=floor(p);
    float first=99., second=99.;
    for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++) {
      vec2 cell=b+vec2(float(x),float(y));
      vec2 seed=cell+vec2(gritHash(cell),gritHash(cell+19.));
      float d=distance(seed,p);
      if(d<first) { second=first; first=d; }
      else second=min(second,d);
    }
    return second-first;
  }
`;

const SURFACE_SHADER = `
  varying vec2 page;
  uniform float time;
  uniform float alpha;
  uniform bool frost;
  uniform bool steel;
  uniform float iceDetail;
  uniform vec3 contactTint;
  ${IMPACT_GRAIN}
  void main() {
    vec2 p=page*2.-1.;
    float r=length(p);
    float angle=atan(p.y,p.x);
    float mottled=gritNoise(p*15.);
    float scatter=gritNoise(p*44.);
    float border=.86+.094*sin(angle*7.+mottled*2.)+.075*scatter;
    float rim=1.-smoothstep(border-.19,border+.075,r);
    vec2 broken=p*4.7+vec2(gritNoise(p*7.),gritNoise(p*7.+13.))*.52;
    float split=1.-smoothstep(.015,.12,fractures(broken));
    float ray=abs(sin(angle*7.+r*1.75+mottled*.58))*(r+.07);
    float branch=1.-smoothstep(.012,.064,ray);
    branch*=1.-smoothstep(.67,.97,r+.21*sin(angle*13.));
    float grit=mottled*.5+scatter*.38;
    float hot=1.-smoothstep(.04,.59,time);
    float flash=(1.-smoothstep(.0,.11,time))*(1.-smoothstep(.08,.83,r));
    float wave=0.;
    if(frost) {
      float front=.24+clamp(time*2.12,0.,.70);
      float flare=1.-smoothstep(.025,.168,abs(r-front+.067*mottled+.024*sin(angle*14.)));
      float wave=step(0.,time)*flare*(1.-smoothstep(.39,.75,time));
      float cloud=gritNoise(p*9.+vec2(time*.78,-time*.39));
      float fog=rim*iceDetail*smoothstep(.25,.44,time)*(1.-smoothstep(.84,1.21,time))
        *smoothstep(.31,.75,cloud)*.54;
      float strike=step(0.,time)*flash*.76;
      vec3 pale=mix(vec3(.28,.39,.56),vec3(.77,.89,.99),clamp(split*.46+wave*.62+grit*.31,0.,1.));
      vec3 glacial=mix(pale,vec3(.91,.98,1.),clamp(wave*.47+strike+fog,0.,1.));
      gl_FragColor=vec4(glacial,min(.91,rim*(.21+split*.34+strike)+wave*.66+fog)*alpha);
    } else if (steel) {
      float gouge=1.-smoothstep(.022,.084,abs(p.y+.075*sin(p.x*8.)+(mottled-.5)*.14));
      float cuts=branch*split*.58;
      float profile=1.-smoothstep(.39,.84,abs(p.x));
      vec3 edge=mix(vec3(.16,.12,.09),vec3(.80,.69,.46),hot*.48+grit*.42);
      gl_FragColor=vec4(edge,rim*profile*(gouge*.94+cuts)*alpha);
    } else {
      float scar=max(split*.59,branch);
      vec3 low=mix(vec3(.035,.022,.021),vec3(.23,.105,.050),grit);
      vec3 color=mix(low,vec3(1.,.53,.18),clamp(branch*hot*.91+split*hot*.23+flash*.23,0.,1.));
      float front=.15+clamp(time*3.6,0.,.90);
      float cloud=(1.-smoothstep(.01,.14,abs(r-front+.13*mottled)))*(1.-smoothstep(.07,.30,time));
      color=mix(color,vec3(.71,.49,.31),cloud*.76);
      color=mix(color,contactTint*(.44+hot*.36+grit*.4),step(.01,length(contactTint)));
      gl_FragColor=vec4(color,(rim*(.39+scar*.40)+cloud*.36)*alpha);
    }
  }
`;

/** 建立遮罩貼合地形的裂痕與局部染色。呼叫端釋放此網格，也可提供保留至場次結束的材質。 */
export function impactGroundMark(group: Group, ground: ImpactGround, x: number, y: number,
  radius: number, surface: ImpactSurface, heading = 0, material?: ShaderMaterial, across = radius, tint = 0): Mesh<BufferGeometry, ShaderMaterial> {
  const mesh = new Mesh<BufferGeometry, ShaderMaterial>(
    new PlaneGeometry(radius * 2, across * 2, 12, 12).rotateX(-Math.PI / 2).rotateY(-heading),
    material ?? new ShaderMaterial({ vertexShader: UV_VERTEX, fragmentShader: SURFACE_SHADER,
      transparent: true, depthWrite: false, depthTest: false, side: DoubleSide, forceSinglePass: true,
      uniforms: { frost: { value: surface === 'frost' }, steel: { value: surface === 'steel' }, alpha: { value: 1 }, time: { value: 0 }, iceDetail: { value: 0 },
        contactTint: { value: new Color(tint).convertLinearToSRGB() } },
    }),
  );
  const positions = mesh.geometry.attributes['position']!;
  for (let i = 0; i < positions.count; i++) {
    positions.setY(i, ground(x + positions.getX(i), y + positions.getZ(i)) + 4);
  }
  mesh.position.set(x, 0, y);
  mesh.renderOrder = 0.04;
  mesh.frustumCulled = false;
  group.add(mesh);
  return mesh;
}

const PARTICLE_SHADER = `
  varying vec2 page;
  uniform vec3 tint;
  uniform float alpha;
  uniform bool vapor;
  ${IMPACT_GRAIN}
  void main() {
    vec2 p=page*2.-1.;
    float cloud=gritNoise(p*3.)*.36+gritNoise(p*7.)*.22;
    float plume=1.-smoothstep(.12,.91,length(p*vec2(1.,.84))+cloud*.39);
    float cut=max(abs(p.x+p.y*.28)*1.55+abs(p.y)*.19,abs(p.y-p.x*.43));
    float solid=1.-smoothstep(.79,.92,cut+cloud*.14);
    vec3 face=tint*(.62+cloud*.79);
    face=mix(face,vec3(1.,.98,.91),smoothstep(-.26,.20,p.x+p.y*.30)*.74);
    gl_FragColor=vec4(vapor?tint:face,(vapor?plume*cloud:solid)*alpha);
  }
`;

/** 兩個 draw call 批次呈現碎片及蒸氣。速度和展開由呼叫端的段落決定。 */
export class ImpactParticles {
  readonly debris: InstancedMesh<PlaneGeometry, ShaderMaterial>;
  readonly mist: InstancedMesh<PlaneGeometry, ShaderMaterial>;
  private readonly pose = new Object3D();

  /** 粒子各自使用固定分布，相同落點重播可用相同輪廓。 */
  constructor(parent: Group, private readonly kind: ImpactSurface, private readonly camera?: Camera,
    accents?: { readonly debris: number; readonly mist: number }) {
    const ice = kind === 'frost';
    const steel = kind === 'steel';
    this.debris = this.createBatch(parent, steel ? 11 : accents ? 12 : ice ? 22 : 31, accents?.debris ?? (steel ? 0xe9bd74 : ice ? 0x8ae8ff : 0xff8b24), false);
    this.mist = this.createBatch(parent, steel ? 4 : accents ? 5 : ice ? 9 : 13, accents?.mist ?? (steel ? 0xb7a484 : ice ? 0xbbecff : 0xb28a78), true);
  }

  /** 更新重力、尺寸和透明度。減少動態時直接停在展開姿勢。 */
  update(x: number, y: number, ground: ImpactGround, radius: number, flight: number, fog: number,
    opacity: number, reduced: boolean, angleBias = 0): void {
    const icy = this.kind === 'frost';
    this.debris.visible = flight >= 0 && flight < 1;
    this.mist.visible = fog >= 0 && fog < 1;
    this.debris.material.uniforms['alpha']!.value = opacity * (1 - Math.max(0, flight) ** 1.7) * (reduced ? .5 : 1);
    this.mist.material.uniforms['alpha']!.value = opacity * Math.sin(Math.PI * Math.max(0, Math.min(1, fog))) * (reduced ? .34 : .82);
    if (this.debris.visible) this.scatter(this.debris, x, y, ground, radius, reduced ? .4 : flight, false, icy, angleBias);
    if (this.mist.visible) this.scatter(this.mist, x, y, ground, radius, reduced ? .55 : fog, true, icy, angleBias);
  }

  /** 更新同批粒子的拋物線、飄移與翻滾，不重新配置材質。 */
  private scatter(batch: InstancedMesh, x: number, y: number, ground: ImpactGround, radius: number,
    t: number, vapor: boolean, icy: boolean, bias: number): void {
    for (let i = 0; i < batch.count; i++) {
      const seed = ((i * 61 + 23) % 127) / 127;
      const a = i * 2.399963 + bias;
      const spread = (icy ? .51 : .18) + seed * .51 + t * (vapor ? .22 : .67) * (1 - seed * .32);
      const px = x + Math.cos(a) * radius * spread;
      const py = y + Math.sin(a) * radius * spread;
      const lift = vapor ? 14 + t * (42 + seed * 76) :
        Math.max(2, (icy ? 42 + seed * 48 : 8) + (icy ? 320 : 550) * (seed * .56 + .39) * t - 380 * t * t);
      this.pose.position.set(px, ground(px, py) + lift, py);
      if (this.camera) this.pose.quaternion.copy(this.camera.quaternion);
      this.pose.rotateZ(vapor ? i : i + t * (i % 2 ? 8 : -8));
      const size = this.kind === 'steel' ? (vapor ? 21 + seed * 28 + t * 27 : 5 + 10 * seed ** 1.6) :
        vapor ? 37 + seed * 45 + t * 65 : 8 + 19 * seed;
      this.pose.scale.set(size * (vapor ? 1.5 : .66), size, 1);
      this.pose.updateMatrix();
      batch.setMatrixAt(i, this.pose.matrix);
    }
    batch.instanceMatrix.needsUpdate = true;
  }

  /** 配置批次的 GPU 實例與透明排序。網格擁有材質和幾何。 */
  private createBatch(parent: Group, count: number, tint: number, vapor: boolean): ImpactParticles['debris'] {
    const mesh = new InstancedMesh(new PlaneGeometry(1, 1), new ShaderMaterial({
      vertexShader: UV_VERTEX, fragmentShader: PARTICLE_SHADER, transparent: true, depthTest: false, depthWrite: false,
      side: DoubleSide, forceSinglePass: true,
      uniforms: { tint: { value: new Color(tint).convertLinearToSRGB() }, alpha: { value: 0 }, vapor: { value: vapor } },
    }), count);
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    mesh.renderOrder = vapor ? 0.12 : .67;
    mesh.frustumCulled = false;
    mesh.visible = false;
    parent.add(mesh);
    return mesh;
  }

  /** 移除批次並釋放專屬幾何、材質與實例緩衝。 */
  dispose(): void {
    for (const mesh of [this.debris, this.mist]) {
      mesh.removeFromParent();
      mesh.geometry.dispose();
      mesh.material.dispose();
      mesh.dispose();
    }
  }
}

/** 生成帶鋸齒的出手帶，內緣可比外緣更亮，並沿接觸方向偏移。 */
export function impactCrescent(): BufferGeometry {
  const geometry = new BufferGeometry();
  const positions: number[] = [];
  const uv: number[] = [];
  const indices: number[] = [];
  const teeth = 24;
  for (let i = 0; i <= teeth; i++) {
    const t = i / teeth;
    const a = (t - .5) * 2.77;
    const taper = Math.sin(t * Math.PI) ** .56;
    for (let bank = 0; bank < 2; bank++) {
      const r = .86 + taper * (bank ? .20 : -.41 + (i % 3) * .07);
      positions.push(Math.cos(a) * r, Math.sin(a) * r * .62, Math.sin(a) * r);
      uv.push(t, bank);
    }
    const j = i * 2;
    if (i) indices.push(j - 2, j - 1, j, j - 1, j + 1, j);
  }
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  return geometry;
}

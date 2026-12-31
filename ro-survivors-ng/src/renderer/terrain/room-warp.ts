import * as THREE from 'three';
import type { DungeonLayout } from './room-floor';

/** 將門洞的光霧和入口、出口的地面水紋合在同一批。空間座標沿用門所在的格心。 */
export function roomWarp(layout: DungeonLayout): THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> {
  const positions: number[] = [],
    uv: number[] = [],
    types: number[] = [],
    indices: number[] = [];
  /** 入口只顯示淡色地面印記，出口另有直立的光幕。 */
  const plane = (x: number, z: number, kind: number) => {
    const start = types.length;
    for (const [u, v] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ] as const) {
      if (kind === 1) positions.push(x + 46 * u, 55 + 55 * v, z + 21);
      else positions.push(x + u * 57, kind ? 7 : 3, z + (kind ? 38 : -29) + v * 41);
      uv.push(u, v);
      types.push(kind);
    }
    indices.push(start, start + 1, start + 2, start, start + 2, start + 3);
  };
  const { rows, tileSize } = layout;
  rows.forEach((row, j) => {
    const z = (j - (rows.length - 1) / 2) * tileSize;
    for (let i = 0; i < row.length; i++) {
      const x = (i - (row.length - 1) / 2) * tileSize;
      if (row[i] === 'E') plane(x, z, 0);
      if (row[i] === 'D') {
        plane(x, z, 1);
        plane(x, z, 2);
      }
    }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setAttribute('kind', new THREE.Float32BufferAttribute(types, 1));
  geometry.setIndex(indices);
  const material = new THREE.ShaderMaterial({
    uniforms: {
      seconds: { value: 0 },
      unlocked: { value: 0 },
      cave: { value: layout.theme === 'cave' ? 1 : 0 },
    },
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
    vertexShader: `
      attribute float kind;
      varying float surface;
      varying vec2 point;
      void main() {
        surface = kind;
        point = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
    fragmentShader: `
      uniform float seconds, unlocked, cave;
      varying float surface;
      varying vec2 point;
      float stroke(float d, float w) { return 1. - smoothstep(0., w, abs(d)); }
      void main() {
        bool entrance = surface < .5;
        if (!entrance && unlocked == 0.) discard;
        vec2 p = point;
        float t = seconds, power;
        vec3 tint = mix(vec3(.29,.69,1.), vec3(.48,.78,1.), cave);
        if (surface > .5 && surface < 1.5) {
          float d = mix(length(vec2(p.x, max(0., (p.y-.12)*1.2))), max(abs(p.x), p.y*1.44), cave);
          float edge = 1. - smoothstep(.77,.93,d);
          float curtain = sin(p.x*21. + 1.3*sin(4.*p.y - 2.*t));
          float lift = fract(.29*t + .55*p.y + .13*curtain);
          power = edge*(.35 + .09*curtain + .56*stroke(d-.73,.17) + .18*stroke(lift-.6,.19));
          power += .34*edge*pow(max(0.,1.-abs(p.y+.74)),4.);
          for (int i=0;i<9;i++) {
            float f = float(i);
            vec2 q = p-vec2(.70*sin(f*3.76+t*.75),1.75*fract(.27*t+f*.38)-1.);
            power += edge*stroke(q.x,.044)*stroke(q.y,.14);
          }
        } else {
          float r = length(p);
          float angle = atan(p.y,p.x+.00001);
          float spiral = .57+.08*sin(angle*3.-t*2.5);
          float sweep = .5+.5*cos(2.*angle-t*3.);
          power = .43*stroke(r-.70,.064)+.27*stroke(r-.78,.03);
          power += (.2+.8*sweep)*stroke(r-spiral,.085);
          power += (.15+.27*sweep)*stroke(r-.41,.17);
          power += .18*(1.-smoothstep(.05,.95,r));
          power *= entrance ? .42 : .88;
        }
        vec3 rgb = mix(tint,vec3(.91,.98,1.),smoothstep(.42,.95,power));
        gl_FragColor=vec4(rgb,min(1.,power)*(entrance ? 1. : unlocked));
      }`,
  });
  material.forceSinglePass = true;
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'room-warp';
  return mesh;
}

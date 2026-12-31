import * as THREE from 'three';
import type { DungeonLayout } from './room-floor';

// 每格共享七段稜線。只保留穿過山壁的三角形，長走廊中段不用繪製。
const SEGMENTS = 7;

/** 產生固定的石紋與稜線偏移。換房重建不消耗戰鬥亂數。 */
function grain(i: number, j: number): number {
  let n = Math.imul(i, 1597334677) ^ Math.imul(j, 3812015801);
  n = Math.imul(n ^ n >>> 16, 0x45d9f3b);
  return ((n ^ n >>> 16) >>> 0) / 4294967296;
}

/** 將連續座標換成兩取樣點間的平滑權重。 */
function blend(t: number): number {
  t = Math.min(1, Math.max(0, t));
  return t * t * (3 - 2 * t);
}

/** 依相鄰四個格心的遮罩插值，讓牆角自然收圓。門洞留給獨立的門框。 */
function stone(rows: readonly string[], i: number, j: number): number {
  const tile = rows[j]?.[i];
  return tile === '#' || tile === 'O' ? 1 : 0;
}

/** 在格心座標取樣峭壁，供岩層網格及附著植物共用。前緣壓低，保留角色視野。 */
export function cliffHeight(layout: DungeonLayout, x: number, z: number): number {
  const { rows, theme } = layout;
  const cave = theme === 'cave';
  const ridge = Math.sin(x * 3.8 + z * 2.2) + Math.sin(z * 4.4 - x * 1.2);
  const crack = grain(Math.floor(x * 4 + z * 1.2), Math.floor(z * 3 - x * .65));
  const u = x + .052 * ridge;
  const v = z + .087 * Math.sin(x * 4.2 - z * 2.4);
  const i = Math.floor(u), j = Math.floor(v);
  const dx = blend(u - i), dz = blend(v - j);
  const a = stone(rows, i, j) * (1 - dx) + stone(rows, i + 1, j) * dx;
  const b = stone(rows, i, j + 1) * (1 - dx) + stone(rows, i + 1, j + 1) * dx;
  const density = a * (1 - dz) + b * dz + (crack - 0.5) * .17;
  const rise = blend((density - .34) / .49);
  const front = blend((z - rows.length * .34) / (rows.length * .38));
  const crest = (cave ? 83 : 72) - front * 39 + ridge * (cave ? 10 : 6) + (crack - .5) * (cave ? 31 : 14);
  return -64 + (crest + 64) * rise;
}

/** 建立相連的岩壁曲面。網格只在換房時取樣，牆腳向下延伸以掩蓋外輪廓接縫。 */
function cliffGeometry(layout: DungeonLayout): THREE.BufferGeometry {
  const { rows, tileSize } = layout;
  const cols = rows[0]!.length;
  const width = (cols + 1) * SEGMENTS + 1;
  const depth = (rows.length + 1) * SEGMENTS + 1;
  const vertices = new Float32Array(width * depth * 3);
  const triangles: number[] = [];
  for (let j = 0; j < depth; j++) {
    for (let i = 0; i < width; i++) {
      const x = (i + (grain(i, j) - .5) * .62) / SEGMENTS - 1;
      const z = (j + (grain(j, i + 3) - .5) * .62) / SEGMENTS - 1;
      const k = j * width + i;
      vertices[k * 3] = (x - (cols - 1) / 2) * tileSize;
      vertices[k * 3 + 1] = cliffHeight(layout, x, z);
      vertices[k * 3 + 2] = (z - (rows.length - 1) / 2) * tileSize;
      if (!i || !j) continue;
      const nw = k - width - 1, ne = k - width, sw = k - 1;
      if (Math.max(vertices[k * 3 + 1]!, vertices[nw * 3 + 1]!,
        vertices[ne * 3 + 1]!, vertices[sw * 3 + 1]!) <= -62) continue;
      if (grain(i + 1, j) > .5) triangles.push(nw, sw, k, nw, k, ne);
      else triangles.push(nw, sw, ne, ne, sw, k);
    }
  }
  const mesh = new THREE.BufferGeometry();
  mesh.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
  mesh.setIndex(triangles);
  return mesh;
}

/**
 * 整座山壁共用一次繪製。直接借用當前地圖的草地、苔石或洞窟岩層圖集，
 * 不修改紋理設定，亦不接管其釋放。缺圖時以同一組地形明暗呈現。
 */
export function roomCliffs(layout: DungeonLayout, atlas?: THREE.Texture): THREE.Mesh {
  const cave = layout.theme === 'cave';
  const material = new THREE.ShaderMaterial({
    uniforms: {
      atlas: { value: atlas },
      // 普隆德拉原野 prt_fild08 取第二列的峭壁及右上草地。斐揚洞穴取右側岩面。
      stoneUv: { value: cave ? new THREE.Vector4(.51, .29, .48, .41) : new THREE.Vector4(.206, .259, .187, .118) },
    },
    defines: { ...(atlas && { HAS_ATLAS: 1 }), ...(cave && { CAVE: 1 }) },
    vertexShader: `
      varying vec3 p;
      void main() {
        p = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform sampler2D atlas;
      uniform vec4 stoneUv;
      varying vec3 p;
      void main() {
        vec3 normal = normalize(cross(dFdx(p), dFdy(p)));
        float diffuse = max(0.0, dot(normal, normalize(vec3(-0.48, 0.81, 0.32))));
        float summit = smoothstep(0.42, 0.95, normal.y) * smoothstep(1.0, 32.0, p.y);
        float lum = .34;
        vec3 grass = vec3(.39, .55, .22);
        #ifdef HAS_ATLAS
          vec2 uv = vec2(p.x + .69 * p.z, .76 * p.z - .43 * p.x - p.y);
          vec3 stone = texture2D(atlas, stoneUv.xy + fract(uv / 164.0) * stoneUv.zw).rgb;
          lum = dot(stone, vec3(.28, .57, .15));
          #ifndef CAVE
            grass = texture2D(atlas, vec2(.829, .009) + fract(p.xz / 198.0) * vec2(.162, .181)).rgb;
          #endif
        #endif
        float strata = .94 + .06 * sin(.39 * p.y + .043 * p.x + .068 * p.z + 7.0 * lum);
        #ifdef CAVE
          vec3 rock = mix(vec3(.11, .115, .20), vec3(.54, .64, .77), lum * 1.25 + .12 * summit);
        #else
          vec3 rock = mix(vec3(.15, .14, .13), vec3(.79, .78, .71), lum * 1.28);
          rock = mix(rock, grass * vec3(.84, 1.03, .91), smoothstep(.22, .71, summit + .24 * lum));
        #endif
        float occlusion = .47 + .53 * smoothstep(-49.0, 42.0, p.y);
        gl_FragColor = vec4(rock * (.73 + .52 * diffuse) * strata * occlusion, 1.0);
      }`,
  });
  const cliff = new THREE.Mesh(cliffGeometry(layout), material);
  cliff.name = 'room-cliffs';
  return cliff;
}

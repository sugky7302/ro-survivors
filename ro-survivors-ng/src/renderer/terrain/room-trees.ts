import * as THREE from 'three';

/** 岩脊上的樹根中心，以房間的局部座標定位。種子固定同一處的樹形與葉色。 */
interface TreeSite {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly seed: number;
}

/** 從根部到枝梢的截面中心與半徑。 */
type Joint = readonly [x: number, y: number, z: number, radius: number];

/** 全房樹木共用的索引網格，顏色在線性空間內插。 */
interface Grove {
  readonly positions: number[];
  readonly colors: number[];
  readonly indices: number[];
}

const TAU = Math.PI * 2;
const bark = [0x30202e, 0x512a29, 0x733f25, 0xa56334, 0xe0a85f].map(c => new THREE.Color(c));
const foliage = [
  [0x12363b, 0x1f5744, 0x34753f, 0x659936, 0x9bc63f, 0xe2e97c],
  [0x15373d, 0x205942, 0x3f7739, 0x719138, 0xafbf47, 0xe6dc73],
  [0x12333e, 0x1c594a, 0x278450, 0x52a647, 0x99cc50, 0xe0ee83],
].map(ramp => ramp.map(c => new THREE.Color(c)));

/** 把一個亮度樣本映射到手繪色階，不以即時燈光改變既有的明暗分層。 */
function vertex(grove: Grove, x: number, y: number, z: number, ramp: THREE.Color[], tone: number): number {
  const value = Math.max(0, Math.min(ramp.length - 1, tone));
  const i = Math.min(ramp.length - 2, Math.floor(value));
  const first = ramp[i]!, last = ramp[i + 1]!;
  const t = value - i;
  grove.colors.push(first.r + (last.r - first.r) * t, first.g + (last.g - first.g) * t, first.b + (last.b - first.b) * t);
  grove.positions.push(x, y, z);
  return grove.positions.length / 3 - 1;
}

/** 縫合相鄰兩圈的截面。收尾共用原頂點，避免樹幹和樹冠出現縫隙。 */
function joinRings(grove: Grove, start: number, sides: number): void {
  for (let i = 0; i < sides; i++) {
    const a = start + i, b = start + (i + 1) % sides;
    grove.indices.push(a, b, b + sides, a, b + sides, a + sides);
  }
}

/** 沿彎曲中心線建立漸細枝幹。各截面延續相同明暗條紋，讓樹皮在轉彎時仍有縱向紋理。 */
function limb(grove: Grove, joints: readonly Joint[], sides: number, twist: number): void {
  // 對每個折點兩側取樣，讓粗枝轉向時呈圓弧，同時保留分叉起點與末梢位置。
  const sections: Joint[] = [joints[0]!];
  for (let i = 1; i < joints.length - 1; i++) {
    const [x, y, z, r] = joints[i]!;
    for (const [u, v, w, s] of [joints[i - 1]!, joints[i + 1]!]) {
      sections.push([x * .79 + u * .21, y * .79 + v * .21, z * .79 + w * .21, r * .79 + s * .21]);
    }
  }
  sections.push(joints.at(-1)!);
  const base = grove.positions.length / 3;
  const tangent = new THREE.Vector3(), right = new THREE.Vector3(), across = new THREE.Vector3();
  for (let j = 0; j < sections.length; j++) {
    const [x, y, z, r] = sections[j]!;
    const prev = sections[j - 1] ?? sections[j]!, next = sections[j + 1] ?? sections[j]!;
    tangent.set(next[0] - prev[0], next[1] - prev[1], next[2] - prev[2]).normalize();
    if (j === 0) right.set(1, 0, 0);
    // 將前一圈的基準投影到新截面，避免橫向根鬚的截面突然翻轉。
    right.addScaledVector(tangent, -right.dot(tangent)).normalize();
    across.crossVectors(tangent, right);
    for (let k = 0; k < sides; k++) {
      const a = k * TAU / sides + twist + j * .12;
      const u = Math.cos(a), v = Math.sin(a);
      const dx = right.x * u + across.x * v, dy = right.y * u + across.y * v, dz = right.z * u + across.z * v;
      const notch = k % 3 === 0;
      const radius = r * (notch ? .84 : 1);
      const sun = dy * 1.4 - dx * .8 + dz * .55;
      const shadow = Math.min(1, Math.max(0, (y - 26) / 19));
      const tone = 1.9 + sun + (notch ? -1.28 : .5) - shadow * 1.65;
      vertex(grove, x + dx * radius, y + dy * radius, z + dz * radius, bark, tone);
    }
    if (j) joinRings(grove, base + (j - 1) * sides, sides);
  }
}

/** 葉片由葉脈向兩側折下。葉尖壓低，陽面以淡黃綠收邊，背面保留深綠。 */
function leaf(grove: Grove, palette: THREE.Color[], x: number, y: number, z: number,
  angle: number, length: number, lift: number, tone: number): void {
  const u = Math.cos(angle) * length, v = Math.sin(angle) * length;
  const root = vertex(grove, x, y, z, palette, tone - .85);
  const left = vertex(grove, x + u * .51 - v * .31, y + lift * .52, z + v * .51 + u * .31, palette, tone + .48);
  const right = vertex(grove, x + u * .45 + v * .31, y + lift * .44, z + v * .45 - u * .31, palette, tone - .3);
  const tip = vertex(grove, x + u, y + lift, z + v, palette, tone + .03);
  const vein = vertex(grove, x + u * .54, y + lift * .6 + length * .24, z + v * .54, palette, tone + .88);
  grove.indices.push(root, left, vein, left, tip, vein, tip, right, vein, right, root, vein);
}

/** 以不規則的冠幅包住枝梢，再沿表面鋪上成簇的葉片，從斜上方仍能看出層次與葉緣。 */
function crown(grove: Grove, palette: THREE.Color[], random: () => number,
  x: number, y: number, z: number, radius: number, light: number): void {
  const start = grove.positions.length / 3;
  const sides = 12, phase = random() * TAU;
  const depth = radius * (.78 + random() * .18);
  const height = radius * (.62 + random() * .13);
  const base = vertex(grove, x, y - height * .94, z, palette, light - .9);
  const rings = [[-.62, .7], [-.05, 1], [.53, .86], [.88, .47]] as const;
  const edges = Array.from({ length: sides }, () => .87 + random() * .21);
  for (const [j, [rise, span]] of rings.entries()) {
    for (let i = 0; i < sides; i++) {
      const a = phase + TAU * i / sides + .13 * j;
      const u = Math.cos(a), v = Math.sin(a);
      const r = span * edges[i]!;
      const shade = light * .77 + j * .6 - u * .59 + v * .33 + random() * .87 - .45;
      vertex(grove, x + radius * r * u, y + height * (rise + random() * .22), z + depth * r * v, palette, shade);
    }
    if (j) joinRings(grove, start + 1 + (j - 1) * sides, sides);
  }
  const top = vertex(grove, x - radius * .08, y + height * 1.14, z, palette, light + 2.5);
  for (let i = 0; i < sides; i++) {
    const a = i + start + 1, b = (i + 1) % sides + start + 1;
    grove.indices.push(base, b, a, top, a + 3 * sides, b + 3 * sides);
  }
  // 先沿外緣垂落，再往頂部收攏。每簇的朝向與亮度共享，避免散成無方向的雜點。
  for (const [count, span, rise, slope] of [[14, .78, .45, -.84], [11, .52, .84, -.44], [6, .15, 1.06, -.1]] as const) {
    for (let i = 0; i < count; i++) {
      const angle = phase + TAU * (i + random() * .46) / count + rise * 1.7;
      const u = Math.cos(angle), v = Math.sin(angle);
      const shade = light * .83 + rise * 2.25 - u * .59 + v * .31 + random() * 1.18 - .17;
      const length = radius * (.38 + .22 * random());
      const r = span + random() * .09 - .07;
      const level = y + height * (rise + random() * .18 - .07);
      for (let k = -1; k <= 1; k++) {
        leaf(grove, palette, x + radius * r * u, level, z + depth * r * v,
          angle + k * .68 + random() * .45 - .2, length * (k ? .78 : 1),
          length * (slope + .48 * random()), shade + random() * .64);
      }
    }
  }
}

/** 同一種子固定樹皮方向、樹冠偏移與色調。樹木另用獨立亂數，不改變戰鬥結果。 */
function grow(grove: Grove, site: TreeSite): void {
  let state = Math.imul(site.seed + 1, 0x9e3779b1);
  /** 只供此樹的造型取樣。 */
  const random = () => ((state = Math.imul(state, 1664525) + 1013904223 | 0) >>> 0) / 4294967296;
  const first = grove.positions.length;
  const phase = random() * TAU;
  const palette = foliage[Math.floor(random() * foliage.length)]!;
  const tilt = Math.cos(phase) * 6;
  // 岩脊高度會在樹根四周起伏，以貼地的暗色苔面把根鬚接入岩縫。
  const core = vertex(grove, 0, 5, 0, palette, 0);
  for (let i = 0; i < 18; i++) {
    const a = i * TAU / 18;
    const radius = 18 + 4 * Math.cos(5 * a + phase);
    vertex(grove, radius * Math.cos(a), 1.5, radius * Math.sin(a), palette, .25 + .12 * Math.sin(a * 7));
    grove.indices.push(core, core + 1 + i, core + 1 + (i + 1) % 18);
  }
  limb(grove, [[0, -6, 0, 14], [0, 5, 0, 10.5], [tilt - 2, 21, 1, 8.2],
    [tilt + 1, 33, -1, 7.1], [-tilt, 50, 0, 5], [2, 77, 2, 3], [0, 96, 0, .5]], 14, phase);
  for (let i = 0; i < 7; i++) {
    const a = phase + i * TAU / 7;
    const x = Math.cos(a), z = Math.sin(a);
    const reach = 21 + random() * 10;
    limb(grove, [[tilt * .5 + x * 5, 16, z * 4, 5], [x * 10, 6, z * 11, 5],
      [x * 16 - z * 4, 2, z * 16 + x * 4, 3.2], [x * reach, -3, z * reach, .9]], 6, a);
    for (let k = -1; k <= 1; k++) {
      leaf(grove, palette, x * 15, 3, z * 15, a + k * .68, 8 + random() * 5, 3 + random() * 8, 1.8 + random());
    }
  }
  for (let i = 0; i < 6; i++) {
    const a = phase + (i + random() * .24) * TAU / 6;
    const x = Math.cos(a), z = Math.sin(a);
    const level = 53 + random() * 18;
    const reach = 29 + random() * 4;
    const elbow: Joint = [x * 18 + tilt, level - 23, z * 19, 3.6];
    limb(grove, [[tilt, 29 + i * 2, 0, 5.1], elbow, [x * 25, level - 15, z * 24, 2.8],
      [x * reach, level + 1, z * reach, 1]], 7, a);
    limb(grove, [elbow, [x * 25 + z * 8, level - 13, z * 25 - x * 8, 2],
      [x * 25 + z * 15, level - 3, z * 25 - x * 15, .5]], 5, a);
    crown(grove, palette, random, x * reach, level, z * reach, 20 + random() * 4, .35 + random() * .36);
  }
  for (let i = 0; i < 4; i++) {
    const a = phase + (i + .43) * TAU / 4;
    const x = Math.cos(a) * 19 - tilt, z = Math.sin(a) * 18;
    const level = 76 + random() * 10;
    limb(grove, [[-tilt, 47, 0, 4.3], [x * .7, 64, z * .8, 2.9], [x, level, z, 1]], 6, a);
    crown(grove, palette, random, x, level, z, 23 + random() * 4, .92 + random() * .28);
  }
  crown(grove, palette, random, tilt, 94, -3, 25 + random() * 4, 1.46);

  // 統一冠幅範圍，不讓不規則的葉尖延伸至相鄰房格的中心。
  let reach = 0;
  for (let i = first; i < grove.positions.length; i += 3) {
    reach = Math.max(reach, Math.hypot(grove.positions[i]!, grove.positions[i + 2]!));
  }
  const scale = (52 + random() * 7) / reach;
  const height = .87 + random() * .16;
  for (let i = first; i < grove.positions.length; i += 3) {
    grove.positions[i] = site.x + grove.positions[i]! * scale;
    grove.positions[i + 1] = site.y + grove.positions[i + 1]! * height;
    grove.positions[i + 2] = site.z + grove.positions[i + 2]! * scale;
  }
}

/** 以一個網格繪製整房喬木。位置相對房間原點，換房由呼叫者釋放幾何與單一材質。 */
export function roomTrees(sites: readonly TreeSite[]): THREE.Mesh {
  const grove: Grove = { positions: [], colors: [], indices: [] };
  for (const site of sites) grow(grove, site);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(grove.positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(grove.colors, 3));
  geometry.setIndex(grove.indices);
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
    vertexColors: true, side: THREE.DoubleSide, toneMapped: false,
  }));
  mesh.name = 'room-trees';
  return mesh;
}

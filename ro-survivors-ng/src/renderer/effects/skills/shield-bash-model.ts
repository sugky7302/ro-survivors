import * as THREE from 'three';

/** 盾牌自身座標。正 Z 朝向盾面，原點隨遊戲的成形或投射物中心移動。 */
type Point = readonly [number, number, number];

/** 以同一圈斷面拉出深色側壁、金屬捲邊與凸面盾心。逐面著色以保留縮小後的折角。 */
export function shieldPlateGeometry(): THREE.BufferGeometry {
  const vertices: number[] = [];
  const colors: number[] = [];
  const paint = new THREE.Color();
  /** 以斷面的外側為準添加一個分面，避免鏡面光跨越鉚釘或飾章的接縫。 */
  function facet(color: number, light: number, a: Point, b: Point, c: Point, d?: Point): void {
    paint.setHex(color).multiplyScalar(light);
    for (const p of d ? [a, b, c, a, c, d] : [a, b, c]) {
      vertices.push(...p);
      colors.push(paint.r, paint.g, paint.b);
    }
  }

  const side = [[0, 35], [12, 29], [22, 29], [30, 23], [29, 9], [27, -5], [23, -15], [15, -25], [0, -36]] as const;
  const outline = [...side, ...side.slice(1, -1).reverse().map(([x, y]) => [-x, y] as const)];
  /** 盾頂和盾尖共用隆起的中脊，兩側向後收，從斜視角也可看見盾緣厚度。 */
  function ring(scale: number, z: number): Point[] {
    return outline.map(([x, y]) => [x * scale, y * scale, z - Math.abs(x) * scale * .12]);
  }
  let outer = ring(.97, -3);
  const bands = [
    [1.03, -1.4, 0x14223b], [1.03, 2.2, 0x53311b], [.98, 3.8, 0xffdb87],
    [.91, 5, 0xc07320], [.86, 4.8, 0xffdf8b], [.825, 3.4, 0x4e330e],
    [.79, 3.8, 0x1d3858], [.735, 4.8, 0xd4efff], [.69, 4.9, 0x436483],
  ] as const;
  for (const [scale, z, color] of bands) {
    const inner = ring(scale, z);
    for (let i = 0; i < outer.length; i++) {
      const j = (i + 1) % outer.length;
      const midX = (outer[i]![0] + outer[j]![0]) / 2;
      const midY = (outer[i]![1] + outer[j]![1]) / 2;
      const light = 1 + (midY - .78 * midX) / 75 + (i % 2 ? -.09 : .09);
      facet(color, light, outer[i]!, outer[j]!, inner[j]!, inner[i]!);
    }
    outer = inner;
  }

  // 冷鋼的高光與深面交錯，避免小尺寸的盾面讀成平板或一整塊白光。
  const steel = [0xbad5e1, 0xe8f6ff, 0x7296b5, 0x385574, 0x24405c, 0x375576, 0x617e99, 0x334f72,
    0x8eadc7, 0x617f99, 0x496986, 0x81a4ba, 0xc4e2ee, 0xe7f9ff, 0x8eabc2, 0x7392b0];
  for (let i = 0; i < outer.length; i++) {
    facet(steel[i]!, 1, outer[i]!, outer[(i + 1) % outer.length]!, [0, 2, 10]);
  }

  // 中央的四芒金章、藍寶石和左右羽片分層壓製，不依賴角色裝備的圖示。
  for (const sign of [-1, 1]) {
    for (let layer = 0; layer < 3; layer++) {
      const x = sign * (22 - layer * 3);
      const y = 17 - layer * 6;
      const a: Point = [sign * 4, 3 - layer * 3, 10];
      const b: Point = [x, y, 7.2];
      const c: Point = [x - sign * 2, y - 5, 7];
      const d: Point = [sign * 5, -4 - layer * 2, 10];
      facet(0x452c20, 1, a, b, c, d);
      facet(0xffcc62, 1, [a[0], a[1] + 1, 10.3], b, [c[0], c[1] + 2, 7.3], [d[0], d[1] + 2, 10.3]);
    }
    for (const [x, y] of [[24, 22], [23, -1], [15, -18]] as const) {
      const front: Point = [sign * x, y, 4.8];
      const left: Point = [sign * x - 1.7, y, 3];
      const right: Point = [sign * x + 1.7, y, 3];
      const top: Point = [sign * x, y + 2, 3];
      const low: Point = [sign * x, y - 2, 3];
      facet(0xfff5be, 1, left, top, front);
      facet(0xeaa542, 1, top, right, front);
      facet(0x865024, 1, right, low, front);
      facet(0x502a13, 1, low, left, front);
    }
  }
  /** 將圓心上方略偏左的光源投向稜面，使寶石與底座的暗側保持一致。 */
  function gem(points: Point[], colors: readonly number[], depth: number): void {
    for (let i = 0; i < points.length; i++) {
      facet(colors[i]!, 1, points[i]!, points[(i + 1) % points.length]!, [-1, 2, depth]);
    }
  }
  gem([[0, 27, 8], [6, 8, 11], [18, 2, 9], [6, -4, 11], [0, -26, 8], [-6, -4, 11],
    [-18, 2, 9], [-6, 8, 11]], [0xf6b93a, 0xffebac, 0xad5b1c, 0x9d511a, 0xffc34a, 0xde8423, 0xffd55a, 0xfff2be], 15);
  gem([[0, 13, 13], [9, 2, 13], [0, -10, 13], [-9, 2, 13]],
    [0x78401a, 0xffde7e, 0xfff5c7, 0x743812], 16);
  gem([[0, 10, 15], [6, 2, 15], [0, -6, 15], [-6, 2, 15]],
    [0x2f8ad9, 0x0a2f72, 0x1050ac, 0x67eeff], 18);
  facet(0xf5fcff, 1, [-3, 5, 17], [-1, 7, 17], [0, 4, 18]);

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return geometry;
}

/** 建立盾面獨立材質，滑過折面的反光以成形與飛行進度驅動，停幀時不自行播放。 */
export function shieldPlateMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, vertexColors: true,
    uniforms: { opacity: { value: 1 }, sweep: { value: -100 } },
    vertexShader: `
      varying vec3 tint;
      varying float diagonal;
      void main() {
        tint = color;
        diagonal = position.x - 0.46 * position.y + 0.32 * position.z;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      varying vec3 tint;
      varying float diagonal;
      uniform float opacity;
      uniform float sweep;
      void main() {
        float edge = 1.0 - smoothstep(0.0, 10.0, abs(diagonal - sweep));
        gl_FragColor = vec4(tint + edge * edge * (vec3(.21, .28, .35) + tint * .27), opacity);
        #include <colorspace_fragment>
      }`,
  });
}

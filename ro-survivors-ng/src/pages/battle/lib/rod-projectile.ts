import * as THREE from 'three';

/** soul_linker Hf：法杖光球是原作以程式繪製的兩個同心圓。 */
export function createRodProjectileTexture(): THREE.DataTexture {
  const size = 48;
  const pixels = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const radius = Math.hypot(x + 0.5 - size / 2, y + 0.5 - size / 2) / (size / 2);
      const outer = THREE.MathUtils.clamp((1 - radius) * size / 2 + 0.5, 0, 1);
      const inner = THREE.MathUtils.clamp((0.55 - radius) * size / 2 + 0.5, 0, 1);
      const index = (y * size + x) * 4;
      pixels[index] = Math.round(THREE.MathUtils.lerp(159, 255, inner));
      pixels[index + 1] = Math.round(THREE.MathUtils.lerp(208, 255, inner));
      pixels[index + 2] = 255;
      pixels[index + 3] = Math.round(255 * outer * THREE.MathUtils.lerp(0.5, 0.95, inner));
    }
  }
  const texture = new THREE.DataTexture(pixels, size, size);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

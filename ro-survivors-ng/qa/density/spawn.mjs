/** 在 T05 的固定場地放置耐久怪物。供 Node 與隔離瀏覽器使用。 */
export function spawnDensity(sim, count) {
  for (let i = 0; i < count; i++) {
    const angle = i * Math.PI * (3 - Math.sqrt(5));
    const radius = 110 + 230 * Math.sqrt((i + .5) / count);
    sim.spawnTestMonster({
      defId: i % 3 ? 'poring' : 'orc_archer', hp: 100000,
      x: 1200 + radius * Math.cos(angle), y: 1200 + radius * Math.sin(angle),
    });
  }
}

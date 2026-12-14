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

/** 壓力輪在原本的耐久怪物外加一隻 Maya，以門檻傷害觸發產卵和狂怒。 */
export function prepareMaya(sim) {
  const id = sim.spawnTestMonster({ defId: 'maya', x: 1530, y: 1200, hp: 10000000 });
  const boss = sim.monstersById.get(id);
  const counts = { eggs: 0, soldiers: 0, enraged: false, meteors: 0, scheduled: 0 };
  // 先讓首批卵有時間孵化，再進入最後階段。其他攻擊、卡片擲骰和冷卻交給正式單局。
  return {
    counts,
    before: index => {
      if (index === 1 || index === 510) sim.applyRawDamageToMonster(boss, boss.maxHp, false, 'bash');
    },
    after: index => {
      if (index % 6) return;
      counts.enraged ||= !!boss.enraged;
      counts.eggs = Math.max(counts.eggs, sim.monsters.filter(m => m.summonerId === id && m.defId === 'ant_egg').length);
      counts.soldiers = Math.max(counts.soldiers, sim.monsters.filter(m => m.summonerId === id && m.defId === 'soldier_andre').length);
      counts.scheduled = Math.max(counts.scheduled, sim.scheduled.length);
      counts.meteors = Math.max(counts.meteors, sim.scheduled.filter(
        item => item.atom?.kind === 'areaHit' && item.atom.source.skillId === 'meteor_storm').length);
    },
  };
}

import * as THREE from 'three';
import { MoonBellVisual } from './moon-bell-visual';
import { koboldBannerRing, KoboldDuelVisual } from '../../stages/geffen/kobold-duel-visual';
import { BossWarningMaterial } from './boss-warning-material';
import type {
  BattleAttackTelegraph, BattleBossArea, BattleBossAttackTelegraph, BattleBossTrace, BattleBossTraceArea,
  BattleBossZone, BattleMonsterState, BattleState,
} from '@game/presentation';
import type { bindFestivalVisuals } from '../../stages/festival/festival-visuals';

/** 以共用的基礎材質描畫地面預警與場景特效。 */
export type EffectMesh = THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;

/** 綁定首領預警的畫面依賴。各場景分別建立及釋放實例。 */
export function bindBattleBossVisuals(layers: ReturnType<typeof bindFestivalVisuals>) {
  const { renderFestivalRitual } = layers;

  /** 讓貼地效果跨越隆起地形。繪製層低於怪物與角色精靈。 */
  function showAboveTerrain(mesh: EffectMesh): void {
    mesh.renderOrder = 1;
    mesh.material.depthTest = false;
  }

  /** 為預警與爆發共用同一個地面範圍，包含環形安全缺口。 */
  function bossAreaGeometry(area: BattleBossArea, circleOutline = false): THREE.BufferGeometry {
    switch (area.kind) {
      case 'ring':
        return new THREE.RingGeometry(area.innerRadius, area.radius, 48, 1,
          area.gap ? -area.gap.angle + area.gap.width / 2 : 0, Math.PI * 2 - (area.gap?.width ?? 0));
      case 'line':
        return new THREE.PlaneGeometry(area.radius, area.width);
      case 'cone':
        return new THREE.CircleGeometry(area.radius, 48, -area.halfAngle, 2 * area.halfAngle);
      case 'circle':
        return circleOutline
          ? new THREE.RingGeometry(area.radius * 0.9, area.radius, 48)
          : new THREE.CircleGeometry(area.radius, 48);
    }
  }

  const BOSS_ZONE_COLORS: Readonly<Record<BattleBossZone['style'], number>> = {
    poison: 0x59e533,
    ink: 0x512e8c,
    vortex: 0x79d4ff,
    rose_vortex: 0xf598ad,
    fire: 0xff7328,
    web: 0xd8d6c5,
    mochi: 0xfaf5e6,
  };

  /** 原作 Beta 0.6.8。頭目火區透明度只由火區本身的時間控制。 */
  function bossZoneOpacity(zone: BattleBossZone, fxOpacity: number): number {
    const fire = zone.style === 'fire';
    const fadeIn = (zone.totalMs - zone.remainingMs) / (fire ? 150 : 200);
    const fadeOut = zone.remainingMs / (zone.totalMs * 0.15);
    return 0.55 * Math.min(1, fadeIn, fadeOut) * (fire ? 1 : fxOpacity);
  }

  const BOSS_TRACE_COLORS: Readonly<Record<BattleBossTrace['style'], number>> = {
    thunder: 0x79c7ff, spear: 0xeceef2, guards: 0xdebd90, net: 0xe8bc88,
    ink_sketch: 0x9b4bc4, ink_stroke: 0x4d1970, ink_seal: 0x9b4bc4,
    ink_frame: 0x321040, ink_clean: 0xe8d8bc, ink_water: 0x75ceff,
  };

  /** Boss 紅圈預警透明度（越接近結束越濃）。 */
  function telegraphOpacity(remainingMs: number, totalMs: number): number {
    if (totalMs <= 0) return 0;
    const ratio = Math.max(0, Math.min(1, remainingMs / totalMs));
    return 0.25 + 0.5 * (1 - ratio);
  }

  /** 依地形高度定位地面預警網格。 */
  function placeBossArea(
  mesh: EffectMesh, area: BattleBossArea, lift: number, groundHeight: (x: number, y: number) => number,
  ): void {
    const x = area.x + (area.kind === 'line' ? Math.cos(area.angle) * area.radius / 2 : 0);
    const y = area.y + (area.kind === 'line' ? Math.sin(area.angle) * area.radius / 2 : 0);
    mesh.rotation.set(-Math.PI / 2, 0, 'angle' in area ? -area.angle : 0);
    mesh.position.set(x, (groundHeight(x, y)) + lift, y);
  }

  /** 擁有首領預警、遭遇物件與狀態暈影，依場景的戰鬥狀態同步顯示。 */
  class BattleBossVisuals {
    private telegraphMeshes = new Map<number | string, EffectMesh>();
    private readonly koboldDuels = new Map<number, KoboldDuelVisual>();
    private readonly moonBells = new Map<number, MoonBellVisual>();
    private inkVignette?: HTMLDivElement;

    /** 使用既有場景與畫布，離場時釋放此模組加入的物件。 */
    constructor(
      private readonly scene: THREE.Scene,
      private readonly canvas: HTMLCanvasElement,
      private readonly groundHeight: (x: number, y: number) => number,
    ) {}

    /** 更新預警、守衛與遭遇物件，並移除本幀已不存在的視覺資源。 */
    render(state: BattleState, fxOpacity: number): void {
      const seen = new Set<number | string>();
      const activeBells = new Set<number>();
      const activeDuels = new Set<number>();
      const ritual = state.wave?.festivalRitual;
      if (ritual) {
        renderFestivalRitual(ritual, (key, style, area) => {
          seen.add(key);
          this.renderBossTrace(key, style, area);
        });
      }
      for (const monster of state.monsters) {
        const duel = monster.bossDuel;
        if (duel) {
          activeDuels.add(monster.id);
          let visual = this.koboldDuels.get(monster.id);
          if (!visual) {
            visual = new KoboldDuelVisual();
            this.koboldDuels.set(monster.id, visual);
            this.scene.add(visual.root);
          }
          visual.update(duel, (x, y) => this.groundHeight(x, y));
        }
        if (monster.bossBanner) {
          const key = 'boss-banner:' + monster.id;
          seen.add(key);
          const banner = monster.bossBanner;
          const mesh = this.persistentBossMesh(key, () => koboldBannerRing.geometry(banner.radius), koboldBannerRing.color);
          placeBossArea(mesh, { kind: 'circle', ...banner }, 2, this.groundHeight);
          mesh.material.opacity = koboldBannerRing.opacity;
        }
        for (const trace of monster.bossTraces ?? []) {
          for (const [index, area] of trace.areas.entries()) {
            const key = 'boss-trace:' + trace.id + ':' + index;
            seen.add(key);
            this.renderBossTrace(key, trace.style, area, { terrainOverlay: true });
          }
        }
        for (const [index, blade] of (monster.bossBlades ?? []).entries()) {
          const key = 'boss-blade:' + monster.id + ':' + index;
          seen.add(key);
          const mesh = this.persistentBossMesh(key, () => new THREE.PlaneGeometry(88, 14), 0xeceef2);
          mesh.position.set(blade.x, this.groundHeight(blade.x, blade.y) + (blade.elevation ?? 60), blade.y);
          mesh.scale.setScalar(blade.radius / 28);
          mesh.rotation.set(-Math.PI / 2, 0, blade.angle);
          mesh.material.opacity = 0.85;
        }
        if (monster.moonBell) {
          activeBells.add(monster.id);
          let visual = this.moonBells.get(monster.id);
          if (!visual) {
            visual = new MoonBellVisual();
            this.scene.add(visual.root);
            this.moonBells.set(monster.id, visual);
          }
          const bell = monster.moonBell;
          visual.update(bell, this.groundHeight(bell.x, bell.y));
        }
        if (monster.telegraph) {
          seen.add(monster.id);
          this.renderTelegraph(monster.id, monster.telegraph);
        }
        for (const warning of monster.bossTelegraphs ?? []) {
          const key = `boss:${warning.id}`;
          seen.add(key);
          this.renderTelegraph(key, warning, warning);
        }
        for (const zone of monster.bossZones ?? []) {
          const key = `boss-zone:${zone.id}`;
          seen.add(key);
          this.renderBossZone(key, zone, fxOpacity);
        }
        if ((monster.bossGuardMs ?? 0) > 0) {
          const key = `boss-guard:${monster.id}`;
          seen.add(key);
          this.renderBossGuard(key, monster, fxOpacity);
        }
      }
      for (const [id, duel] of this.koboldDuels) {
        if (!activeDuels.has(id)) {
          duel.dispose();
          this.koboldDuels.delete(id);
        }
      }
      for (const [id, bell] of this.moonBells) {
        if (!activeBells.has(id)) {
          bell.dispose();
          this.moonBells.delete(id);
        }
      }
      for (const [id, mesh] of this.telegraphMeshes) {
        if (!seen.has(id)) {
          this.scene.remove(mesh);
          mesh.geometry.dispose();
          mesh.material.dispose();
          this.telegraphMeshes.delete(id);
        }
      }
    }

    /** 依墨染狀態更新頁面暈影。 */
    renderInkVignette(active: boolean): void {
      if (active && !this.inkVignette && this.canvas.parentElement) {
        const vignette = document.createElement('div');
        vignette.setAttribute('aria-hidden', 'true');
        Object.assign(vignette.style, {
          position: 'fixed',
          inset: '0',
          pointerEvents: 'none',
          background: 'radial-gradient(ellipse, transparent 32%, rgba(20, 6, 30, 0.9) 80%)',
          transition: 'opacity 450ms',
        });
        this.canvas.after(vignette);
        this.inkVignette = vignette;
      }
      if (this.inkVignette) this.inkVignette.style.opacity = active ? '1' : '0';
    }

    /** 更新地面軌跡的形狀。頭目招式的軌跡可跨越地形。 */
    private renderBossTrace(
      key: string, style: BattleBossTrace['style'], area: BattleBossTraceArea,
      options?: { readonly terrainOverlay: true },
    ): void {
      const mesh = this.persistentBossMesh(key, () => {
        if (area.kind === 'line') return new THREE.PlaneGeometry(1, 1);
        if (area.kind === 'circle') return new THREE.CircleGeometry(1, 48);
        if (area.kind === 'ring') {
          const gap = area.gapWidth ?? 0;
          return new THREE.RingGeometry(0.9, 1, 64, 1, gap / 2, 2 * Math.PI - gap);
        }
        return bossAreaGeometry(area);
      }, BOSS_TRACE_COLORS[style]);
      if (options?.terrainOverlay) showAboveTerrain(mesh);
      placeBossArea(mesh, area, style === 'ink_clean' || style === 'ink_sketch' ? 3 : 2, this.groundHeight);
      if (area.kind === 'line') mesh.scale.set(area.radius, area.width, 1);
      if (area.kind === 'circle') mesh.scale.setScalar(area.radius);
      if (area.kind === 'ring') {
        mesh.scale.set(area.radius, area.radius, 1);
        mesh.rotation.z = -(area.gapAngle ?? 0);
        if (style === 'ink_frame') {
          const position = mesh.geometry.getAttribute('position');
          // RingGeometry 先儲存內環頂點，再儲存外環頂點。
          const ratio = area.innerRadius / area.radius;
          for (let i = 0; i <= 64; i++) {
            const angle = i / 64 * Math.PI * 2;
            position.setXY(i, Math.cos(angle) * ratio, Math.sin(angle) * ratio);
          }
          position.needsUpdate = true;
        }
      }
      mesh.material.opacity = style === 'ink_sketch' ? 0.24 : style === 'thunder' ? 0.52 : 0.4;
    }

    /** 以穩定識別碼重用持續存在的戰場網格。 */
    private persistentBossMesh(key: string, geometry: () => THREE.BufferGeometry, color: number): EffectMesh {
      let mesh = this.telegraphMeshes.get(key);
      if (!mesh) {
        mesh = new THREE.Mesh(geometry(), new THREE.MeshBasicMaterial({
          color, transparent: true, side: THREE.DoubleSide, depthWrite: false,
        }));
        this.scene.add(mesh);
        this.telegraphMeshes.set(key, mesh);
      }
      return mesh;
    }

    /** 繪出頭目持續傷害區，並在斜坡上維持作用範圍可見。 */
    private renderBossZone(key: string, zone: BattleBossZone, fxOpacity: number): void {
      const area = { ...zone, kind: 'circle' } as const;
      const isVortex = zone.style === 'vortex' || zone.style === 'rose_vortex';
      let mesh = this.telegraphMeshes.get(key);
      if (!mesh) {
        const geometry = isVortex
          ? new THREE.RingGeometry(zone.radius * 0.89, zone.radius, 64, 1, 0, Math.PI * 1.78)
          : bossAreaGeometry(area);
        mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
          color: BOSS_ZONE_COLORS[zone.style], transparent: true, side: THREE.DoubleSide, depthWrite: false,
        }));
        showAboveTerrain(mesh);
        this.telegraphMeshes.set(key, mesh);
        this.scene.add(mesh);
      }
      placeBossArea(mesh, area, 2, this.groundHeight);
      if (isVortex) mesh.rotateZ((zone.totalMs - zone.remainingMs) * 0.003);
      mesh.material.opacity = bossZoneOpacity(zone, fxOpacity);
    }

    /** 更新頭目護盾及受擊亮度。 */
    private renderBossGuard(key: string, monster: BattleMonsterState, fxOpacity: number): void {
      const radius = monster.radius * 1.9;
      let mesh = this.telegraphMeshes.get(key);
      if (!mesh) {
        mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 20, 12), new THREE.MeshBasicMaterial({
          color: 0xffca45, transparent: true, depthWrite: false,
        }));
        this.telegraphMeshes.set(key, mesh);
        this.scene.add(mesh);
      }
      const ground = this.groundHeight(monster.x, monster.y);
      mesh.position.set(monster.x, ground + radius * 0.55, monster.y);
      const hit = (monster.bossGuardHitMs ?? 0) / 220;
      mesh.material.opacity = (0.2 + 0.35 * hit) * fxOpacity;
    }

    /** 依剩餘時間更新預警。頭目預警使用地面繪製層。 */
    private renderTelegraph(id: number | string, warning: BattleAttackTelegraph, boss?: BattleBossAttackTelegraph): void {
      const area = boss ?? { kind: 'circle', x: warning.x, y: warning.y, radius: warning.radius };
      let mesh = this.telegraphMeshes.get(id);
      if (!mesh) {
        mesh = new THREE.Mesh(bossAreaGeometry(area, !boss), boss ? new BossWarningMaterial() : new THREE.MeshBasicMaterial({
          color: 0xff2222,
          // 普通預警是同一平面的圓環，兩面不會互相遮蔽。保留雙面可見並只提交一次。
          forceSinglePass: true,
          transparent: true,
          side: THREE.DoubleSide,
          depthWrite: false,
        }));
        if (boss) showAboveTerrain(mesh);
        this.telegraphMeshes.set(id, mesh);
        this.scene.add(mesh);
      }
      placeBossArea(mesh, area, boss ? 1.5 : 1, this.groundHeight);
      if (boss && mesh.material instanceof BossWarningMaterial) mesh.material.update(boss);
      else mesh.material.opacity = telegraphOpacity(warning.remainingMs, warning.totalMs);
    }

    /** 釋放目前所有預警網格和 DOM 暈影。 */
    dispose(): void {
      for (const bell of this.moonBells.values()) bell.dispose();
      this.moonBells.clear();
      for (const duel of this.koboldDuels.values()) duel.dispose();
      this.koboldDuels.clear();
      for (const mesh of this.telegraphMeshes.values()) {
        this.scene.remove(mesh);
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
      this.telegraphMeshes.clear();
      this.inkVignette?.remove();
      this.inkVignette = undefined;
    }
  }

  return { showAboveTerrain, bossAreaGeometry, bossZoneOpacity, telegraphOpacity, placeBossArea, BattleBossVisuals };
}

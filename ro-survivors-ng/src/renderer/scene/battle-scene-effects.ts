import * as THREE from 'three';
import type { EffectMesh, bindBattleBossVisuals } from '../effects/encounters/battle-boss-visuals';
import type { BattleMonsterState, BattleState } from '@game/presentation';
import type { BattleTranslator as Translator, BattleRenderServices } from './battle-render-services';

/** 綁定短期特效的畫面依賴。各場景分別建立及釋放實例。 */
export function bindBattleSceneEffects(services: BattleRenderServices,
  layers: ReturnType<typeof bindBattleBossVisuals>) {
  const { DEFAULT_PREFERENCES } = services;
  const { showAboveTerrain } = layers;

  /** 保存網格的原始透明度與到期時間，供即時畫面設定使用。 */
  type EffectStyle = Pick<THREE.Material, 'opacity' | 'transparent' | 'depthWrite'> & {
    readonly expiresAtMs?: number;
    readonly fixedOpacity: boolean;
  };

  /** 持有場景的一次性網格與對話精靈，依呈現時間更新及釋放。 */
  class BattleSceneEffects {
    private readonly effects = new Map<EffectMesh, EffectStyle>();
    /** 寵物發言泡泡（原作 JH.say 的 chat-bubble）。 */
    private speechSprites: Array<{
      sprite: THREE.Sprite;
      material: THREE.SpriteMaterial;
      ageMs: number;
      durationMs: number;
      fadeMs: number;
      lift: number;
      monsterId?: number;
    }> = [];
    private fxOpacity = DEFAULT_PREFERENCES.fxOpacity;

    /** 使用既有的特效圖層及座標查詢。畫布與圖層容器由場景持有。 */
    constructor(
      private readonly scene: THREE.Scene,
      private readonly fxLayer: THREE.Group,
      private readonly groundHeight: (x: number, y: number) => number,
      private readonly translate: Translator,
    ) {}

    /** 套用特效透明度。固定強度的預警仍採用自己的顯示規則。 */
    setOpacity(opacity: number): void {
      this.fxOpacity = opacity;
      for (const [mesh, style] of this.effects) this.applyEffectOpacity(mesh, style);
    }

    /** 釋放呈現時鐘已超過到期點的網格。 */
    expire(now: number): void {
      for (const [mesh, effect] of this.effects) {
        if (effect.expiresAtMs !== undefined && now >= effect.expiresAtMs) this.removeEffect(mesh);
      }
    }

    /** 更新提示位置與淡出。失去目標的首領提示會在同一幀清除。 */
    updateSpeech(state: BattleState, dtSec: number): void {
      for (const speech of this.speechSprites) {
        speech.ageMs += dtSec * 1000;
        if (speech.monsterId !== undefined) {
          const boss = state.monsters.find((monster) => monster.id === speech.monsterId);
          if (boss) {
            const ground = this.groundHeight(boss.x, boss.y);
            speech.sprite.position.set(boss.x, ground + speech.lift + (boss.bossElevation ?? 0), boss.y);
          } else {
            speech.ageMs = speech.durationMs + speech.fadeMs;
          }
        } else {
          speech.sprite.position.z += 40 * dtSec;
        }
        const remaining = speech.durationMs + speech.fadeMs - speech.ageMs;
        speech.material.opacity = Math.max(0, Math.min(1, remaining / speech.fadeMs));
        if (remaining <= 0) {
          this.scene.remove(speech.sprite);
          speech.material.map?.dispose();
          speech.material.dispose();
        }
      }
      this.speechSprites = this.speechSprites.filter((speech) => speech.durationMs + speech.fadeMs > speech.ageMs);
    }

    /** 在戰鬥場景顯示目前語系的發言或頭目施法提示。 */
    spawnSpeechBubble(
      x: number, y: number, textKey: string, durationMs: number, fadeMs: number, boss?: BattleMonsterState,
    ): void {
      const text = boss ? `${this.translate(boss.name)}: ${this.translate(textKey)}!!` : this.translate(textKey);
      const canvas = document.createElement('canvas');
      const context = canvas.getContext('2d');
      if (!context) return;
      const font = '700 13px Nunito, Segoe UI, sans-serif';
      context.font = font;
      const width = Math.min(boss ? 300 : 190, Math.max(40, Math.ceil(context.measureText(text).width) + 18));
      const height = 26;
      canvas.width = width * 2;
      canvas.height = height * 2;
      const ctx2 = canvas.getContext('2d')!;
      ctx2.scale(2, 2);
      ctx2.font = font;
      ctx2.textAlign = 'center';
      ctx2.textBaseline = 'middle';
      ctx2.fillStyle = 'rgba(255,255,246,0.95)';
      ctx2.strokeStyle = '#c9b896';
      ctx2.lineWidth = 1.5;
      const r = 8;
      const cx = width / 2;
      const bubbleTop = 1;
      const bubbleBottom = height - 5;
      const cy = (bubbleTop + bubbleBottom) / 2;
      if (boss) {
        ctx2.lineWidth = 3;
        ctx2.strokeStyle = '#4a3c62';
        ctx2.strokeText(text, cx, cy, width - 6);
        ctx2.fillStyle = '#ffffff';
      } else {
        ctx2.beginPath();
        ctx2.moveTo(cx - r, bubbleTop);
        ctx2.arcTo(cx + r, bubbleTop, cx + r, bubbleBottom, r);
        ctx2.arcTo(cx + r, bubbleBottom, cx - r, bubbleBottom, r);
        ctx2.arcTo(cx - r, bubbleBottom, cx - r, bubbleTop, r);
        ctx2.arcTo(cx - r, bubbleTop, cx + r, bubbleTop, r);
        ctx2.fill();
        ctx2.stroke();
        ctx2.beginPath();
        ctx2.moveTo(cx - 5, bubbleBottom);
        ctx2.lineTo(cx + 5, bubbleBottom);
        ctx2.lineTo(cx, height);
        ctx2.closePath();
        ctx2.fill();
        ctx2.fillStyle = '#4a4a4a';
      }
      ctx2.fillText(text, cx, cy, width - 6);
      const texture = new THREE.CanvasTexture(canvas);
      const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false });
      const sprite = new THREE.Sprite(material);
      const ground = this.groundHeight(x, y);
      const lift = boss ? 100 : 62 + height / 2;
      sprite.position.set(x, ground + lift, y);
      sprite.scale.set(width * 0.6, height * 0.6, 1);
      this.scene.add(sprite);
      this.speechSprites.push({ sprite, material, ageMs: 0, durationMs, fadeMs, lift, monsterId: boss?.id });
    }

    /** 在落點放置淡出的地面效果。怪物招式可使用預警的繪製層。 */
    spawnStrEffect(x: number, y: number, strKey: string, radius: number, visualTimeMs: number, terrainOverlay?: true): void {
      void strKey;
      const geometry = new THREE.CircleGeometry(Math.max(8, radius), 24);
      const material = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, depthWrite: false });
      const mesh = new THREE.Mesh(geometry, material);
      if (terrainOverlay) showAboveTerrain(mesh);
      mesh.rotation.x = -Math.PI / 2;
      const ground = this.groundHeight(x, y);
      mesh.position.set(x, ground + 2, y);
      this.addEffect(mesh, visualTimeMs, 400);
    }

    /** 加入特效。提供生命時間時，依既有呈現時鐘安排回收。 */
    addEffect(mesh: EffectMesh, visualTimeMs: number, lifetimeMs?: number, fixedOpacity = false): void {
      const { opacity, transparent, depthWrite } = mesh.material;
      const expiresAtMs = lifetimeMs === undefined ? undefined : visualTimeMs + lifetimeMs;
      const style = { opacity, transparent, depthWrite, expiresAtMs, fixedOpacity };
      this.effects.set(mesh, style);
      this.applyEffectOpacity(mesh, style);
      this.fxLayer.add(mesh);
    }

    /** 以原材質透明度重新套用目前的特效設定。 */
    private applyEffectOpacity(mesh: EffectMesh, style: EffectStyle): void {
      const material = mesh.material;
      const opacity = style.fixedOpacity ? 1 : this.fxOpacity;
      material.opacity = style.opacity * opacity;
      material.depthWrite = style.depthWrite && opacity === 1;
      const transparent = style.transparent || opacity < 1;
      if (material.transparent !== transparent) {
        material.transparent = transparent;
        material.needsUpdate = true;
      }
    }

    /** 回收本模組持有的網格與材質。 */
    removeEffect(mesh: EffectMesh): void {
      const style = this.effects.get(mesh);
      if (!style) return;
      this.effects.delete(mesh);
      mesh.removeFromParent();
      mesh.geometry.dispose();
      mesh.material.dispose();
    }

    /** 清空本模組擁有的視覺資源。 */
    dispose(): void {
      for (const mesh of this.effects.keys()) this.removeEffect(mesh);
      for (const speech of this.speechSprites) {
        this.scene.remove(speech.sprite);
        speech.material.map?.dispose();
        speech.material.dispose();
      }
      this.speechSprites = [];
    }
  }

  return { BattleSceneEffects };
}

import * as THREE from 'three';
import { applyOrbitWheelZoom, applyOrbitZoomFactor, orbitYawDrag, stepOrbitCamera, ORBIT_CAMERA } from '@engine';
import type { BattleEvent, BattleState, StoryCamera } from '@game/presentation';
import { criticalMonsterHitTier } from '../effects/battle-hit-feedback';

/** 房間取景與換房判斷只使用模擬器交付的房間身分和移動範圍。 */
type RoomBounds = Pick<NonNullable<BattleState['roomCombat']>,
  'kind' | 'index' | 'centerX' | 'centerY' | 'layout' | 'cleared' | 'shop'>;

// 保留 0 作手動縮回全寬的下限，預設倍率相對全寬約為 2.6^0.22。
const ROOM_DEFAULT_ZOOM = 0.22;

/** 計算北牆整排獎勵與角色同時入鏡的最小距離。窄螢幕需保留按鈕及門框兩側的空間。 */
function portalDistance(
  room: RoomBounds, playerX: number, width: number, height: number, slope: number, pitch: number,
): number {
  const { rows, tileSize } = room.layout;
  const north = rows[0]!;
  const center = (north.length - 1) / 2;
  const first = north.indexOf('D');
  const last = north.lastIndexOf('D');
  const halfRow = first < 0 ? 0 : Math.max(center - first, last - center) * tileSize;
  const span = Math.max(halfRow, Math.abs(playerX - room.centerX));
  const usable = width - 2 * Math.min(76, width * .13);
  const horizontal = span * height / (usable * slope) + 2.25 * tileSize * Math.sin(pitch);
  const vertical = (138 * Math.cos(pitch) + 12) * height / (2 * slope * Math.max(64, .54 * height - 100));
  return Math.max(horizontal, vertical);
}

/** 由場景提供的畫面與裝置震動偏好。未指定的選項保留上一次設定。 */
export interface ShakeSettings {
  readonly screenShake: boolean;
  readonly criticalScreenShake?: boolean;
  readonly criticalVibration?: boolean;
}

/** 以 CSS 像素表示的 HUD 投影，可重用同一輸出物件。 */
export interface ProjectedAnchor {
  x: number;
  y: number;
  scale: number;
}

const CRITICAL_SHAKE_MS = 100;
const MAX_SHAKE_OFFSET = 10;
const CRITICAL_VIBRATION_MS = 18;
const VIBRATION_INTERVAL_MS = 150;

/** 取樣相機震動。可用呈現層的相位，無須讀取模擬亂數。 */
export function shakeOffset(
  elapsedMs: number,
  magnitude: number,
  seed = 0,
): { x: number; y: number } {
  if (magnitude <= 0) return { x: 0, y: 0 };
  const t = elapsedMs / 1000;
  return {
    x: Math.sin(t * 61 + seed * 17) * magnitude,
    y: Math.sin(t * 1.91 + seed) * magnitude,
  };
}

/** 管理戰鬥與劇情鏡頭、場景投影及呈現用震動。 */
export class BattleCamera {
  private screenShake = true;
  private shakeRemainingMs = 0;
  private shakeMagnitude = 0;
  private criticalScreenShake = true;
  private criticalVibration = true;
  private criticalShakeEnd = 0;
  private criticalShakeTier = 0;
  private criticalShakeSeed = 0;
  private readonly shakeRandomWord = new Uint32Array(1);
  private lastVibrationAt = -Infinity;
  private cameraYaw = 0;
  private targetYaw = 0;
  // 原作 `Vt.zoom` 由廣場沿用：大廳建構子 `ut.targetZoom=Math.max(ut.targetZoom,.3)`
  // （main @847491），戰鬥不會重置，所以正常流程進入戰鬥時 zoom = 0.3、距離 ZH(0.3) ≈ 1603。
  private cameraZoom = 0.3;
  private room?: RoomBounds;
  private numberLiftScale = 1;
  private targetZoom = 0.3;
  private viewportWidth = 1280;
  private viewportHeight = 800;
  private readonly projVec = new THREE.Vector3();
  private readonly camFwd = new THREE.Vector3();

  /** 接手渲染器的鏡頭。鏡頭資源由渲染器持有。 */
  constructor(
    private readonly camera: THREE.PerspectiveCamera,
    private readonly groundHeight: (x: number, y: number) => number,
  ) {}

  /** 更新投影與點地換算使用的 CSS 像素範圍。 */
  resize(width: number, height: number): void {
    this.viewportWidth = Math.max(1, width);
    this.viewportHeight = Math.max(1, height);
  }

  /** 取得投影使用的畫面寬度。 */
  get width(): number { return this.viewportWidth; }

  /** 取得投影使用的畫面高度。 */
  get height(): number { return this.viewportHeight; }

  /** 依目前俯角校正一般浮字的離地高度。 */
  get liftScale(): number { return this.numberLiftScale; }

  /** 套用震動偏好。關閉畫面震動時立即取消已排入的震動。 */
  applyShakeSettings(
    preferences: ShakeSettings,
  ): void {
    this.screenShake = preferences.screenShake;
    this.criticalScreenShake = preferences.criticalScreenShake ?? this.criticalScreenShake;
    this.criticalVibration = preferences.criticalVibration ?? this.criticalVibration;
    if (!this.screenShake || !this.criticalScreenShake) this.criticalShakeEnd = 0;
    if (!this.screenShake) {
      this.shakeRemainingMs = 0;
      this.shakeMagnitude = 0;
    }
  }

  /** 對齊原作 `soul_linker` `setView`（`Vt.zoom = 0.2`、`PE`/`QH`/`TE`/`ZH`、`CG = 0.75`）。 */
  /** 目前鏡頭方位角，用於把移動方向轉成畫面方向。 */
  get yaw(): number {
    return this.cameraYaw;
  }

  /** 原作 zoomBy：log 倍率乘 1.1，夾在 0..1。 */
  zoomBy(logFactor: number): void {
    this.targetZoom = applyOrbitZoomFactor(this.targetZoom, Math.exp(logFactor));
  }

  /** 原作滾輪：zoomBy(Math.exp(-deltaY * 0.001))。 */
  wheelZoom(deltaY: number): void {
    this.targetZoom = applyOrbitWheelZoom(this.targetZoom, deltaY);
  }

  /** 一次性旋轉量（雙指，弧度）。 */
  rotateBy(delta: number): void {
    this.targetYaw += delta;
  }

  /** 右鍵拖曳：原作 targetYaw -= dx * 0.005。 */
  rotateDrag(dx: number): void {
    this.targetYaw = orbitYawDrag(this.targetYaw, dx);
  }

  /** Q/E 與手把右搖桿：原作 targetYaw += s * dt * 1.3。 */
  rotateAxis(axis: number, dtSec: number): void {
    this.targetYaw += axis * dtSec * ORBIT_CAMERA.yawKeySpeed;
  }

  /** 將點擊射線與零高度平面相交，取得地下城地板或一般戰場的移動目標。 */
  pickGround(screenX: number, screenY: number): { x: number; y: number } | null {
    const cam = this.camera;
    const ndcX = (screenX / Math.max(1, this.viewportWidth)) * 2 - 1;
    const ndcY = -(screenY / Math.max(1, this.viewportHeight)) * 2 + 1;
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), cam);
    const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const hit = new THREE.Vector3();
    if (!raycaster.ray.intersectPlane(ground, hit)) return null;
    return { x: hit.x, y: hit.z };
  }

  /** 將平面圓投影成螢幕橢圓。以鏡頭縱深取樣兩端，避免旋轉或縮放時警示區偏離判定。 */
  projectGroundCircle(x: number, z: number, radius: number) {
    const ground = this.groundHeight(x, z);
    const dx = Math.sin(this.cameraYaw) * radius;
    const dz = Math.cos(this.cameraYaw) * radius;
    const center = this.projectHudAnchor(x, ground, z);
    const far = this.projectHudAnchor(x - dx, ground, z - dz);
    const near = this.projectHudAnchor(x + dx, ground, z + dz);
    if (!center || !far || !near) return null;
    return {
      x: center.x, y: (near.y + far.y) / 2,
      width: 2 * radius * center.scale, height: near.y - far.y,
    };
  }

  /** 將世界座標投影到 HUD。保留未限制的比例以計算血條偏移。 */
  projectHudAnchor(
    x: number, ground: number, z: number, out?: ProjectedAnchor,
  ): ProjectedAnchor | null {
    const cam = this.camera;
    cam.getWorldDirection(this.camFwd);
    const depth = this.projVec
      .set(x, ground, z)
      .sub(cam.position)
      .dot(this.camFwd);
    if (depth <= 1) return null;
    const pixelScale = this.viewportHeight / 2 / (Math.tan((cam.fov * Math.PI) / 360) * depth);
    if (pixelScale <= 0) return null;
    const ndc = this.projVec.set(x, ground, z).project(cam);
    if (ndc.z < -1 || ndc.z > 1) return null;
    const screenX = ((ndc.x + 1) / 2) * this.viewportWidth;
    const screenY = ((1 - ndc.y) / 2) * this.viewportHeight;
    if (!out) return { x: screenX, y: screenY, scale: pixelScale };
    out.x = screenX;
    out.y = screenY;
    out.scale = pixelScale;
    return out;
  }

  /** 合併原有事件與暴擊震動。較小的暴擊脈衝不延長首領事件。 */
  sampleShake(
    events: readonly BattleEvent[], timestamp: number, visualTime: number, deltaMs: number,
    reducedMotion: boolean, hidden: boolean,
  ): { x: number; y: number } {
    if (reducedMotion || hidden) {
      this.shakeRemainingMs = 0;
      this.shakeMagnitude = 0;
      this.criticalShakeEnd = 0;
      return { x: 0, y: 0 };
    }
    this.shakeRemainingMs = Math.max(0, this.shakeRemainingMs - deltaMs);
    if (this.shakeRemainingMs === 0) this.shakeMagnitude = 0;
    let criticalTier = 0;
    const criticalCamera = this.screenShake && this.criticalScreenShake;
    for (const event of events) {
      if (event.type === 'shake' && this.screenShake) {
        this.shakeRemainingMs = Math.max(this.shakeRemainingMs, event.durationMs);
        this.shakeMagnitude = Math.max(this.shakeMagnitude, event.magnitude);
      } else if (this.screenShake && this.shakeRemainingMs === 0 && event.type === 'fx' &&
          (event.fx === 'fx_trial_ice_prison' || event.fx === 'fx_gunpowder_bash')) {
        this.shakeRemainingMs = Math.max(this.shakeRemainingMs, 74);
        this.shakeMagnitude = Math.max(this.shakeMagnitude, event.fx === 'fx_gunpowder_bash' ? 1.65 : 1.15);
      } else if (criticalCamera || this.criticalVibration) {
        criticalTier = Math.max(criticalTier, criticalMonsterHitTier(event));
      }
    }
    if (criticalTier > 0) {
      if (this.criticalVibration) this.vibrateCriticalHit(timestamp);
      if (criticalCamera) {
        if (timestamp >= this.criticalShakeEnd) {
          this.criticalShakeSeed = globalThis.crypto.getRandomValues(this.shakeRandomWord)[0]! / 2 ** 32;
          this.criticalShakeEnd = timestamp + CRITICAL_SHAKE_MS;
          this.criticalShakeTier = criticalTier;
        } else {
          this.criticalShakeTier = Math.max(this.criticalShakeTier, criticalTier);
        }
      }
    }
    const remaining = Math.max(0, this.criticalShakeEnd - timestamp) / CRITICAL_SHAKE_MS;
    const criticalMagnitude = (2 + 0.5 * Math.min(3, Math.max(0, this.criticalShakeTier - 1))) * remaining;
    const offset = criticalMagnitude > this.shakeMagnitude
      ? shakeOffset(timestamp, criticalMagnitude, this.criticalShakeSeed)
      : shakeOffset(visualTime, this.shakeMagnitude);
    const distance = Math.hypot(offset.x, offset.y);
    if (distance > MAX_SHAKE_OFFSET) {
      offset.x *= MAX_SHAKE_OFFSET / distance;
      offset.y *= MAX_SHAKE_OFFSET / distance;
    }
    return offset;
  }

  /** 以實際時間限制手機震動。瀏覽器沒有 API 或尚未收到手勢時直接略過。 */
  private vibrateCriticalHit(timestamp: number): void {
    const device = globalThis.navigator;
    if (timestamp - this.lastVibrationAt < VIBRATION_INTERVAL_MS || typeof device?.vibrate !== 'function'
      || device.userActivation?.hasBeenActive === false) return;
    this.lastVibrationAt = timestamp;
    device.vibrate(CRITICAL_VIBRATION_MS);
  }

  /** 戰鬥時跟隨角色，接近北牆時為整排寶箱留白。商店固定朝北，保持攤位與出入口可見。 */
  applyBattleCamera(
    targetX: number,
    targetZ: number,
    groundY: number,
    shakeX: number,
    shakeY: number,
    dtSec: number,
    room?: RoomBounds,
  ): void {
    // 戰況每幀複製一次，不能以物件身分判定是否換房。
    if (!!room?.shop !== !!this.room?.shop || room?.kind !== this.room?.kind || room?.index !== this.room?.index ||
        room?.centerX !== this.room?.centerX || room?.centerY !== this.room?.centerY) {
      this.cameraZoom = this.targetZoom = room ? ROOM_DEFAULT_ZOOM : 0.3;
      this.room = room;
    }
    const doors = room?.cleared && room.kind !== 'boss';
    if (doors || room?.shop) {
      // 清房後讓北牆維持在前進方向。商店的點擊座標也不能隨震動偏移。
      if (room?.shop) this.targetZoom = this.cameraZoom = 0;
      this.targetYaw = this.cameraYaw = 0;
      shakeX = shakeY = 0;
    }
    // 原作 XY：每幀以 1 - exp(-dt * 6) 趨近目標值。
    const smoothed = stepOrbitCamera(
      { yaw: this.cameraYaw, targetYaw: this.targetYaw, zoom: this.cameraZoom, targetZoom: this.targetZoom },
      dtSec,
    );
    this.cameraYaw = smoothed.yaw;
    this.cameraZoom = smoothed.zoom;
    const zoom = smoothed.zoom;
    const width = this.viewportWidth;
    const height = this.viewportHeight;
    let pitch: number;
    let fov: number;
    let orbit: number;
    let focusY: number;
    if (room?.shop) {
      // 商店不跟隨玩家。取整座建築的投影包圍範圍，保留北側狀態列和南側技能欄。
      const { rows, tileSize } = room.layout;
      const short = height <= 550 && width >= height * 1.7;
      const narrow = width <= 600;
      pitch = (narrow ? 60 : 49) * Math.PI / 180;
      fov = 10;
      focusY = 60;
      // 橫向手機的狀態欄與道具欄分居左右。使用中間空間，將左門移出生命條下方。
      targetX = room.centerX - (short ? 48 : 0);
      targetZ = room.centerY;
      const depth = rows.length * tileSize / 2 + 16;
      const safeWidth = Math.max(1, width - (narrow ? 8 : 36));
      const safeHeight = height - 2 * (short ? 16 : Math.min(106, height * .27));
      // 中心高度 60，向上涵蓋門楣 144，向下涵蓋樓梯末端 -24。
      const roomWidth = rows[0]!.length * tileSize + 32;
      const roomHeight = 2 * (depth * Math.sin(pitch) + 84 * Math.cos(pitch));
      const nearest = depth * Math.cos(pitch) + 84 * Math.sin(pitch);
      const focal = height / (2 * Math.tan(fov * Math.PI / 360));
      orbit = focal * Math.max(roomWidth / safeWidth, roomHeight / safeHeight) + nearest;
    } else if (room) {
      pitch = (49 - 14 * zoom) * Math.PI / 180;
      fov = 10;
      const { rows, tileSize } = room.layout;
      const halfX = rows[0]!.length * tileSize / 2;
      const halfZ = rows.length * tileSize / 2;
      const dx = Math.sin(this.cameraYaw);
      const dz = Math.cos(this.cameraYaw);
      // 旋轉後，以含外牆的矩形四角算出畫面橫軸與縱深的最大跨度。
      const across = Math.abs(dz) * halfX + Math.abs(dx) * halfZ;
      const along = Math.abs(dx) * halfX + Math.abs(dz) * halfZ;
      const slope = Math.tan(fov * Math.PI / 360);
      // 大地圖維持原本 17×19 格的近景尺度。縮小時逐漸納入實際房寬，避免整趟角色過小。
      const close = rows[0]!.length >= 32 ? THREE.MathUtils.smoothstep(zoom, 0, ROOM_DEFAULT_ZOOM) : 0;
      const horizontalSpan = THREE.MathUtils.lerp(across, 8.5 * tileSize, close);
      const depthSpan = THREE.MathUtils.lerp(along, 9.5 * tileSize, close);
      const span = horizontalSpan * height / (width * 0.93);
      const travel = Math.max(0, along - span * 0.69 / Math.sin(pitch));
      // 最靠近鏡頭的牆頂會因透視放大。計入最大捲動距離及門楣高度後才套用手動縮放。
      const nearTravel = Math.max(0, depthSpan - span * 0.69 / Math.sin(pitch));
      const clearance = (depthSpan + nearTravel) * Math.cos(pitch) + 2.25 * tileSize * Math.sin(pitch);
      orbit = (span / slope + clearance) / Math.pow(2.6, zoom);
      const playerDepth = (targetX - room.centerX) * dx + (targetZ - room.centerY) * dz;
      let pan = Math.max(-travel, Math.min(travel, playerDepth));
      let follow = Math.min(1, Math.max(2 * zoom, .9 * close));
      if (doors && playerDepth < 0) {
        // 距離寶箱四格內才漸漸回到房間中線。保留玩家的縮放目標，走離後自動恢復。
        const tilesToChest = (playerDepth + halfZ) / tileSize - 1.5;
        const t = Math.max(0, Math.min(1, (4 - tilesToChest) / 3));
        const approach = t * t * (3 - 2 * t);
        if (approach > 0) {
          const minimum = portalDistance(room, targetX, width, height, slope, pitch);
          orbit += Math.max(0, minimum - orbit) * approach;
          follow *= 1 - approach;
        }
        // 只放寬北側捲動範圍。依第一列門的位置反推停止點，讓門前一格的寶箱與圖示避開狀態列。
        const scale = height / (2 * slope * orbit);
        const row = Math.min(height * 0.54, Math.max(0.30 * height, 108 + 146 * scale));
        const offset = (2 * row / height - 1) * slope;
        const northLimit = -halfZ + tileSize / 2 - orbit * offset / (Math.sin(pitch) + offset * Math.cos(pitch));
        // 鏡頭逐漸領先角色，最多一格半。站在房間南端清房時不會直接跳到出口。
        const lead = Math.min(-playerDepth, 1.5 * tileSize);
        pan = Math.max(Math.min(-travel, northLimit), playerDepth - lead);
      }
      const x = room.centerX + pan * dx;
      const z = room.centerY + pan * dz;
      targetX = x + (targetX - x) * follow;
      targetZ = z + (targetZ - z) * follow;
      focusY = 50 * follow;
    } else {
      const farDist = 1250;
      const nearDist = 300;
      const farPitch = (58 * Math.PI) / 180;
      const nearPitch = (14 * Math.PI) / 180;
      const fovMin = 10;
      const fovMax = 45;
      pitch = farPitch + (nearPitch - farPitch) * Math.pow(zoom, 1.4);
      const t = Math.min(1, zoom / 0.7);
      fov = fovMin + (fovMax - fovMin) * t * t * (3 - 2 * t);
      const baseDist = farDist * Math.pow(nearDist / farDist, zoom);
      const portrait = height > width ? Math.pow(height / width, 0.75) : 1;
      const aspectScale = 1 + (portrait - 1) * (1 - zoom);
      orbit =
        baseDist *
        (Math.tan((fovMax * Math.PI) / 360) / Math.tan((fov * Math.PI) / 360)) *
        aspectScale;
      focusY = groundY + (0.4 + 0.9 * (1 - pitch / (Math.PI / 2))) * 60;
    }
    // 原作 spriteLift 取預定俯角。地形抬高鏡頭時仍使用同一換算。
    this.numberLiftScale = 1 / Math.max(0.5, Math.cos(pitch));
    const horizontal = Math.cos(pitch) * orbit;
    const eyeX = targetX + Math.sin(this.cameraYaw) * horizontal;
    const eyeZ = targetZ + Math.cos(this.cameraYaw) * horizontal;
    const minEyeY = (this.groundHeight(eyeX, eyeZ)) + 40;
    const eyeY = Math.max(minEyeY, focusY + Math.sin(pitch) * orbit);

    const cam = this.camera;
    cam.aspect = width / height;
    cam.fov = fov;
    cam.near = Math.max(4, (orbit - 1500) * 0.3);
    cam.far = room ? Math.max(30000, orbit + 2000) : 30000;
    cam.updateProjectionMatrix();
    cam.position.set(eyeX + shakeX, eyeY + shakeY, eyeZ);
    cam.up.set(0, 1, 0);
    cam.lookAt(targetX, focusY, targetZ);
    cam.updateMatrixWorld();
  }

  /** 套用劇情鏡頭並計算該畫面的浮字高度比例。 */
  applyStoryCamera(camera: StoryCamera, shake: { x: number; y: number }): void {
    const cam = this.camera;
    const ground = this.groundHeight(camera.target.x, camera.target.y);
    cam.aspect = this.viewportWidth / this.viewportHeight;
    cam.fov = camera.fov;
    cam.near = 4;
    cam.far = 30000;
    cam.updateProjectionMatrix();
    cam.position.set(camera.eye.x + shake.x, ground + camera.height + shake.y, camera.eye.y);
    cam.up.set(0, 1, 0);
    cam.lookAt(camera.target.x, ground + 32, camera.target.y);
    cam.updateMatrixWorld();
    this.numberLiftScale = 1 / Math.max(0.5, cam.matrixWorld.elements[5]);
  }
}

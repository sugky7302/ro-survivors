import * as THREE from 'three';
import { CAMERA_LIMITS, clampPitch, clampZoom, wrapAngle, type CameraState } from '../camera/camera';

const CONTEXT_RELOAD_DELAY_MS = 3000;
const CONTEXT_RELOAD_KEY = 'ro-survivors.gl-reload';

/** 設定單一畫布的 WebGL 建立方式與遺失復原策略。 */
export interface WorldRendererOptions {
  /** 自動重載頁面的冷卻，毫秒。預設 30000。 */
  recoverCooldownMs?: number;
  onContextLost?: () => void;
  onContextRestored?: () => void;
  /** 可注入重載操作，測試時不必重新載入瀏覽器。 */
  reloadPage?: () => void;
  /** 建立 WebGLRenderer。測試可注入假的渲染器，不需要真正的 WebGL context。 */
  createRenderer?: (canvas: HTMLCanvasElement) => THREE.WebGLRenderer;
}

/** 保留繪圖緩衝區，允許呼叫端擷取最後一幀。 */
function createWebGLRenderer(canvas: HTMLCanvasElement): THREE.WebGLRenderer {
  return new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true });
}

/**
 * Three.js 場景渲染器。純 TypeScript，不依賴 Angular。
 * 負責場景、相機、畫面尺寸與 WebGL context 遺失復原。
 */
export class WorldRenderer {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera: THREE.PerspectiveCamera;
  private readonly recoverCooldownMs: number;
  private readonly onContextLost?: () => void;
  private readonly onContextRestored?: () => void;
  private readonly reloadPage: () => void;

  private contextLost = false;
  private reloadTimer: ReturnType<typeof setTimeout> | undefined;
  private width = 1;
  private height = 1;
  private disposed = false;

  /** 綁定呼叫端的畫布與復原監聽，離場時須呼叫 dispose。 */
  constructor(
    private readonly canvas: HTMLCanvasElement,
    options: WorldRendererOptions = {},
  ) {
    this.recoverCooldownMs = options.recoverCooldownMs ?? 30000;
    this.onContextLost = options.onContextLost;
    this.onContextRestored = options.onContextRestored;
    this.reloadPage = options.reloadPage ?? (() => this.canvas.ownerDocument.defaultView?.location.reload());
    this.renderer = (options.createRenderer ?? createWebGLRenderer)(canvas);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.setClearColor(0x68794f);
    this.camera = new THREE.PerspectiveCamera(45, 1, 4, 30000);
    canvas.addEventListener('webglcontextlost', this.handleContextLost, false);
    canvas.addEventListener('webglcontextrestored', this.handleContextRestored, false);
    canvas.ownerDocument.addEventListener('visibilitychange', this.scheduleReload);
  }

  /** 借出場景供圖層掛載，圖層自行回收新增的物件。 */
  get sceneRef(): THREE.Scene {
    return this.scene;
  }

  /** 借出同一台透視相機，供圖層定位與 HUD 投影。 */
  get cameraRef(): THREE.PerspectiveCamera {
    return this.camera;
  }

  /** 借出繪圖後端供設定排序，釋放工作由本場景負責。 */
  get rendererRef(): THREE.WebGLRenderer {
    return this.renderer;
  }

  /** 依 CSS 尺寸同步畫布和相機，最小尺寸為一像素。 */
  resize(width: number, height: number): void {
    if (this.disposed) return;
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.applySize();
  }

  /** 依相機狀態定位鏡頭。 */
  setCamera(state: CameraState): void {
    const angle = wrapAngle(state.angle);
    const pitch = clampPitch(state.pitch ?? CAMERA_LIMITS.defaultPitch);
    const zoom = clampZoom(state.zoom);
    const orbit = CAMERA_LIMITS.orbit / zoom;
    const groundY = state.groundY ?? 0;
    const targetY = groundY + CAMERA_LIMITS.focusHeight;
    const horizontal = Math.cos(pitch) * orbit;
    this.camera.position.set(
      state.targetX + Math.sin(angle) * horizontal,
      targetY + Math.sin(pitch) * orbit,
      state.targetY + Math.cos(angle) * horizontal,
    );
    this.camera.lookAt(state.targetX, targetY, state.targetY);
  }

  /** 提交一次畫面，context 遺失期間暫停繪製。 */
  render(): void {
    if (this.contextLost || this.disposed) return;
    this.renderer.render(this.scene, this.camera);
  }

  /** 取消監聽與重載計時並釋放後端。可重複呼叫，保留畫布供換場使用。 */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.canvas.removeEventListener('webglcontextlost', this.handleContextLost, false);
    this.canvas.removeEventListener('webglcontextrestored', this.handleContextRestored, false);
    this.canvas.ownerDocument.removeEventListener('visibilitychange', this.scheduleReload);
    clearTimeout(this.reloadTimer);
    this.renderer.dispose();
  }

  /** 調整繪圖緩衝區與投影矩陣，保留宿主的 CSS 佈局。 */
  private applySize(): void {
    this.renderer.setSize(this.width, this.height, false);
    this.camera.aspect = this.width / this.height;
    this.camera.updateProjectionMatrix();
  }

  /** 允許瀏覽器復原 context，同次遺失只通知一次。 */
  private handleContextLost = (event: Event): void => {
    event.preventDefault();
    if (this.contextLost) return;
    this.contextLost = true;
    this.onContextLost?.();
    this.scheduleReload();
  };

  /** 取消重載並在既有場景套用最近的畫布尺寸。 */
  private handleContextRestored = (): void => {
    if (!this.contextLost) return;
    clearTimeout(this.reloadTimer);
    // Three.js 在自己的 restored 監聽器重建 GL 資源。這裡保留原場景及 renderer。
    this.contextLost = false;
    this.applySize();
    this.onContextRestored?.();
  };

  /** 原作 DV：頁面可見且 3 秒未復原時，才使用重載作為備援。 */
  private scheduleReload = (): void => {
    clearTimeout(this.reloadTimer);
    const document = this.canvas.ownerDocument;
    if (this.disposed || !this.contextLost || document.hidden) return;
    this.reloadTimer = setTimeout(() => {
      if (!this.canvas.isConnected || document.hidden || !this.contextLost) return;
      const view = document.defaultView;
      if (!view) return;
      try {
        const storage = view.sessionStorage;
        const previous = Number(storage.getItem(CONTEXT_RELOAD_KEY));
        const now = Date.now();
        storage.setItem(CONTEXT_RELOAD_KEY, String(now));
        if (previous > 0 && now - previous < this.recoverCooldownMs) return;
      } catch {
        // 無法保存冷卻時繼續等待瀏覽器復原，避免每次重載都重新觸發。
        return;
      }
      this.reloadPage();
    }, CONTEXT_RELOAD_DELAY_MS);
  };
}

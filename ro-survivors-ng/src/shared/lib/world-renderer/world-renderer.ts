import * as THREE from 'three';
import { CAMERA_LIMITS, clampPitch, clampZoom, wrapAngle, type CameraState } from './camera';

export interface WorldRendererOptions {
  /** context 遺失後的重建冷卻，毫秒。預設 30000，避免重建迴圈。 */
  recoverCooldownMs?: number;
  onContextLost?: () => void;
  onContextRestored?: () => void;
  /** 建立 WebGLRenderer。測試可注入假的渲染器，不需要真正的 WebGL context。 */
  createRenderer?: (canvas: HTMLCanvasElement) => THREE.WebGLRenderer;
}

function createWebGLRenderer(canvas: HTMLCanvasElement): THREE.WebGLRenderer {
  return new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true });
}

/**
 * Three.js 場景渲染器。純 TypeScript，不依賴 Angular。
 * 負責場景、相機、畫面尺寸與 WebGL context 遺失復原。
 */
export class WorldRenderer {
  private renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera: THREE.PerspectiveCamera;
  private readonly recoverCooldownMs: number;
  private readonly onContextLost?: () => void;
  private readonly onContextRestored?: () => void;
  private readonly createRenderer: (canvas: HTMLCanvasElement) => THREE.WebGLRenderer;

  private contextLost = false;
  private lastRecoverAt = 0;
  private width = 1;
  private height = 1;
  private disposed = false;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    options: WorldRendererOptions = {},
  ) {
    this.recoverCooldownMs = options.recoverCooldownMs ?? 30000;
    this.onContextLost = options.onContextLost;
    this.onContextRestored = options.onContextRestored;
    this.createRenderer = options.createRenderer ?? createWebGLRenderer;
    this.renderer = this.createRenderer(canvas);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.setClearColor(0x68794f);
    this.camera = new THREE.PerspectiveCamera(45, 1, 4, 30000);
    canvas.addEventListener('webglcontextlost', this.handleContextLost, false);
    canvas.addEventListener('webglcontextrestored', this.handleContextRestored, false);
  }

  get sceneRef(): THREE.Scene {
    return this.scene;
  }

  get cameraRef(): THREE.PerspectiveCamera {
    return this.camera;
  }

  get rendererRef(): THREE.WebGLRenderer {
    return this.renderer;
  }

  resize(width: number, height: number): void {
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

  render(): void {
    if (this.contextLost || this.disposed) return;
    this.renderer.render(this.scene, this.camera);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.canvas.removeEventListener('webglcontextlost', this.handleContextLost, false);
    this.canvas.removeEventListener('webglcontextrestored', this.handleContextRestored, false);
    this.renderer.dispose();
  }

  private applySize(): void {
    this.renderer.setSize(this.width, this.height, false);
    this.camera.aspect = this.width / this.height;
    this.camera.updateProjectionMatrix();
  }

  private handleContextLost = (event: Event): void => {
    event.preventDefault();
    this.contextLost = true;
    this.onContextLost?.();
  };

  private handleContextRestored = (): void => {
    const now = performance.now();
    if (now - this.lastRecoverAt < this.recoverCooldownMs) return;
    this.lastRecoverAt = now;
    this.rebuildRenderer();
    this.contextLost = false;
    this.onContextRestored?.();
  };

  private rebuildRenderer(): void {
    this.renderer.dispose();
    this.renderer = this.createRenderer(this.canvas);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.setClearColor(0x68794f);
    this.applySize();
  }
}

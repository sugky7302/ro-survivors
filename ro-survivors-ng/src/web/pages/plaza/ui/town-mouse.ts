/** 接收畫布內座標，讓場景自行控制取點與移動頻率。 */
interface TownMouseActions {
  readonly blocked: () => boolean;
  readonly point: (x: number, y: number) => void;
  readonly press: () => void;
  readonly release: () => void;
}

/** 接收滑鼠左鍵操作。離開畫布仍可放開，場景結束時須呼叫回傳的清理函式。 */
export function bindTownMouse(canvas: HTMLCanvasElement, actions: TownMouseActions): () => void {
  /** 每次取點重新讀取畫布位置，避免縮放後座標偏移。 */
  const move = (event: PointerEvent): void => {
    if (event.pointerType !== 'mouse') return;
    const rect = canvas.getBoundingClientRect();
    actions.point(event.clientX - rect.left, event.clientY - rect.top);
  };
  /** 對話框開啟時不啟動移動。 */
  const down = (event: PointerEvent): void => {
    if (event.pointerType !== 'mouse' || event.button !== 0 || actions.blocked()) return;
    move(event);
    actions.press();
  };
  /** 只讓左鍵結束長按。 */
  const up = (event: PointerEvent): void => {
    if (event.button === 0) actions.release();
  };
  canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('pointermove', move);
  window.addEventListener('pointerup', up);
  return () => {
    canvas.removeEventListener('pointerdown', down);
    canvas.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', up);
  };
}

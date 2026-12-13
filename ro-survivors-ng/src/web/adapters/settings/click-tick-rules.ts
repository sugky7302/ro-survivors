/** 原作 soul_linker 的 pD、fD，加上單機介面的自訂按鈕。 */
export const CLICK_TICK_ROLES = ['button', 'tab', 'switch', 'checkbox', 'radio', 'option'];
export const CLICK_TICK_INPUT_TYPES = ['button', 'submit', 'reset', 'image', 'checkbox', 'radio'];
export const CLICK_TICK_TAGS = ['button', 'select', 'summary'];
export const CLICK_TICK_EXCLUDED_IDS = ['touch-ui', 'skillbar'];

const CONTROLS = [
  ...CLICK_TICK_TAGS, '.ro-btn', '[data-ui-click]',
  ...CLICK_TICK_ROLES.map((role) => `[role="${role}"]`),
  ...CLICK_TICK_INPUT_TYPES.map((type) => `input[type="${type}"]`),
].join(', ');
const EXCLUDED = [...CLICK_TICK_EXCLUDED_IDS.map((id) => '#' + id), '[data-nosound]'].join(', ');

/** 從事件路徑找最近的控制項。若控制項停用或事件經過靜音容器，回傳不播放。 */
export function shouldPlayClickTick(event: Event): boolean {
  const path = event.composedPath().filter((node): node is Element => node instanceof Element);
  const control = path.find((node) => node.matches(CONTROLS));
  return Boolean(control && !control.matches(':disabled, [aria-disabled="true"]')
    && !path.some((node) => node.matches(EXCLUDED)));
}

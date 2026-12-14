import { startExpedition } from '@game/stages';
import { BattleSessionHost } from '@web/adapters/battle';
import { BattleHudComponent, BattleHudMinimapComponent } from '@web/ui/battle-hud';
import '../../src/web/main';

// 只有 QA 建置載入此入口。正式應用程式不匯出場次或讀取量測選項。
const create = BattleSessionHost.prototype.createSession;
BattleSessionHost.prototype.createSession = function (elements, options, hooks) {
  const session = create.call(this, elements, options, hooks);
  const profile = Reflect.get(window, 'profileSession');
  profile?.(session, options, hooks, startExpedition, BattleHudComponent.prototype, BattleHudMinimapComponent.prototype);
  return session;
};

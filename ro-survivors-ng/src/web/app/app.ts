import { firstRunTrial } from '@web/adapters/storage';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { TranslatePipe } from '@web/adapters/locale';
import { PwaChannel } from '@web/adapters/pwa';
import { RoButtonDirective, RoWindowComponent, OverlayHostComponent } from '@web/ui/controls';

/** 提供路由出口、全域覆蓋層與離線更新提示。 */
@Component({
  selector: 'app-root',
  imports: [RouterOutlet, OverlayHostComponent, RoButtonDirective, RoWindowComponent, TranslatePipe],
  templateUrl: './app.html',
  styleUrl: './app.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App {
  protected readonly trial = firstRunTrial;
  protected readonly pwa = inject(PwaChannel);
}

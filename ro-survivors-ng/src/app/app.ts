import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { TranslatePipe } from '@shared/lib/i18n';
import { PwaChannel } from '@shared/lib/pwa';
import { RoButtonDirective, RoWindowComponent } from '@shared/ui';
import { OverlayHostComponent } from '@shared/ui/overlay';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, OverlayHostComponent, RoButtonDirective, RoWindowComponent, TranslatePipe],
  templateUrl: './app.html',
  styleUrl: './app.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App {
  protected readonly pwa = inject(PwaChannel);
}

import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { distinctUntilChanged, map } from 'rxjs';
import { RunReturnHub } from '@entities/run-session';
import { TownComponent } from './town.component';

/** 在同一城鎮路由切換據點，更換場景時銷毀上一個據點及其遊戲迴圈。 */
@Component({
  selector: 'app-town-route',
  imports: [TownComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @for (isSouthGate of [southGate()]; track isSouthGate) {
      <app-town [southGate]="isSouthGate" />
    }
  `,
})
export class TownRouteComponent {
  private readonly route = inject(ActivatedRoute);
  protected readonly southGate = toSignal(this.route.queryParamMap.pipe(
    map((params) => params.get('hub') === RunReturnHub.SouthGate),
    distinctUntilChanged(),
  ), { initialValue: this.route.snapshot.queryParamMap.get('hub') === RunReturnHub.SouthGate });
}

import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { OverlayHostComponent } from '@shared/ui/overlay';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, OverlayHostComponent],
  templateUrl: './app.html',
  styleUrl: './app.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App {}

import {
  ChangeDetectionStrategy,
  Component,
  ViewEncapsulation,
  input,
  output,
} from '@angular/core';

/**
 * A smart component that demonstrates signal-based inputs and outputs.
 */
@Component({
  selector: 'smart-ngx-smart-components',
  imports: [],
  template: `
    <p>NgxSmartComponents works!</p>
    <p>{{ label() }}</p>
    <button type="button" (click)="activated.emit()">Activate</button>
  `,
  styles: `
    :host {
      display: block;
    }
  `,
  encapsulation: ViewEncapsulation.Emulated,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NgxSmartComponents {
  /** The label text to display in the component. */
  readonly label = input<string>('');

  /** Emitted when the component is activated by the user. */
  readonly activated = output<void>();
}

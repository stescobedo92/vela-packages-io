import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** A date, with the exact moment for those who need it. */
@Component({
  selector: 'app-date',
  imports: [DatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<time [attr.datetime]="value()" [title]="value() | date: 'medium'">{{ value() | date: 'mediumDate' }}</time>`,
  styles: `:host { white-space: nowrap; }`,
})
export class DateText {
  readonly value = input.required<string>();
}

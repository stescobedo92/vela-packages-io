import { ChangeDetectionStrategy, Component, ElementRef, inject, input, model } from '@angular/core';
import { DecimalPipe } from '@angular/common';

export interface Tab {
  readonly id: string;
  readonly label: string;
  readonly count?: number;
}

/**
 * The strip of a tabbed block. The parent renders the panel with `role="tabpanel"`, `id="{group}-panel"` and
 * `aria-labelledby="{group}-{selected}"`.
 */
@Component({
  selector: 'app-tabs',
  imports: [DecimalPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @for (tab of tabs(); track tab.id; let i = $index) {
      <button
        type="button"
        role="tab"
        [id]="group() + '-' + tab.id"
        [attr.aria-selected]="tab.id === selected()"
        [attr.aria-controls]="tab.id === selected() ? group() + '-panel' : null"
        [tabindex]="tab.id === selected() ? 0 : -1"
        (click)="selected.set(tab.id)"
        (keydown)="move($event, i)"
      >
        {{ tab.label }}
        @if (tab.count !== undefined) {
          <span class="count">{{ tab.count | number }}</span>
        }
      </button>
    }
  `,
  styles: `
    :host { display: flex; gap: var(--s5); overflow-x: auto; scrollbar-width: none; border-bottom: 1px solid var(--tab-line, var(--line)); }
    button {
      position: relative; flex: none; min-height: 2.75rem; padding: var(--s2) 0; border: 0; background: none;
      color: var(--tab-soft, var(--ink-soft)); font-weight: 600; cursor: pointer;
    }
    button:hover, [aria-selected='true'] { color: var(--tab-ink, var(--ink)); }
    [aria-selected='true']::after { content: ''; position: absolute; inset: auto 0 0; border-bottom: 3px solid var(--tab-mark, light-dark(#0d1b33, #ffc72c)); }
    button:focus-visible { outline-offset: -3px; outline-color: var(--tab-mark, var(--focus)); }
    .count { margin-left: var(--s1); font-weight: 400; font-variant-numeric: tabular-nums; }
  `,
  host: { role: 'tablist', '[attr.aria-label]': 'label()' },
})
export class Tabs {
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly group = input.required<string>();
  readonly label = input.required<string>();
  readonly tabs = input.required<readonly Tab[]>();
  readonly selected = model.required<string>();

  protected move(event: KeyboardEvent, index: number): void {
    const last = this.tabs().length - 1;
    const next = {
      ArrowRight: index === last ? 0 : index + 1,
      ArrowLeft: index === 0 ? last : index - 1,
      Home: 0,
      End: last,
    }[event.key];
    if (next === undefined) return;

    event.preventDefault();
    this.selected.set(this.tabs()[next].id);
    const button = this.element.nativeElement.querySelectorAll('button')[next];
    button.focus();
    button.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
}

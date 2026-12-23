import { AfterViewChecked, ChangeDetectionStrategy, Component, ElementRef, Injectable, inject, signal, viewChild } from '@angular/core';

export interface Question {
  readonly title: string;
  readonly text: string;
  /** Says what will happen: "Revoke key", not "OK". */
  readonly action: string;
  readonly danger?: boolean;
}

/** Asks before something that cannot be undone. */
@Injectable({ providedIn: 'root' })
export class Confirm {
  readonly question = signal<Question | null>(null);
  private answer: ((yes: boolean) => void) | null = null;

  ask(question: Question): Promise<boolean> {
    this.reply(false);
    this.question.set(question);
    return new Promise((resolve) => (this.answer = resolve));
  }

  reply(yes: boolean): void {
    this.answer?.(yes);
    this.answer = null;
    this.question.set(null);
  }
}

@Component({
  selector: 'app-confirm-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (confirm.question(); as question) {
      <dialog #dialog aria-labelledby="confirm-title" aria-describedby="confirm-text" (close)="confirm.reply(false)">
        <h2 id="confirm-title">{{ question.title }}</h2>
        <p id="confirm-text">{{ question.text }}</p>
        <div class="form__actions">
          <button type="button" class="btn" autofocus (click)="finish(false)" i18n>Cancel</button>
          <button type="button" class="btn" [class.btn--main]="!question.danger" [class.btn--danger]="question.danger" (click)="finish(true)">
            {{ question.action }}
          </button>
        </div>
      </dialog>
    }
  `,
  styles: `
    dialog {
      width: min(30rem, calc(100vw - 2rem)); padding: var(--s5); border: 1px solid var(--line-strong); border-radius: var(--r-block);
      background: var(--raised); color: var(--ink); box-shadow: var(--float);
    }
    dialog[open] { display: grid; gap: var(--s4); }
    dialog::backdrop { background: rgb(7 14 28 / 0.6); }
    p { overflow-wrap: anywhere; }
  `,
})
export class ConfirmDialog implements AfterViewChecked {
  protected readonly confirm = inject(Confirm);
  private readonly dialog = viewChild<ElementRef<HTMLDialogElement>>('dialog');

  ngAfterViewChecked(): void {
    const dialog = this.dialog()?.nativeElement;
    if (dialog && !dialog.open) dialog.showModal();
  }

  protected finish(yes: boolean): void {
    // Closing before the element goes away is what returns the focus to the button that asked.
    this.dialog()?.nativeElement.close();
    this.confirm.reply(yes);
  }
}

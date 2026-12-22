import { AfterViewInit, ChangeDetectionStrategy, Component, ElementRef, OnInit, computed, inject, input, output, signal, viewChild } from '@angular/core';
import { concat, ignoreElements } from 'rxjs';
import { AccountClient } from '../../core/api/account-client';
import { Deprecation, DeprecationReason, PackageVersionItem } from '../../core/api/models';
import { RegistryClient } from '../../core/api/registry-client';
import { Submission } from '../../core/forms/submission';
import { DEPRECATION_LABELS } from '../../shared/labels';
import { FormError } from '../../shared/form-error';
import { TextField } from '../../shared/text-field';

const REASONS: readonly DeprecationReason[] = ['legacy', 'critical-bugs', 'other'];

/** Warns people who use a version, and says what to use instead. */
@Component({
  selector: 'app-deprecation-form',
  imports: [FormError, TextField],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <form class="form box" novalidate aria-labelledby="deprecation-title" (submit)="save($event)">
      <h3 #title id="deprecation-title" tabindex="-1" i18n>Deprecate {{ version() }}</h3>
      <p class="soft" i18n>People see the warning on the package page. The version stays available.</p>
      <app-form-error [message]="form.message()" />
      <fieldset class="field">
        <legend i18n>Why</legend>
        @for (option of reasons; track option.value) {
          <label class="choice">
            <input type="radio" name="reason" [value]="option.value" [checked]="reason() === option.value" (change)="reason.set(option.value)" />
            <span>{{ option.label }}</span>
          </label>
        }
      </fieldset>
      <app-text-field inputId="alternate" label="Package to use instead" i18n-label [optional]="true" [mono]="true" [maxlength]="200"
        [(value)]="alternate" [error]="form.fields()['alternateId']" />
      <app-text-field inputId="deprecation-message" label="Message" i18n-label [optional]="reason() !== 'other'" [rows]="3" [maxlength]="1000"
        [(value)]="message" [error]="form.fields()['message']" />
      @if (versions().length > 1) {
        <label class="choice">
          <input #every type="checkbox" [checked]="all()" (change)="all.set(every.checked)" />
          <span i18n>Apply to all {{ versions().length }} versions</span>
        </label>
      }
      <div class="form__actions">
        <button type="submit" class="btn btn--main" [disabled]="form.busy()" i18n>Save deprecation</button>
        @if (hasDeprecation()) {
          <button type="button" class="btn" [disabled]="form.busy()" (click)="remove()" i18n>Remove deprecation</button>
        }
        <button type="button" class="btn btn--quiet" [disabled]="form.busy()" (click)="cancelled.emit()" i18n>Cancel</button>
      </div>
    </form>
  `,
  styles: `
    .box { max-width: 40rem; padding: var(--s5); border: 1px solid var(--line-strong); border-radius: var(--r-block); }
    h3:focus { outline: none; }
  `,
})
export class DeprecationForm implements OnInit, AfterViewInit {
  private readonly account = inject(AccountClient);
  private readonly client = inject(RegistryClient);

  readonly id = input.required<string>();
  readonly version = input.required<string>();
  readonly versions = input.required<readonly PackageVersionItem[]>();
  readonly saved = output<string>();
  readonly cancelled = output<void>();

  protected readonly reasons = REASONS.map((value) => ({ value, label: DEPRECATION_LABELS[value] }));
  protected readonly reason = signal<DeprecationReason>('legacy');
  protected readonly alternate = signal('');
  protected readonly message = signal('');
  protected readonly all = signal(false);
  protected readonly form = new Submission();
  protected readonly hasDeprecation = computed(
    () => !!this.versions().find((item) => item.version === this.version())?.deprecated,
  );
  private readonly title = viewChild.required<ElementRef<HTMLElement>>('title');

  ngOnInit(): void {
    if (!this.hasDeprecation()) return;
    this.client.version(this.id(), this.version()).subscribe({
      next: ({ deprecation }) => {
        if (!deprecation) return;
        this.reason.set(deprecation.reason);
        this.alternate.set(deprecation.alternateId ?? '');
        this.message.set(deprecation.message ?? '');
      },
      // The form still works; it only starts empty.
      error: () => undefined,
    });
  }

  ngAfterViewInit(): void {
    this.title().nativeElement.focus();
  }

  protected save(event: Event): void {
    event.preventDefault();
    const message = this.message().trim();
    const alternateId = this.alternate().trim().toLowerCase();
    const complete = this.form.accept({
      alternateId: alternateId === this.id() && $localize`Enter a different package.`,
      message:
        this.reason() === 'other' && !message && $localize`Explain why, because no other reason applies.`,
    });
    if (!complete) return;
    this.apply(
      { reason: this.reason(), message: message || null, alternateId: alternateId || null },
      this.all() ? $localize`All versions are deprecated.` : $localize`Version ${this.version()}:VERSION: is deprecated.`,
    );
  }

  protected remove(): void {
    this.apply(
      null,
      this.all()
        ? $localize`No version is deprecated any more.`
        : $localize`Version ${this.version()}:VERSION: is not deprecated any more.`,
    );
  }

  private apply(value: Deprecation | null, done: string): void {
    const versions = this.all() ? this.versions().map((item) => item.version) : [this.version()];
    const requests = versions.map((version) =>
      this.account.setDeprecation(this.id(), version, value).pipe(ignoreElements()),
    );
    this.form.send(concat(...requests), () => this.saved.emit(done));
  }
}

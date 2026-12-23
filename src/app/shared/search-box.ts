import { ChangeDetectionStrategy, Component, ElementRef, HostListener, computed, inject, input, linkedSignal, output, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { Subject, catchError, debounceTime, distinctUntilChanged, of, switchMap } from 'rxjs';
import { RegistryClient } from '../core/api/registry-client';
import { searchParams } from '../core/search/search-state';
import { Icon } from './icon';

/**
 * Search field with package ids suggested while typing (the ARIA combobox pattern).
 * Enter searches for the text; choosing a suggestion opens that package.
 */
@Component({
  selector: 'app-search-box',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <form role="search" (submit)="submit($event)" (focusout)="leave($event)">
      <label class="sr-only" [for]="inputId()" i18n>Search packages</label>
      <span class="field">
        <app-icon name="search" />
        <input
          #box
          type="search"
          name="q"
          autocomplete="off"
          autocapitalize="none"
          spellcheck="false"
          enterkeyhint="search"
          maxlength="200"
          role="combobox"
          aria-autocomplete="list"
          [id]="inputId()"
          [placeholder]="placeholder()"
          [value]="text()"
          [attr.aria-expanded]="open()"
          [attr.aria-controls]="open() ? inputId() + '-list' : null"
          [attr.aria-activedescendant]="active() >= 0 ? inputId() + '-' + active() : null"
          (input)="type(box.value)"
          (keydown)="key($event)"
        />
        @if (!text()) {
          <kbd class="slash" aria-hidden="true">/</kbd>
        }
      </span>
      <button type="submit" class="btn btn--main" i18n>Search</button>
      @if (open()) {
        <ul role="listbox" [id]="inputId() + '-list'" aria-label="Packages" i18n-aria-label>
          @for (suggestion of suggestions(); track suggestion; let i = $index) {
            <li
              role="option"
              [id]="inputId() + '-' + i"
              [attr.aria-selected]="i === active()"
              (mousedown)="$event.preventDefault()"
              (click)="choose(suggestion)"
            >{{ suggestion }}</li>
          }
        </ul>
      }
      <span class="sr-only" role="status">
        @if (open()) {
          <ng-container i18n>{suggestions().length, plural, =1 {1 suggestion} other {{{ suggestions().length }} suggestions}}. Use the arrow keys to choose.</ng-container>
        }
      </span>
    </form>
  `,
  styleUrl: './search-box.scss',
})
export class SearchBox {
  private readonly client = inject(RegistryClient);
  private readonly router = inject(Router);

  readonly inputId = input.required<string>();
  /** The text of the current search. */
  readonly value = input('');
  readonly placeholder = input($localize`Name or keyword`);
  readonly typed = output<string>();
  /** Emitted instead of opening a fresh search, so that the results page can keep its filters. */
  readonly searched = output<string>();
  readonly keepsFilters = input(false);

  protected readonly text = linkedSignal(() => this.value());
  protected readonly suggestions = signal<readonly string[]>([]);
  protected readonly active = signal(-1);
  private readonly dismissed = signal(true);
  protected readonly open = computed(() => !this.dismissed() && this.suggestions().length > 0);

  private readonly box = viewChild.required<ElementRef<HTMLInputElement>>('box');
  private readonly requests = new Subject<string>();

  constructor() {
    this.requests
      .pipe(
        debounceTime(180),
        distinctUntilChanged(),
        // Suggestions are a convenience: when they fail, searching still works and reports the problem.
        switchMap((text) =>
          text ? this.client.autocomplete(text).pipe(catchError(() => of([]))) : of([]),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((ids) => {
        this.suggestions.set(ids);
        this.active.set(-1);
      });
  }

  focus(): void {
    this.box().nativeElement.focus();
  }

  @HostListener('document:keydown', ['$event'])
  protected slashShortcut(event: KeyboardEvent): void {
    if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target as HTMLElement | null;
    if (target && (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable)) return;
    event.preventDefault();
    this.focus();
  }

  protected type(text: string): void {
    this.text.set(text);
    this.typed.emit(text);
    this.dismissed.set(false);
    // "tag:json" and several words are searches, not the beginning of an id.
    const start = text.trim();
    this.requests.next(/^[\w.-]+$/.test(start) ? start : '');
  }

  protected key(event: KeyboardEvent): void {
    if (event.key === 'Escape' && this.open()) {
      event.preventDefault();
      this.dismissed.set(true);
      this.active.set(-1);
      return;
    }
    const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
    if (!step || !this.suggestions().length) return;
    event.preventDefault();
    this.dismissed.set(false);
    const count = this.suggestions().length + 1;
    // One extra position, -1, stands for the text itself.
    this.active.update((index) => ((index + 1 + step + count) % count) - 1);
  }

  protected submit(event: Event): void {
    event.preventDefault();
    const suggestion = this.open() ? this.suggestions()[this.active()] : undefined;
    if (suggestion) return this.choose(suggestion);

    this.dismissed.set(true);
    this.requests.next('');
    const q = this.text().trim();
    if (this.keepsFilters()) this.searched.emit(q);
    else void this.router.navigate(['/packages'], { queryParams: searchParams({ q }) });
  }

  protected choose(id: string): void {
    this.dismissed.set(true);
    this.requests.next('');
    void this.router.navigate(['/packages', id]);
  }

  protected leave(event: FocusEvent): void {
    if (!(event.currentTarget as Element).contains(event.relatedTarget as Node | null)) {
      this.dismissed.set(true);
    }
  }
}

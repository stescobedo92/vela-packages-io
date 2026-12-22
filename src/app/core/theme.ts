import { DOCUMENT, Injectable, computed, inject, signal } from '@angular/core';

export type Scheme = 'light' | 'dark';

const KEY = 'vela-packages-theme';

/**
 * Light or dark. The system decides until somebody chooses the opposite; choosing the system's own scheme again
 * goes back to following it. `theme.js` applies a stored choice before the first paint.
 */
@Injectable({ providedIn: 'root' })
export class Theme {
  private readonly root = inject(DOCUMENT).documentElement;
  private readonly systemDark = matchMedia('(prefers-color-scheme: dark)');
  private readonly system = signal<Scheme>(this.systemDark.matches ? 'dark' : 'light');
  private readonly choice = signal<Scheme | null>(read());

  readonly scheme = computed(() => this.choice() ?? this.system());

  constructor() {
    this.systemDark.addEventListener('change', (event) => this.system.set(event.matches ? 'dark' : 'light'));
    addEventListener('storage', (event) => {
      if (event.key === KEY || event.key === null) this.apply(read());
    });
  }

  toggle(): void {
    const next: Scheme = this.scheme() === 'dark' ? 'light' : 'dark';
    const choice = next === this.system() ? null : next;
    try {
      if (choice) localStorage.setItem(KEY, choice);
      else localStorage.removeItem(KEY);
    } catch {
      // Without storage the choice lasts until the page is closed.
    }
    this.apply(choice);
  }

  private apply(choice: Scheme | null): void {
    this.choice.set(choice);
    if (choice) this.root.dataset['theme'] = choice;
    else delete this.root.dataset['theme'];
  }
}

function read(): Scheme | null {
  try {
    const stored = localStorage.getItem(KEY);
    return stored === 'light' || stored === 'dark' ? stored : null;
  } catch {
    return null;
  }
}

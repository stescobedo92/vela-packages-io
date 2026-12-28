import { signal } from '@angular/core';
import { Observable, tap } from 'rxjs';
import { ApiError } from '../api/api-error';

/**
 * The password that the registry asks for again when some minutes have passed since the sign-in. Nobody has to write it
 * before that, so the field appears only after the registry answered `password_required`.
 */
export class PasswordAgain {
  /** What the registry answers only after it accepted the password, or when a password is of no more use. */
  private static readonly settled: ReadonlySet<string> = new Set(['invalid_code', 'not_found', 'conflict', 'unauthenticated']);

  readonly asked = signal(false);
  readonly value = signal('');

  /** Says that the password is missing, once the registry asked for it. */
  problem(): string | false {
    return this.asked() && !this.value() && $localize`Enter your password.`;
  }

  /** What to send: nothing while the registry has not asked. */
  sent(): string | undefined {
    return this.asked() ? this.value() : undefined;
  }

  /** Sees whether the registry asks, and forgets the password once it is accepted. */
  watch<T>(request: Observable<T>): Observable<T> {
    return request.pipe(
      tap({
        error: (cause: unknown) => {
          const { code } = ApiError.from(cause);
          if (code === 'password_required') this.asked.set(true);
          else if (PasswordAgain.settled.has(code)) this.reset();
        },
        complete: () => this.reset(),
      }),
    );
  }

  reset(): void {
    this.asked.set(false);
    this.value.set('');
  }
}

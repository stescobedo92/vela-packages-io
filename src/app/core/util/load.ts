import { Signal, computed, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { Observable, catchError, map, of, startWith, switchMap } from 'rxjs';
import { ApiError } from '../api/api-error';

export type LoadStatus = 'idle' | 'loading' | 'ready' | 'missing' | 'error';

interface LoadState<P, T> {
  readonly params: P | undefined;
  readonly status: LoadStatus;
  readonly value?: T;
  readonly error?: ApiError;
}

export interface Loaded<T> {
  readonly status: Signal<LoadStatus>;
  /** The latest answer; while another request runs it is kept only with `keepPrevious`. */
  readonly value: Signal<T | undefined>;
  readonly error: Signal<ApiError | undefined>;
  reload(): void;
}

/**
 * Requests data every time its parameters change, dropping answers that arrive late.
 * Nothing is requested while `params` returns undefined. Call it from an injection context.
 */
export function load<P, T>(
  params: () => P | undefined,
  request: (params: P) => Observable<T>,
  options: { readonly keepPrevious?: boolean } = {},
): Loaded<T> {
  const attempt = signal(0);
  const input = computed(() => ({ params: params(), attempt: attempt() }));
  let last: T | undefined;

  const states = toObservable(input).pipe(
    switchMap(({ params: value }): Observable<LoadState<P, T>> => {
      if (value === undefined) return of({ params: value, status: 'idle' });
      return request(value).pipe(
        map((answer): LoadState<P, T> => {
          last = options.keepPrevious ? answer : undefined;
          return { params: value, status: 'ready', value: answer };
        }),
        catchError((cause: unknown) => {
          const error = ApiError.from(cause);
          last = undefined;
          return of<LoadState<P, T>>({
            params: value,
            status: error.status === 404 ? 'missing' : 'error',
            error,
          });
        }),
        startWith<LoadState<P, T>>({ params: value, status: 'loading', value: last }),
      );
    }),
  );

  const state = toSignal(states, {
    initialValue: { params: undefined, status: 'loading' } as LoadState<P, T>,
  });

  return {
    status: computed(() => state().status),
    value: computed(() => state().value),
    error: computed(() => state().error),
    reload: () => attempt.update((n) => n + 1),
  };
}

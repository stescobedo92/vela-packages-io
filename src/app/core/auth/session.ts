import { HttpClient } from '@angular/common/http';
import { Injectable, Injector, computed, inject, signal } from '@angular/core';
import { Observable, catchError, map, of, shareReplay, tap, throwError } from 'rxjs';
import { ApiError } from '../api/api-error';
import { API } from '../api/http-registry-client';
import { Me } from '../api/models';
import { APP_CONFIG } from '../config/app-config';

export interface Registration {
  readonly handle: string;
  readonly email: string;
  readonly password: string;
}

export interface Credentials {
  readonly login: string;
  readonly password: string;
  readonly code?: string;
}

const HINT = 'vela-packages-signed-in';

/** The signed-in user. The session itself is an HttpOnly cookie that this code can never read. */
@Injectable({ providedIn: 'root' })
export class Session {
  private readonly injector = inject(Injector);
  private readonly enabled = inject(APP_CONFIG).feed === 'server';
  private pending: Observable<Me | null> | null = null;

  private readonly current = signal<Me | null>(null);
  readonly user = this.current.asReadonly();
  readonly signedIn = computed(() => this.current() !== null);
  /** False until the first answer of the server, so the header does not flash "Sign in". */
  readonly known = signal(!this.enabled);
  readonly expired = signal(false);

  // The interceptor needs this service, so HttpClient cannot be a constructor dependency.
  private get http(): HttpClient {
    return this.injector.get(HttpClient);
  }

  /**
   * For the header of public pages: asks the server only if somebody signed in with this browser before. Without
   * this, every anonymous visit would begin with a request that fails.
   */
  resume(): Observable<Me | null> {
    if (hinted()) return this.ensure();
    this.known.set(true);
    return of(null);
  }

  /** Asks the server who is signed in, once. */
  ensure(): Observable<Me | null> {
    if (!this.enabled) return of(null);
    this.pending ??= this.http.get<Me>(`${API}/auth/me`).pipe(
      catchError((error: ApiError) => {
        if (error.status === 401) return of(null);
        this.pending = null;
        return throwError(() => error);
      }),
      tap({ next: (me) => this.set(me), error: () => this.known.set(true) }),
      shareReplay(1),
    );
    return this.pending.pipe(map(() => this.current()));
  }

  login(credentials: Credentials): Observable<Me> {
    return this.http
      .post<Me>(`${API}/auth/login`, credentials)
      .pipe(tap((me) => this.set(me)));
  }

  register(registration: Registration): Observable<Me> {
    return this.http
      .post<Me>(`${API}/auth/register`, registration)
      .pipe(tap((me) => this.set(me)));
  }

  logout(): Observable<void> {
    return this.http
      .post<void>(`${API}/auth/logout`, null)
      .pipe(tap(() => this.set(null)));
  }

  /** Records a change of the signed-in user made in the account pages. */
  patch(change: Partial<Me>): void {
    this.current.update((me) => (me ? { ...me, ...change } : me));
  }

  expire(): void {
    if (this.current()) this.expired.set(true);
    this.set(null);
  }

  private set(me: Me | null): void {
    this.current.set(me);
    this.known.set(true);
    if (me) this.expired.set(false);
    this.pending = of(me);
    hint(me !== null);
  }
}

function hinted(): boolean {
  try {
    return localStorage.getItem(HINT) !== null;
  } catch {
    return true;
  }
}

function hint(signedIn: boolean): void {
  try {
    if (signedIn) localStorage.setItem(HINT, '1');
    else localStorage.removeItem(HINT);
  } catch {
    // Without storage every visit asks the server.
  }
}

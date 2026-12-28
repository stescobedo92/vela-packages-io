import { HttpClient, HttpEvent } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { apiPath } from './http-registry-client';
import {
  AccountSession,
  ApiKey,
  CreatedApiKey,
  Deprecation,
  Invitation,
  Me,
  NewApiKey,
  PackageOwner,
  PackageReport,
  PackageSummary,
  Page,
  PendingInvitation,
  PushResult,
  ReportReason,
  ReservedPrefix,
  TwoFactorSetup,
} from './models';

/** What signed-in people do: their account, their packages and, for administrators, the registry's rules. */
@Injectable({ providedIn: 'root' })
export class AccountClient {
  private readonly http = inject(HttpClient);

  updateProfile(profile: Pick<Me, 'displayName' | 'bio' | 'website'>): Observable<unknown> {
    return this.http.put(apiPath('account', 'profile'), profile);
  }

  changePassword(
    currentPassword: string,
    newPassword: string,
    revokeApiKeys: boolean,
  ): Observable<unknown> {
    return this.http.put(apiPath('account', 'password'), {
      currentPassword,
      newPassword,
      revokeApiKeys,
    });
  }

  startTwoFactor(): Observable<TwoFactorSetup> {
    return this.http.post<TwoFactorSetup>(apiPath('account', 'two-factor', 'setup'), null);
  }

  /** The registry answers `password_required` when the person signed in some minutes ago. */
  enableTwoFactor(
    code: string,
    password?: string,
  ): Observable<{ recoveryCodes: readonly string[] }> {
    return this.http.post<{ recoveryCodes: string[] }>(
      apiPath('account', 'two-factor', 'enable'),
      { code, password },
    );
  }

  disableTwoFactor(password: string, code: string): Observable<unknown> {
    return this.http.post(apiPath('account', 'two-factor', 'disable'), { password, code });
  }

  sessions(): Observable<readonly AccountSession[]> {
    return this.http.get<AccountSession[]>(apiPath('account', 'sessions'));
  }

  /** The registry answers `password_required` when the person signed in some minutes ago. */
  endSession(id: string, password?: string): Observable<unknown> {
    return this.http.post(apiPath('account', 'sessions', id, 'end'), { password });
  }

  packages(): Observable<Page<PackageSummary>> {
    return this.http.get<Page<PackageSummary>>(apiPath('account', 'packages'));
  }

  apiKeys(): Observable<readonly ApiKey[]> {
    return this.http.get<ApiKey[]>(apiPath('account', 'api-keys'));
  }

  createApiKey(key: NewApiKey): Observable<CreatedApiKey> {
    return this.http.post<CreatedApiKey>(apiPath('account', 'api-keys'), key);
  }

  revokeApiKey(id: string): Observable<unknown> {
    return this.http.delete(apiPath('account', 'api-keys', id));
  }

  invitations(): Observable<readonly Invitation[]> {
    return this.http.get<Invitation[]>(apiPath('account', 'invitations'));
  }

  answerInvitation(packageId: string, answer: 'accept' | 'decline'): Observable<unknown> {
    return this.http.post(apiPath('account', 'invitations', packageId, answer), null);
  }

  /** Uploads an archive, reporting progress. */
  push(file: File): Observable<HttpEvent<PushResult>> {
    const body = new FormData();
    body.append('package', file, file.name);
    return this.http.put<PushResult>('/api/v2/package', body, {
      observe: 'events',
      reportProgress: true,
    });
  }

  setListed(id: string, version: string, listed: boolean): Observable<unknown> {
    return this.http.put(apiPath('packages', id, version, 'listing'), { listed });
  }

  setDeprecation(id: string, version: string, value: Deprecation | null): Observable<unknown> {
    // `null` is a valid JSON document here, but HttpClient would send it as an empty body.
    return this.http.put(apiPath('packages', id, version, 'deprecation'), JSON.stringify(value), {
      headers: { 'Content-Type': 'application/json' },
    });
  }

  owners(id: string): Observable<readonly PackageOwner[]> {
    return this.http.get<PackageOwner[]>(apiPath('packages', id, 'owners'));
  }

  inviteOwner(id: string, handle: string): Observable<unknown> {
    return this.http.post(apiPath('packages', id, 'owners'), { handle });
  }

  pendingInvitations(id: string): Observable<readonly PendingInvitation[]> {
    return this.http.get<PendingInvitation[]>(apiPath('packages', id, 'invitations'));
  }

  /** Removes an owner, or withdraws the invitation of somebody who has not accepted it. */
  removeOwner(id: string, handle: string): Observable<unknown> {
    return this.http.delete(apiPath('packages', id, 'owners', handle));
  }

  report(id: string, reason: ReportReason, message: string): Observable<unknown> {
    return this.http.post(apiPath('packages', id, 'report'), { reason, message });
  }

  prefixes(): Observable<readonly ReservedPrefix[]> {
    return this.http.get<ReservedPrefix[]>(apiPath('admin', 'prefixes'));
  }

  reservePrefix(value: ReservedPrefix): Observable<unknown> {
    return this.http.post(apiPath('admin', 'prefixes'), value);
  }

  releasePrefix(prefix: string): Observable<unknown> {
    return this.http.delete(apiPath('admin', 'prefixes', prefix));
  }

  reports(skip: number, take: number): Observable<Page<PackageReport>> {
    return this.http.get<Page<PackageReport>>(apiPath('admin', 'reports'), {
      params: { skip, take },
    });
  }
}

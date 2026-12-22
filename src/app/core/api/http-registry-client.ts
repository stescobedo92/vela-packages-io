import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import {
  DownloadHistory,
  GalleryStats,
  OwnerProfile,
  Page,
  PackageDetail,
  PackageQuery,
  PackageSummary,
  PackageVersion,
  Site,
} from './models';
import { RegistryClient } from './registry-client';

export const API = '/api/v1';

/** Builds an API path from segments that may contain any character (`+` in versions, for example). */
export function apiPath(...segments: readonly string[]): string {
  return `${API}/${segments.map(encodeURIComponent).join('/')}`;
}

/** Reads packages from the registry server that serves this site. */
@Injectable()
export class HttpRegistryClient extends RegistryClient {
  private readonly http = inject(HttpClient);

  override site(): Observable<Site> {
    return this.http.get<Site>(apiPath('site'));
  }

  override stats(): Observable<GalleryStats> {
    return this.http.get<GalleryStats>(apiPath('stats'));
  }

  override search(query: PackageQuery): Observable<Page<PackageSummary>> {
    let params = new HttpParams();
    if (query.q) params = params.set('q', query.q);
    if (query.kind) params = params.set('kind', query.kind);
    if (query.target) params = params.set('target', query.target);
    if (query.prerelease) params = params.set('prerelease', true);
    if (query.sort) params = params.set('sort', query.sort);
    params = params.set('skip', query.skip ?? 0).set('take', query.take ?? 20);
    return this.http.get<Page<PackageSummary>>(apiPath('packages'), { params });
  }

  override autocomplete(text: string): Observable<readonly string[]> {
    return this.http
      .get<string[]>(apiPath('packages', 'autocomplete'), { params: { q: text } })
      .pipe(map((ids) => ids.slice(0, 10)));
  }

  override package(id: string): Observable<PackageDetail> {
    return this.http.get<PackageDetail>(apiPath('packages', id));
  }

  override version(id: string, version: string): Observable<PackageVersion> {
    return this.http.get<PackageVersion>(apiPath('packages', id, version));
  }

  override dependents(id: string, skip: number, take: number): Observable<Page<PackageSummary>> {
    return this.http.get<Page<PackageSummary>>(apiPath('packages', id, 'dependents'), {
      params: { skip, take },
    });
  }

  override downloads(id: string, days: number): Observable<DownloadHistory> {
    return this.http.get<DownloadHistory>(apiPath('packages', id, 'downloads'), {
      params: { days },
    });
  }

  override owner(handle: string): Observable<OwnerProfile> {
    return this.http.get<OwnerProfile>(apiPath('owners', handle));
  }

  override iconUrl(id: string, version: string): string {
    return apiPath('packages', id, version, 'icon');
  }
}

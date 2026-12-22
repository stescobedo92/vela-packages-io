import { Observable } from 'rxjs';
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

/** Everything the public pages read. Every method fails with an `ApiError`. */
export abstract class RegistryClient {
  abstract site(): Observable<Site>;
  abstract stats(): Observable<GalleryStats>;
  abstract search(query: PackageQuery): Observable<Page<PackageSummary>>;
  abstract autocomplete(text: string): Observable<readonly string[]>;
  abstract package(id: string): Observable<PackageDetail>;
  abstract version(id: string, version: string): Observable<PackageVersion>;
  abstract dependents(id: string, skip: number, take: number): Observable<Page<PackageSummary>>;
  abstract downloads(id: string, days: number): Observable<DownloadHistory>;
  abstract owner(handle: string): Observable<OwnerProfile>;

  /** Address of a version's icon. Only meaningful when the version says it has one. */
  abstract iconUrl(id: string, version: string): string | null;
}

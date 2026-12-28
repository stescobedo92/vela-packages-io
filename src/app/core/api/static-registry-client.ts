import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map, shareReplay, throwError } from 'rxjs';
import { isBundled } from '../bundled';
import { APP_CONFIG } from '../config/app-config';
import { isPackageId } from '../util/names';
import { isPrerelease, sortVersions } from '../util/semver';
import { ApiError } from './api-error';
import {
  DownloadHistory,
  GalleryStats,
  OwnerProfile,
  Page,
  PackageDetail,
  PackageKind,
  PackageQuery,
  PackageSummary,
  PackageVersion,
  Site,
} from './models';
import { RegistryClient } from './registry-client';

interface FeedManifest {
  readonly title?: string;
  readonly summary?: string;
  readonly description?: string;
  readonly authors?: readonly string[];
  readonly license?: string;
  readonly packageType?: string;
  readonly targets?: readonly string[];
  readonly tags?: readonly string[];
  readonly projectUrl?: string;
  readonly repositoryUrl?: string;
  readonly releaseNotes?: string;
  readonly readme?: string;
  readonly publishedAt?: string;
  readonly dependencies?: Readonly<Record<string, string>>;
}

interface FeedVersion {
  readonly version: string;
  readonly listed?: boolean;
  readonly downloadUrl?: string | null;
  readonly size?: number;
  readonly sha256?: string;
  readonly manifest?: FeedManifest;
}

interface FeedPackage {
  readonly id: string;
  readonly listed?: boolean;
  readonly versions: readonly FeedVersion[];
}

/** The newest version of each package, without its texts. Another file for each package has the rest. */
interface Feed {
  /** The signing key that `vela package trust` accepts; null when the feed is not signed. */
  readonly rootFingerprint?: string | null;
  readonly data: readonly FeedPackage[];
}

const KINDS: readonly PackageKind[] = ['application', 'library', 'source-library'];

/**
 * Read-only gallery over the JSON file that GitHub Pages serves. Searching happens in the browser, and what the
 * file does not know (downloads, owners, dates) is reported as unknown instead of being made up.
 */
@Injectable()
export class StaticRegistryClient extends RegistryClient {
  private readonly http = inject(HttpClient);
  private readonly feedUrl = new URL(inject(APP_CONFIG).staticFeedUrl, document.baseURI).href;

  private readonly feed = this.http
    .get<Feed>(this.feedUrl)
    .pipe(shareReplay({ bufferSize: 1, refCount: true }));

  private readonly summaries = this.feed.pipe(
    map((feed) => feed.data.map((item) => this.toDetail(item))),
    shareReplay({ bufferSize: 1, refCount: true }),
  );

  /** A page asks for a package and for one of its versions at the same time: both answers are in one file. */
  private readonly packages = new Map<string, Observable<FeedPackage>>();

  override site(): Observable<Site> {
    return this.feed.pipe(
      map((feed) => ({
        name: 'Vela Packages',
        publicUrl: document.baseURI,
        // The feed that the CLI reads lies one folder above the one of the gallery.
        sourceUrl: new URL('../index.json', this.feedUrl).href,
        tufRootFingerprint: feed.rootFingerprint ?? null,
        registration: 'closed' as const,
        maxPackageBytes: 0,
      })),
    );
  }

  override stats(): Observable<GalleryStats> {
    return unsupported();
  }

  override downloads(): Observable<DownloadHistory> {
    return unsupported();
  }

  override owner(): Observable<OwnerProfile> {
    return unsupported();
  }

  override search(query: PackageQuery): Observable<Page<PackageSummary>> {
    return this.summaries.pipe(
      map((packages) => {
        const matches = packages
          .filter(
            (item) =>
              item.listed &&
              (query.prerelease || !item.prerelease) &&
              (!query.kind || item.kind === query.kind) &&
              (!query.target || !item.targets.length || item.targets.includes(query.target)) &&
              matchesText(item, query.q ?? ''),
          )
          .sort((a, b) =>
            query.sort === 'updated' || query.sort === 'created'
              ? (b.updatedAt ?? '').localeCompare(a.updatedAt ?? '') || byUse(a, b)
              : byUse(a, b),
          );
        const skip = query.skip ?? 0;
        return { total: matches.length, items: matches.slice(skip, skip + (query.take ?? 20)) };
      }),
    );
  }

  override autocomplete(text: string): Observable<readonly string[]> {
    const needle = text.trim().toLowerCase();
    return this.search({ prerelease: true, take: Number.MAX_SAFE_INTEGER }).pipe(
      map(({ items }) =>
        items
          .map((item) => item.id)
          .filter((id) => id.includes(needle))
          .slice(0, 10),
      ),
    );
  }

  override package(id: string): Observable<PackageDetail> {
    return this.details(id).pipe(map((item) => this.toDetail(item)));
  }

  override version(id: string, version: string): Observable<PackageVersion> {
    return this.details(id).pipe(
      map((item) => {
        const match = item.versions.find((candidate) => candidate.version === version);
        if (!match) throw notFound();
        return this.toVersion(item, match);
      }),
    );
  }

  override dependents(id: string, skip: number, take: number): Observable<Page<PackageSummary>> {
    const key = id.toLowerCase();
    return this.summaries.pipe(
      map((packages) => {
        const items = packages.filter(
          (item) => item.listed && item.latest.dependencies.some((d) => d.id.toLowerCase() === key),
        );
        return { total: items.length, items: items.slice(skip, skip + take) };
      }),
    );
  }

  override iconUrl(): null {
    return null;
  }

  private details(id: string): Observable<FeedPackage> {
    const key = id.toLowerCase();
    if (!isPackageId(key)) return throwError(notFound);
    let details = this.packages.get(key);
    if (!details) {
      details = this.http
        .get<FeedPackage>(new URL(`packages/${key}.json`, this.feedUrl).href)
        .pipe(shareReplay({ bufferSize: 1, refCount: true }));
      this.packages.set(key, details);
    }
    return details;
  }

  private toDetail(item: FeedPackage): PackageDetail {
    const versions = sortVersions(item.versions);
    const listed = versions.filter((v) => v.listed !== false);
    const candidates = listed.length ? listed : versions;
    const latest = this.toVersion(
      item,
      candidates.find((v) => !isPrerelease(v.version)) ?? candidates[0],
    );
    return {
      ...latest,
      totalDownloads: null,
      verified: false,
      deprecated: false,
      createdAt: null,
      updatedAt: latest.publishedAt,
      listed: item.listed !== false && listed.length > 0,
      versions: versions.map((v) => ({
        version: v.version,
        publishedAt: v.manifest?.publishedAt ?? null,
        downloads: null,
        prerelease: isPrerelease(v.version),
        listed: v.listed !== false,
        deprecated: false,
        size: v.size ?? null,
      })),
      latest,
    };
  }

  private toVersion(item: FeedPackage, version: FeedVersion): PackageVersion {
    const manifest = version.manifest ?? {};
    return {
      id: item.id.toLowerCase(),
      version: version.version,
      title: manifest.title ?? null,
      summary: manifest.summary ?? manifest.description ?? null,
      description: manifest.description ?? null,
      authors: manifest.authors ?? [],
      owners: [],
      tags: manifest.tags ?? [],
      license: manifest.license || null,
      kind: KINDS.find((kind) => kind === manifest.packageType) ?? 'library',
      targets: manifest.targets ?? [],
      projectUrl: manifest.projectUrl ?? null,
      repositoryUrl: manifest.repositoryUrl ?? null,
      releaseNotes: manifest.releaseNotes ?? null,
      readme: manifest.readme ?? null,
      dependencies: Object.entries(manifest.dependencies ?? {}).map(([id, range]) => ({
        id,
        range,
      })),
      publishedAt: manifest.publishedAt ?? null,
      publishedBy: null,
      downloads: null,
      size: version.size ?? null,
      sha256: version.sha256 ?? null,
      listed: version.listed !== false,
      prerelease: isPrerelease(version.version),
      hasIcon: false,
      deprecation: null,
      // The feed writes these addresses relative to the directory of `v3/index.json`.
      downloadUrl: version.downloadUrl
        ? new URL(version.downloadUrl, new URL('../', this.feedUrl)).href
        : null,
    };
  }
}

/** What a project can install comes before the reference of what the compiler already contains. */
function byUse(a: PackageDetail, b: PackageDetail): number {
  return Number(isBundled(a.id)) - Number(isBundled(b.id)) || a.id.localeCompare(b.id);
}

function matchesText(item: PackageDetail, q: string): boolean {
  return q
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((term) => {
      const [, field, value] = /^(id|tag|owner|author):(.+)$/.exec(term) ?? [];
      switch (field) {
        case 'id':
          return item.id.includes(value);
        case 'tag':
          return item.tags.some((tag) => tag.toLowerCase() === value);
        case 'author':
          return item.authors.some((author) => author.toLowerCase().includes(value));
        case 'owner':
          return false;
        default:
          return [item.id, item.title, item.summary, ...item.tags, ...item.authors].some((text) =>
            text?.toLowerCase().includes(term),
          );
      }
    });
}

const notFound = () => new ApiError(404, 'not_found');

function unsupported(): Observable<never> {
  return throwError(() => new ApiError(0, 'unsupported'));
}

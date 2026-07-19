import { Injectable, computed, signal } from '@angular/core';
import {
  GalleryStats,
  PackageOwner,
  PackageSearchFilters,
  PackageSort,
  PackageType,
  TargetPlatform,
  VelaPackage,
} from '../models/package.model';
import { GALLERY_STATS, OWNERS, PACKAGES } from '../data/mock-packages';

const defaultFilters = (): PackageSearchFilters => ({
  query: '',
  packageType: 'all',
  targets: [],
  includePrerelease: false,
  sort: 'relevance',
});

@Injectable({ providedIn: 'root' })
export class PackageService {
  private readonly packages = signal<VelaPackage[]>(PACKAGES);
  private readonly owners = signal<PackageOwner[]>(OWNERS);
  private readonly stats = signal<GalleryStats>(GALLERY_STATS);

  readonly filters = signal<PackageSearchFilters>(defaultFilters());

  readonly trending = computed(() =>
    [...this.packages()]
      .filter((p) => p.listed)
      .sort((a, b) => b.totalDownloads - a.totalDownloads)
      .slice(0, 6),
  );

  readonly recentlyUpdated = computed(() =>
    [...this.packages()]
      .filter((p) => p.listed)
      .sort((a, b) => +new Date(b.updatedAt) - +new Date(a.updatedAt))
      .slice(0, 6),
  );

  readonly searchResults = computed(() => this.search(this.filters()));

  getStats(): GalleryStats {
    return this.stats();
  }

  getOwners(): PackageOwner[] {
    return this.owners();
  }

  getOwner(idOrHandle: string): PackageOwner | undefined {
    const key = idOrHandle.toLowerCase();
    return this.owners().find((o) => o.id === key || o.handle === key);
  }

  getPackage(id: string): VelaPackage | undefined {
    return this.packages().find((p) => p.id.toLowerCase() === id.toLowerCase());
  }

  getPackagesByOwner(ownerId: string): VelaPackage[] {
    return this.packages().filter((p) => p.owners.includes(ownerId));
  }

  setQuery(query: string): void {
    this.filters.update((f) => ({ ...f, query }));
  }

  patchFilters(partial: Partial<PackageSearchFilters>): void {
    this.filters.update((f) => ({ ...f, ...partial }));
  }

  resetFilters(): void {
    this.filters.set(defaultFilters());
  }

  search(filters: PackageSearchFilters): VelaPackage[] {
    const q = filters.query.trim().toLowerCase();
    let results = this.packages().filter((p) => p.listed);

    if (q) {
      results = results.filter((p) => {
        const haystack = [
          p.id,
          p.title,
          p.description,
          p.summary,
          ...p.tags,
          ...p.authors,
        ]
          .join(' ')
          .toLowerCase();

        if (q.startsWith('tag:')) {
          const tag = q.slice(4).trim();
          return p.tags.some((t) => t.toLowerCase().includes(tag));
        }
        if (q.startsWith('author:')) {
          const author = q.slice(7).trim();
          return p.authors.some((a) => a.toLowerCase().includes(author));
        }
        if (q.startsWith('id:')) {
          return p.id.toLowerCase().includes(q.slice(3).trim());
        }
        return haystack.includes(q);
      });
    }

    if (filters.packageType !== 'all') {
      results = results.filter((p) => p.packageType === filters.packageType);
    }

    if (filters.targets.length) {
      results = results.filter((p) =>
        filters.targets.every((t) => p.targets.includes(t)),
      );
    }

    if (!filters.includePrerelease) {
      results = results.filter((p) => p.versions.some((v) => !v.prerelease && v.listed));
    }

    return this.sortPackages(results, filters.sort, q);
  }

  latestVersion(pkg: VelaPackage, includePrerelease = false): string {
    const versions = pkg.versions.filter((v) => v.listed && (includePrerelease || !v.prerelease));
    return versions[0]?.version ?? pkg.versions[0]?.version ?? '0.0.0';
  }

  private sortPackages(packages: VelaPackage[], sort: PackageSort, query: string): VelaPackage[] {
    const copy = [...packages];
    switch (sort) {
      case 'downloads':
        return copy.sort((a, b) => b.totalDownloads - a.totalDownloads);
      case 'updated':
        return copy.sort((a, b) => +new Date(b.updatedAt) - +new Date(a.updatedAt));
      case 'relevance':
      default:
        if (!query) {
          return copy.sort((a, b) => b.totalDownloads - a.totalDownloads);
        }
        return copy.sort((a, b) => {
          const score = (p: VelaPackage) => {
            let s = 0;
            if (p.id.toLowerCase() === query) s += 100;
            if (p.id.toLowerCase().includes(query)) s += 40;
            if (p.title.toLowerCase().includes(query)) s += 20;
            if (p.tags.some((t) => t.toLowerCase().includes(query))) s += 10;
            return s + Math.log10(p.totalDownloads + 1);
          };
          return score(b) - score(a);
        });
    }
  }
}

export const PACKAGE_TYPES: { value: PackageType | 'all'; label: string }[] = [
  { value: 'all', label: 'All types' },
  { value: 'library', label: 'Library' },
  { value: 'tool', label: 'Vela tool' },
  { value: 'adapter', label: 'Adapter' },
  { value: 'template', label: 'Template' },
  { value: 'symbol', label: 'Symbols' },
];

export const TARGET_OPTIONS: { value: TargetPlatform; label: string }[] = [
  { value: 'native-aot', label: 'Native AOT' },
  { value: 'windows', label: 'Windows' },
  { value: 'linux', label: 'Linux' },
  { value: 'macos', label: 'macOS' },
  { value: 'wasm', label: 'Wasm' },
];

import { Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import {
  PACKAGE_TYPES,
  PackageService,
  TARGET_OPTIONS,
} from '../../core/services/package.service';
import { PackageSort, PackageType, TargetPlatform } from '../../core/models/package.model';
import { PackageCard } from '../../shared/components/package-card/package-card';
import { CompactNumberPipe } from '../../shared/pipes/format-number.pipe';

@Component({
  selector: 'app-packages',
  imports: [FormsModule, PackageCard, CompactNumberPipe],
  templateUrl: './packages.html',
  styleUrl: './packages.scss',
})
export class Packages implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly packageService = inject(PackageService);

  protected readonly packageTypes = PACKAGE_TYPES;
  protected readonly targetOptions = TARGET_OPTIONS;
  protected readonly results = this.packageService.searchResults;
  protected readonly filters = this.packageService.filters;
  protected filtersOpen = false;

  ngOnInit(): void {
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      this.applyParams(params.get('q'), params.get('type'), params.get('sort'), params.get('prerelease'), params.get('targets'));
    });
  }

  onQuery(value: string): void {
    this.packageService.patchFilters({ query: value });
    this.syncUrl({ q: value.trim() || null });
  }

  onType(value: string): void {
    const packageType = (value || 'all') as PackageType | 'all';
    this.packageService.patchFilters({ packageType });
    this.syncUrl({ type: packageType === 'all' ? null : packageType });
  }

  onSort(value: string): void {
    const sort = (value || 'relevance') as PackageSort;
    this.packageService.patchFilters({ sort });
    this.syncUrl({ sort: sort === 'relevance' ? null : sort });
  }

  onPrerelease(checked: boolean): void {
    this.packageService.patchFilters({ includePrerelease: checked });
    this.syncUrl({ prerelease: checked ? '1' : null });
  }

  toggleTarget(target: TargetPlatform, checked: boolean): void {
    const current = new Set(this.filters().targets);
    if (checked) current.add(target);
    else current.delete(target);
    const targets = [...current] as TargetPlatform[];
    this.packageService.patchFilters({ targets });
    this.syncUrl({ targets: targets.length ? targets.join(',') : null });
  }

  clearFilters(): void {
    this.packageService.resetFilters();
    void this.router.navigate(['/packages'], { queryParams: {} });
  }

  toggleFilters(): void {
    this.filtersOpen = !this.filtersOpen;
  }

  isTargetSelected(target: TargetPlatform): boolean {
    return this.filters().targets.includes(target);
  }

  private applyParams(
    q: string | null,
    type: string | null,
    sort: string | null,
    prerelease: string | null,
    targetsRaw: string | null,
  ): void {
    const allowedTypes = new Set(PACKAGE_TYPES.map((t) => t.value));
    const packageType = (type && allowedTypes.has(type as PackageType | 'all')
      ? type
      : 'all') as PackageType | 'all';
    const allowedSort: PackageSort[] = ['relevance', 'downloads', 'updated'];
    const nextSort = (allowedSort.includes(sort as PackageSort) ? sort : 'relevance') as PackageSort;
    const targets = (targetsRaw ?? '')
      .split(',')
      .map((t) => t.trim())
      .filter((t): t is TargetPlatform =>
        TARGET_OPTIONS.some((option) => option.value === t),
      );

    this.packageService.patchFilters({
      query: q ?? '',
      packageType,
      sort: nextSort,
      includePrerelease: prerelease === '1',
      targets,
    });
  }

  private syncUrl(patch: Record<string, string | null>): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: patch,
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }
}

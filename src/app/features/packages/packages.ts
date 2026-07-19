import { Component, OnInit, inject } from '@angular/core';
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
  protected readonly packageService = inject(PackageService);

  protected readonly packageTypes = PACKAGE_TYPES;
  protected readonly targetOptions = TARGET_OPTIONS;
  protected readonly results = this.packageService.searchResults;
  protected readonly filters = this.packageService.filters;
  protected filtersOpen = false;

  ngOnInit(): void {
    this.route.queryParamMap.subscribe((params) => {
      const q = params.get('q') ?? '';
      const type = (params.get('type') as PackageType | 'all' | null) ?? 'all';
      const sort = (params.get('sort') as PackageSort | null) ?? 'relevance';
      const prerelease = params.get('prerelease') === '1';
      const targets = (params.get('targets') ?? '')
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean) as TargetPlatform[];

      this.packageService.patchFilters({
        query: q,
        packageType: type,
        sort,
        includePrerelease: prerelease,
        targets,
      });
    });
  }

  onQuery(value: string): void {
    this.sync({ q: value || null });
  }

  onType(value: string): void {
    this.sync({ type: value === 'all' ? null : value });
  }

  onSort(value: string): void {
    this.sync({ sort: value === 'relevance' ? null : value });
  }

  onPrerelease(checked: boolean): void {
    this.sync({ prerelease: checked ? '1' : null });
  }

  toggleTarget(target: TargetPlatform, checked: boolean): void {
    const current = new Set(this.filters().targets);
    if (checked) current.add(target);
    else current.delete(target);
    const targets = [...current].join(',');
    this.sync({ targets: targets || null });
  }

  clearFilters(): void {
    void this.router.navigate(['/packages']);
  }

  toggleFilters(): void {
    this.filtersOpen = !this.filtersOpen;
  }

  private sync(patch: Record<string, string | null>): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: patch,
      queryParamsHandling: 'merge',
    });
  }
}

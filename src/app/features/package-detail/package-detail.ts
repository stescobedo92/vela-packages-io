import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { PackageService } from '../../core/services/package.service';
import { VelaPackage } from '../../core/models/package.model';
import { CompactNumberPipe } from '../../shared/pipes/format-number.pipe';
import { RelativeDatePipe } from '../../shared/pipes/relative-date.pipe';
import { PackageIcon } from '../../shared/components/package-icon/package-icon';

type DetailTab = 'readme' | 'versions' | 'dependencies' | 'targets';

@Component({
  selector: 'app-package-detail',
  imports: [RouterLink, CompactNumberPipe, RelativeDatePipe, PackageIcon],
  templateUrl: './package-detail.html',
  styleUrl: './package-detail.scss',
})
export class PackageDetail implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly packageService = inject(PackageService);

  protected readonly pkg = signal<VelaPackage | undefined>(undefined);
  protected readonly tab = signal<DetailTab>('readme');
  protected readonly showPrerelease = signal(false);

  protected readonly version = computed(() => {
    const p = this.pkg();
    if (!p) return '';
    return this.packageService.latestVersion(p, this.showPrerelease());
  });

  protected readonly owners = computed(() => {
    const p = this.pkg();
    if (!p) return [];
    return p.owners
      .map((id) => this.packageService.getOwner(id))
      .filter((o): o is NonNullable<typeof o> => !!o);
  });

  protected readonly versions = computed(() => {
    const p = this.pkg();
    if (!p) return [];
    if (this.showPrerelease()) return p.versions;
    return p.versions.filter((v) => !v.prerelease);
  });

  protected readonly installCommand = computed(() => {
    const p = this.pkg();
    if (!p) return '';
    return `vela add ${p.id} --version ${this.version()}`;
  });

  ngOnInit(): void {
    this.route.paramMap.subscribe((params) => {
      const id = params.get('id') ?? '';
      this.pkg.set(this.packageService.getPackage(id));
      this.tab.set('readme');
    });
  }

  setTab(tab: DetailTab): void {
    this.tab.set(tab);
  }

  togglePrerelease(): void {
    this.showPrerelease.update((v) => !v);
  }

  copyInstall(): void {
    void navigator.clipboard?.writeText(this.installCommand());
  }
}

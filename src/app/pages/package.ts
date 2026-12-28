import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, linkedSignal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { RegistryClient } from '../core/api/registry-client';
import { Session } from '../core/auth/session';
import { includeLine, isBundled } from '../core/bundled';
import { SiteInfo } from '../core/site';
import { SiteTitle } from '../core/site-title';
import { load } from '../core/util/load';
import { compareVersions, sortVersions } from '../core/util/semver';
import { hostOf, webUrl } from '../core/util/urls';
import { Command } from '../shared/command';
import { CopyButton } from '../shared/copy-button';
import { DownloadsChart } from '../shared/downloads-chart';
import { Failure } from '../shared/failure';
import { AgoPipe, FileSizePipe } from '../shared/format';
import { Icon } from '../shared/icon';
import { Install } from '../shared/install';
import { DEPRECATION_LABELS, KIND_LABELS, targetLabel } from '../shared/labels';
import { MarkdownView } from '../shared/markdown-view';
import { PackageIcon } from '../shared/package-icon';
import { PackageList } from '../shared/package-list';
import { Tab, Tabs } from '../shared/tabs';

const DAYS = 30;
const DEPENDENTS = 20;

@Component({
  selector: 'app-package-page',
  imports: [
    DatePipe,
    DecimalPipe,
    RouterLink,
    AgoPipe,
    FileSizePipe,
    Command,
    CopyButton,
    DownloadsChart,
    Failure,
    Icon,
    Install,
    MarkdownView,
    PackageIcon,
    PackageList,
    Tabs,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './package.html',
  styleUrl: './package.scss',
})
export class PackagePage {
  private readonly client = inject(RegistryClient);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly session = inject(Session);
  protected readonly info = inject(SiteInfo);

  /** Route parameters and the `tab` query parameter. */
  readonly id = input.required<string>();
  readonly version = input<string>();
  readonly tab = input<string>();

  protected readonly detail = load(
    () => this.id(),
    (id) => this.client.package(id),
  );
  protected readonly requested = load(
    () => (this.version() ? { id: this.id(), version: this.version()! } : undefined),
    ({ id, version }) => this.client.version(id, version),
  );
  protected readonly shown = computed(() =>
    this.version() ? this.requested.value() : this.detail.value()?.latest,
  );

  protected readonly history = load(
    () => (this.info.hasServer ? this.id() : undefined),
    (id) => this.client.downloads(id, DAYS),
  );
  protected readonly dependents = load(
    () => (this.selected() === 'used-by' ? this.id() : undefined),
    (id) => this.client.dependents(id, 0, DEPENDENTS),
  );

  protected readonly versions = computed(() => sortVersions(this.detail.value()?.versions ?? []));
  protected readonly newer = computed(() => {
    const shown = this.shown();
    const latest = this.detail.value()?.latest;
    return shown && latest && compareVersions(latest.version, shown.version) > 0 ? latest.version : null;
  });

  protected readonly tabs = computed<readonly Tab[]>(() => {
    const shown = this.shown();
    if (!shown) return [];
    return [
      { id: 'readme', label: 'README' },
      { id: 'versions', label: $localize`Versions`, count: this.versions().length },
      { id: 'dependencies', label: $localize`Dependencies`, count: shown.dependencies.length },
      { id: 'used-by', label: $localize`Used by` },
      ...(shown.releaseNotes ? [{ id: 'notes', label: $localize`Release notes` }] : []),
    ];
  });
  protected readonly selected = linkedSignal(() => this.tab() || 'readme');

  /** The include line when the compiler already contains the module: then there is nothing to install. */
  protected readonly bundled = computed(() => {
    const { id } = this.shown()!;
    return isBundled(id) ? includeLine(id) : null;
  });
  protected readonly kind = computed(() => KIND_LABELS[this.shown()!.kind] ?? this.shown()!.kind);
  protected readonly targets = computed(() => this.shown()!.targets.map(targetLabel).join(', '));
  protected readonly projectUrl = computed(() => webUrl(this.shown()?.projectUrl));
  protected readonly repositoryUrl = computed(() => webUrl(this.shown()?.repositoryUrl));
  protected readonly license = computed(() => {
    const id = this.shown()?.license;
    if (!id) return null;
    // Only a plain SPDX identifier has a page; expressions such as "MIT OR Apache-2.0" do not.
    const url = /^(?!LicenseRef)[A-Za-z0-9.-]+$/.test(id) ? `https://spdx.org/licenses/${id}.html` : null;
    return { id, url };
  });
  protected readonly mine = computed(() => {
    const handle = this.session.user()?.handle;
    return !!handle && !!this.detail.value()?.owners.includes(handle);
  });

  protected readonly hostOf = hostOf;
  protected readonly reasons = DEPRECATION_LABELS;

  constructor() {
    const title = inject(SiteTitle);
    effect(() => {
      const shown = this.shown();
      title.set(shown ? `${shown.id} ${shown.version}` : this.id());
    });
  }

  protected select(tab: string): void {
    this.selected.set(tab);
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { tab: tab === 'readme' ? null : tab },
      replaceUrl: true,
    });
  }
}

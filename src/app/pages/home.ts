import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { RegistryClient } from '../core/api/registry-client';
import { isBundled } from '../core/bundled';
import { Commands, PACK, compatibleWith } from '../core/commands';
import { SiteInfo } from '../core/site';
import { load } from '../core/util/load';
import { isPrerelease } from '../core/util/semver';
import { Command } from '../shared/command';
import { CopyButton } from '../shared/copy-button';
import { Failure } from '../shared/failure';
import { Hoist } from '../shared/hoist';
import { Icon } from '../shared/icon';
import { PackageList } from '../shared/package-list';
import { SearchBox } from '../shared/search-box';

/** With this few packages, two lists would show the same ones twice. */
const SMALL_GALLERY = 6;

/** What a computer that never used the registry needs to run. */
function firstInstall(commands: Commands, fingerprint: string | null, id: string, version: string): string {
  const add = commands.add(id, compatibleWith(version));
  return fingerprint ? `${commands.trust(fingerprint)}\n${add}` : add;
}

@Component({
  selector: 'app-home',
  imports: [DecimalPipe, RouterLink, Command, CopyButton, Failure, Hoist, Icon, PackageList, SearchBox],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './home.html',
  styleUrl: './home.scss',
})
export class Home {
  private readonly client = inject(RegistryClient);
  protected readonly info = inject(SiteInfo);

  protected readonly typed = signal('');
  protected readonly hoisted = computed(() => this.typed().trim() || 'vela');

  private readonly pickedTab = signal<'install' | 'create'>('install');
  protected readonly quickTags = ['math', 'json', 'http', 'sqlite', 'cli', 'logging'] as const;

  protected readonly stats = load(
    () => (this.info.hasServer ? true : undefined),
    () => this.client.stats(),
  );
  protected readonly recent = load(
    () => true,
    // The static feed has no dates to sort by, but it puts first what a project can install.
    () => this.client.search({ sort: this.info.hasServer ? 'updated' : 'relevance', prerelease: true, take: SMALL_GALLERY }),
  );
  protected readonly popular = load(
    () => (this.info.hasServer ? true : undefined),
    () => this.client.search({ sort: 'downloads', prerelease: true, take: 6 }),
  );

  protected readonly total = computed(() => this.recent.value()?.total);
  protected readonly empty = computed(() => this.total() === 0);
  protected readonly small = computed(
    () => !this.info.hasServer || (this.total() ?? Infinity) <= SMALL_GALLERY,
  );

  /** Until both answers arrive, commands of the usual length keep the room; the style sheet hides them from everybody. */
  protected readonly pending = computed(
    () => !this.recent.error() && !this.info.error() && (!this.recent.value() || this.info.pending()),
  );
  /** Commands that work as they are, with a package of this registry. Null when it has none to install. */
  protected readonly install = computed(() => {
    if (this.pending()) {
      const { commands, fingerprint } = this.info.placeholder;
      return firstInstall(commands, fingerprint, 'vela.std.cli', '0.1.0');
    }
    const example = this.recent
      .value()
      ?.items.find(({ id, version }) => !isBundled(id) && !isPrerelease(version));
    const commands = this.info.commands();
    return example && commands
      ? firstInstall(commands, this.info.fingerprint(), example.id, example.version)
      : null;
  });
  protected readonly quickTab = computed(() => (this.install() === null ? 'create' : this.pickedTab()));
  protected readonly quickText = computed(() =>
    this.quickTab() === 'install' ? this.install()! : `${this.newPackage}\ncd acme.math\n${PACK}`,
  );

  protected readonly pack = PACK;
  protected readonly newPackage = 'vela new package acme.math';

  protected pickTab(tab: 'install' | 'create'): void {
    this.pickedTab.set(tab);
  }
}

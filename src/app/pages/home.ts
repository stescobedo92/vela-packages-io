import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { RegistryClient } from '../core/api/registry-client';
import { BUNDLED_PREFIX, isBundled } from '../core/bundled';
import { PACK, compatibleWith } from '../core/commands';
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

/** Keeps the room of the example while the registry has not answered. */
const USUAL_PACKAGE = { id: 'vela.sample.hello', version: '0.1.0' };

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
  /** On the read-only site the modules of the compiler have their own list. */
  protected readonly featured = computed(() => {
    const items = this.recent.value()?.items;
    return this.info.hasServer ? items : items?.filter(({ id }) => !isBundled(id));
  });
  /** Nothing to install, but their pages teach how to use them. */
  private readonly bundled = load(
    () => (this.info.hasServer ? undefined : true),
    () => this.client.search({ q: `id:${BUNDLED_PREFIX}`, prerelease: true, take: Number.MAX_SAFE_INTEGER }),
  );
  // The search also finds other packages with this text inside their name, and the compiler does not vouch for those.
  protected readonly modules = computed(() => this.bundled.value()?.items.filter(({ id }) => isBundled(id)) ?? []);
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
  /**
   * Commands that work as they are, on a computer that never used this registry. Null when there is nothing to say.
   * Anybody can publish on a server, so there the example has an id that is reserved for its owner.
   */
  protected readonly install = computed(() => {
    const pending = this.pending();
    const { commands, fingerprint } = pending
      ? this.info.placeholder
      : { commands: this.info.commands(), fingerprint: this.info.fingerprint() };
    const example = pending
      ? USUAL_PACKAGE
      : this.recent
          .value()
          ?.items.find(
            ({ id, version, verified }) =>
              !isBundled(id) && !isPrerelease(version) && (verified || !this.info.hasServer),
          );
    const lines = [
      fingerprint && commands?.trust(fingerprint),
      example && commands?.add(example.id, compatibleWith(example.version)),
    ].filter(Boolean);
    return lines.length ? lines.join('\n') : null;
  });
  protected readonly trusts = computed(
    () => this.quickTab() === 'install' && (this.pending() || !!this.info.fingerprint()),
  );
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

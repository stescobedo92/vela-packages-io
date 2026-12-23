import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { RegistryClient } from '../core/api/registry-client';
import { PACK } from '../core/commands';
import { SiteInfo } from '../core/site';
import { load } from '../core/util/load';
import { Command } from '../shared/command';
import { CopyButton } from '../shared/copy-button';
import { Failure } from '../shared/failure';
import { Hoist } from '../shared/hoist';
import { Icon } from '../shared/icon';
import { PackageList } from '../shared/package-list';
import { SearchBox } from '../shared/search-box';

/** With this few packages, two lists would show the same ones twice. */
const SMALL_GALLERY = 6;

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

  protected readonly quickTab = signal<'install' | 'create'>('install');
  protected readonly quickTags = ['math', 'json', 'http', 'sqlite', 'cli', 'logging'] as const;
  protected readonly quickText = computed(() =>
    this.quickTab() === 'install'
      ? 'vela package add acme.math'
      : 'vela new package acme.math\ncd acme.math\nvela package pack',
  );

  protected readonly stats = load(
    () => (this.info.hasServer ? true : undefined),
    () => this.client.stats(),
  );
  protected readonly recent = load(
    () => true,
    () => this.client.search({ sort: 'updated', prerelease: true, take: 6 }),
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

  protected readonly pack = PACK;
  protected readonly newPackage = 'vela new package acme.math';
}

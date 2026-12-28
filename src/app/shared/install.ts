import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PackageVersion } from '../core/api/models';
import { ALLOW_UNSIGNED_POSIX, ALLOW_UNSIGNED_POWERSHELL, compatibleWith, shortAdd } from '../core/commands';
import { SiteInfo } from '../core/site';
import { Command } from './command';
import { CopyButton } from './copy-button';
import { Failure } from './failure';
import { Icon } from './icon';
import { Tab, Tabs } from './tabs';

/** How to install a version: the most important thing on a package page. */
@Component({
  selector: 'app-install',
  imports: [RouterLink, Command, CopyButton, Failure, Icon, Tabs],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './install.html',
  styleUrl: './install.scss',
})
export class Install {
  protected readonly info = inject(SiteInfo);
  readonly package = input.required<PackageVersion>();
  /** The reader wants the package and not this one version, so later fixes should reach them too. */
  readonly follow = input(false);

  protected readonly tabs: readonly Tab[] = [
    { id: 'cli', label: $localize`Vela CLI` },
    { id: 'manifest', label: 'vela.toml' },
    { id: 'restore', label: $localize`Exact restore` },
  ];
  protected readonly selected = signal('cli');

  /** Ranges skip prereleases and unlisted versions: those only install by their exact number. */
  private readonly range = computed(() => {
    const { version, prerelease, listed } = this.package();
    return this.follow() && listed && !prerelease ? compatibleWith(version) : version;
  });
  protected readonly text = computed(() => {
    const { id, version } = this.package();
    const commands = this.info.commands();
    if (!commands) return '';
    switch (this.selected()) {
      case 'manifest':
        return commands.manifest(id, this.range());
      case 'restore':
        return commands.restore(id, version);
      default:
        return commands.add(id, this.range());
    }
  });
  protected readonly short = computed(() => shortAdd(this.package().id, this.range()));
  protected readonly trust = computed(() => {
    const fingerprint = this.info.fingerprint();
    return (fingerprint && this.info.commands()?.trust(fingerprint)) || null;
  });

  protected readonly powerShell = ALLOW_UNSIGNED_POWERSHELL;
  protected readonly posix = ALLOW_UNSIGNED_POSIX;
}

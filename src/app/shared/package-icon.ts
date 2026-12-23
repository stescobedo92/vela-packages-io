import { ChangeDetectionStrategy, Component, computed, inject, input, linkedSignal } from '@angular/core';
import { RegistryClient } from '../core/api/registry-client';
import { FlagView } from './flag';
import { packageLetter } from './flags';

/** The publisher's icon, or the signal flag of the package's letter when there is none. */
@Component({
  selector: 'app-package-icon',
  imports: [FlagView],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (address(); as address) {
      <img [src]="address" alt="" width="128" height="128" loading="lazy" decoding="async" (error)="failed.set(true)" />
    } @else {
      <app-flag [character]="letter()" />
    }
  `,
  styles: `
    :host { display: block; flex: none; width: var(--flag, 2.5rem); }
    img { width: 100%; height: auto; aspect-ratio: 1; object-fit: contain; }
  `,
  host: { 'aria-hidden': 'true' },
})
export class PackageIcon {
  private readonly client = inject(RegistryClient);

  readonly package = input.required<{ readonly id: string; readonly version: string; readonly hasIcon: boolean }>();
  protected readonly failed = linkedSignal({ source: this.package, computation: () => false });
  protected readonly letter = computed(() => packageLetter(this.package().id));
  protected readonly address = computed(() => {
    const { id, version, hasIcon } = this.package();
    return hasIcon && !this.failed() ? this.client.iconUrl(id, version) : null;
  });
}

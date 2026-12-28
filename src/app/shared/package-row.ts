import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PackageSummary } from '../core/api/models';
import { isBundled } from '../core/bundled';
import { AgoPipe } from './format';
import { Icon } from './icon';
import { KIND_LABELS, targetLabel } from './labels';
import { PackageIcon } from './package-icon';

/** A package card in a list. Lists are dense on purpose: they are scanned, not read. */
@Component({
  selector: 'app-package-row',
  imports: [DatePipe, DecimalPipe, RouterLink, AgoPipe, Icon, PackageIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './package-row.html',
  styleUrl: './package-row.scss',
  host: { '[class.compact]': 'compact()' },
})
export class PackageRow {
  readonly package = input.required<PackageSummary>();
  /** Leaves only what fits in a half-width column. */
  readonly compact = input(false);

  protected readonly bundled = computed(() => isBundled(this.package().id));
  protected readonly kind = computed(() => KIND_LABELS[this.package().kind] ?? this.package().kind);
  protected readonly targets = computed(() => this.package().targets.map(targetLabel).join(', '));
  protected readonly tags = computed(() => this.package().tags.slice(0, 5));
  protected readonly owner = computed(() => this.package().owners[0] ?? null);
}
